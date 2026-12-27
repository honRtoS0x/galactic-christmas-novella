import * as THREE from 'three';
import wishCometVertexShader from './shaders/wishCometVertex.glsl?raw';
import wishCometFragmentShader from './shaders/wishCometFragment.glsl?raw';
import { STAR_CENTER, TREE_LAYOUT } from './ParticleSystem';

const TRAIL_CAPACITY = 320;
const FLIGHT_DURATION = 1.55;

/**
 * Zero-allocation 3D golden Wish Comet that spirals upward around the
 * Christmas Tree to strike the Apex Star and burst into golden sparks.
 */
export class WishCometSystem {
  readonly group = new THREE.Group();

  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly positions = new Float32Array(TRAIL_CAPACITY * 3);
  private readonly velocities = new Float32Array(TRAIL_CAPACITY * 3);
  private readonly colors = new Float32Array(TRAIL_CAPACITY * 3);
  private readonly sizes = new Float32Array(TRAIL_CAPACITY);
  private readonly lives = new Float32Array(TRAIL_CAPACITY);
  private readonly decays = new Float32Array(TRAIL_CAPACITY);

  private readonly posAttr: THREE.BufferAttribute;
  private readonly colorAttr: THREE.BufferAttribute;
  private readonly sizeAttr: THREE.BufferAttribute;
  private readonly lifeAttr: THREE.BufferAttribute;

  private readonly headTexture: THREE.CanvasTexture;
  private readonly headMaterial: THREE.SpriteMaterial;
  private readonly headSprite: THREE.Sprite;

  private cursor = 0;
  private flying = false;
  private flightAge = 0;
  private startAngle = 0;
  private hasActiveParticles = false;
  private onImpactCallback: (() => void) | null = null;

  private readonly cometPos = new THREE.Vector3();
  private readonly prevCometPos = new THREE.Vector3();

