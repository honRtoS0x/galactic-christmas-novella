import * as THREE from 'three';
import particleVertexShader from './shaders/particleVertex.glsl?raw';
import particleFragmentShader from './shaders/particleFragment.glsl?raw';
import { SeededRandom } from './utils/SeededRandom';
import {
  buildPhotoLayout,
  createFallbackPhotoPixels,
  createThemedMemoryPhotoPixels,
  loadPhotoPixels,
  PHOTO_LAYOUT,
  rasterizeImage,
  type PhotoPixels,
  type PhotoSource,
} from './PhotoHologram';
import type { DepthMapData } from '../ai/DepthPipeline';
import type { ProceduralMemoryTheme } from '../config/memories';

export type SculptVariant = 'heart' | 'infinity';
export type SeasonalPresetId = 'tree' | 'heart' | 'infinity';

// =============================================================================
//  Particle semantics — stored in aRandom.w ("clusterType"), read by the shader
// =============================================================================
export const ParticleType = {
  Core: 0,
  RibbonEmerald: 1,
  RibbonGold: 2,
  Ornament: 3,
  Shell: 4,
  ApexStar: 5,
  BaseRing: 6,
} as const;
export type ParticleTypeId = (typeof ParticleType)[keyof typeof ParticleType];

// =============================================================================
//  Morph states — mirrored by uStateFrom / uStateTo in particleVertex.glsl
// =============================================================================
export const MorphState = {
  Galaxy: 0,
  Tree: 1,
  Photo: 2,
  Heart: 3,
  Supernova: 4,
} as const;
export type MorphStateId = (typeof MorphState)[keyof typeof MorphState];

// =============================================================================
//  Layouts (world units)
// =============================================================================
export const TREE_LAYOUT = {
  height: 14,
  baseRadius: 5.2,
  baseY: -7.0,
  tiers: 7,
  tierDepth: 0.13,
  spiralTurns: 3.1,
  logTightness: 1.35,
  maxSpiralT: 0.975,
  starOffset: 0.9,
  starOuterRadius: 1.0,
  starInnerRadius: 0.42,
  starDepth: 0.34,
  ringY: -7.35,
  ringInner: 6.0,
  ringOuter: 10.6,
} as const;

/** 5-arm logarithmic spiral galaxy, stored un-tilted (tilt + spin applied on the GPU). */
export const GALAXY_LAYOUT = {
  arms: 5,
  /** tan(pitch angle) of the logarithmic spiral r = r0·e^(bθ). */
  pitch: 0.24,
  innerRadius: 0.9,
  armStart: 1.4,
  maxRadius: 16,
} as const;

/** Volumetric parametric heart: (x²+9/4y²+z²−1)³ − x²z³ − 9/80y²z³ = 0. */
export const HEART_LAYOUT = {
  scale: 5.0,
  centerY: 0.8,
  ringRadius: 7.6,
} as const;

export const STAR_CENTER = new THREE.Vector3(0, TREE_LAYOUT.baseY + TREE_LAYOUT.height + TREE_LAYOUT.starOffset, 0);
export const HEART_CENTER = new THREE.Vector3(0, HEART_LAYOUT.centerY, 0);
export const PHOTO_CENTER = new THREE.Vector3(0, PHOTO_LAYOUT.centerY, 0);

/** Share of the non-star budget. Outer shell receives the remainder (~13%). */
const PARTICLE_BUDGET = { core: 0.3, ribbons: 0.34, ornaments: 0.08, ring: 0.15 } as const;

const HELIX_LAYERS = [
  { share: 0.56, radiusScale: 1.04, direction: 1, phase: 0.0, width: 1.0, brightness: 1.0 },
  { share: 0.3, radiusScale: 0.7, direction: -1, phase: 0.8, width: 0.75, brightness: 0.78 },
  { share: 0.14, radiusScale: 0.42, direction: 1, phase: 2.1, width: 0.55, brightness: 0.62 },
] as const;

/** Maximum HDR intensity representable in the normalized alpha byte of aBaseColor. */
const INTENSITY_RANGE = 4;

const C = {
  ivory: new THREE.Color('#fff4dc'),
  coreGold: new THREE.Color('#e9b45c'),
  emerald: new THREE.Color('#0e8c6b'),
  teal: new THREE.Color('#19b5a5'),
  mint: new THREE.Color('#9fffe0'),
  gold: new THREE.Color('#e8a93e'),
  honey: new THREE.Color('#ffd98a'),
  champagne: new THREE.Color('#fff1c4'),
  crimson: new THREE.Color('#c2183f'),
  burgundy: new THREE.Color('#7d0f2e'),
  roseGold: new THREE.Color('#e7a59a'),
  rose: new THREE.Color('#f2b5c4'),
  ornamentHot: new THREE.Color('#ffd6cc'),
  paleGold: new THREE.Color('#f6e3b4'),
  softTeal: new THREE.Color('#8fe3d0'),
  white: new THREE.Color('#ffffff'),
  starWhite: new THREE.Color('#fffdf5'),
  starBody: new THREE.Color('#ffe6a0'),
  starLight: new THREE.Color('#fff6da'),
  starEdge: new THREE.Color('#ffd36b'),
  starRidge: new THREE.Color('#fff4cf'),
  starHalo: new THREE.Color('#ffe7b0'),
  icy: new THREE.Color('#dcebff'),
  lavender: new THREE.Color('#c9c2f2'),
  ringGold: new THREE.Color('#e9d3a0'),
} as const;

const ORNAMENT_PALETTE = [C.crimson, C.crimson, C.burgundy, C.roseGold, C.rose] as const;
const TAU = Math.PI * 2;

type Vec3Tuple = [number, number, number];

// =============================================================================
//  Shape math
// =============================================================================
function smoothRadius(t: number): number {
  return TREE_LAYOUT.baseRadius * Math.pow(Math.max(0, 1 - t), 0.92);
}

function tieredRadius(t: number): number {
  const tier = (t * TREE_LAYOUT.tiers) % 1;
  return smoothRadius(t) * (1 - TREE_LAYOUT.tierDepth * tier);
}

