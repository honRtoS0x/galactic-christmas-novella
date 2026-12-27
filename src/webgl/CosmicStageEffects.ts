import * as THREE from 'three';
import iceMirrorVertexShader from './shaders/iceMirrorVertex.glsl?raw';
import iceMirrorFragmentShader from './shaders/iceMirrorFragment.glsl?raw';
import { STAR_CENTER } from './ParticleSystem';

const ICE_MIRROR_Y = -7.2;
const ICE_MIRROR_RADIUS = 14.5;

/**
 * Lightweight cinema-grade stage accents:
 *   1. Cosmic Ice Mirror Plane at y = -7.2 (simulated frosted reflection shader, no Reflector pass)
 *   2. Volumetric God-Ray Halo sprite at the Apex Star
 */
export class CosmicStageEffects {
  readonly group = new THREE.Group();

  private readonly mirrorGeometry: THREE.CircleGeometry;
  private readonly mirrorMaterial: THREE.ShaderMaterial;
  private readonly mirrorUniforms: {
    uTime: THREE.IUniform<number>;
    uOpacity: THREE.IUniform<number>;
    uRadius: THREE.IUniform<number>;
  };

  private readonly haloTexture: THREE.CanvasTexture;
  private readonly haloMaterial: THREE.SpriteMaterial;
  private readonly haloSprite: THREE.Sprite;
  private apexSurge = 0;

  constructor() {
    this.group.name = 'CosmicStageEffects';

    // --- 1. Cosmic Ice Mirror Plane (y = -7.2) ---
    this.mirrorGeometry = new THREE.CircleGeometry(ICE_MIRROR_RADIUS, 64);
    this.mirrorUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0.78 },
      uRadius: { value: ICE_MIRROR_RADIUS },
    };
    this.mirrorMaterial = new THREE.ShaderMaterial({
      name: 'CosmicIceMirrorMaterial',
      vertexShader: iceMirrorVertexShader,
      fragmentShader: iceMirrorFragmentShader,
      uniforms: this.mirrorUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const mirrorMesh = new THREE.Mesh(this.mirrorGeometry, this.mirrorMaterial);
    mirrorMesh.name = 'CosmicIceMirror';
    mirrorMesh.rotation.x = -Math.PI / 2;
    mirrorMesh.position.y = ICE_MIRROR_Y;
    mirrorMesh.renderOrder = 1;
    this.group.add(mirrorMesh);

    // --- 2. Volumetric Apex God-Ray Halo Sprite ---
    this.haloTexture = this.createGodRayTexture();
    this.haloMaterial = new THREE.SpriteMaterial({
      map: this.haloTexture,
      color: new THREE.Color('#ffe8b6'),
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    this.haloSprite = new THREE.Sprite(this.haloMaterial);
    this.haloSprite.name = 'ApexGodRayHalo';
    this.haloSprite.position.copy(STAR_CENTER);
    this.haloSprite.scale.set(9.5, 9.5, 1);
    this.haloSprite.renderOrder = 3;
    this.group.add(this.haloSprite);
  }

  /** Surges the Apex Star Volumetric God-Ray Halo on Wish Comet impact. */
  triggerApexSurge(): void {
    this.apexSurge = 1.0;
  }

  /**
   * Updates shimmer, pulse, and smooth visibility modulation based on
   * how much of the Tree state is currently active (`treeWeight` in [0, 1]).
   */
  update(elapsedSeconds: number, treeWeight: number, audioEnergy = 0, delta = 0.016): void {
    if (this.apexSurge > 0) {
      this.apexSurge = Math.max(0, this.apexSurge - delta * 0.85);
    }
    this.mirrorUniforms.uTime.value = elapsedSeconds;
    // Keep a delicate ground glow in Tree mode, fade gently in other states
    this.mirrorUniforms.uOpacity.value = 0.14 + 0.68 * treeWeight;

    const pulse = 1 + 0.055 * Math.sin(elapsedSeconds * 1.45) + audioEnergy * 0.18 + this.apexSurge * 0.52;
    const baseScale = 7.2 + 0.9 * treeWeight;
    this.haloSprite.scale.set(baseScale * pulse, baseScale * pulse, 1);
    this.haloMaterial.rotation = elapsedSeconds * 0.045;
    this.haloMaterial.opacity = Math.max(
      0,
      treeWeight * (0.32 + 0.08 * Math.sin(elapsedSeconds * 2.1) + this.apexSurge * 0.55),
    );
    this.haloSprite.visible = this.haloMaterial.opacity > 0.01;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.mirrorGeometry.dispose();
    this.mirrorMaterial.dispose();
    this.haloMaterial.dispose();
    this.haloTexture.dispose();
    this.group.clear();
  }

  private createGodRayTexture(): THREE.CanvasTexture {
    const size = 256;
    const half = size / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('CosmicStageEffects: 2D canvas context unavailable');

    // Soft radial volumetric core glow (no hard edges, lets the 3D Apex Star read crisply)
    const core = ctx.createRadialGradient(half, half, 0, half, half, half);
    core.addColorStop(0.0, 'rgba(255, 250, 232, 0.55)');
    core.addColorStop(0.18, 'rgba(255, 228, 165, 0.32)');
    core.addColorStop(0.45, 'rgba(245, 198, 118, 0.10)');
    core.addColorStop(0.78, 'rgba(180, 150, 220, 0.02)');
    core.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, size, size);

    // Smooth feathery god-rays (pixel-level angular modulation for silky zero-artifact rays)
    const img = ctx.getImageData(0, 0, size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x - half) / half;
        const dy = (y - half) / half;
        const r = Math.hypot(dx, dy);
        if (r >= 1) continue;
        const a = Math.atan2(dy, dx);
        const primary = Math.pow(Math.max(0, Math.cos(a * 4)), 14);
        const secondary = Math.pow(Math.max(0, Math.cos((a + Math.PI / 8) * 4)), 22) * 0.55;
        const rays = (primary + secondary) * Math.pow(1 - r, 2.2) * Math.min(1, r * 4.5);
        const idx = (y * size + x) * 4;
        data[idx] = Math.min(255, data[idx] + Math.round(rays * 175));
        data[idx + 1] = Math.min(255, data[idx + 1] + Math.round(rays * 155));
        data[idx + 2] = Math.min(255, data[idx + 2] + Math.round(rays * 105));
        data[idx + 3] = Math.min(255, data[idx + 3] + Math.round(rays * 140));
      }
    }
    ctx.putImageData(img, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }
}
