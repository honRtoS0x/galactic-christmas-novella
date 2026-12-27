import * as THREE from 'three';
import ambientStarVertexShader from './shaders/ambientStarVertex.glsl?raw';
import ambientStarFragmentShader from './shaders/ambientStarFragment.glsl?raw';
import { SeededRandom } from './utils/SeededRandom';

/** Nebula tints requested by art direction: midnight indigo, cosmic burgundy, warm gold. */
const NEBULA_TINTS = [
  { hex: '#060916', weight: 0.45 },
  { hex: '#2a0d18', weight: 0.3 },
  { hex: '#3d2b10', weight: 0.25 },
] as const;

const STAR_TEMPERATURES = [
  { color: new THREE.Color('#dce6ff'), threshold: 0.55 },
  { color: new THREE.Color('#a8c4ff'), threshold: 0.75 },
  { color: new THREE.Color('#ffe2b8'), threshold: 0.92 },
  { color: new THREE.Color('#ffc9a8'), threshold: 1.0 },
] as const;

export interface CosmicBackgroundOptions {
  starCount: number;
  nebulaCount: number;
  pixelRatio: number;
  /** Multiplier applied to the (very dark) nebula tints so they read against the void. */
  nebulaIntensity?: number;
  seed?: number;
}

type AmbientStarUniforms = {
  uTime: THREE.IUniform<number>;
  uPixelRatio: THREE.IUniform<number>;
  uSize: THREE.IUniform<number>;
};

/**
 * Infinitely vast backdrop: 15k twinkling deep-space stars (1 draw call) with a
 * tilted galactic band, plus a handful of soft volumetric nebula sprites.
 */
export class CosmicBackground {
  readonly group = new THREE.Group();

  private readonly rng: SeededRandom;
  private readonly starGeometry: THREE.BufferGeometry;
  private readonly starMaterial: THREE.ShaderMaterial;
  private readonly starUniforms: AmbientStarUniforms;
  private readonly nebulaMaskTexture: THREE.CanvasTexture;
  private readonly nebulaMaterials: THREE.SpriteMaterial[] = [];

