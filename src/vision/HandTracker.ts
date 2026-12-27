import type { HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';

export type HandGestureId = 'none' | 'open_palm' | 'closed_fist' | 'peace_sign' | 'gravity_wand';
export type MorphGestureId = 'open_palm' | 'closed_fist' | 'peace_sign';
export type HandWandMode = 'idle' | 'scatter' | 'vortex';

export interface HandTrackerFrame {
  handDetected: boolean;
  gesture: HandGestureId;
  gestureLabel: string;
  /** 0..1 progress toward the 450ms debounce hold threshold for morph gestures. */
  holdProgress: number;
  /** True when the user is pointing or pinching to stir 3D stardust sand. */
  wandActive: boolean;
  wandMode: HandWandMode;
  /** Mirrored NDC coordinates [-1..1] for smooth 60 FPS lerping in GalaxyEngine. */
  ndcX: number;
  ndcY: number;
  /** Relative depth proxy [-1..1] derived from landmark z. */
  depthZ: number;
  /** Raw 21 landmarks (already mirrored in X) for the minimalist PiP skeleton canvas. */
  landmarks: readonly { x: number; y: number }[] | null;
}

export interface HandTrackerCallbacks {
  onFrame: (frame: HandTrackerFrame) => void;
  onConfirmedGesture: (gesture: MorphGestureId) => void;
}

export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const INFERENCE_INTERVAL_MS = 50; // ~20 FPS decoupled from 60 FPS WebGL loop
const HOLD_CONFIRM_MS = 450;

const WASM_ROOT = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

interface ClassificationResult {
  gesture: HandGestureId;
  label: string;
  wandActive: boolean;
  wandMode: HandWandMode;
  pointerLandmark: { x: number; y: number; z: number };
}

function classifyHand(lm: readonly NormalizedLandmark[]): ClassificationResult {
  const wrist = lm[0];
  const thumbMcp = lm[2];
  const thumbIp = lm[3];
  const thumbTip = lm[4];
  const indexMcp = lm[5];
  const indexPip = lm[6];
  const indexTip = lm[8];
  const middleMcp = lm[9];
  const middlePip = lm[10];
  const middleTip = lm[12];
  const ringMcp = lm[13];
  const ringPip = lm[14];
  const ringTip = lm[16];
  const pinkyMcp = lm[17];
  const pinkyPip = lm[18];
  const pinkyTip = lm[20];

  const palmScale = Math.max(dist2D(wrist, middleMcp), 0.04);

  const isExtended = (tip: NormalizedLandmark, pip: NormalizedLandmark, mcp: NormalizedLandmark) =>
    dist2D(tip, wrist) > dist2D(pip, wrist) * 1.14 && dist2D(tip, mcp) > palmScale * 0.4;

  const isCurled = (tip: NormalizedLandmark, pip: NormalizedLandmark) =>
    dist2D(tip, wrist) < dist2D(pip, wrist) * 1.07;

  const indexExt = isExtended(indexTip, indexPip, indexMcp);
  const middleExt = isExtended(middleTip, middlePip, middleMcp);
  const ringExt = isExtended(ringTip, ringPip, ringMcp);
  const pinkyExt = isExtended(pinkyTip, pinkyPip, pinkyMcp);

  const indexCurled = isCurled(indexTip, indexPip);
  const middleCurled = isCurled(middleTip, middlePip);
  const ringCurled = isCurled(ringTip, ringPip);
  const pinkyCurled = isCurled(pinkyTip, pinkyPip);

  const thumbSpread =
    dist2D(thumbTip, indexMcp) > palmScale * 0.54 &&
    dist2D(thumbTip, pinkyMcp) > dist2D(thumbIp, pinkyMcp) * 1.04 &&
    dist2D(thumbTip, thumbMcp) > palmScale * 0.34;

  const pinchDist = dist2D(thumbTip, indexTip);
  const isPinching = pinchDist < palmScale * 0.38 && !indexCurled;

  // Palm center fallback pointer
  const palmCenter = {
    x: (wrist.x + middleMcp.x) * 0.5,
    y: (wrist.y + middleMcp.y) * 0.5,
    z: (wrist.z + middleMcp.z) * 0.5,
  };

  // 1. Open Palm (5 fingers spread) -> Disperse into Galaxy / Supernova
  if (indexExt && middleExt && ringExt && pinkyExt && thumbSpread) {
    return {
      gesture: 'open_palm',
      label: 'Xòe tay · Bung thiên hà',
      wandActive: false,
      wandMode: 'idle',
      pointerLandmark: palmCenter,
    };
  }

  // 2. Peace Sign (index + middle extended, ring + pinky curled) -> Christmas Tree
  if (
    indexExt &&
    middleExt &&
    ringCurled &&
    pinkyCurled &&
    dist2D(indexTip, middleTip) > palmScale * 0.24
  ) {
    return {
      gesture: 'peace_sign',
      label: 'Chữ V · Cây thông Noel',
      wandActive: false,
      wandMode: 'idle',
      pointerLandmark: palmCenter,
    };
  }

  // 3. Closed Fist (all 4 fingers curled tightly, not pinching) -> Cosmic Heart
  if (indexCurled && middleCurled && ringCurled && pinkyCurled && !isPinching) {
    return {
      gesture: 'closed_fist',
      label: 'Nắm tay · Kết tụ trái tim',
      wandActive: false,
      wandMode: 'idle',
      pointerLandmark: palmCenter,
    };
  }

  // 4a. Pinch Move -> Luminous Gravity Wand (Vortex pull)
  if (isPinching) {
    return {
      gesture: 'gravity_wand',
      label: 'Chụm tay · Hố đen hấp dẫn',
      wandActive: true,
      wandMode: 'vortex',
      pointerLandmark: {
        x: (thumbTip.x + indexTip.x) * 0.5,
        y: (thumbTip.y + indexTip.y) * 0.5,
        z: (thumbTip.z + indexTip.z) * 0.5,
      },
    };
  }

  // 4b. Index Point -> Luminous Gravity Wand (Stardust scatter/stir)
  if (indexExt && middleCurled && ringCurled && pinkyCurled) {
    return {
      gesture: 'gravity_wand',
      label: 'Đũa phép · Khuấy bụi sao',
      wandActive: true,
      wandMode: 'scatter',
      pointerLandmark: {
        x: indexTip.x,
        y: indexTip.y,
        z: indexTip.z,
      },
    };
  }

  return {
    gesture: 'none',
    label: 'Đang theo dõi bàn tay…',
    wandActive: false,
    wandMode: 'idle',
    pointerLandmark: palmCenter,
  };
}

function isMorphGesture(gesture: HandGestureId): gesture is MorphGestureId {
  return gesture === 'open_palm' || gesture === 'closed_fist' || gesture === 'peace_sign';
}

/**
 * Lazily-loaded MediaPipe Hand Gesture Controller.
 * Strictly dynamic-imports `@mediapipe/tasks-vision` ONLY when `start()` is invoked,
 * runs inference throttled at ~20 FPS (50ms), and guarantees immediate camera LED shutoff on `stop()`.
 */
export class HandTracker {
  private readonly callbacks: HandTrackerCallbacks;

  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private timerId: number | null = null;
  private stopped = false;
  private lastVideoTime = -1;

  // 450ms debounce state
  private candidateGesture: MorphGestureId | null = null;
  private candidateSince = 0;
  private candidateConfirmed = false;

  // Reusable landmark array to keep GC minimal during 20 FPS inference
  private readonly mirroredLandmarks: { x: number; y: number }[] = Array.from({ length: 21 }, () => ({
    x: 0,
    y: 0,
  }));

  constructor(callbacks: HandTrackerCallbacks) {
    this.callbacks = callbacks;
  }

  /** Starts webcam capture (320x240) and dynamically loads MediaPipe HandLandmarker. */
  async start(videoElement: HTMLVideoElement): Promise<void> {
    this.stopped = false;
    this.video = videoElement;

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Trình duyệt không hỗ trợ truy cập Camera.');
    }

    // 1. Request low-res 320x240 webcam feed first for immediate user feedback
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 320 },
        height: { ideal: 240 },
        facingMode: 'user',
        frameRate: { ideal: 24, max: 30 },
      },
      audio: false,
    });

    if (this.stopped) {
      this.stopStreamTracks(stream);
      return;
    }

    this.stream = stream;
    videoElement.srcObject = stream;
    videoElement.muted = true;
    videoElement.playsInline = true;
    await videoElement.play();

    // 2. Dynamically load @mediapipe/tasks-vision WASM + float16 hand landmarker
    const visionModule = await import('@mediapipe/tasks-vision');
    if (this.stopped) {
      this.stop();
      return;
    }

    const fileset = await visionModule.FilesetResolver.forVisionTasks(WASM_ROOT);
    if (this.stopped) {
      this.stop();
      return;
    }

    let landmarker: HandLandmarker;
    try {
      landmarker = await visionModule.HandLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: HAND_MODEL_URL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
    } catch {
      // Graceful fallback to CPU delegate if GPU delegate fails on older drivers
      landmarker = await visionModule.HandLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: HAND_MODEL_URL,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      });
    }

    if (this.stopped) {
      landmarker.close();
      this.stop();
      return;
    }

    this.landmarker = landmarker;
    this.scheduleNextTick();
  }

  /** Immediately cancels inference timer, closes landmarker, and stops all webcam tracks. */
  stop(): void {
    this.stopped = true;

    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }

    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // Ignore close errors during teardown
      }
      this.landmarker = null;
    }

    if (this.stream) {
      this.stopStreamTracks(this.stream);
      this.stream = null;
    }

    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
      this.video = null;
    }

    this.lastVideoTime = -1;
    this.candidateGesture = null;
    this.candidateConfirmed = false;
  }

  private stopStreamTracks(stream: MediaStream): void {
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }

  private scheduleNextTick(): void {
    if (this.stopped) return;
    this.timerId = window.setTimeout(this.runInferenceStep, INFERENCE_INTERVAL_MS);
  }

  private readonly runInferenceStep = (): void => {
    if (this.stopped || !this.landmarker || !this.video) return;

    const video = this.video;
    if (video.readyState >= 2 && video.videoWidth > 0 && video.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = video.currentTime;
      const now = performance.now();

      try {
        const result = this.landmarker.detectForVideo(video, now);
        const landmarks = result.landmarks?.[0];

        if (!landmarks || landmarks.length < 21) {
          this.resetDebounce();
          this.callbacks.onFrame({
            handDetected: false,
            gesture: 'none',
            gestureLabel: 'Đưa tay trước camera…',
            holdProgress: 0,
            wandActive: false,
            wandMode: 'idle',
            ndcX: 0,
            ndcY: 0,
            depthZ: 0,
            landmarks: null,
          });
        } else {
          // Copy mirrored X coordinates into pre-allocated array for PiP rendering
          for (let i = 0; i < 21; i++) {
            this.mirroredLandmarks[i].x = 1 - landmarks[i].x;
            this.mirroredLandmarks[i].y = landmarks[i].y;
          }

          const classified = classifyHand(landmarks);
          const mirroredX = 1 - classified.pointerLandmark.x;
          const ndcX = mirroredX * 2 - 1;
          const ndcY = -(classified.pointerLandmark.y * 2 - 1);
          const depthZ = Math.max(-1, Math.min(1, -classified.pointerLandmark.z * 4));

          let holdProgress = 0;
          if (isMorphGesture(classified.gesture)) {
            if (this.candidateGesture !== classified.gesture) {
              this.candidateGesture = classified.gesture;
              this.candidateSince = now;
              this.candidateConfirmed = false;
            }
            const heldMs = now - this.candidateSince;
            holdProgress = Math.min(1, heldMs / HOLD_CONFIRM_MS);

            if (heldMs >= HOLD_CONFIRM_MS && !this.candidateConfirmed) {
              this.candidateConfirmed = true;
              this.callbacks.onConfirmedGesture(classified.gesture);
            }
          } else {
            this.resetDebounce();
          }

          this.callbacks.onFrame({
            handDetected: true,
            gesture: classified.gesture,
            gestureLabel: classified.label,
            holdProgress,
            wandActive: classified.wandActive,
            wandMode: classified.wandMode,
            ndcX,
            ndcY,
            depthZ,
            landmarks: this.mirroredLandmarks,
          });
        }
      } catch {
        // Skip single transient video-frame decode error without breaking the 20 FPS loop
      }
    }

    this.scheduleNextTick();
  };

  private resetDebounce(): void {
    this.candidateGesture = null;
    this.candidateSince = 0;
    this.candidateConfirmed = false;
  }
}