function spiralAngle(t: number): number {
  return TAU * TREE_LAYOUT.spiralTurns * t - TREE_LAYOUT.logTightness * Math.log(1 - 0.965 * t);
}

function heightAt(t: number): number {
  return TREE_LAYOUT.baseY + t * TREE_LAYOUT.height;
}

function galaxyArmAngle(r: number, arm: number): number {
  return Math.log(r / GALAXY_LAYOUT.innerRadius) / GALAXY_LAYOUT.pitch + (arm * TAU) / GALAXY_LAYOUT.arms;
}

/** Implicit heart field in heart space (z up, y = depth). Negative inside. */
function heartField(x: number, y: number, z: number): number {
  const a = x * x + 2.25 * y * y + z * z - 1;
  const z3 = z * z * z;
  return a * a * a - x * x * z3 - 0.1125 * y * y * z3;
}

/** Distance from the heart centre to its surface along a unit direction (bisection). */
function heartSurfaceDistance(dx: number, dy: number, dz: number): number {
  let lo = 0;
  let hi = 2;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) * 0.5;
    if (heartField(mid * dx, mid * dy, mid * dz) < 0) lo = mid;
    else hi = mid;
  }
  return (lo + hi) * 0.5;
}

class ArcLengthSampler {
  private readonly cdf: Float32Array;

  constructor(private readonly samples = 2048) {
    this.cdf = new Float32Array(samples + 1);
    let px = smoothRadius(0);
    let py = heightAt(0);
    let pz = 0;
    let total = 0;
    for (let i = 1; i <= samples; i++) {
      const t = (i / samples) * TREE_LAYOUT.maxSpiralT;
      const r = smoothRadius(t);
      const a = spiralAngle(t);
      const x = r * Math.cos(a);
      const y = heightAt(t);
      const z = r * Math.sin(a);
      total += Math.hypot(x - px, y - py, z - pz);
      this.cdf[i] = total;
      px = x;
      py = y;
      pz = z;
    }
    for (let i = 0; i <= samples; i++) this.cdf[i] /= total;
  }

  sample(u: number): number {
    let lo = 0;
    let hi = this.samples;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.cdf[mid] < u) lo = mid;
      else hi = mid;
    }
    const span = this.cdf[hi] - this.cdf[lo];
    const f = span > 0 ? (u - this.cdf[lo]) / span : 0;
    return ((lo + f) / this.samples) * TREE_LAYOUT.maxSpiralT;
  }
}

const STAR_VERTICES: ReadonlyArray<readonly [number, number]> = Array.from({ length: 10 }, (_, i) => {
  const a = Math.PI / 2 + (i * Math.PI) / 5;
  const r = i % 2 === 0 ? TREE_LAYOUT.starOuterRadius : TREE_LAYOUT.starInnerRadius;
  return [Math.cos(a) * r, Math.sin(a) * r] as const;
});

function starBoundary(phi: number): number {
  const rel = (((phi - Math.PI / 2) % TAU) + TAU) % TAU;
  const k = Math.min(9, Math.floor(rel / (Math.PI / 5)));
  const [ax, ay] = STAR_VERTICES[k];
  const [bx, by] = STAR_VERTICES[(k + 1) % 10];
  const ex = bx - ax;
  const ey = by - ay;
  const dx = Math.cos(phi);
  const dy = Math.sin(phi);
  const denom = dx * ey - dy * ex;
  if (Math.abs(denom) < 1e-6) return TREE_LAYOUT.starInnerRadius;
  return (ax * ey - ay * ex) / denom;
}

// =============================================================================
//  Attribute writer — 7 vertex attributes total:
//    position (= galaxy) · aTreePos · aHeartPos · aPhotoPos · aPhotoColor(u8) ·
//    aBaseColor(u8) · aRandom(vec4)
// =============================================================================
class AttributeWriter {
  readonly galaxy: Float32Array;
  readonly tree: Float32Array;
  readonly heart: Float32Array;
  readonly photoPos: Float32Array;
  readonly photoColor: Uint8Array;
  readonly baseColor: Uint8Array;
  readonly random: Float32Array;
  private cursor = 0;
  private readonly srgb = { r: 0, g: 0, b: 0 };

  constructor(
    readonly capacity: number,
    private readonly rng: SeededRandom,
  ) {
    this.galaxy = new Float32Array(capacity * 3);
    this.tree = new Float32Array(capacity * 3);
    this.heart = new Float32Array(capacity * 3);
    this.photoPos = new Float32Array(capacity * 3);
    this.photoColor = new Uint8Array(capacity * 4);
    this.baseColor = new Uint8Array(capacity * 4);
    this.random = new Float32Array(capacity * 4);
  }

  get count(): number {
    return this.cursor;
  }

  push(
    tree: Vec3Tuple,
    galaxy: Vec3Tuple,
    heart: Vec3Tuple,
    color: THREE.Color,
    intensity: number,
    size: number,
    type: ParticleTypeId,
  ): void {
    if (this.cursor >= this.capacity) return;
    const i = this.cursor++;
    const i3 = i * 3;
    const i4 = i * 4;
    this.tree.set(tree, i3);
    this.galaxy.set(galaxy, i3);
    this.heart.set(heart, i3);

    // Colours are stored sRGB-encoded (better 8-bit precision); decoded on the GPU.
    color.getRGB(this.srgb, THREE.SRGBColorSpace);
    this.baseColor[i4] = Math.round(THREE.MathUtils.clamp(this.srgb.r, 0, 1) * 255);
    this.baseColor[i4 + 1] = Math.round(THREE.MathUtils.clamp(this.srgb.g, 0, 1) * 255);
    this.baseColor[i4 + 2] = Math.round(THREE.MathUtils.clamp(this.srgb.b, 0, 1) * 255);
    this.baseColor[i4 + 3] = Math.round(THREE.MathUtils.clamp(intensity / INTENSITY_RANGE, 0, 1) * 255);

    this.random[i4] = this.rng.next(); // x: stagger delay
    this.random[i4 + 1] = size; // y: particle size
    this.random[i4 + 2] = this.rng.next(); // z: twinkle phase
    this.random[i4 + 3] = type; // w: cluster type
  }
}

