import * as THREE from 'three';
import { isMemoryStarUnlocked, type MemoryStar } from '../config/memories';

export interface HoveredStarInfo {
  star: MemoryStar;
  unlocked: boolean;
  screenX: number;
  screenY: number;
}

interface StarBeaconNode {
  star: MemoryStar;
  unlocked: boolean;
  root: THREE.Group;
  hitMesh: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  coreMesh: THREE.Mesh<THREE.OctahedronGeometry, THREE.MeshBasicMaterial>;
  flareSprite: THREE.Sprite;
  flareMaterial: THREE.SpriteMaterial;
  haloSprite: THREE.Sprite;
  haloMaterial: THREE.SpriteMaterial;
  basePos: THREE.Vector3;
  phase: number;
}

const MAX_CONSTELLATION_STARS = 24;
const RAYCAST_INTERVAL_MS = 45; // Throttled ~22 Hz on tiny star hit-spheres -> zero FPS impact

/**
 * 3D Living Memory Constellation Layer ("Vũ Trụ Kỷ Niệm của Hổ Con").
 * Renders interactive Unlocked (rose-gold flare) & Time-Capsule Locked
 * (icy-lavender crystal + lock halo) Star Beacons connected by delicate
 * translucent golden constellation lines.
 */
export class ConstellationSystem {
  readonly group = new THREE.Group();

  private readonly flareTexture: THREE.CanvasTexture;
  private readonly lockHaloTexture: THREE.CanvasTexture;
  private readonly hitGeometry: THREE.SphereGeometry;
  private readonly hitMaterial: THREE.MeshBasicMaterial;
  private readonly unlockedCoreGeo: THREE.OctahedronGeometry;
  private readonly lockedCoreGeo: THREE.OctahedronGeometry;

  private readonly lineGeometry: THREE.BufferGeometry;
  private readonly linePositions = new Float32Array(MAX_CONSTELLATION_STARS * 3);
  private readonly linePosAttr: THREE.BufferAttribute;
  private readonly lineMaterial: THREE.LineBasicMaterial;
  private readonly constellationLine: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;

  private readonly nodes: StarBeaconNode[] = [];
  private readonly hitMeshes: THREE.Object3D[] = [];

  // Zero-allocation scratch objects for throttled raycasting & screen projection
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly projected = new THREE.Vector3();

  private visible = false;
  private fadeAlpha = 0;
  private orbitAngle = 0;
  private activeStarId: string | null = null;
  private hoveredStarId: string | null = null;
  private lastRaycastMs = 0;

