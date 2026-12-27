import * as THREE from 'three';
import gsap from 'gsap';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { HEART_CENTER, PHOTO_CENTER } from './ParticleSystem';

export type CameraPresetName =
  | 'introGalaxy'
  | 'heroTreeLeft'
  | 'photoHologram'
  | 'heartCloseup'
  | 'apexWish'
  | 'finaleWide';

export interface CameraPreset {
  position: readonly [number, number, number];
  target: readonly [number, number, number];
  duration?: number;
  ease?: string;
}

export const CAMERA_PRESETS: Record<CameraPresetName, CameraPreset> = {
  introGalaxy: {
    position: [0, 11.5, 31],
    target: [0, 0.4, 0],
    duration: 2.3,
  },
  heroTreeLeft: {
    position: [5.2, 3.8, 28.5],
    target: [3.6, -0.2, 0],
    duration: 2.3,
  },
  photoHologram: {
    position: [2.6, PHOTO_CENTER.y + 0.35, 22.5],
    target: [2.6, PHOTO_CENTER.y, 0],
    duration: 2.2,
  },
  heartCloseup: {
    position: [3.4, HEART_CENTER.y + 1.0, 20.2],
    target: [2.7, HEART_CENTER.y, 0],
    duration: 2.2,
  },
  apexWish: {
    position: [4.8, 3.4, 24.0],
    target: [3.1, 1.6, 0],
    duration: 2.1,
  },
  finaleWide: {
    position: [4.2, 4.8, 30.5],
    target: [2.5, -0.3, 0],
    duration: 2.4,
  },
};

export interface CameraTransitionOptions {
  duration?: number;
  ease?: string;
  immediate?: boolean;
}

/**
 * GSAP-driven camera choreography paired with OrbitControls.
 * Smoothly interpolates camera.position & controls.target across named presets,
 * adds subtle idle breathing sway, and cleanly pauses whenever the user drags.
 */
export class CameraDirector {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;

  private activeTween: gsap.core.Timeline | null = null;
  private userDragging = false;
  private swayCooldown = 0;
  private swayElapsed = 0;
  private prevSwayX = 0;
  private prevSwayY = 0;
  private currentPreset: CameraPresetName = 'finaleWide';

  // Zero-allocation scratch vectors for subtle camera-right / camera-up sway
  private readonly rightAxis = new THREE.Vector3();
  private readonly upAxis = new THREE.Vector3();
  private readonly forwardAxis = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera, controls: OrbitControls, initialPreset: CameraPresetName = 'finaleWide') {
    this.camera = camera;
    this.controls = controls;
    this.currentPreset = initialPreset;

    this.goTo(initialPreset, { immediate: true });

    this.controls.addEventListener('start', this.handleControlStart);
    this.controls.addEventListener('end', this.handleControlEnd);
  }

  get preset(): CameraPresetName {
    return this.currentPreset;
  }

  get isTransitioning(): boolean {
    return this.activeTween !== null;
  }

  /** Enables or disables gentle panoramic OrbitControls auto-rotation (Chapter 5 finale). */
  setPanoramicOrbit(enabled: boolean): void {
    this.controls.autoRotate = enabled;
    this.controls.autoRotateSpeed = 0.48;
  }

  goTo(name: CameraPresetName, options: CameraTransitionOptions = {}): void {
    const preset = CAMERA_PRESETS[name];
    this.currentPreset = name;
    this.cancelTransition();
    this.resetSwayOffset();

    const [px, py, pz] = preset.position;
    const [tx, ty, tz] = preset.target;

    if (options.immediate) {
      this.camera.position.set(px, py, pz);
      this.controls.target.set(tx, ty, tz);
      this.controls.update();
      return;
    }

    const duration = options.duration ?? preset.duration ?? 2.2;
    const ease = options.ease ?? preset.ease ?? 'power3.inOut';

    this.activeTween = gsap
      .timeline({
        onComplete: () => {
          this.activeTween = null;
          this.swayElapsed = 0;
          this.prevSwayX = 0;
          this.prevSwayY = 0;
        },
      })
      .to(this.camera.position, { x: px, y: py, z: pz, duration, ease }, 0)
      .to(this.controls.target, { x: tx, y: ty, z: tz, duration, ease }, 0);
  }

  /** Applies subtle cinematic idle sway without fighting OrbitControls or GSAP tweens. */
  update(delta: number): void {
    if (this.userDragging || this.activeTween !== null) {
      return;
    }
    if (this.swayCooldown > 0) {
      this.swayCooldown = Math.max(0, this.swayCooldown - delta);
      return;
    }

    this.swayElapsed += delta;
    const fadeIn = Math.min(1, this.swayElapsed / 2.0);
    const swayX = Math.sin(this.swayElapsed * 0.34) * 0.42 * fadeIn;
    const swayY = Math.sin(this.swayElapsed * 0.23) * 0.2 * fadeIn;

    const dx = swayX - this.prevSwayX;
    const dy = swayY - this.prevSwayY;
    this.prevSwayX = swayX;
    this.prevSwayY = swayY;

    if (Math.abs(dx) > 1e-6 || Math.abs(dy) > 1e-6) {
      this.camera.getWorldDirection(this.forwardAxis);
      this.rightAxis.crossVectors(this.forwardAxis, this.camera.up).normalize();
      this.upAxis.crossVectors(this.rightAxis, this.forwardAxis).normalize();

      this.camera.position.addScaledVector(this.rightAxis, dx);
      this.camera.position.addScaledVector(this.upAxis, dy);
    }
  }

  dispose(): void {
    this.cancelTransition();
    this.controls.removeEventListener('start', this.handleControlStart);
    this.controls.removeEventListener('end', this.handleControlEnd);
  }

  private cancelTransition(): void {
    if (this.activeTween) {
      this.activeTween.kill();
      this.activeTween = null;
    }
  }

  private resetSwayOffset(): void {
    this.prevSwayX = 0;
    this.prevSwayY = 0;
    this.swayElapsed = 0;
  }

  private readonly handleControlStart = (): void => {
    this.userDragging = true;
    this.cancelTransition();
    this.resetSwayOffset();
  };

  private readonly handleControlEnd = (): void => {
    this.userDragging = false;
    // Brief calm window after user finishes dragging before idle sway resumes
    this.swayCooldown = 2.5;
    this.resetSwayOffset();
  };
}
