import * as THREE from 'three';
import shootingStarVertexShader from './shaders/shootingStarVertex.glsl?raw';
import shootingStarFragmentShader from './shaders/shootingStarFragment.glsl?raw';

const POOL_SIZE = 3;
const MIN_SPAWN_DELAY = 4.0;
const MAX_SPAWN_DELAY = 7.0;

interface PooledStreak {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  alphaUniform: THREE.IUniform<number>;
  active: boolean;
  age: number;
  duration: number;
  speed: number;
  length: number;
  thickness: number;
  position: THREE.Vector3;
  direction: THREE.Vector3;
}

/**
 * Object-pooled background Shooting Star system (max 3 active streaks,
 * zero runtime allocations in `update()`).
 */
export class ShootingStarSystem {
  readonly group = new THREE.Group();

  private readonly geometry: THREE.PlaneGeometry;
  private readonly pool: PooledStreak[] = [];
  private nextSpawnIn = 2.4;

  // Pre-allocated scratch math objects (zero GC per frame)
  private readonly toCamera = new THREE.Vector3();
  private readonly sideAxis = new THREE.Vector3();
  private readonly normalAxis = new THREE.Vector3();
  private readonly basis = new THREE.Matrix4();
  private readonly headOffset = new THREE.Vector3();

  constructor() {
    this.group.name = 'ShootingStarSystem';
    // Shared unit quad; stretched per streak along local +X (head) / -X (tail)
    this.geometry = new THREE.PlaneGeometry(1, 1);

    const headColor = new THREE.Color('#fff5d6');
    const tailColor = new THREE.Color('#8fd3ff');

    for (let i = 0; i < POOL_SIZE; i++) {
      const alphaUniform: THREE.IUniform<number> = { value: 0 };
      const material = new THREE.ShaderMaterial({
        name: `ShootingStarMaterial_${i}`,
        vertexShader: shootingStarVertexShader,
        fragmentShader: shootingStarFragmentShader,
        uniforms: {
          uAlpha: alphaUniform,
          uHeadColor: { value: headColor.clone() },
          uTailColor: { value: tailColor.clone() },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.Mesh(this.geometry, material);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 1;
      this.group.add(mesh);

      this.pool.push({
        mesh,
        alphaUniform,
        active: false,
        age: 0,
        duration: 1.4,
        speed: 95,
        length: 22,
        thickness: 0.7,
        position: new THREE.Vector3(),
        direction: new THREE.Vector3(1, -0.35, 0).normalize(),
      });
    }
  }

  update(delta: number, camera: THREE.Camera): void {
    this.nextSpawnIn -= delta;
    if (this.nextSpawnIn <= 0) {
      this.spawnOne();
      this.nextSpawnIn = MIN_SPAWN_DELAY + Math.random() * (MAX_SPAWN_DELAY - MIN_SPAWN_DELAY);
    }

    for (let i = 0; i < this.pool.length; i++) {
      const streak = this.pool[i];
      if (!streak.active) continue;

      streak.age += delta;
      if (streak.age >= streak.duration) {
        streak.active = false;
        streak.mesh.visible = false;
        streak.alphaUniform.value = 0;
        continue;
      }

      // Advance meteor head along its trajectory
      streak.position.addScaledVector(streak.direction, streak.speed * delta);

      // Smooth fade-in and exponential tail fade-out
      const t = streak.age / streak.duration;
      const fadeIn = Math.min(1, t / 0.14);
      const fadeOut = 1 - Math.max(0, (t - 0.35) / 0.65);
      streak.alphaUniform.value = fadeIn * fadeOut * fadeOut;

      // Billboard streak quad around its travel axis toward the camera (zero allocations)
      this.toCamera.subVectors(camera.position, streak.position).normalize();
      this.sideAxis.crossVectors(this.toCamera, streak.direction);
      if (this.sideAxis.lengthSq() < 1e-5) {
        this.sideAxis.set(0, 1, 0);
      } else {
        this.sideAxis.normalize();
      }
      this.normalAxis.crossVectors(streak.direction, this.sideAxis).normalize();

      this.basis.makeBasis(streak.direction, this.sideAxis, this.normalAxis);
      streak.mesh.quaternion.setFromRotationMatrix(this.basis);

      // Center quad behind the head so uv.x = 1 sits at streak.position
      this.headOffset.copy(streak.direction).multiplyScalar(-streak.length * 0.5);
      streak.mesh.position.copy(streak.position).add(this.headOffset);
      streak.mesh.scale.set(streak.length, streak.thickness, 1);
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].mesh.material.dispose();
    }
    this.geometry.dispose();
    this.group.clear();
  }

  private spawnOne(): void {
    let slot: PooledStreak | null = null;
    for (let i = 0; i < this.pool.length; i++) {
      if (!this.pool[i].active) {
        slot = this.pool[i];
        break;
      }
    }
    if (!slot) return;

    const fromLeft = Math.random() < 0.5;
    const startX = fromLeft ? -(65 + Math.random() * 55) : 65 + Math.random() * 55;
    const startY = 18 + Math.random() * 44;
    const startZ = -(95 + Math.random() * 85);

    slot.position.set(startX, startY, startZ);
    slot.direction
      .set(
        (fromLeft ? 1 : -1) * (0.85 + Math.random() * 0.35),
        -(0.28 + Math.random() * 0.35),
        (Math.random() - 0.5) * 0.2,
      )
      .normalize();

    slot.age = 0;
    slot.duration = 1.05 + Math.random() * 0.65;
    slot.speed = 88 + Math.random() * 52;
    slot.length = 16 + Math.random() * 14;
    slot.thickness = 0.55 + Math.random() * 0.35;
    slot.active = true;
    slot.mesh.visible = true;
    slot.alphaUniform.value = 0;
  }
}