// =============================================================================
//  ParticleSystem
// =============================================================================
export type ParticleUniforms = {
  uTime: THREE.IUniform<number>;
  uFlowTime: THREE.IUniform<number>;
  uPixelRatio: THREE.IUniform<number>;
  uSize: THREE.IUniform<number>;
  uMaxPointSize: THREE.IUniform<number>;
  uTurbulence: THREE.IUniform<number>;
  uNoiseScale: THREE.IUniform<number>;
  uNoiseSpeed: THREE.IUniform<number>;
  uSpinSpeed: THREE.IUniform<number>;
  uStarCenter: THREE.IUniform<THREE.Vector3>;
  uHeartCenter: THREE.IUniform<THREE.Vector3>;
  uPhotoCenter: THREE.IUniform<THREE.Vector3>;
  uAudioEnergy: THREE.IUniform<number>;
  uStateFrom: THREE.IUniform<number>;
  uStateTo: THREE.IUniform<number>;
  uMorph: THREE.IUniform<number>;
  uMorphTurbulence: THREE.IUniform<number>;
  uVortex: THREE.IUniform<number>;
  uPhotoMix: THREE.IUniform<number>;
  uPhotoGain: THREE.IUniform<number>;
  uSculptVariant: THREE.IUniform<number>;
  uSlot0SculptMode: THREE.IUniform<number>;
  uMouse3D: THREE.IUniform<THREE.Vector3>;
  uMouseStrength: THREE.IUniform<number>;
  uViewDir: THREE.IUniform<THREE.Vector3>;
  uShockwaveRadius: THREE.IUniform<number>;
  uShockwaveStrength: THREE.IUniform<number>;
};

export interface ParticleSystemOptions {
  /** Total primary particles including the apex star. */
  particleCount: number;
  apexStarCount: number;
  pixelRatio: number;
  seed?: number;
}

export class ParticleSystem {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly uniforms: ParticleUniforms;
  readonly count: number;
  /** Number of vertex attributes bound by the draw call (budget: ≤ 8). */
  readonly attributeCount: number;

  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly rng: SeededRandom;
  private readonly seed: number;
  private readonly writer: AttributeWriter;
  private readonly galaxyPosAttribute: THREE.BufferAttribute;
  private readonly heartPosAttribute: THREE.BufferAttribute;
  private readonly photoPosAttribute: THREE.BufferAttribute;
  private readonly photoColorAttribute: THREE.BufferAttribute;
  private sculptVariant: SculptVariant = 'heart';
  private readonly arc = new ArcLengthSampler();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpDir: Vec3Tuple = [0, 0, 0];
  private readonly tp: Vec3Tuple = [0, 0, 0];
  private readonly gp: Vec3Tuple = [0, 0, 0];
  private readonly hp: Vec3Tuple = [0, 0, 0];
  private disposed = false;

