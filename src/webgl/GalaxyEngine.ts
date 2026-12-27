import * as THREE from 'three';
import gsap from 'gsap';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { COUPLE_PHOTO_URL, GIFT_CONFIG, type ParticleQualityPreset, type QualityPresetKey } from '../config/giftConfig';
import {
  MorphState,
  ParticleSystem,
  type MorphStateId,
  type SculptVariant,
  type SeasonalPresetId,
} from './ParticleSystem';
import { CosmicBackground } from './CosmicBackground';
import { CosmicStageEffects } from './CosmicStageEffects';
import { ShootingStarSystem } from './ShootingStarSystem';
import { WishCometSystem } from './WishCometSystem';
import { ConstellationSystem, type HoveredStarInfo } from './ConstellationSystem';
import { CameraDirector, type CameraPresetName, type CameraTransitionOptions } from './CameraDirector';
import type { PhotoPixels, PhotoSource } from './PhotoHologram';
import type { DepthMapData } from '../ai/DepthPipeline';
import type { MemoryStar, ProceduralMemoryTheme } from '../config/memories';
import cinematicFinishVertexShader from './shaders/cinematicFinishVertex.glsl?raw';
import cinematicFinishFragmentShader from './shaders/cinematicFinishFragment.glsl?raw';

export type ShaderStatus = 'compiling' | 'ok' | 'error';

export interface EngineStats {
  quality: QualityPresetKey;
  qualityLabel: string;
  fps: number;
  particleCount: number;
  attributeCount: number;
  ambientStarCount: number;
  shaderPrograms: number;
  shaderStatus: ShaderStatus;
  shaderErrors: string[];
  shaderWarnings: string[];
  morphState: MorphStateId;
  morphTarget: MorphStateId;
  isMorphing: boolean;
  photoSource: PhotoSource;
}

export interface DebugMorph {
  from: MorphStateId;
  to: MorphStateId;
  progress: number;
}

export interface GalaxyEngineOptions {
  quality?: QualityPresetKey;
  initialState?: MorphStateId;
  initialCameraPreset?: CameraPresetName;
  memories?: readonly MemoryStar[];
  /** Freezes a morph at a given progress (visual QA only). */
  debugMorph?: DebugMorph;
  onStats?: (stats: EngineStats) => void;
  onLocalCursor?: (x: number, y: number, z: number, active: boolean) => void;
  onAutoDowngrade?: (nextQuality: QualityPresetKey) => void;
  onStarHover?: (hovered: HoveredStarInfo | null) => void;
  onStarClick?: (clicked: HoveredStarInfo) => void;
  sampleAudioEnergy?: () => number;
}

const CLEAR_COLOR = 0x03040a;
const STATS_INTERVAL_MS = 500;

export const MORPH_DURATION = 2.4;
const MORPH_EASE = 'power3.inOut';

/** Bloom multiplier per state: Galaxy · Tree · Photo (crisp faces) · Heart · Supernova. */
const BLOOM_BY_STATE = [1.0, 1.0, 0.48, 1.04, 1.28] as const;

const STATE_CAMERA_PRESET: Record<MorphStateId, CameraPresetName> = {
  [MorphState.Galaxy]: 'introGalaxy',
  [MorphState.Tree]: 'finaleWide',
  [MorphState.Photo]: 'photoHologram',
  [MorphState.Heart]: 'heartCloseup',
  [MorphState.Supernova]: 'finaleWide',
};

const BASE_ABERRATION = 0.0008;
const SPIKE_ABERRATION = 0.006;

const QUALITY_ORDER: readonly QualityPresetKey[] = ['eco', 'balanced', 'high', 'ultra'];
const WATCHDOG_WINDOW_S = 4.0;
const WATCHDOG_MIN_FPS = 32;

const HOVER_STRENGTH = 0.85;
const GRAVITY_STRENGTH = -1.0;
const HAND_SCATTER_STRENGTH = 1.35;
const HAND_VORTEX_STRENGTH = -1.15;

export type HandWandInputMode = 'idle' | 'scatter' | 'vortex';

/**
 * Pure Three.js render engine with HalfFloat HDR EffectComposer, single-pass
 * CinematicFinishPass, Cosmic Ice Mirror, Apex God-Ray Halo, pooled Shooting Stars,
 * and GSAP CameraDirector choreography.
 */
export class GalaxyEngine {
  readonly cameraDirector: CameraDirector;

  private readonly container: HTMLElement;
  private preset: ParticleQualityPreset;
  private readonly onStats?: (stats: EngineStats) => void;
  private readonly onLocalCursor?: (x: number, y: number, z: number, active: boolean) => void;
  private readonly onAutoDowngrade?: (nextQuality: QualityPresetKey) => void;
  private readonly onStarHover?: (hovered: HoveredStarInfo | null) => void;
  private readonly onStarClick?: (clicked: HoveredStarInfo) => void;
  private readonly sampleAudioEnergy?: () => number;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly renderTarget: THREE.WebGLRenderTarget;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly finishPass: ShaderPass;
  private particles: ParticleSystem;
  private readonly background: CosmicBackground;
  private readonly stageEffects: CosmicStageEffects;
  private readonly shootingStars: ShootingStarSystem;
  private readonly wishComet: WishCometSystem;
  private readonly constellation: ConstellationSystem;
  private readonly handWandTexture: THREE.CanvasTexture;
  private readonly handWandMaterial: THREE.SpriteMaterial;
  private readonly handWandSprite: THREE.Sprite;
  private readonly partnerStarMaterial: THREE.SpriteMaterial;
  private readonly partnerStarSprite: THREE.Sprite;
  private readonly resizeObserver: ResizeObserver;