  constructor(options: CosmicBackgroundOptions) {
    this.rng = new SeededRandom(options.seed ?? 1224);
    this.group.name = 'CosmicBackground';

    this.starGeometry = this.createStarGeometry(options.starCount);
    this.starUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: options.pixelRatio },
      uSize: { value: 2.1 },
    };
    this.starMaterial = new THREE.ShaderMaterial({
      name: 'AmbientStarMaterial',
      vertexShader: ambientStarVertexShader,
      fragmentShader: ambientStarFragmentShader,
      uniforms: this.starUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const stars = new THREE.Points(this.starGeometry, this.starMaterial);
    stars.name = 'AmbientStars';
    stars.frustumCulled = false;
    stars.renderOrder = 0;
    this.group.add(stars);

    this.nebulaMaskTexture = this.createNebulaMaskTexture();
    this.createNebulae(options.nebulaCount, options.nebulaIntensity ?? 2.6);
  }

  update(elapsedSeconds: number): void {
    this.starUniforms.uTime.value = elapsedSeconds;
    this.group.rotation.y = elapsedSeconds * 0.0035;
  }

  setPixelRatio(pixelRatio: number): void {
    this.starUniforms.uPixelRatio.value = pixelRatio;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.starGeometry.dispose();
    this.starMaterial.dispose();
    for (const material of this.nebulaMaterials) material.dispose();
    this.nebulaMaterials.length = 0;
    this.nebulaMaskTexture.dispose();
    this.group.clear();
  }

  // ---------------------------------------------------------------------------

  private createStarGeometry(count: number): THREE.BufferGeometry {
    const rng = this.rng;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const randoms = new Float32Array(count);

    const bandRotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.08, 0.2, 0.35));
    const dir = new THREE.Vector3();
    const unit: [number, number, number] = [0, 0, 0];

    for (let i = 0; i < count; i++) {
      const inBand = rng.next() < 0.42;
      if (inBand) {
        const a = rng.next() * Math.PI * 2;
        const lat = rng.gauss() * 0.11;
        dir.set(Math.cos(lat) * Math.cos(a), Math.sin(lat), Math.cos(lat) * Math.sin(a)).applyQuaternion(bandRotation);
      } else {
        rng.unitVector(unit);
        dir.set(unit[0], unit[1], unit[2]);
      }
      const distance = rng.range(220, 480);
      positions[i * 3] = dir.x * distance;
      positions[i * 3 + 1] = dir.y * distance;
      positions[i * 3 + 2] = dir.z * distance;

      const roll = rng.next();
      const temperature = STAR_TEMPERATURES.find((s) => roll <= s.threshold) ?? STAR_TEMPERATURES[0];
      const bright = rng.next() < 0.02;
      const intensity = bright ? 1.6 : (0.3 + 0.65 * Math.pow(rng.next(), 3)) * (inBand ? 1.1 : 1);
      colors[i * 3] = temperature.color.r * intensity;
      colors[i * 3 + 1] = temperature.color.g * intensity;
      colors[i * 3 + 2] = temperature.color.b * intensity;

      sizes[i] = bright ? 2.2 : 0.55 + 1.05 * Math.pow(rng.next(), 2);
      randoms[i] = rng.next();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aRandom', new THREE.BufferAttribute(randoms, 1));
    return geometry;
  }

  /**
   * Procedural grayscale cloud mask (layered radial gradients). Tinting happens
   * in float precision on the GPU via SpriteMaterial.color to avoid 8-bit banding
   * of the very dark nebula colours.
   */
  private createNebulaMaskTexture(): THREE.CanvasTexture {
    const rng = this.rng;
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('CosmicBackground: 2D canvas context unavailable');

    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 11; i++) {
      const ox = size / 2 + (rng.next() - 0.5) * size * 0.38;
      const oy = size / 2 + (rng.next() - 0.5) * size * 0.38;
      const radius = size * rng.range(0.16, 0.42);
      const alpha = rng.range(0.12, 0.3);
      const gradient = ctx.createRadialGradient(ox, oy, 0, ox, oy, radius);
      gradient.addColorStop(0, `rgba(255,255,255,${alpha})`);
      gradient.addColorStop(0.45, `rgba(255,255,255,${alpha * 0.45})`);
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, size, size);
    }

    // Circular falloff mask guarantees invisible sprite edges.
    ctx.globalCompositeOperation = 'destination-in';
    const mask = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    mask.addColorStop(0, 'rgba(0,0,0,1)');
    mask.addColorStop(0.55, 'rgba(0,0,0,0.65)');
    mask.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, size, size);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }

  private createNebulae(count: number, intensity: number): void {
    const rng = this.rng;
    const unit: [number, number, number] = [0, 0, 0];

    for (let i = 0; i < count; i++) {
      let roll = rng.next();
      let tint: string = NEBULA_TINTS[0].hex;
      for (const candidate of NEBULA_TINTS) {
        if (roll <= candidate.weight) {
          tint = candidate.hex;
          break;
        }
        roll -= candidate.weight;
      }

      const material = new THREE.SpriteMaterial({
        map: this.nebulaMaskTexture,
        color: new THREE.Color(tint).multiplyScalar(intensity),
        transparent: true,
        opacity: rng.range(0.35, 0.7),
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        rotation: rng.next() * Math.PI * 2,
        fog: false,
      });
      this.nebulaMaterials.push(material);

      const sprite = new THREE.Sprite(material);
      rng.unitVector(unit);
      // Bias 60% of the nebulae behind the tree relative to the opening camera.
      const z = i % 5 < 3 ? -Math.abs(unit[2]) - 0.25 : unit[2];
      const direction = new THREE.Vector3(unit[0], unit[1] * 0.7, z).normalize();
      const distance = rng.range(220, 320);
      sprite.position.copy(direction.multiplyScalar(distance));
      const scale = rng.range(220, 400);
      sprite.scale.set(scale, scale * rng.range(0.6, 1.0), 1);
      sprite.renderOrder = -1;
      sprite.name = `Nebula_${i}`;
      this.group.add(sprite);
    }
  }
}