  constructor(pixelRatio: number) {
    this.group.name = 'WishCometSystem';

    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.colorAttr = new THREE.BufferAttribute(this.colors, 3);
    this.sizeAttr = new THREE.BufferAttribute(this.sizes, 1);
    this.lifeAttr = new THREE.BufferAttribute(this.lives, 1);

    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.lifeAttr.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('aColor', this.colorAttr);
    this.geometry.setAttribute('aSize', this.sizeAttr);
    this.geometry.setAttribute('aLife', this.lifeAttr);

    this.material = new THREE.ShaderMaterial({
      name: 'WishCometMaterial',
      vertexShader: wishCometVertexShader,
      fragmentShader: wishCometFragmentShader,
      uniforms: {
        uPixelRatio: { value: pixelRatio },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(this.geometry, this.material);
    points.frustumCulled = false;
    points.renderOrder = 4;
    this.group.add(points);

    this.headTexture = this.createHeadTexture();
    this.headMaterial = new THREE.SpriteMaterial({
      map: this.headTexture,
      color: new THREE.Color('#fff4d2'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.headSprite = new THREE.Sprite(this.headMaterial);
    this.headSprite.scale.set(2.4, 2.4, 1);
    this.headSprite.visible = false;
    this.headSprite.renderOrder = 5;
    this.group.add(this.headSprite);
  }

  /** Launches a new golden comet toward the Apex Star. */
  launch(onImpact?: () => void): void {
    this.flying = true;
    this.flightAge = 0;
    this.startAngle = Math.PI * 0.35;
    this.onImpactCallback = onImpact ?? null;

    this.evaluateSpiral(0, this.cometPos);
    this.prevCometPos.copy(this.cometPos);
    this.headSprite.position.copy(this.cometPos);
    this.headSprite.visible = true;
    this.headMaterial.opacity = 0.95;
  }

  setPixelRatio(pixelRatio: number): void {
    this.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  update(delta: number): void {
    if (this.flying) {
      this.flightAge += delta;
      const rawT = Math.min(1, this.flightAge / FLIGHT_DURATION);
      // Smooth acceleration into apex
      const easedT = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

      this.prevCometPos.copy(this.cometPos);
      this.evaluateSpiral(easedT, this.cometPos);
      this.headSprite.position.copy(this.cometPos);
      const headScale = 2.1 + 0.7 * Math.sin(rawT * Math.PI);
      this.headSprite.scale.set(headScale, headScale, 1);

      // Emit dense golden trail grains interpolated between prev & current comet head
      const emitSteps = 7;
      for (let s = 0; s < emitSteps; s++) {
        const f = (s + 1) / emitSteps;
        const px = THREE.MathUtils.lerp(this.prevCometPos.x, this.cometPos.x, f);
        const py = THREE.MathUtils.lerp(this.prevCometPos.y, this.cometPos.y, f);
        const pz = THREE.MathUtils.lerp(this.prevCometPos.z, this.cometPos.z, f);

        const spread = 0.14;
        this.emitGrain(
          px + (Math.random() - 0.5) * spread,
          py + (Math.random() - 0.5) * spread,
          pz + (Math.random() - 0.5) * spread,
          (Math.random() - 0.5) * 0.9,
          -0.4 - Math.random() * 0.8,
          (Math.random() - 0.5) * 0.9,
          1.3 + Math.random() * 1.6,
          1.15 + Math.random() * 0.75,
          Math.random() < 0.25,
        );
      }

      if (rawT >= 1) {
        this.flying = false;
        this.headSprite.visible = false;
        this.headMaterial.opacity = 0;
        this.spawnImpactBurst();
        const cb = this.onImpactCallback;
        this.onImpactCallback = null;
        cb?.();
      }
    }

    if (!this.hasActiveParticles && !this.flying) return;

    let anyAlive = false;
    for (let i = 0; i < TRAIL_CAPACITY; i++) {
      let life = this.lives[i];
      if (life <= 0) continue;

      life -= this.decays[i] * delta;
      if (life <= 0) {
        this.lives[i] = 0;
        continue;
      }

      anyAlive = true;
      this.lives[i] = life;
      const i3 = i * 3;
      this.positions[i3] += this.velocities[i3] * delta;
      this.positions[i3 + 1] += this.velocities[i3 + 1] * delta;
      this.positions[i3 + 2] += this.velocities[i3 + 2] * delta;
      // Gentle upward buoyancy + drag
      this.velocities[i3] *= 0.97;
      this.velocities[i3 + 1] = this.velocities[i3 + 1] * 0.97 - 0.35 * delta;
      this.velocities[i3 + 2] *= 0.97;
    }

    this.hasActiveParticles = anyAlive;
    this.posAttr.needsUpdate = true;
    this.lifeAttr.needsUpdate = true;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.headMaterial.dispose();
    this.headTexture.dispose();
    this.group.clear();
  }

  private evaluateSpiral(t: number, out: THREE.Vector3): void {
    const startY = TREE_LAYOUT.baseY + 1.2;
    const endY = STAR_CENTER.y;
    const y = THREE.MathUtils.lerp(startY, endY, t);
    // Spiral wraps tightly outside the tree silhouette and converges smoothly to STAR_CENTER
    const envelope = Math.pow(1 - t, 0.82);
    const radius = (TREE_LAYOUT.baseRadius + 1.15) * envelope * (1 - Math.pow(t, 6));
    const angle = this.startAngle + t * Math.PI * 4.3;

    out.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
  }

  private spawnImpactBurst(): void {
    for (let i = 0; i < 68; i++) {
      const z = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - z * z);
      const speed = 2.6 + Math.random() * 5.8;
      this.emitGrain(
        STAR_CENTER.x,
        STAR_CENTER.y,
        STAR_CENTER.z,
        r * Math.cos(a) * speed,
        z * speed,
        r * Math.sin(a) * speed,
        1.8 + Math.random() * 2.2,
        0.95 + Math.random() * 0.65,
        i % 3 === 0,
      );
    }
  }

  private emitGrain(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    decay: number,
    roseTint: boolean,
  ): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % TRAIL_CAPACITY;
    const i3 = i * 3;

    this.positions[i3] = x;
    this.positions[i3 + 1] = y;
    this.positions[i3 + 2] = z;

    this.velocities[i3] = vx;
    this.velocities[i3 + 1] = vy;
    this.velocities[i3 + 2] = vz;

    if (roseTint) {
      this.colors[i3] = 2.4;
      this.colors[i3 + 1] = 1.65;
      this.colors[i3 + 2] = 1.45;
    } else {
      this.colors[i3] = 2.6;
      this.colors[i3 + 1] = 2.05;
      this.colors[i3 + 2] = 0.95;
    }

    this.sizes[i] = size;
    this.lives[i] = 1.0;
    this.decays[i] = decay;

    this.colorAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.hasActiveParticles = true;
  }

  private createHeadTexture(): THREE.CanvasTexture {
    const size = 64;
    const half = size / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('WishCometSystem: 2D canvas unavailable');

    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 255, 245, 1)');
    grad.addColorStop(0.22, 'rgba(255, 224, 145, 0.85)');
    grad.addColorStop(0.55, 'rgba(229, 185, 111, 0.25)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
}