  // --- Partner co-presence Twin Golden Star ---
  private readonly partnerTarget = new THREE.Vector3();
  private readonly partnerCurrent = new THREE.Vector3();
  private partnerActive = false;
  private partnerOpacity = 0;

  // --- Watchdog & lifecycle hardening ---
  private bloomResolutionScale: number;
  private watchdogElapsed = 0;
  private watchdogFrames = 0;
  private watchdogDone = false;
  private contextLost = false;
  private spacebarGravityEnabled = true;

  // --- Zero-allocation mouse & hand force-field scratch objects ---
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly mousePlane = new THREE.Plane();
  private readonly mouseHit = new THREE.Vector3();
  private readonly viewDir = new THREE.Vector3();
  private readonly handNdcTarget = new THREE.Vector2();
  private readonly handNdcCurrent = new THREE.Vector2();
  private readonly handWorldCurrent = new THREE.Vector3();
  private readonly handPlaneCenter = new THREE.Vector3();
  private readonly handScatterColor = new THREE.Color('#ffe8a8');
  private readonly handVortexColor = new THREE.Color('#f2a5c4');
  private handWandActive = false;
  private handWandInitialized = false;
  private handWandMode: HandWandInputMode = 'idle';
  private handDepthTarget = 0;
  private handDepthCurrent = 0;
  private handWandOpacity = 0;
  private pointerInside = false;
  private hasPointerPos = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastHoveredStarKey = '';
  private gravityPointer = false;
  private gravityKey = false;
  private mouseStrength = 0;
  private viewportWidth = 1;
  private viewportHeight = 1;

  // --- Morph & FX tweens ---
  private currentState: MorphStateId;
  private targetState: MorphStateId;
  private queuedState: MorphStateId | null = null;
  private morphTween: gsap.core.Tween | null = null;
  private aberrationTween: gsap.core.Timeline | null = null;
  private shockwaveTween: gsap.core.Timeline | null = null;
  private readonly debugFrozen: boolean;
  private photoSource: PhotoSource = 'loading';
  private customPhotoPixels: PhotoPixels | null = null;
  private customDepthMap: DepthMapData | null = null;

  private pixelRatio: number;
  private rafId = 0;
  private disposed = false;
  private elapsed = 0;
  private flowTime = 0;
  private lastFrameTime = 0;
  private firstFrameRendered = false;
  private shaderStatus: ShaderStatus = 'compiling';
  private readonly shaderErrors: string[] = [];
  private readonly shaderWarnings: string[] = [];
  private framesSinceStats = 0;
  private lastStatsTime = 0;
  private lastFps = 0;

  constructor(container: HTMLElement, options: GalaxyEngineOptions = {}) {
    this.container = container;
    this.preset = GIFT_CONFIG.qualityPresets[options.quality ?? GIFT_CONFIG.defaultQuality];
    this.bloomResolutionScale = this.preset.bloomScale;
    this.onStats = options.onStats;
    this.onLocalCursor = options.onLocalCursor;
    this.onAutoDowngrade = options.onAutoDowngrade;
    this.onStarHover = options.onStarHover;
    this.onStarClick = options.onStarClick;
    this.sampleAudioEnergy = options.sampleAudioEnergy;

    const { width, height } = this.measure();
    this.viewportWidth = width;
    this.viewportHeight = height;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.preset.maxPixelRatio);

    // --- Renderer -----------------------------------------------------------
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.renderer.setClearColor(CLEAR_COLOR, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.debug.checkShaderErrors = true;
    this.renderer.debug.onShaderError = this.handleShaderError;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.outline = 'none';
    canvas.setAttribute('aria-label', 'Galactic Christmas — kéo để xoay, cuộn để thu phóng');
    this.container.appendChild(canvas);

    // --- Camera, controls & choreography ------------------------------------
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 2000);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.045;
    this.controls.rotateSpeed = 0.55;
    this.controls.zoomSpeed = 0.7;
    this.controls.enablePan = false;
    this.controls.minDistance = 6;
    this.controls.maxDistance = 60;
    this.controls.minPolarAngle = Math.PI * 0.08;
    this.controls.maxPolarAngle = Math.PI * 0.64;

    this.currentState = options.initialState ?? MorphState.Tree;
    this.targetState = this.currentState;
    const initialPreset = options.initialCameraPreset ?? STATE_CAMERA_PRESET[this.currentState];
    this.cameraDirector = new CameraDirector(this.camera, this.controls, initialPreset);

    // --- Scene content ------------------------------------------------------
    this.background = new CosmicBackground({
      starCount: this.preset.ambientStarCount,
      nebulaCount: this.preset.nebulaCount,
      pixelRatio: this.pixelRatio,
    });
    this.scene.add(this.background.group);

    this.shootingStars = new ShootingStarSystem();
    this.scene.add(this.shootingStars.group);

    this.stageEffects = new CosmicStageEffects();
    this.scene.add(this.stageEffects.group);

    this.wishComet = new WishCometSystem(this.pixelRatio);
    this.scene.add(this.wishComet.group);

    this.constellation = new ConstellationSystem(options.memories ?? []);
    this.scene.add(this.constellation.group);