  constructor(initialMemories: readonly MemoryStar[] = []) {
    this.group.name = 'MemoryConstellationSystem';
    this.group.visible = false;

    this.flareTexture = this.createStarFlareTexture();
    this.lockHaloTexture = this.createLockHaloTexture();

    this.hitGeometry = new THREE.SphereGeometry(0.82, 8, 8);
    this.hitMaterial = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    this.unlockedCoreGeo = new THREE.OctahedronGeometry(0.22, 1);
    this.lockedCoreGeo = new THREE.OctahedronGeometry(0.28, 0);

    // Pre-allocated translucent golden constellation line
    this.lineGeometry = new THREE.BufferGeometry();
    this.linePosAttr = new THREE.BufferAttribute(this.linePositions, 3);
    this.linePosAttr.setUsage(THREE.DynamicDrawUsage);
    this.lineGeometry.setAttribute('position', this.linePosAttr);
    this.lineGeometry.setDrawRange(0, 0);

    this.lineMaterial = new THREE.LineBasicMaterial({
      color: new THREE.Color('#e5b96f'),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.constellationLine = new THREE.Line(this.lineGeometry, this.lineMaterial);
    this.constellationLine.frustumCulled = false;
    this.constellationLine.renderOrder = 3;
    this.group.add(this.constellationLine);

    if (initialMemories.length > 0) {
      this.setMemories(initialMemories);
    }
  }

  get isVisible(): boolean {
    return this.visible;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) {
      this.group.visible = true;
    } else {
      this.hoveredStarId = null;
    }
  }

  setActiveStar(starId: string | null): void {
    this.activeStarId = starId;
  }

  /** Rebuilds star beacons when memories list changes (e.g. session custom hologram pinned). */
  setMemories(memories: readonly MemoryStar[]): void {
    this.clearNodes();
    const nowMs = Date.now();
    const count = Math.min(memories.length, MAX_CONSTELLATION_STARS);

    for (let i = 0; i < count; i++) {
      const star = memories[i];
      const unlocked = isMemoryStarUnlocked(star, nowMs);
      const root = new THREE.Group();
      root.name = `MemoryStar_${star.id}`;

      const basePos = new THREE.Vector3(
        Math.sin(star.arcAngle) * star.arcRadius,
        star.arcHeight,
        Math.cos(star.arcAngle) * star.arcRadius * 0.62,
      );
      root.position.copy(basePos);

      // Invisible generous hit target for effortless hover/click
      const hitMesh = new THREE.Mesh(this.hitGeometry, this.hitMaterial);
      hitMesh.userData.starIndex = i;
      root.add(hitMesh);

      // Core gem / star heart
      const coreMat = new THREE.MeshBasicMaterial({
        color: unlocked ? new THREE.Color('#fff2dc') : new THREE.Color('#cdd8ff'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const coreMesh = new THREE.Mesh(
        unlocked ? this.unlockedCoreGeo : this.lockedCoreGeo,
        coreMat,
      );
      root.add(coreMesh);

      // Star flare sprite
      const flareMaterial = new THREE.SpriteMaterial({
        map: this.flareTexture,
        color: unlocked ? new THREE.Color('#f7b59e') : new THREE.Color('#a9bcff'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const flareSprite = new THREE.Sprite(flareMaterial);
      const flareScale = unlocked ? 2.5 : 1.7;
      flareSprite.scale.set(flareScale, flareScale, 1);
      flareSprite.renderOrder = 4;
      root.add(flareSprite);

      // Outer aura (warm rose-gold glow for unlocked; icy-lavender lock halo ring for locked capsules)
      const haloMaterial = new THREE.SpriteMaterial({
        map: unlocked ? this.flareTexture : this.lockHaloTexture,
        color: unlocked ? new THREE.Color('#e5b96f') : new THREE.Color('#c8baff'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const haloSprite = new THREE.Sprite(haloMaterial);
      const haloScale = unlocked ? 3.8 : 2.35;
      haloSprite.scale.set(haloScale, haloScale, 1);
      haloSprite.renderOrder = 4;
      root.add(haloSprite);

      this.group.add(root);
      this.hitMeshes.push(hitMesh);
      this.nodes.push({
        star,
        unlocked,
        root,
        hitMesh,
        coreMesh,
        flareSprite,
        flareMaterial,
        haloSprite,
        haloMaterial,
        basePos,
        phase: i * 1.37,
      });
    }

    this.lineGeometry.setDrawRange(0, count);
  }

  /** Animates constellation orbit, pulsing rose-gold / icy-crystal beacons, and line positions. */
  update(delta: number, elapsed: number): void {
    const targetAlpha = this.visible ? 1 : 0;
    this.fadeAlpha += (targetAlpha - this.fadeAlpha) * (1 - Math.exp(-delta * 6));

    if (!this.visible && this.fadeAlpha < 0.01) {
      this.fadeAlpha = 0;
      this.group.visible = false;
      return;
    }

    this.group.visible = true;
    this.orbitAngle += delta * 0.045;
    const cosO = Math.cos(this.orbitAngle);
    const sinO = Math.sin(this.orbitAngle);

    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      const bob = Math.sin(elapsed * 1.15 + node.phase) * 0.16;

      // Gentle orbital drift around central sculpture
      const bx = node.basePos.x;
      const bz = node.basePos.z;
      const wx = bx * cosO + bz * sinO;
      const wy = node.basePos.y + bob;
      const wz = -bx * sinO + bz * cosO;

      node.root.position.set(wx, wy, wz);
      this.linePositions[i * 3] = wx;
      this.linePositions[i * 3 + 1] = wy;
      this.linePositions[i * 3 + 2] = wz;

      const isHovered = this.hoveredStarId === node.star.id;
      const isActive = this.activeStarId === node.star.id;
      const boost = isActive ? 1.42 : isHovered ? 1.26 : 1.0;

      if (node.unlocked) {
        const pulse = (1 + 0.14 * Math.sin(elapsed * 2.4 + node.phase)) * boost;
        node.coreMesh.rotation.y = elapsed * 0.8 + node.phase;
        node.coreMesh.scale.setScalar(pulse);
        (node.coreMesh.material as THREE.MeshBasicMaterial).opacity = 0.92 * this.fadeAlpha;

        node.flareSprite.scale.set(2.55 * pulse, 2.55 * pulse, 1);
        node.flareMaterial.opacity = (isActive ? 0.95 : 0.78) * this.fadeAlpha;

        node.haloSprite.scale.set(3.9 * boost, 3.9 * boost, 1);
        node.haloMaterial.opacity = (isHovered || isActive ? 0.42 : 0.24) * this.fadeAlpha;
      } else {
        // Ethereal icy-lavender crystal shimmer + slowly rotating lock halo
        const shimmer = (1 + 0.08 * Math.sin(elapsed * 3.1 + node.phase)) * boost;
        node.coreMesh.rotation.y = elapsed * 1.15 + node.phase;
        node.coreMesh.rotation.x = Math.sin(elapsed * 0.7 + node.phase) * 0.35;
        node.coreMesh.scale.setScalar(shimmer);
        (node.coreMesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * this.fadeAlpha;

        node.flareSprite.scale.set(1.75 * shimmer, 1.75 * shimmer, 1);
        node.flareMaterial.opacity = 0.55 * this.fadeAlpha;

        node.haloMaterial.rotation = -elapsed * 0.32 + node.phase;
        node.haloSprite.scale.set(2.35 * boost, 2.35 * boost, 1);
        node.haloMaterial.opacity = (isHovered || isActive ? 0.85 : 0.58) * this.fadeAlpha;
      }
    }

    this.linePosAttr.needsUpdate = true;
    this.lineMaterial.opacity = 0.26 * this.fadeAlpha;
  }

  /** Throttled hover raycast on star beacons only; returns hovered star + screen coordinates. */
  pickHover(
    ndcX: number,
    ndcY: number,
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
    force = false,
  ): HoveredStarInfo | null {
    if (!this.visible || this.fadeAlpha < 0.15 || this.hitMeshes.length === 0) {
      this.hoveredStarId = null;
      return null;
    }

    const now = performance.now();
    if (!force && now - this.lastRaycastMs < RAYCAST_INTERVAL_MS) {
      return this.getHoveredInfo(camera, viewportWidth, viewportHeight);
    }
    this.lastRaycastMs = now;

    this.ndc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.ndc, camera);
    const hits = this.raycaster.intersectObjects(this.hitMeshes, false);

    if (hits.length === 0) {
      this.hoveredStarId = null;
      return null;
    }

    const idx = hits[0].object.userData.starIndex as number;
    const node = this.nodes[idx];
    if (!node) {
      this.hoveredStarId = null;
      return null;
    }

    // Re-evaluate time-capsule unlock live in case midnight crossed while watching!
    node.unlocked = isMemoryStarUnlocked(node.star);
    this.hoveredStarId = node.star.id;
    return this.projectNode(node, camera, viewportWidth, viewportHeight);
  }

  /** Immediate raycast used on click so clicks never miss between throttled hover ticks. */
  pickClick(
    ndcX: number,
    ndcY: number,
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
  ): HoveredStarInfo | null {
    return this.pickHover(ndcX, ndcY, camera, viewportWidth, viewportHeight, true);
  }

  clearHover(): void {
    this.hoveredStarId = null;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.clearNodes();
    this.lineGeometry.dispose();
    this.lineMaterial.dispose();
    this.hitGeometry.dispose();
    this.hitMaterial.dispose();
    this.unlockedCoreGeo.dispose();
    this.lockedCoreGeo.dispose();
    this.flareTexture.dispose();
    this.lockHaloTexture.dispose();
    this.group.clear();
  }

  private getHoveredInfo(
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
  ): HoveredStarInfo | null {
    if (!this.hoveredStarId) return null;
    const node = this.nodes.find((n) => n.star.id === this.hoveredStarId);
    return node ? this.projectNode(node, camera, viewportWidth, viewportHeight) : null;
  }

  private projectNode(
    node: StarBeaconNode,
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
  ): HoveredStarInfo {
    this.projected.copy(node.root.position).project(camera);
    const screenX = (this.projected.x * 0.5 + 0.5) * viewportWidth;
    const screenY = (-this.projected.y * 0.5 + 0.5) * viewportHeight;
    return {
      star: node.star,
      unlocked: node.unlocked,
      screenX,
      screenY,
    };
  }

  private clearNodes(): void {
    for (const node of this.nodes) {
      node.root.removeFromParent();
      (node.coreMesh.material as THREE.Material).dispose();
      node.flareMaterial.dispose();
      node.haloMaterial.dispose();
      node.root.clear();
    }
    this.nodes.length = 0;
    this.hitMeshes.length = 0;
  }

  private createStarFlareTexture(): THREE.CanvasTexture {
    const size = 128;
    const half = size / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('ConstellationSystem: 2D canvas unavailable');

    const radial = ctx.createRadialGradient(half, half, 0, half, half, half);
    radial.addColorStop(0.0, 'rgba(255, 253, 246, 1)');
    radial.addColorStop(0.18, 'rgba(255, 226, 178, 0.72)');
    radial.addColorStop(0.48, 'rgba(242, 172, 168, 0.18)');
    radial.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, size, size);

    // Crisp 4-point star flare spikes
    ctx.save();
    ctx.translate(half, half);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 2; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      const spike = ctx.createLinearGradient(-half, 0, half, 0);
      spike.addColorStop(0, 'rgba(255, 245, 225, 0)');
      spike.addColorStop(0.42, 'rgba(255, 245, 225, 0.35)');
      spike.addColorStop(0.5, 'rgba(255, 255, 250, 0.95)');
      spike.addColorStop(0.58, 'rgba(255, 245, 225, 0.35)');
      spike.addColorStop(1, 'rgba(255, 245, 225, 0)');
      ctx.fillStyle = spike;
      ctx.beginPath();
      ctx.ellipse(0, 0, half * 0.95, 2.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  private createLockHaloTexture(): THREE.CanvasTexture {
    const size = 128;
    const half = size / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('ConstellationSystem: 2D canvas unavailable');

    // Dashed crystalline time-capsule lock halo ring + 4 diamond nodes
    ctx.save();
    ctx.translate(half, half);
    ctx.strokeStyle = 'rgba(210, 222, 255, 0.85)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(229, 185, 111, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 35, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(235, 242, 255, 0.95)';
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 44, Math.sin(a) * 44, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }
}