  constructor(options: ParticleSystemOptions) {
    this.seed = options.seed ?? 241226;
    this.rng = new SeededRandom(this.seed);

    const total = Math.max(1000, Math.floor(options.particleCount));
    const starCount = Math.min(Math.floor(options.apexStarCount), Math.floor(total * 0.1));
    const body = total - starCount;
    const nCore = Math.floor(body * PARTICLE_BUDGET.core);
    const nRibbons = Math.floor(body * PARTICLE_BUDGET.ribbons);
    const nOrnaments = Math.floor(body * PARTICLE_BUDGET.ornaments);
    const nRing = Math.floor(body * PARTICLE_BUDGET.ring);
    const nShell = body - nCore - nRibbons - nOrnaments - nRing;

    const w = new AttributeWriter(total, this.rng);
    this.writer = w;
    this.buildCore(w, nCore);
    this.buildRibbons(w, nRibbons);
    this.buildOrnaments(w, nOrnaments);
    this.buildShell(w, nShell);
    this.buildBaseRing(w, nRing);
    this.buildApexStar(w, starCount);
    this.count = w.count;

    this.geometry = new THREE.BufferGeometry();
    this.galaxyPosAttribute = new THREE.BufferAttribute(w.galaxy, 3);
    this.heartPosAttribute = new THREE.BufferAttribute(w.heart, 3);
    this.geometry.setAttribute('position', this.galaxyPosAttribute); // = aGalaxyPos
    this.geometry.setAttribute('aTreePos', new THREE.BufferAttribute(w.tree, 3));
    this.geometry.setAttribute('aHeartPos', this.heartPosAttribute);
    this.photoPosAttribute = new THREE.BufferAttribute(w.photoPos, 3);
    this.photoColorAttribute = new THREE.BufferAttribute(w.photoColor, 4, true);
    this.geometry.setAttribute('aPhotoPos', this.photoPosAttribute);
    this.geometry.setAttribute('aPhotoColor', this.photoColorAttribute);
    this.geometry.setAttribute('aBaseColor', new THREE.BufferAttribute(w.baseColor, 4, true));
    this.geometry.setAttribute('aRandom', new THREE.BufferAttribute(w.random, 4));
    this.geometry.setDrawRange(0, this.count);
    this.attributeCount = Object.keys(this.geometry.attributes).length;

    // Procedural silhouette first, so the hologram state is valid immediately.
    this.applyPhotoPixels(createFallbackPhotoPixels());

    this.uniforms = {
      uTime: { value: 0 },
      uFlowTime: { value: 0 },
      uPixelRatio: { value: options.pixelRatio },
      uSize: { value: 58 },
      uMaxPointSize: { value: 72 },
      uTurbulence: { value: 0.32 },
      uNoiseScale: { value: 0.22 },
      uNoiseSpeed: { value: 0.06 },
      uSpinSpeed: { value: 0.05 },
      uStarCenter: { value: STAR_CENTER.clone() },
      uHeartCenter: { value: HEART_CENTER.clone() },
      uPhotoCenter: { value: PHOTO_CENTER.clone() },
      uAudioEnergy: { value: 0 },
      uStateFrom: { value: MorphState.Tree },
      uStateTo: { value: MorphState.Tree },
      uMorph: { value: 0 },
      uMorphTurbulence: { value: 0.55 },
      uVortex: { value: 1.25 },
      uPhotoMix: { value: 0 },
      uPhotoGain: { value: 2.4 },
      uSculptVariant: { value: 0 },
      uSlot0SculptMode: { value: 0 },
      uMouse3D: { value: new THREE.Vector3(0, 0, 1000) },
      uMouseStrength: { value: 0 },
      uViewDir: { value: new THREE.Vector3(0, 0, -1) },
      uShockwaveRadius: { value: -10 },
      uShockwaveStrength: { value: 0 },
    };

    this.material = new THREE.ShaderMaterial({
      name: 'GalacticStardustMaterial',
      vertexShader: particleVertexShader,
      fragmentShader: particleFragmentShader,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.name = 'GalacticStardust';
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
  }

  update(elapsedSeconds: number, flowTime: number): void {
    this.uniforms.uTime.value = elapsedSeconds;
    this.uniforms.uFlowTime.value = flowTime;
  }

  setPixelRatio(pixelRatio: number): void {
    this.uniforms.uPixelRatio.value = pixelRatio;
  }

  /** Loads the couple photo; keeps the procedural silhouette on any failure (CORS, 404, timeout). */
  async loadPhoto(url: string, depthData?: DepthMapData): Promise<PhotoSource> {
    try {
      const pixels = await loadPhotoPixels(url);
      if (this.disposed) return 'photo';
      this.applyPhotoPixels(pixels, depthData);
      console.info(`[ParticleSystem] Photo hologram built from ${url}`);
      return 'photo';
    } catch (error) {
      console.info(
        `[ParticleSystem] Photo hologram: using procedural silhouette fallback (${(error as Error).message})`,
      );
      return 'fallback';
    }
  }

  /**
   * Reconstructs the volumetric 3D photo hologram from a live HTMLImageElement +
   * AI DepthMapData in-place, reusing existing GPU BufferAttributes (`needsUpdate = true`)
   * with zero new buffer allocations and zero GPU memory leak.
   */
  updatePhotoHologram(photoImg: HTMLImageElement, depthData?: DepthMapData): PhotoPixels {
    const pixels = rasterizeImage(photoImg);
    if (!this.disposed) {
      this.applyPhotoPixels(pixels, depthData);
    }
    return pixels;
  }

  /** Applies pre-rasterized photo pixels + optional AI depth map into existing GPU buffers. */
  applyPhotoState(pixels: PhotoPixels, depthData?: DepthMapData): void {
    if (this.disposed) return;
    this.applyPhotoPixels(pixels, depthData);
  }

  /** Applies a themed procedural memory portrait directly into existing Photo Hologram buffers. */
  applyThemedMemoryFallback(theme: ProceduralMemoryTheme): PhotoPixels {
    const pixels = createThemedMemoryPhotoPixels(theme);
    if (!this.disposed) {
      this.applyPhotoPixels(pixels);
    }
    return pixels;
  }

  get currentSculptVariant(): SculptVariant {
    return this.sculptVariant;
  }

  /**
   * Dynamically writes either the volumetric Cosmic Heart or the 3D Parametric
   * Infinity Lemniscate Ribbon ("Vòng vô cực kỷ niệm") into the reusable `aHeartPos`
   * buffer — zero extra vertex attributes, zero extra VRAM!
   *
   * When `stagePreviousInSlot0` is true (direct Heart <-> Infinity transition),
   * copies the outgoing sculpture into `position` (`uSlot0SculptMode = 1 | 2`) so
   * the 2.4s curl-noise morph has zero snapping.
   */
  prepareSculptVariant(variant: SculptVariant, stagePreviousInSlot0 = false): void {
    if (this.disposed) return;

    if (stagePreviousInSlot0) {
      this.writer.galaxy.set(this.writer.heart);
      this.galaxyPosAttribute.needsUpdate = true;
      this.uniforms.uSlot0SculptMode.value = this.sculptVariant === 'infinity' ? 2 : 1;
    }

    if (this.sculptVariant !== variant) {
      if (variant === 'infinity') {
        this.writeInfinityLemniscateBuffer();
      } else {
        this.writeCosmicHeartBuffer();
      }
      this.heartPosAttribute.needsUpdate = true;
      this.sculptVariant = variant;
    }

    this.uniforms.uSculptVariant.value = variant === 'infinity' ? 1 : 0;
  }

  /** Restores the 5-arm spiral Galaxy into `position` after a staged Heart <-> Infinity morph completes. */
  restoreGalaxySlotIfStaged(): void {
    if (this.disposed || this.uniforms.uSlot0SculptMode.value === 0) return;
    this.writeGalaxyBuffer();
    this.galaxyPosAttribute.needsUpdate = true;
    this.uniforms.uSlot0SculptMode.value = 0;
  }

  private writeInfinityLemniscateBuffer(): void {
    const rng = new SeededRandom(this.seed ^ 0x517cc1b7);
    const out = this.writer.heart;
    const rand = this.writer.random;
    const cy = HEART_LAYOUT.centerY;

    for (let i = 0; i < this.count; i++) {
      const cluster = rand[i * 4 + 3];
      const i3 = i * 3;

      if (cluster === ParticleType.ApexStar) {
        // Blazing twin-star nexus at the central infinity crossing
        out[i3] = rng.gauss() * 0.45;
        out[i3 + 1] = cy + rng.gauss() * 0.45;
        out[i3 + 2] = rng.gauss() * 0.42;
        continue;
      }

      if (cluster === ParticleType.BaseRing) {
        // Wide celestial halo ring encircling the infinity loop
        const a = rng.next() * TAU;
        const r = 9.2 + rng.gauss() * 0.48;
        out[i3] = r * Math.cos(a);
        out[i3 + 1] = cy + rng.gauss() * 0.14;
        out[i3 + 2] = r * Math.sin(a) * 0.72;
        continue;
      }

      // 3D Twisted Bernoulli Lemniscate Ribbon: x = A cos(t)/(1+sin²t), y = B sin(t)cos(t)/(1+sin²t), z = C sin(t)
      const t = rng.next() * TAU;
      const st = Math.sin(t);
      const ct = Math.cos(t);
      const inv = 1 / (1 + st * st);

      const spineX = 8.4 * ct * inv;
      const spineY = cy + 4.3 * st * ct * inv;
      const spineZ = 2.45 * st;

      // Möbius braided cross-section around the spine
      const strandPhase =
        cluster === ParticleType.RibbonGold
          ? 0
          : cluster === ParticleType.RibbonEmerald
            ? Math.PI
            : rng.next() * TAU;
      const twist = 1.5 * t + strandPhase;

      const spread =
        cluster === ParticleType.Core
          ? 0.24
          : cluster === ParticleType.Ornament
            ? 0.48
            : cluster === ParticleType.Shell
              ? 0.72
              : 0.42;

      const radial =
        cluster === ParticleType.RibbonGold || cluster === ParticleType.RibbonEmerald
          ? 0.46 + rng.gauss() * 0.12
          : Math.abs(rng.gauss()) * spread;

      out[i3] = spineX + Math.cos(twist) * radial * 0.55;
      out[i3 + 1] = spineY + Math.sin(twist) * radial;
      out[i3 + 2] = spineZ + Math.cos(twist + 0.8) * radial * 0.85;
    }
  }

  private writeCosmicHeartBuffer(): void {
    const rng = new SeededRandom(this.seed ^ 0x27082512);
    const out = this.writer.heart;
    const rand = this.writer.random;
    const dir = this.tmpDir;

    for (let i = 0; i < this.count; i++) {
      const cluster = rand[i * 4 + 3];
      const i3 = i * 3;

      if (cluster === ParticleType.ApexStar) {
        const sigma = rng.next() < 0.7 ? 0.55 : 1.1;
        out[i3] = rng.gauss() * sigma;
        out[i3 + 1] = HEART_LAYOUT.centerY + rng.gauss() * sigma;
        out[i3 + 2] = rng.gauss() * sigma * 0.7;
      } else if (cluster === ParticleType.BaseRing) {
        const a = rng.next() * TAU;
        const r = HEART_LAYOUT.ringRadius + rng.gauss() * 0.35;
        out[i3] = r * Math.cos(a);
        out[i3 + 1] = HEART_LAYOUT.centerY + rng.gauss() * 0.12;
        out[i3 + 2] = r * Math.sin(a);
      } else {
        rng.unitVector(dir);
        const factor =
          cluster === ParticleType.Core
            ? Math.pow(rng.next(), 0.45) * 0.94
            : cluster === ParticleType.Shell
              ? 1.03 + Math.abs(rng.gauss()) * 0.07
              : 0.985 + rng.gauss() * 0.022;
        const dist = heartSurfaceDistance(dir[0], dir[1], dir[2]) * factor * HEART_LAYOUT.scale;
        out[i3] = dir[0] * dist;
        out[i3 + 1] = dir[2] * dist + HEART_LAYOUT.centerY;
        out[i3 + 2] = dir[1] * dist;
      }
    }
  }

  private writeGalaxyBuffer(): void {
    const rng = new SeededRandom(this.seed ^ 0x13579bdf);
    const out = this.writer.galaxy;
    const rand = this.writer.random;
    const dir = this.tmpDir;
    const G = GALAXY_LAYOUT;

    for (let i = 0; i < this.count; i++) {
      const cluster = rand[i * 4 + 3];
      const i3 = i * 3;

      if (cluster === ParticleType.Core) {
        rng.unitVector(dir);
        const rad = 0.2 + 1.9 * Math.pow(rng.next(), 1.6);
        out[i3] = dir[0] * rad;
        out[i3 + 1] = dir[1] * rad * 0.55;
        out[i3 + 2] = dir[2] * rad;
      } else if (cluster === ParticleType.ApexStar) {
        const sigma = rng.next() < 0.7 ? 0.3 : 0.7;
        out[i3] = rng.gauss() * sigma;
        out[i3 + 1] = rng.gauss() * sigma * 0.55;
        out[i3 + 2] = rng.gauss() * sigma;
      } else if (cluster === ParticleType.BaseRing) {
        const r = rng.range(14.5, 19);
        const a = rng.next() * TAU;
        out[i3] = r * Math.cos(a);
        out[i3 + 1] = rng.gauss() * 0.12;
        out[i3 + 2] = r * Math.sin(a);
      } else if (cluster === ParticleType.Shell) {
        const r = Math.min(17.5, 0.6 + -Math.log(1 - rng.next() * 0.985) * 4.6);
        const a = rng.next() * TAU;
        out[i3] = r * Math.cos(a);
        out[i3 + 1] = rng.gauss() * 0.14;
        out[i3 + 2] = r * Math.sin(a);
      } else {
        const arm = Math.floor(rng.next() * G.arms);
        const lane = cluster === ParticleType.RibbonGold ? 0.32 : -0.32;
        const r = G.armStart + (G.maxRadius - G.armStart) * Math.pow(rng.next(), 0.85);
        const theta = galaxyArmAngle(r, arm) + (lane + rng.gauss() * (0.38 + 0.035 * r)) / r;
        out[i3] = r * Math.cos(theta);
        out[i3 + 1] = rng.gauss() * 0.12 * (1 + 0.03 * r);
        out[i3 + 2] = r * Math.sin(theta);
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    this.points.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }

  // ---------------------------------------------------------------------------

  private applyPhotoPixels(pixels: PhotoPixels, depthData?: DepthMapData): void {
    buildPhotoLayout(
      pixels,
      this.count,
      new SeededRandom(this.seed ^ 0x9e3779b9),
      this.writer.photoPos,
      this.writer.photoColor,
      depthData,
    );
    this.photoPosAttribute.needsUpdate = true;
    this.photoColorAttribute.needsUpdate = true;
  }

  // ---- Galaxy samplers (write into this.gp) --------------------------------

  private galaxyBulge(): void {
    const g = this.rng.unitVector(this.gp);
    const rad = 0.2 + 1.9 * Math.pow(this.rng.next(), 1.6);
    g[0] *= rad;
    g[1] *= rad * 0.55;
    g[2] *= rad;
  }

  private galaxyArm(arm: number, laneOffset: number, spread: number): void {
    const rng = this.rng;
    const G = GALAXY_LAYOUT;
    const r = G.armStart + (G.maxRadius - G.armStart) * Math.pow(rng.next(), 0.85);
    const theta = galaxyArmAngle(r, arm) + (laneOffset + rng.gauss() * (0.38 + 0.035 * r) * spread) / r;
    this.gp[0] = r * Math.cos(theta);
    this.gp[1] = rng.gauss() * 0.12 * (1 + 0.03 * r) * spread;
    this.gp[2] = r * Math.sin(theta);
  }

  private galaxyDisk(): void {
    const rng = this.rng;
    const r = Math.min(17.5, 0.6 + -Math.log(1 - rng.next() * 0.985) * 4.6);
    const a = rng.next() * TAU;
    this.gp[0] = r * Math.cos(a);
    this.gp[1] = rng.gauss() * 0.14;
    this.gp[2] = r * Math.sin(a);
  }

  private galaxyOuter(): void {
    const rng = this.rng;
    if (rng.next() < 0.65) {
      const r = rng.range(14.5, 19);
      const a = rng.next() * TAU;
      this.gp[0] = r * Math.cos(a);
      this.gp[1] = rng.gauss() * 0.1;
      this.gp[2] = r * Math.sin(a);
    } else {
      const g = rng.unitVector(this.gp);
      const rad = rng.range(6, 19);
      g[0] *= rad;
      g[1] *= rad * 0.5;
      g[2] *= rad;
    }
  }

  private galaxyNucleus(sigma: number): void {
    const rng = this.rng;
    this.gp[0] = rng.gauss() * sigma;
    this.gp[1] = rng.gauss() * sigma * 0.55;
    this.gp[2] = rng.gauss() * sigma;
  }

  // ---- Heart samplers (write into this.hp) -----------------------------------

  /** Point at `factor` × surface distance along a random direction from the heart centre. */
  private heartPoint(factor: number): void {
    const d = this.rng.unitVector(this.tmpDir);
    const t = heartSurfaceDistance(d[0], d[1], d[2]) * factor * HEART_LAYOUT.scale;
    this.hp[0] = d[0] * t;
    this.hp[1] = d[2] * t + HEART_LAYOUT.centerY; // heart z-up → world y
    this.hp[2] = d[1] * t;
  }

  /** Un-tilted orbital ring around the heart (tilt + orbit applied on the GPU). */
  private heartRing(radius: number, thickness: number): void {
    const a = this.rng.next() * TAU;
    this.hp[0] = radius * Math.cos(a);
    this.hp[1] = HEART_LAYOUT.centerY + this.rng.gauss() * thickness;
    this.hp[2] = radius * Math.sin(a);
  }

  private heartGlow(sigma: number): void {
    const rng = this.rng;
    this.hp[0] = rng.gauss() * sigma;
    this.hp[1] = HEART_LAYOUT.centerY + rng.gauss() * sigma;
    this.hp[2] = rng.gauss() * sigma * 0.7;
  }

  // ---- Builders -----------------------------------------------------------------

  /** Tree: golden-ivory core · Galaxy: central bulge · Heart: glowing interior volume. */
  private buildCore(w: AttributeWriter, n: number): void {
    const rng = this.rng;
    const color = this.tmpColor;
    for (let i = 0; i < n; i++) {
      const t = 1 - Math.cbrt(1 - rng.next() * 0.985);
      const rMax = smoothRadius(t) * 0.62;
      const rr = rMax * Math.pow(rng.next(), 0.75);
      const a = rng.next() * TAU;
      const axial = 1 - rr / Math.max(rMax, 1e-3);
      this.tp[0] = rr * Math.cos(a);
      this.tp[1] = heightAt(t) + rng.gauss() * 0.05;
      this.tp[2] = rr * Math.sin(a);

      this.galaxyBulge();
      this.heartPoint(Math.pow(rng.next(), 0.45) * 0.94);

      color.lerpColors(C.coreGold, C.ivory, Math.pow(axial, 0.8));
      const intensity = (0.26 + 0.16 * axial) * rng.range(0.75, 1.25);
      w.push(this.tp, this.gp, this.hp, color, intensity, rng.range(0.55, 1.05), ParticleType.Core);
    }
  }

  /** Tree: log double-helix ribbons · Galaxy: 5 spiral arms (dual-colour lanes) · Heart: surface. */
  private buildRibbons(w: AttributeWriter, n: number): void {
    const rng = this.rng;
    const color = this.tmpColor;
    for (let i = 0; i < n; i++) {
      const roll = rng.next();
      const layer =
        roll < HELIX_LAYERS[0].share
          ? HELIX_LAYERS[0]
          : roll < HELIX_LAYERS[0].share + HELIX_LAYERS[1].share
            ? HELIX_LAYERS[1]
            : HELIX_LAYERS[2];
      const isGold = rng.next() < 0.5;
      const t = this.arc.sample(rng.next());
      const theta = layer.direction * spiralAngle(t) + (isGold ? Math.PI : 0) + layer.phase;
      const r = smoothRadius(t) * layer.radiusScale;

      const spray = rng.next() < 0.14 ? 2.8 : 1;
      const fade = 1 - 0.55 * t;
      const nr = rng.gauss();
      const ny = rng.gauss();
      const dr = nr * 0.075 * spray * fade * layer.width;
      const dy = ny * 0.24 * spray * fade * layer.width;
      const dth = (rng.gauss() * 0.02 * spray) / (r + 0.3);
      const rr = Math.max(0, r + dr);
      const th = theta + dth;
      this.tp[0] = rr * Math.cos(th);
      this.tp[1] = heightAt(t) + dy;
      this.tp[2] = rr * Math.sin(th);

      // Gold rides the trailing edge of each arm, emerald the leading edge.
      this.galaxyArm(Math.floor(rng.next() * GALAXY_LAYOUT.arms), isGold ? 0.32 : -0.32, spray > 1 ? 2.2 : 1);
      this.heartPoint(0.975 + rng.gauss() * 0.018 * spray);

      const centrality = Math.exp(-0.5 * (nr * nr + ny * ny)) * (spray > 1 ? 0.3 : 1);
      if (isGold) {
        color.lerpColors(C.gold, C.honey, rng.next());
        color.lerp(C.champagne, centrality * 0.6);
      } else {
        color.lerpColors(C.emerald, C.teal, rng.next());
        color.lerp(C.mint, centrality * 0.45);
      }
      const intensity = (spray > 1 ? 0.32 : 0.5 + 0.6 * centrality) * layer.brightness;
      const size = spray > 1 ? rng.range(0.5, 0.85) : rng.range(0.75, 1.35);
      w.push(
        this.tp,
        this.gp,
        this.hp,
        color,
        intensity,
        size,
        isGold ? ParticleType.RibbonGold : ParticleType.RibbonEmerald,
      );
    }
  }

  /** Tree: ornament clusters · Galaxy: pink star-forming regions on the arms · Heart: surface jewels. */
  private buildOrnaments(w: AttributeWriter, n: number): void {
    if (n <= 0) return;
    const rng = this.rng;
    const color = this.tmpColor;
    const dir = this.tmpDir;
    const clusterCount = Math.max(16, Math.round(n / 190));
    const perCluster = Math.floor(n / clusterCount);

    for (let k = 0; k < clusterCount; k++) {
      const u = 0.03 + ((k + 0.2 + 0.6 * rng.next()) / clusterCount) * 0.87;
      const t = this.arc.sample(u);
      const theta = spiralAngle(t) + (k % 2) * Math.PI + rng.gauss() * 0.05;
      const r = smoothRadius(t) * HELIX_LAYERS[0].radiusScale + 0.08;
      const tcx = r * Math.cos(theta);
      const tcy = heightAt(t) + rng.gauss() * 0.05;
      const tcz = r * Math.sin(theta);

      const gr = 2.6 + 12.5 * ((k + rng.next()) / clusterCount);
      const gTheta = galaxyArmAngle(gr, k % GALAXY_LAYOUT.arms) + rng.gauss() * 0.04;
      const gcx = gr * Math.cos(gTheta);
      const gcy = rng.gauss() * 0.06;
      const gcz = gr * Math.sin(gTheta);

      this.heartPoint(1.01);
      const hcx = this.hp[0];
      const hcy = this.hp[1];
      const hcz = this.hp[2];

      const radius = rng.range(0.17, 0.27) * (1 - 0.45 * t);
      const baseColor = rng.pick(ORNAMENT_PALETTE);
      const count = k === clusterCount - 1 ? n - perCluster * (clusterCount - 1) : perCluster;

      for (let i = 0; i < count; i++) {
        rng.unitVector(dir);
        const onShell = rng.next() < 0.3;
        const rad = onShell ? radius * rng.range(0.92, 1.0) : radius * Math.pow(rng.next(), 0.6);
        const heat = Math.pow(1 - rad / radius, 1.5);
        this.tp[0] = tcx + dir[0] * rad;
        this.tp[1] = tcy + dir[1] * rad;
        this.tp[2] = tcz + dir[2] * rad;
        this.gp[0] = gcx + dir[0] * rad * 1.7;
        this.gp[1] = gcy + dir[1] * rad * 0.8;
        this.gp[2] = gcz + dir[2] * rad * 1.7;
        this.hp[0] = hcx + dir[0] * rad * 1.2;
        this.hp[1] = hcy + dir[1] * rad * 1.2;
        this.hp[2] = hcz + dir[2] * rad * 1.2;

        color.copy(baseColor).lerp(C.ornamentHot, onShell ? 0.08 : heat * 0.55);
        const intensity = onShell ? 0.7 : 0.85 + 0.9 * heat;
        w.push(this.tp, this.gp, this.hp, color, intensity, rng.range(0.9, 1.5), ParticleType.Ornament);
      }
    }
  }

  /** Tree: tiered silhouette dust · Galaxy: exponential disk · Heart: outer haze. */
  private buildShell(w: AttributeWriter, n: number): void {
    const rng = this.rng;
    for (let i = 0; i < n; i++) {
      const t = 1 - Math.sqrt(1 - rng.next() * 0.99);
      const r = tieredRadius(t) * (0.97 + rng.gauss() * 0.035);
      const a = rng.next() * TAU;
      this.tp[0] = r * Math.cos(a);
      this.tp[1] = heightAt(t) + rng.gauss() * 0.03;
      this.tp[2] = r * Math.sin(a);

      this.galaxyDisk();
      this.heartPoint(1.03 + Math.abs(rng.gauss()) * 0.07);

      const roll = rng.next();
      const color = roll < 0.58 ? C.paleGold : roll < 0.85 ? C.softTeal : C.white;
      const glitter = rng.next() < 0.04;
      w.push(
        this.tp,
        this.gp,
        this.hp,
        color,
        glitter ? 1.1 : rng.range(0.32, 0.58),
        glitter ? 1.05 : rng.range(0.45, 0.9),
        ParticleType.Shell,
      );
    }
  }

  /** Tree: Saturn-like base ring · Galaxy: outer ring + halo · Heart: tilted orbital ring. */
  private buildBaseRing(w: AttributeWriter, n: number): void {
    const rng = this.rng;
    const color = this.tmpColor;
    const L = TREE_LAYOUT;
    const nRing = Math.floor(n * 0.78);
    const nDust = n - nRing;

    let placed = 0;
    let guard = 0;
    while (placed < nRing && guard < nRing * 40) {
      guard++;
      const r = Math.sqrt(rng.range(L.ringInner * L.ringInner, L.ringOuter * L.ringOuter));
      const x = (r - L.ringInner) / (L.ringOuter - L.ringInner);
      let density = 0.55 + 0.45 * Math.sin(x * Math.PI);
      density *= 0.75 + 0.25 * Math.cos(x * 38);
      density *= 1 - 0.92 * Math.exp(-(((r - 8.05) / 0.16) ** 2));
      density *= 1 - 0.7 * Math.exp(-(((r - 9.7) / 0.1) ** 2));
      if (rng.next() > density) continue;

      const a = rng.next() * TAU;
      this.tp[0] = r * Math.cos(a);
      this.tp[1] = L.ringY + rng.gauss() * (0.035 + 0.012 * (r - L.ringInner));
      this.tp[2] = r * Math.sin(a);
      this.galaxyOuter();
      this.heartRing(HEART_LAYOUT.ringRadius + rng.gauss() * 0.3, 0.06);

      if (rng.next() < 0.15) color.copy(C.ringGold);
      else color.lerpColors(C.icy, C.lavender, rng.next());
      const glitter = rng.next() < 0.03;
      w.push(
        this.tp,
        this.gp,
        this.hp,
        color,
        glitter ? 0.9 : rng.range(0.28, 0.55),
        rng.range(0.5, 0.9),
        ParticleType.BaseRing,
      );
      placed++;
    }

    for (let i = 0; i < nDust; i++) {
      const r = 4.2 + 8.5 * Math.sqrt(rng.next());
      const a = rng.next() * TAU;
      this.tp[0] = r * Math.cos(a);
      this.tp[1] = L.ringY + rng.gauss() * 0.38;
      this.tp[2] = r * Math.sin(a);
      this.galaxyOuter();
      this.heartRing(rng.range(5.8, 10.5), 0.3);

      color.lerpColors(C.icy, C.lavender, rng.next() * 0.7);
      w.push(this.tp, this.gp, this.hp, color, rng.range(0.14, 0.26), rng.range(0.8, 1.4), ParticleType.BaseRing);
    }
  }

  /** Tree: 3D apex star · Galaxy: blazing nucleus · Heart: beating inner light. */
  private buildApexStar(w: AttributeWriter, n: number): void {
    const rng = this.rng;
    const color = this.tmpColor;
    const L = TREE_LAYOUT;
    const cx = STAR_CENTER.x;
    const cy = STAR_CENTER.y;
    const cz = STAR_CENTER.z;

    const nBody = Math.floor(n * 0.5);
    const nEdge = Math.floor(n * 0.14);
    const nRidge = Math.floor(n * 0.1);
    const nRays = Math.floor(n * 0.08);
    const nHalo = n - nBody - nEdge - nRidge - nRays;

    const pushStar = (x: number, y: number, z: number, c: THREE.Color, intensity: number, size: number): void => {
      this.tp[0] = cx + x;
      this.tp[1] = cy + y;
      this.tp[2] = cz + z;
      this.galaxyNucleus(rng.next() < 0.7 ? 0.3 : 0.7);
      this.heartGlow(rng.next() < 0.7 ? 0.55 : 1.1);
      w.push(this.tp, this.gp, this.hp, c, intensity, size, ParticleType.ApexStar);
    };

    let placed = 0;
    while (placed < nBody) {
      const x = rng.range(-L.starOuterRadius, L.starOuterRadius);
      const y = rng.range(-L.starOuterRadius, L.starOuterRadius);
      const rho = Math.hypot(x, y);
      const boundary = starBoundary(Math.atan2(y, x));
      if (rho > boundary) continue;
      const inner = 1 - rho / boundary;
      const thickness = L.starDepth * inner;
      const onFace = rng.next() < 0.6;
      const z = onFace ? (rng.next() < 0.5 ? -thickness : thickness) : rng.range(-thickness, thickness);
      color.lerpColors(C.starBody, C.starLight, inner);
      pushStar(x, y, z, color, 1.3 + 0.9 * inner, rng.range(0.7, 1.15));
      placed++;
    }

    for (let i = 0; i < nEdge; i++) {
      const phi = rng.next() * TAU;
      const rho = starBoundary(phi) * rng.range(0.985, 1.0);
      pushStar(Math.cos(phi) * rho, Math.sin(phi) * rho, rng.gauss() * 0.02, C.starEdge, 1.5, rng.range(0.75, 1.1));
    }

    for (let i = 0; i < nRidge; i++) {
      const tip = STAR_VERTICES[Math.floor(rng.next() * 5) * 2];
      const s = rng.next();
      const z = L.starDepth * (1 - s) * (rng.next() < 0.5 ? -1 : 1);
      pushStar(tip[0] * s, tip[1] * s, z, C.starRidge, 1.9, rng.range(0.7, 1.05));
    }

    for (let i = 0; i < nRays; i++) {
      const a = Math.floor(rng.next() * 4) * (Math.PI / 2);
      const s = L.starOuterRadius * (0.5 + 2.2 * rng.next() * rng.next());
      const falloff = 1 - s / (L.starOuterRadius * 2.7);
      const px = Math.cos(a) * s - Math.sin(a) * rng.gauss() * 0.015;
      const py = Math.sin(a) * s + Math.cos(a) * rng.gauss() * 0.015;
      pushStar(px, py, 0, C.starLight, 1.2 * falloff, rng.range(0.6, 0.95));
    }

    for (let i = 0; i < nHalo; i++) {
      const hot = rng.next() < 0.25;
      const sigma = hot ? 0.18 : 0.55;
      pushStar(
        rng.gauss() * sigma,
        rng.gauss() * sigma,
        rng.gauss() * sigma,
        hot ? C.starWhite : C.starHalo,
        hot ? 2.4 : 0.38,
        rng.range(0.65, 1.0),
      );
    }
  }
}