    this.handWandTexture = this.createHandWandTexture();
    this.handWandMaterial = new THREE.SpriteMaterial({
      map: this.handWandTexture,
      color: this.handScatterColor.clone(),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.handWandSprite = new THREE.Sprite(this.handWandMaterial);
    this.handWandSprite.name = 'HandGravityWand';
    this.handWandSprite.visible = false;
    this.handWandSprite.scale.set(1.8, 1.8, 1);
    this.handWandSprite.renderOrder = 5;
    this.scene.add(this.handWandSprite);

    this.partnerStarMaterial = new THREE.SpriteMaterial({
      map: this.handWandTexture,
      color: new THREE.Color('#ffd67a'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.partnerStarSprite = new THREE.Sprite(this.partnerStarMaterial);
    this.partnerStarSprite.name = 'PartnerTwinGoldenStar';
    this.partnerStarSprite.visible = false;
    this.partnerStarSprite.scale.set(2.1, 2.1, 1);
    this.partnerStarSprite.renderOrder = 5;
    this.scene.add(this.partnerStarSprite);

    this.particles = new ParticleSystem({
      particleCount: this.preset.particleCount,
      apexStarCount: this.preset.apexStarCount,
      pixelRatio: this.pixelRatio,
    });
    this.scene.add(this.particles.points);

    // --- Morph state --------------------------------------------------------
    const u = this.particles.uniforms;
    this.debugFrozen = Boolean(options.debugMorph);
    if (options.debugMorph) {
      u.uStateFrom.value = options.debugMorph.from;
      u.uStateTo.value = options.debugMorph.to;
      u.uMorph.value = THREE.MathUtils.clamp(options.debugMorph.progress, 0, 1);
      this.currentState = options.debugMorph.from;
      this.targetState = options.debugMorph.to;
    } else {
      u.uStateFrom.value = this.currentState;
      u.uStateTo.value = this.currentState;
      u.uMorph.value = 0;
    }

    // --- High-Efficiency HDR Post-Processing --------------------------------
    this.renderTarget = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(width * this.pixelRatio)),
      Math.max(1, Math.floor(height * this.pixelRatio)),
      {
        type: THREE.HalfFloatType,
        samples: 0,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: false,
      },
    );

    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(width, height);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, Math.floor(width * this.bloomResolutionScale)),
        Math.max(1, Math.floor(height * this.bloomResolutionScale)),
      ),
      this.preset.bloomStrength,
      this.preset.bloomRadius,
      this.preset.bloomThreshold,
    );
    this.composer.addPass(this.bloomPass);

    this.finishPass = new ShaderPass({
      name: 'CinematicFinishPass',
      uniforms: {
        tDiffuse: { value: null },
        uTime: { value: 0 },
        uAberration: { value: BASE_ABERRATION },
        uVignetteStrength: { value: 0.55 },
        uGrainIntensity: { value: 0.0075 },
      },
      vertexShader: cinematicFinishVertexShader,
      fragmentShader: cinematicFinishFragmentShader,
    });
    this.composer.addPass(this.finishPass);
    this.composer.addPass(new OutputPass());

    // --- Input & lifecycle --------------------------------------------------
    canvas.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    canvas.addEventListener('pointerenter', this.handlePointerMove, { passive: true });
    canvas.addEventListener('pointerleave', this.handlePointerLeave, { passive: true });
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('contextmenu', this.preventDefault);
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(this.container);

    if (this.customPhotoPixels) {
      this.particles.applyPhotoState(this.customPhotoPixels, this.customDepthMap ?? undefined);
      this.photoSource = 'photo';
    } else {
      void this.particles.loadPhoto(COUPLE_PHOTO_URL, this.customDepthMap ?? undefined).then((source) => {
        if (this.disposed) return;
        this.photoSource = source;
        this.emitStats(this.lastFps);
      });
    }

    this.rafId = requestAnimationFrame(this.tick);
  }

  /** Updates the partner's Twin Golden Star drifting in the shared galaxy. */
  setPartnerStar(active: boolean, x = 0, y = 0, z = 0): void {
    if (this.disposed) return;
    if (active && !this.partnerActive) {
      this.partnerCurrent.set(x, y, z);
    }
    this.partnerActive = active;
    if (active) {
      this.partnerTarget.set(x, y, z);
    }
  }

  /** Enables or disables Spacebar gravity vortex (disabled while Cinematic Mode cycles states). */
  setSpacebarGravityEnabled(enabled: boolean): void {
    this.spacebarGravityEnabled = enabled;
    if (!enabled) this.gravityKey = false;
  }

  /**
   * Rebuilds the primary GPU particle buffer for a new quality preset with
   * full `.dispose()` of the previous geometry/material (zero memory leak).
   */
  setQuality(key: QualityPresetKey, bloomScaleOverride?: number): void {
    if (this.disposed) return;
    const nextPreset = GIFT_CONFIG.qualityPresets[key];
    if (!nextPreset) return;

    const prevUniforms = this.particles.uniforms;
    const savedStateFrom = prevUniforms.uStateFrom.value;
    const savedStateTo = prevUniforms.uStateTo.value;
    const savedMorph = prevUniforms.uMorph.value;
    const savedPhotoMix = prevUniforms.uPhotoMix.value;
    const savedAudio = prevUniforms.uAudioEnergy.value;
    const savedSculptVariant: SculptVariant = this.particles.currentSculptVariant;

    this.preset = nextPreset;
    this.bloomResolutionScale = bloomScaleOverride ?? nextPreset.bloomScale;

    const { width, height } = this.measure();
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.preset.maxPixelRatio);

    // Dispose old GPU buffers strictly before allocating the replacement
    this.particles.dispose();

    this.particles = new ParticleSystem({
      particleCount: this.preset.particleCount,
      apexStarCount: this.preset.apexStarCount,
      pixelRatio: this.pixelRatio,
    });
    const nextU = this.particles.uniforms;
    nextU.uStateFrom.value = savedStateFrom;
    nextU.uStateTo.value = savedStateTo;
    nextU.uMorph.value = savedMorph;
    nextU.uPhotoMix.value = savedPhotoMix;
    nextU.uAudioEnergy.value = savedAudio;
    if (savedSculptVariant === 'infinity') {
      this.particles.prepareSculptVariant('infinity', false);
    }
    this.scene.add(this.particles.points);

    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(width, height);

    this.bloomPass.strength = this.preset.bloomStrength;
    this.bloomPass.radius = this.preset.bloomRadius;
    this.bloomPass.threshold = this.preset.bloomThreshold;
    this.applyBloomResolution(width, height);

    this.wishComet.setPixelRatio(this.pixelRatio);
    this.background.setPixelRatio(this.pixelRatio);

    if (this.customPhotoPixels) {
      this.particles.applyPhotoState(this.customPhotoPixels, this.customDepthMap ?? undefined);
      this.photoSource = 'photo';
    } else {
      void this.particles.loadPhoto(COUPLE_PHOTO_URL, this.customDepthMap ?? undefined).then((source) => {
        if (this.disposed) return;
        this.photoSource = source;
        this.emitStats(this.lastFps);
      });
    }

    this.emitStats(this.lastFps);
  }

  /**
   * Dynamically updates the volumetric 3D Photo Hologram in-place using a live
   * image + on-device AI depth map (reuses existing GPU BufferAttributes, zero leaks).
   */
  updatePhotoHologram(photoImg: HTMLImageElement, depthData?: DepthMapData): void {
    if (this.disposed) return;
    this.customPhotoPixels = this.particles.updatePhotoHologram(photoImg, depthData);
    this.customDepthMap = depthData ?? null;
    this.photoSource = 'photo';
    this.emitStats(this.lastFps);
  }

  /** Applies a themed romantic procedural memory hologram when no external image file is present. */
  applyThemedMemoryHologram(theme: ProceduralMemoryTheme): void {
    if (this.disposed) return;
    this.customPhotoPixels = this.particles.applyThemedMemoryFallback(theme);
    this.customDepthMap = null;
    this.photoSource = 'fallback';
    this.emitStats(this.lastFps);
  }

  /** Shows or hides the 3D Living Memory Constellation beacons & golden lines. */
  setConstellationVisible(visible: boolean): void {
    if (this.disposed) return;
    this.constellation.setVisible(visible);
    if (!visible) {
      this.lastHoveredStarKey = '';
      this.onStarHover?.(null);
      this.renderer.domElement.style.cursor = '';
    }
  }

  /** Updates the constellation stars list dynamically (e.g. session-pinned live hologram). */
  setMemories(memories: readonly MemoryStar[]): void {
    if (this.disposed) return;
    this.constellation.setMemories(memories);
  }

  /** Highlights the currently selected Memory Star beacon. */
  setActiveMemoryStar(starId: string | null): void {
    if (this.disposed) return;
    this.constellation.setActiveStar(starId);
  }

  /**
   * Morphs into one of the 3 seasonal central sculptures (`tree` · `heart` · `infinity`)
   * reusing `aHeartPos` dynamically with zero extra VRAM.
   */
  morphToSeasonalPreset(
    preset: SeasonalPresetId,
    cameraOption: CameraPresetName | boolean = true,
  ): boolean {
    if (this.disposed || this.debugFrozen) return false;
    if (preset === 'tree') {
      return this.morphTo(MorphState.Tree, cameraOption === true ? 'finaleWide' : cameraOption);
    }

    const desiredVariant: SculptVariant = preset === 'infinity' ? 'infinity' : 'heart';
    const currentVariant = this.particles.currentSculptVariant;

    // If already resting on MorphState.Heart (slot 3) with the OTHER sculpt variant,
    // stage the outgoing sculpture into slot 0 (`position`) so the 2.4s morph has zero snap!
    if (!this.morphTween && this.currentState === MorphState.Heart && currentVariant !== desiredVariant) {
      this.particles.prepareSculptVariant(desiredVariant, true);
      this.currentState = MorphState.Galaxy;
      this.particles.uniforms.uStateFrom.value = MorphState.Galaxy;
      return this.morphTo(
        MorphState.Heart,
        cameraOption === true ? (preset === 'infinity' ? 'finaleWide' : 'heartCloseup') : cameraOption,
        desiredVariant,
      );
    }

    return this.morphTo(
      MorphState.Heart,
      cameraOption === true ? (preset === 'infinity' ? 'finaleWide' : 'heartCloseup') : cameraOption,
      desiredVariant,
    );
  }

  /** Performs a clean synchronous render frame and exports a PNG postcard. */
  capturePostcard(filename = 'giang-sinh-ho-con.png'): boolean {
    if (this.disposed || this.contextLost) return false;
    try {
      this.composer.render(0);
      const dataUrl = this.renderer.domElement.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = filename;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      link.remove();
      return true;
    } catch {
      return false;
    }
  }

  /** Returns the current settled (or target) morph state. */
  getCurrentState(): MorphStateId {
    return this.morphTween ? this.targetState : this.currentState;
  }

  /**
   * Feeds 20 FPS hand-tracking NDC coordinates into the 60 FPS WebGL loop.
   * Coordinates are smoothly lerped every frame with zero runtime allocation.
   */
  setHandWand(
    active: boolean,
    ndcX = 0,
    ndcY = 0,
    depthZ = 0,
    mode: HandWandInputMode = 'idle',
  ): void {
    if (this.disposed) return;
    if (active && !this.handWandActive) {
      this.handNdcCurrent.set(ndcX, ndcY);
      this.handDepthCurrent = depthZ;
      this.handWandInitialized = false;
    }
    this.handWandActive = active && mode !== 'idle';
    this.handWandMode = active ? mode : 'idle';
    if (active) {
      this.handNdcTarget.set(ndcX, ndcY);
      this.handDepthTarget = depthZ;
    }
  }

  /** Smoothly flies camera & target to a named choreography preset. */
  flyTo(preset: CameraPresetName, options?: CameraTransitionOptions): void {
    if (this.disposed) return;
    this.cameraDirector.goTo(preset, options);
  }

  /** Toggles slow panoramic camera auto-orbit (Chapter 5 finale). */
  setPanoramicOrbit(enabled: boolean): void {
    if (this.disposed) return;
    this.cameraDirector.setPanoramicOrbit(enabled);
  }

  /** Updates audio reactivity energy uniform [0..1] (wired to AudioEngine in Step 5). */
  setAudioEnergy(energy: number): void {
    if (this.disposed) return;
    this.particles.uniforms.uAudioEnergy.value = THREE.MathUtils.clamp(energy, 0, 1.5);
  }

  /**
   * Fires a 3D golden Wish Comet spiraling up to strike the Apex Star,
   * detonating a golden stardust shockwave down the tree + chromatic aberration pulse.
   */
  launchWishComet(onImpact?: () => void): void {
    if (this.disposed) return;
    this.wishComet.launch(() => {
      if (this.disposed) return;
      this.triggerTreeShockwave();
      this.stageEffects.triggerApexSurge();
      this.triggerAberrationSpike(SPIKE_ABERRATION, 1.35);
      onImpact?.();
    });
  }

  private triggerTreeShockwave(): void {
    this.shockwaveTween?.kill();
    const u = this.particles.uniforms;
    u.uShockwaveRadius.value = 0;
    u.uShockwaveStrength.value = 1.0;

    this.shockwaveTween = gsap
      .timeline({
        onComplete: () => {
          u.uShockwaveStrength.value = 0;
          u.uShockwaveRadius.value = -10;
          this.shockwaveTween = null;
        },
      })
      .to(u.uShockwaveRadius, { value: 20, duration: 1.5, ease: 'power2.out' }, 0)
      .to(u.uShockwaveStrength, { value: 0, duration: 1.5, ease: 'power2.in' }, 0);
  }

  /** Spikes chromatic aberration briefly (e.g. Supernova burst or Wish impact). */
  triggerAberrationSpike(peak = SPIKE_ABERRATION, decayDuration = 1.25): void {
    if (this.disposed) return;
    this.aberrationTween?.kill();
    const uniform = this.finishPass.uniforms.uAberration;
    this.aberrationTween = gsap
      .timeline({
        onComplete: () => {
          this.aberrationTween = null;
        },
      })
      .to(uniform, { value: peak, duration: 0.22, ease: 'power2.out' })
      .to(uniform, { value: BASE_ABERRATION, duration: decayDuration, ease: 'power3.out' });
  }

  /** Tweens all particles into a new state. Queues cleanly if a morph is already in flight. */
  morphTo(
    state: MorphStateId,
    cameraOption: CameraPresetName | boolean = true,
    sculptVariant: SculptVariant = 'heart',
  ): boolean {
    if (this.disposed || this.debugFrozen) return false;

    const resolvedPreset: CameraPresetName | null =
      typeof cameraOption === 'string'
        ? cameraOption
        : cameraOption
          ? STATE_CAMERA_PRESET[state]
          : null;

    if (this.morphTween) {
      if (resolvedPreset) this.cameraDirector.goTo(resolvedPreset);
      if (state === this.targetState) {
        this.queuedState = null;
        return false;
      }
      this.queuedState = state;
      this.morphTween.timeScale(2.8);
      this.emitStats(this.lastFps);
      return true;
    }

    if (state === MorphState.Heart && this.currentState !== MorphState.Heart) {
      this.particles.prepareSculptVariant(sculptVariant, false);
    }

    if (state === this.currentState) {
      if (resolvedPreset) this.cameraDirector.goTo(resolvedPreset);
      return false;
    }

    const u = this.particles.uniforms;
    u.uStateFrom.value = this.currentState;
    u.uStateTo.value = state;
    u.uMorph.value = 0;
    this.targetState = state;
    this.queuedState = null;

    if (resolvedPreset) {
      this.cameraDirector.goTo(resolvedPreset);
    }
    if (state === MorphState.Supernova) {
      this.triggerAberrationSpike(SPIKE_ABERRATION, 1.45);
    }

    this.morphTween = gsap.to(u.uMorph, {
      value: 1,
      duration: MORPH_DURATION,
      ease: MORPH_EASE,
      onComplete: () => {
        u.uStateFrom.value = state;
        u.uMorph.value = 0;
        this.currentState = state;
        this.morphTween = null;
        this.particles.restoreGalaxySlotIfStaged();
        const next = this.queuedState;
        this.queuedState = null;
        this.emitStats(this.lastFps);
        if (next !== null && next !== state) {
          this.morphTo(next, false);
        }
      },
    });
    this.emitStats(this.lastFps);
    return true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    cancelAnimationFrame(this.rafId);
    this.morphTween?.kill();
    this.morphTween = null;
    this.aberrationTween?.kill();
    this.aberrationTween = null;
    this.shockwaveTween?.kill();
    this.shockwaveTween = null;
    this.resizeObserver.disconnect();

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerenter', this.handlePointerMove);
    canvas.removeEventListener('pointerleave', this.handlePointerLeave);
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('contextmenu', this.preventDefault);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);

    this.cameraDirector.dispose();
    this.controls.dispose();

    this.particles.dispose();
    this.constellation.dispose();
    this.wishComet.dispose();
    this.partnerStarMaterial.dispose();
    this.handWandMaterial.dispose();
    this.handWandTexture.dispose();
    this.stageEffects.dispose();
    this.shootingStars.dispose();
    this.background.dispose();
    this.scene.clear();

    for (const pass of this.composer.passes) pass.dispose();
    this.composer.dispose();
    this.renderTarget.dispose();

    this.renderer.debug.onShaderError = null;
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    canvas.remove();
  }

  // ---------------------------------------------------------------------------
  //  Frame loop (allocation-free)
  // ---------------------------------------------------------------------------

  private readonly tick = (now: number): void => {
    if (this.disposed || this.contextLost || document.hidden) {
      this.rafId = 0;
      return;
    }
    this.rafId = requestAnimationFrame(this.tick);

    if (this.lastFrameTime === 0) {
      this.lastFrameTime = now;
      this.lastStatsTime = now;
    }
    const delta = Math.min((now - this.lastFrameTime) / 1000, 0.1);
    this.lastFrameTime = now;
    this.elapsed += delta;

    // Automatic FPS watchdog during the first 4 seconds of visible rendering
    if (!this.watchdogDone && this.firstFrameRendered) {
      this.watchdogElapsed += delta;
      this.watchdogFrames += 1;
      if (this.watchdogElapsed >= WATCHDOG_WINDOW_S) {
        this.watchdogDone = true;
        const avgFps = this.watchdogFrames / Math.max(this.watchdogElapsed, 0.001);
        if (avgFps < WATCHDOG_MIN_FPS) {
          const idx = QUALITY_ORDER.indexOf(this.preset.id);
          const nextKey = idx > 0 ? QUALITY_ORDER[idx - 1] : this.preset.id;
          if (nextKey !== this.preset.id || this.bloomResolutionScale > 0.5) {
            this.setQuality(nextKey, 0.5);
            this.onAutoDowngrade?.(nextKey);
          }
        }
      }
    }

    const u = this.particles.uniforms;
    const morph = u.uMorph.value;
    const from = u.uStateFrom.value;
    const to = u.uStateTo.value;
    const activity = Math.sin(Math.PI * morph);

    this.flowTime += delta * (1 + 2.5 * activity);

    const photoWeight =
      (from === MorphState.Photo ? 1 - morph : 0) + (to === MorphState.Photo ? morph : 0);
    const treeWeight =
      (from === MorphState.Tree ? 1 - morph : 0) + (to === MorphState.Tree ? morph : 0);

    u.uPhotoMix.value = photoWeight;
    const bloomMul = THREE.MathUtils.lerp(BLOOM_BY_STATE[from] ?? 1, BLOOM_BY_STATE[to] ?? 1, morph);
    this.bloomPass.strength = this.preset.bloomStrength * bloomMul * (1 + activity * 0.14);
    this.finishPass.uniforms.uTime.value = this.elapsed;

    if (this.sampleAudioEnergy) {
      u.uAudioEnergy.value = this.sampleAudioEnergy();
    }

    this.cameraDirector.update(delta);
    this.updateMouseField(delta);
    this.updatePartnerStar(delta);
    this.controls.update(delta);
    this.particles.update(this.elapsed, this.flowTime);
    this.constellation.update(delta, this.elapsed);
    this.wishComet.update(delta);
    this.stageEffects.update(this.elapsed, treeWeight, u.uAudioEnergy.value, delta);
    this.shootingStars.update(delta, this.camera);
    this.background.update(this.elapsed);
    this.composer.render(delta);

    if (!this.firstFrameRendered) {
      this.firstFrameRendered = true;
      this.verifyShaders();
    }

    this.framesSinceStats++;
    if (now - this.lastStatsTime >= STATS_INTERVAL_MS) {
      this.lastFps = (this.framesSinceStats * 1000) / (now - this.lastStatsTime);
      this.framesSinceStats = 0;
      this.lastStatsTime = now;
      this.emitStats(this.lastFps);
    }
  };

  private updateMouseField(delta: number): void {
    const u = this.particles.uniforms;
    this.camera.getWorldDirection(this.viewDir);
    u.uViewDir.value.copy(this.viewDir);

    const wandFollow = 1 - Math.exp(-delta * 11);

    if (this.handWandActive) {
      const targetStrength =
        this.handWandMode === 'vortex' ? HAND_VORTEX_STRENGTH : HAND_SCATTER_STRENGTH;
      this.mouseStrength += (targetStrength - this.mouseStrength) * (1 - Math.exp(-delta * 7));

      this.handNdcCurrent.lerp(this.handNdcTarget, wandFollow);
      this.handDepthCurrent += (this.handDepthTarget - this.handDepthCurrent) * wandFollow;

      this.handPlaneCenter
        .copy(this.controls.target)
        .addScaledVector(this.viewDir, -this.handDepthCurrent * 2.2);
      this.mousePlane.setFromNormalAndCoplanarPoint(this.viewDir, this.handPlaneCenter);
      this.raycaster.setFromCamera(this.handNdcCurrent, this.camera);

      if (this.raycaster.ray.intersectPlane(this.mousePlane, this.mouseHit)) {
        if (!this.handWandInitialized) {
          this.handWorldCurrent.copy(this.mouseHit);
          this.handWandInitialized = true;
        } else {
          this.handWorldCurrent.lerp(this.mouseHit, 1 - Math.exp(-delta * 14));
        }
        u.uMouse3D.value.copy(this.handWorldCurrent);
      }

      // Luminous 3D Gravity Wand orb at the smoothed 3D fingertip position
      this.handWandOpacity += (0.85 - this.handWandOpacity) * (1 - Math.exp(-delta * 10));
      this.handWandSprite.visible = true;
      this.handWandSprite.position.copy(this.handWorldCurrent);
      const pulse = 1 + 0.14 * Math.sin(this.elapsed * 5.2);
      const orbSize = (this.handWandMode === 'vortex' ? 2.2 : 1.55) * pulse;
      this.handWandSprite.scale.set(orbSize, orbSize, 1);
      this.handWandMaterial.color.lerp(
        this.handWandMode === 'vortex' ? this.handVortexColor : this.handScatterColor,
        wandFollow,
      );
      this.handWandMaterial.opacity = this.handWandOpacity;
    } else {
      const gravityActive = this.gravityPointer || this.gravityKey;
      const target = gravityActive ? GRAVITY_STRENGTH : this.pointerInside ? HOVER_STRENGTH : 0;
      const rate = target < this.mouseStrength ? 5 : 3.5;
      this.mouseStrength += (target - this.mouseStrength) * (1 - Math.exp(-delta * rate));

      if (this.pointerInside || (this.gravityKey && this.hasPointerPos)) {
        this.mousePlane.setFromNormalAndCoplanarPoint(this.viewDir, this.controls.target);
        this.raycaster.setFromCamera(this.pointerNdc, this.camera);
        if (this.raycaster.ray.intersectPlane(this.mousePlane, this.mouseHit)) {
          u.uMouse3D.value.copy(this.mouseHit);
          if (this.pointerInside && this.onLocalCursor) {
            this.onLocalCursor(this.mouseHit.x, this.mouseHit.y, this.mouseHit.z, true);
          }
        }
      } else if (this.gravityKey) {
        u.uMouse3D.value.copy(this.controls.target);
      }

      if (this.handWandOpacity > 0.01) {
        this.handWandOpacity *= Math.exp(-delta * 9);
        this.handWandMaterial.opacity = this.handWandOpacity;
        if (this.handWandOpacity <= 0.01) {
          this.handWandOpacity = 0;
          this.handWandSprite.visible = false;
        }
      }
    }

    u.uMouseStrength.value = this.mouseStrength;
  }

  private updatePartnerStar(delta: number): void {
    if (this.partnerActive) {
      const follow = 1 - Math.exp(-delta * 8.5);
      this.partnerCurrent.lerp(this.partnerTarget, follow);
      this.partnerOpacity += (0.95 - this.partnerOpacity) * (1 - Math.exp(-delta * 6));
      this.partnerStarSprite.visible = true;
      this.partnerStarSprite.position.copy(this.partnerCurrent);
      const pulse = 1 + 0.16 * Math.sin(this.elapsed * 3.8);
      this.partnerStarSprite.scale.set(2.1 * pulse, 2.1 * pulse, 1);
      this.partnerStarMaterial.opacity = this.partnerOpacity;
    } else if (this.partnerOpacity > 0.01) {
      this.partnerOpacity *= Math.exp(-delta * 5);
      this.partnerStarMaterial.opacity = this.partnerOpacity;
      if (this.partnerOpacity <= 0.01) {
        this.partnerOpacity = 0;
        this.partnerStarSprite.visible = false;
      }
    }
  }

  private createHandWandTexture(): THREE.CanvasTexture {
    const size = 64;
    const half = size / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('GalaxyEngine: 2D canvas context unavailable');

    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0.0, 'rgba(255, 255, 250, 1)');
    grad.addColorStop(0.24, 'rgba(255, 232, 175, 0.78)');
    grad.addColorStop(0.55, 'rgba(229, 185, 111, 0.22)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  // ---------------------------------------------------------------------------
  //  Input handlers
  // ---------------------------------------------------------------------------

  private readonly handlePointerMove = (event: PointerEvent): void => {
    this.pointerInside = true;
    this.hasPointerPos = true;
    this.pointerNdc.set(
      (event.offsetX / this.viewportWidth) * 2 - 1,
      -(event.offsetY / this.viewportHeight) * 2 + 1,
    );

    if (this.constellation.isVisible && this.onStarHover) {
      const hovered = this.constellation.pickHover(
        this.pointerNdc.x,
        this.pointerNdc.y,
        this.camera,
        this.viewportWidth,
        this.viewportHeight,
      );
      const nextKey = hovered
        ? `${hovered.star.id}:${Math.round(hovered.screenX)}:${Math.round(hovered.screenY)}`
        : '';
      if (nextKey !== this.lastHoveredStarKey) {
        this.lastHoveredStarKey = nextKey;
        this.onStarHover(hovered);
        this.renderer.domElement.style.cursor = hovered ? 'pointer' : '';
      }
    }
  };

  private readonly handlePointerLeave = (): void => {
    this.pointerInside = false;
    this.gravityPointer = false;
    this.onLocalCursor?.(0, 0, 0, false);
    if (this.lastHoveredStarKey) {
      this.lastHoveredStarKey = '';
      this.constellation.clearHover();
      this.onStarHover?.(null);
      this.renderer.domElement.style.cursor = '';
    }
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (event.button === 2) this.gravityPointer = true;
    if (event.button === 0) {
      this.pointerDownX = event.clientX;
      this.pointerDownY = event.clientY;
    }
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (event.button === 2) this.gravityPointer = false;
    if (event.button === 0 && this.constellation.isVisible && this.onStarClick && this.pointerInside) {
      const moved = Math.hypot(event.clientX - this.pointerDownX, event.clientY - this.pointerDownY);
      if (moved < 6) {
        const clicked = this.constellation.pickClick(
          this.pointerNdc.x,
          this.pointerNdc.y,
          this.camera,
          this.viewportWidth,
          this.viewportHeight,
        );
        if (clicked) {
          this.onStarClick(clicked);
        }
      }
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'Space' || !this.spacebarGravityEnabled) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    event.preventDefault();
    this.gravityKey = true;
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if (event.code !== 'Space' || !this.spacebarGravityEnabled) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    event.preventDefault();
    this.gravityKey = false;
  };

  private readonly handleVisibilityChange = (): void => {
    if (this.disposed) return;
    if (document.hidden) {
      if (this.rafId !== 0) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
    } else if (!this.contextLost && this.rafId === 0) {
      this.lastFrameTime = 0;
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    if (this.rafId !== 0) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  };

  private readonly handleContextRestored = (): void => {
    if (this.disposed) return;
    this.contextLost = false;
    this.handleResize();
    if (!document.hidden && this.rafId === 0) {
      this.lastFrameTime = 0;
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private applyBloomResolution(width: number, height: number): void {
    this.bloomPass.resolution.set(
      Math.max(1, Math.floor(width * this.bloomResolutionScale)),
      Math.max(1, Math.floor(height * this.bloomResolutionScale)),
    );
    this.bloomPass.setSize(
      Math.max(1, Math.floor(width * this.bloomResolutionScale)),
      Math.max(1, Math.floor(height * this.bloomResolutionScale)),
    );
  }

  private readonly handleBlur = (): void => {
    this.gravityKey = false;
    this.gravityPointer = false;
    this.pointerInside = false;
  };

  private readonly preventDefault = (event: Event): void => {
    event.preventDefault();
  };

  private readonly handleResize = (): void => {
    if (this.disposed) return;
    const { width, height } = this.measure();
    this.viewportWidth = width;
    this.viewportHeight = height;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.preset.maxPixelRatio);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(width, height);
    this.applyBloomResolution(width, height);

    this.particles.setPixelRatio(this.pixelRatio);
    this.wishComet.setPixelRatio(this.pixelRatio);
    this.background.setPixelRatio(this.pixelRatio);
  };

  // ---------------------------------------------------------------------------
  //  Shader diagnostics
  // ---------------------------------------------------------------------------

  private readonly handleShaderError = (
    gl: WebGLRenderingContext,
    program: WebGLProgram,
    glVertexShader: WebGLShader,
    glFragmentShader: WebGLShader,
  ): void => {
    const logs = [
      gl.getProgramInfoLog(program)?.trim(),
      gl.getShaderInfoLog(glVertexShader)?.trim() && `VERTEX: ${gl.getShaderInfoLog(glVertexShader)?.trim()}`,
      gl.getShaderInfoLog(glFragmentShader)?.trim() &&
        `FRAGMENT: ${gl.getShaderInfoLog(glFragmentShader)?.trim()}`,
    ].filter((entry): entry is string => Boolean(entry));
    const message = logs.join('\n') || 'Unknown shader compile/link error';
    this.shaderErrors.push(message);
    this.shaderStatus = 'error';
    console.error('[GalaxyEngine] Shader compilation error:\n' + message);
  };

  private verifyShaders(): void {
    const gl = this.renderer.getContext();
    const programs = this.renderer.info.programs ?? [];
    for (const program of programs) {
      const meta = program as unknown as { program?: WebGLProgram; name?: string };
      if (!meta.program) continue;
      const label = meta.name ?? 'program';
      const programLog = gl.getProgramInfoLog(meta.program)?.trim();
      if (programLog) this.shaderWarnings.push(`${label} [link]: ${programLog}`);
      for (const shader of gl.getAttachedShaders(meta.program) ?? []) {
        const log = gl.getShaderInfoLog(shader)?.trim();
        if (log) this.shaderWarnings.push(`${label}: ${log}`);
      }
    }

    if (this.shaderErrors.length === 0) {
      this.shaderStatus = 'ok';
      const summary =
        `${programs.length} shader programs compiled & linked · ` +
        `${this.shaderErrors.length} errors · ${this.shaderWarnings.length} warnings ` +
        `(${this.particles.count.toLocaleString()} grains · ${this.particles.attributeCount} vertex attributes · ` +
        `quality "${this.preset.id}")`;
      if (this.shaderWarnings.length === 0) console.info(`[GalaxyEngine] ✓ ${summary}`);
      else console.warn(`[GalaxyEngine] ${summary}\n${this.shaderWarnings.join('\n')}`);
    }
    this.emitStats(0);
  }

  private emitStats(fps: number): void {
    this.onStats?.({
      quality: this.preset.id,
      qualityLabel: this.preset.label,
      fps: Math.round(fps),
      particleCount: this.particles.count,
      attributeCount: this.particles.attributeCount,
      ambientStarCount: this.preset.ambientStarCount,
      shaderPrograms: this.renderer.info.programs?.length ?? 0,
      shaderStatus: this.shaderStatus,
      shaderErrors: [...this.shaderErrors],
      shaderWarnings: [...this.shaderWarnings],
      morphState: this.currentState,
      morphTarget: this.queuedState ?? this.targetState,
      isMorphing: this.morphTween !== null,
      photoSource: this.photoSource,
    });
  }

  private measure(): { width: number; height: number } {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    return { width: Math.max(1, width), height: Math.max(1, height) };
  }
}
