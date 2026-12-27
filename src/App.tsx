import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  COUPLE_PHOTO_URL,
  CUSTOM_AUDIO_URL,
  GIFT_CONFIG,
  PREBAKED_DEPTH_URL,
  VOICE_LETTER_URL,
  type QualityPresetKey,
} from './config/giftConfig';
import { GalaxyEngine, type DebugMorph, type EngineStats } from './webgl/GalaxyEngine';
import { CAMERA_PRESETS, type CameraPresetName } from './webgl/CameraDirector';
import { MorphState, type MorphStateId } from './webgl/ParticleSystem';
import { CoPresence } from './realtime/CoPresence';
import type { DepthProgressEvent } from './ai/DepthPipeline';
import type { HandTracker, HandTrackerFrame, MorphGestureId } from './vision/HandTracker';
import { sendWishWebhookSilently } from './utils/wishWebhook';
import { TitleMark } from './components/hud/TitleMark';
import { EngineStatusBadge } from './components/hud/EngineStatusBadge';
import {
  ChapterProgressRail,
  type StoryChapterNumber,
} from './components/hud/ChapterProgressRail';
import { Chapter1PadlockCard } from './components/hud/Chapter1PadlockCard';
import { Chapter2MilestonesPanel } from './components/hud/Chapter2MilestonesPanel';
import { Chapter3LetterModal } from './components/hud/Chapter3LetterModal';
import { Chapter4WishBox, type WishFlightPhase } from './components/hud/Chapter4WishBox';
import { Chapter5FinaleCard } from './components/hud/Chapter5FinaleCard';
import { HandMagicDock, type HandMagicPhase } from './components/hud/HandMagicDock';
import { PowerDock, QUICK_MORPH_ITEMS } from './components/hud/PowerDock';
import { DepthProgressPill } from './components/hud/DepthProgressPill';

const STATE_BY_PARAM: Record<string, MorphStateId> = {
  galaxy: MorphState.Galaxy,
  tree: MorphState.Tree,
  photo: MorphState.Photo,
  heart: MorphState.Heart,
  supernova: MorphState.Supernova,
};

const CHAPTER_STAGE: Record<
  StoryChapterNumber,
  { state: MorphStateId; camera: CameraPresetName; panoramic: boolean }
> = {
  1: { state: MorphState.Galaxy, camera: 'introGalaxy', panoramic: false },
  2: { state: MorphState.Tree, camera: 'heroTreeLeft', panoramic: false },
  3: { state: MorphState.Heart, camera: 'heartCloseup', panoramic: false },
  4: { state: MorphState.Tree, camera: 'apexWish', panoramic: false },
  5: { state: MorphState.Tree, camera: 'finaleWide', panoramic: true },
};

function parseStateToken(token: string | null): MorphStateId | undefined {
  if (!token) return undefined;
  if (token in STATE_BY_PARAM) return STATE_BY_PARAM[token];
  const n = Number(token);
  return Number.isInteger(n) && n >= 0 && n <= 4 ? (n as MorphStateId) : undefined;
}

function resolveInitialChapter(): StoryChapterNumber {
  const raw = Number(new URLSearchParams(window.location.search).get('chapter'));
  return raw === 1 || raw === 2 || raw === 3 || raw === 4 || raw === 5 ? raw : 1;
}

function resolveQuality(): QualityPresetKey {
  const requested = new URLSearchParams(window.location.search).get('quality');
  return requested && requested in GIFT_CONFIG.qualityPresets
    ? (requested as QualityPresetKey)
    : GIFT_CONFIG.defaultQuality;
}

function resolveStartupScene(chapter: StoryChapterNumber): {
  initialState: MorphStateId;
  initialCameraPreset: CameraPresetName;
  debugMorph?: DebugMorph;
} {
  const params = new URLSearchParams(window.location.search);
  const stage = CHAPTER_STAGE[chapter];
  const initialState = parseStateToken(params.get('state')) ?? stage.state;
  const cameraParam = params.get('camera');
  const initialCameraPreset =
    cameraParam && cameraParam in CAMERA_PRESETS
      ? (cameraParam as CameraPresetName)
      : stage.camera;

  const morphParam = params.get('morph');
  if (!morphParam) return { initialState, initialCameraPreset };

  const [fromRaw, toRaw, progressRaw] = morphParam.split(',');
  const from = parseStateToken(fromRaw ?? null);
  const to = parseStateToken(toRaw ?? null);
  const progress = Number(progressRaw);
  if (from === undefined || to === undefined || Number.isNaN(progress)) {
    return { initialState, initialCameraPreset };
  }
  return { initialState, initialCameraPreset, debugMorph: { from, to, progress } };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GalaxyEngine | null>(null);
  const coPresenceRef = useRef<CoPresence | null>(null);
  const bgAudioRef = useRef<HTMLAudioElement | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const handVideoRef = useRef<HTMLVideoElement | null>(null);
  const handTrackerRef = useRef<HandTracker | null>(null);
  const handSessionRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const customPreviewUrlRef = useRef<string | null>(null);
  const depthToastTimerRef = useRef<number | null>(null);
  const depthSessionRef = useRef(0);
  const coupleDepthEnhancedRef = useRef(false);

  const [initialChapter] = useState<StoryChapterNumber>(resolveInitialChapter);
  const [quality, setQuality] = useState<QualityPresetKey>(resolveQuality);
  const [chapter, setChapter] = useState<StoryChapterNumber>(initialChapter);
  const [maxUnlockedChapter, setMaxUnlockedChapter] = useState<StoryChapterNumber>(initialChapter);
  const [hudHidden, setHudHidden] = useState(false);
  const [peerCount, setPeerCount] = useState(1);

  const [isHologramActive, setIsHologramActive] = useState(false);
  const [customPhotoPreviewUrl, setCustomPhotoPreviewUrl] = useState<string | null>(null);
  const [depthProgress, setDepthProgress] = useState<DepthProgressEvent | null>(null);
  const [depthToast, setDepthToast] = useState<string | null>(null);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [wishText, setWishText] = useState('');
  const [wishFlightPhase, setWishFlightPhase] = useState<WishFlightPhase>('compose');

  const [handPhase, setHandPhase] = useState<HandMagicPhase>('off');
  const [handError, setHandError] = useState<string | null>(null);
  const [handFrame, setHandFrame] = useState<HandTrackerFrame | null>(null);

  const [stats, setStats] = useState<EngineStats | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const coPresence = new CoPresence({
      onPeerCountChange: setPeerCount,
      onPartnerCursor: (cursor) => {
        engineRef.current?.setPartnerStar(cursor.active, cursor.x, cursor.y, cursor.z);
      },
      onPartnerMorph: (state) => {
        engineRef.current?.morphTo(state, true);
      },
    });
    coPresenceRef.current = coPresence;
    coPresence.connect();

    const { initialState, initialCameraPreset, debugMorph } = resolveStartupScene(initialChapter);
    let engine: GalaxyEngine | null = null;
    try {
      engine = new GalaxyEngine(container, {
        quality: resolveQuality(),
        initialState,
        initialCameraPreset,
        debugMorph,
        onStats: setStats,
        onLocalCursor: (x, y, z, active) => {
          coPresence.broadcastCursor(x, y, z, active);
        },
        onAutoDowngrade: (nextQuality) => {
          setQuality(nextQuality);
        },
      });
      engine.setPanoramicOrbit(CHAPTER_STAGE[initialChapter].panoramic);
      engineRef.current = engine;
    } catch (error) {
      console.error('[App] Failed to start GalaxyEngine', error);
      setEngineError(
        'Trình duyệt không hỗ trợ WebGL2. Hãy thử Chrome hoặc Edge mới nhất trên máy tính.',
      );
    }

    return () => {
      handSessionRef.current += 1;
      depthSessionRef.current += 1;
      handTrackerRef.current?.stop();
      handTrackerRef.current = null;
      coPresence.dispose();
      coPresenceRef.current = null;
      engineRef.current = null;
      engine?.dispose();
      bgAudioRef.current?.pause();
      voiceAudioRef.current?.pause();
      if (customPreviewUrlRef.current) {
        URL.revokeObjectURL(customPreviewUrlRef.current);
        customPreviewUrlRef.current = null;
      }
      if (depthToastTimerRef.current !== null) {
        window.clearTimeout(depthToastTimerRef.current);
        depthToastTimerRef.current = null;
      }
      if (coupleDepthEnhancedRef.current) {
        void import('./ai/DepthPipeline').then((m) => m.terminateDepthWorker()).catch(() => {});
      }
    };
  }, [initialChapter]);

  // Keep engine's Spacebar gravity vortex paused while Cinematic Mode uses Space to cycle states
  useEffect(() => {
    engineRef.current?.setSpacebarGravityEnabled(!hudHidden);
  }, [hudHidden]);

  const handleSelectMorph = useCallback((state: MorphStateId) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.morphTo(state, true);
    coPresenceRef.current?.broadcastMorph(state);
    setIsHologramActive(state === MorphState.Photo);
  }, []);

  const handleSelectQuality = useCallback((nextQuality: QualityPresetKey) => {
    setQuality(nextQuality);
    engineRef.current?.setQuality(nextQuality);
  }, []);

  const handleCapturePostcard = useCallback(() => {
    engineRef.current?.capturePostcard('giang-sinh-ho-con.png');
  }, []);

  const showDepthToast = useCallback((message: string, durationMs = 3000) => {
    setDepthToast(message);
    if (depthToastTimerRef.current !== null) {
      window.clearTimeout(depthToastTimerRef.current);
    }
    depthToastTimerRef.current = window.setTimeout(() => {
      setDepthToast(null);
      depthToastTimerRef.current = null;
    }, durationMs);
  }, []);

  /** Runs lazy on-device monocular depth estimation and reconstructs the 3D volumetric hologram. */
  const buildVolumetricHologramFromUrl = useCallback(
    async (photoUrl: string, prebakedUrl?: string, morphImmediately = true) => {
      const session = ++depthSessionRef.current;
      coupleDepthEnhancedRef.current = true;
      try {
        const { loadImageElement, resolveDepthMap } = await import('./ai/DepthPipeline');
        const img = await loadImageElement(photoUrl);
        if (depthSessionRef.current !== session) return;

        let depthData;
        try {
          depthData = await resolveDepthMap(photoUrl, prebakedUrl, (ev) => {
            if (depthSessionRef.current === session) setDepthProgress(ev);
          });
        } catch {
          // Graceful fallback to luminance relief if AI model cannot be fetched offline
          if (depthSessionRef.current === session) {
            setDepthProgress(null);
            showDepthToast('Đã dựng Hologram 3D theo ánh sáng (AI tách chiều sâu cần kết nối mạng lần đầu).', 3600);
          }
        }

        if (depthSessionRef.current !== session) return;
        const engine = engineRef.current;
        if (engine) {
          engine.updatePhotoHologram(img, depthData);
          if (morphImmediately) {
            engine.morphTo(MorphState.Photo, 'photoHologram');
            coPresenceRef.current?.broadcastMorph(MorphState.Photo);
            setIsHologramActive(true);
          }
        }
        setDepthProgress(null);
        if (depthData) {
          const sourceLabel =
            depthData.source === 'prebaked'
              ? 'Bản đồ chiều sâu 3D dựng sẵn ✨'
              : depthData.source === 'cache'
                ? 'Hologram 3D từ bộ nhớ đệm tức thì ✨'
                : 'Đã tách chiều sâu 3D bằng AI thành công ✨';
          showDepthToast(sourceLabel, 2600);
        }
      } catch {
        if (depthSessionRef.current === session) {
          setDepthProgress(null);
          showDepthToast('Không thể đọc file ảnh này. Hãy thử một ảnh JPG/PNG khác nhé.');
        }
      }
    },
    [showDepthToast],
  );

  const handleRequestPhotoUpload = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handlePhotoFileChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;

      const objectUrl = URL.createObjectURL(file);
      if (customPreviewUrlRef.current) {
        URL.revokeObjectURL(customPreviewUrlRef.current);
      }
      customPreviewUrlRef.current = objectUrl;
      setCustomPhotoPreviewUrl(objectUrl);

      void buildVolumetricHologramFromUrl(objectUrl, undefined, true);
    },
    [buildVolumetricHologramFromUrl],
  );

  // Global keyboard shortcuts:
  //   - `H`: toggle Cinematic Mode
  //   - `Space` (in Cinematic Mode): cycle morph states
  //   - `Ctrl + Shift + D`: secret developer shortcut to download current AI depth map PNG
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.shiftKey && event.code === 'KeyD') {
        event.preventDefault();
        void import('./ai/DepthPipeline').then(({ downloadDepthMapPng }) => {
          const ok = downloadDepthMapPng(undefined, 'depth-map.png');
          showDepthToast(
            ok
              ? 'Đã tải depth-map.png (sẵn sàng pre-bake vào public/memories/)'
              : 'Chưa có bản đồ chiều sâu nào — hãy tạo Hologram 3D từ ảnh trước.',
            3200,
          );
        });
        return;
      }

      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      if (event.code === 'KeyH' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        setHudHidden((prev) => !prev);
      } else if (event.code === 'Space' && hudHidden) {
        event.preventDefault();
        const engine = engineRef.current;
        if (!engine) return;
        const current = engine.getCurrentState();
        const idx = QUICK_MORPH_ITEMS.findIndex((item) => item.state === current);
        const nextItem = QUICK_MORPH_ITEMS[(idx + 1) % QUICK_MORPH_ITEMS.length];
        handleSelectMorph(nextItem.state);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hudHidden, handleSelectMorph, showDepthToast]);

  const startBackgroundMusic = useCallback(() => {
    // Hook ready for Step 5 AudioEngine; plays CUSTOM_AUDIO_URL if already provided
    const url = CUSTOM_AUDIO_URL.trim();
    if (!url) return;
    try {
      if (!bgAudioRef.current) {
        const audio = new Audio(url);
        audio.loop = true;
        audio.volume = GIFT_CONFIG.audio.defaultVolume;
        bgAudioRef.current = audio;
      }
      void bgAudioRef.current.play().catch(() => {});
    } catch {
      // Handled fully by Web Audio API AudioEngine in Step 5
    }
  }, []);

  const navigateToChapter = useCallback((next: StoryChapterNumber) => {
    setChapter(next);
    setMaxUnlockedChapter((prev) => (next > prev ? next : prev));
    setHudHidden(false);
    setIsHologramActive(false);

    if (next !== 3 && voiceAudioRef.current) {
      voiceAudioRef.current.pause();
      setVoicePlaying(false);
    }

    const stage = CHAPTER_STAGE[next];
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPanoramicOrbit(stage.panoramic);
    engine.morphTo(stage.state, stage.camera);
  }, []);

  // Chapter 1: Ornament unlock immediately morphs Galaxy -> Tree + heroTreeLeft + starts music
  const handleChapter1UnlockStart = useCallback(() => {
    startBackgroundMusic();
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPanoramicOrbit(false);
    engine.morphTo(MorphState.Tree, 'heroTreeLeft');
  }, [startBackgroundMusic]);

  const handleChapter1Complete = useCallback(() => {
    setChapter(2);
    setMaxUnlockedChapter((prev) => (prev < 2 ? 2 : prev));
    setIsHologramActive(false);
  }, []);

  // Chapter 2: Toggle between Tree and 3D Photo Hologram (lazily enhances with AI/pre-baked depth when available)
  const handleToggleHologram = useCallback(() => {
    setIsHologramActive((prev) => {
      const next = !prev;
      const engine = engineRef.current;
      if (engine) {
        if (next) {
          engine.morphTo(MorphState.Photo, 'photoHologram');
          coPresenceRef.current?.broadcastMorph(MorphState.Photo);
          if (
            !customPreviewUrlRef.current &&
            !coupleDepthEnhancedRef.current &&
            (stats?.photoSource === 'photo' || PREBAKED_DEPTH_URL.trim().length > 0)
          ) {
            void buildVolumetricHologramFromUrl(
              COUPLE_PHOTO_URL,
              PREBAKED_DEPTH_URL || undefined,
              false,
            );
          }
        } else {
          engine.morphTo(MorphState.Tree, 'heroTreeLeft');
          coPresenceRef.current?.broadcastMorph(MorphState.Tree);
        }
      }
      return next;
    });
  }, [stats?.photoSource, buildVolumetricHologramFromUrl]);

  // Chapter 3: Optional voice letter playback (upgraded with AnalyserNode pulsing in Step 5)
  const handleToggleVoiceLetter = useCallback(() => {
    const url = VOICE_LETTER_URL.trim();
    if (!url) return;
    try {
      if (!voiceAudioRef.current) {
        const audio = new Audio(url);
        audio.onended = () => setVoicePlaying(false);
        voiceAudioRef.current = audio;
      }
      if (voicePlaying) {
        voiceAudioRef.current.pause();
        setVoicePlaying(false);
      } else {
        void voiceAudioRef.current.play().then(() => setVoicePlaying(true)).catch(() => {});
      }
    } catch {
      setVoicePlaying(false);
    }
  }, [voicePlaying]);

  // Chapter 4: Fire 3D golden Wish Comet + silent webhook POST
  const handleLaunchWish = useCallback(() => {
    if (wishFlightPhase === 'flying') return;
    setWishFlightPhase('flying');
    sendWishWebhookSilently(wishText);

    const engine = engineRef.current;
    if (!engine) {
      setWishFlightPhase('landed');
      return;
    }
    engine.launchWishComet(() => {
      setWishFlightPhase('landed');
    });
  }, [wishFlightPhase, wishText]);

  // Chapter 5: Replay from Chapter 1
  const handleReplay = useCallback(() => {
    setWishFlightPhase('compose');
    navigateToChapter(1);
  }, [navigateToChapter]);

  // Hand Gesture Controller: strictly lazy-loaded ONLY when user toggles "Phép thuật bàn tay ✋"
  const stopHandMagic = useCallback(() => {
    handSessionRef.current += 1;
    handTrackerRef.current?.stop();
    handTrackerRef.current = null;
    engineRef.current?.setHandWand(false);
    setHandPhase('off');
    setHandFrame(null);
  }, []);

  const handleConfirmedGesture = useCallback((gesture: MorphGestureId) => {
    const engine = engineRef.current;
    if (!engine) return;

    if (gesture === 'open_palm') {
      // Disperse into sweeping Galaxy (or Supernova burst if already in Galaxy)
      const current = engine.getCurrentState();
      if (current === MorphState.Galaxy) {
        engine.morphTo(MorphState.Supernova, 'finaleWide');
      } else {
        engine.morphTo(MorphState.Galaxy, 'introGalaxy');
        engine.triggerAberrationSpike(0.004, 0.9);
      }
      setIsHologramActive(false);
    } else if (gesture === 'closed_fist') {
      engine.morphTo(MorphState.Heart, 'heartCloseup');
      setIsHologramActive(false);
    } else if (gesture === 'peace_sign') {
      engine.morphTo(MorphState.Tree, 'heroTreeLeft');
      setIsHologramActive(false);
    }
  }, []);

  const handleToggleHandMagic = useCallback(() => {
    if (handPhase === 'loading' || handPhase === 'active') {
      stopHandMagic();
      return;
    }

    const session = ++handSessionRef.current;
    setHandError(null);
    setHandPhase('loading');

    // Wait one animation frame so the PiP <video> element is mounted in DOM before attaching MediaStream
    requestAnimationFrame(() => {
      void (async () => {
        if (handSessionRef.current !== session) return;
        const videoEl = handVideoRef.current;
        if (!videoEl) {
          setHandPhase('off');
          return;
        }

        try {
          // Strict dynamic import — zero bytes of HandTracker or @mediapipe/tasks-vision on initial load
          const { HandTracker: LazyHandTracker } = await import('./vision/HandTracker');
          if (handSessionRef.current !== session) return;

          const tracker = new LazyHandTracker({
            onFrame: (frame) => {
              if (handSessionRef.current !== session) return;
              setHandFrame(frame);
              engineRef.current?.setHandWand(
                frame.wandActive,
                frame.ndcX,
                frame.ndcY,
                frame.depthZ,
                frame.wandMode,
              );
            },
            onConfirmedGesture: handleConfirmedGesture,
          });
          handTrackerRef.current = tracker;
          await tracker.start(videoEl);

          if (handSessionRef.current !== session) {
            tracker.stop();
            return;
          }
          setHandPhase('active');
        } catch (error) {
          if (handSessionRef.current !== session) return;
          handTrackerRef.current?.stop();
          handTrackerRef.current = null;
          engineRef.current?.setHandWand(false);
          setHandPhase('error');
          const raw = error instanceof Error ? error.message : '';
          setHandError(
            raw.toLowerCase().includes('permission') || raw.toLowerCase().includes('denied')
              ? 'Chưa có quyền mở Camera. Hãy cho phép quyền Camera trên trình duyệt nhé.'
              : 'Không thể khởi động Camera hoặc mô hình nhận diện bàn tay. Kiểm tra kết nối mạng và quyền Camera nhé.',
          );
        }
      })();
    });
  }, [handPhase, stopHandMagic, handleConfirmedGesture]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-cosmos">
      <div ref={mountRef} className="absolute inset-0 h-screen w-screen" />

      <TitleMark peerCount={peerCount} />
      <ChapterProgressRail
        currentChapter={chapter}
        maxUnlockedChapter={maxUnlockedChapter}
        hudHidden={hudHidden}
        onSelectChapter={navigateToChapter}
        onToggleHudHidden={() => setHudHidden((prev) => !prev)}
      />
      <EngineStatusBadge stats={stats} error={engineError} />
      <DepthProgressPill progress={depthProgress} toastMessage={depthToast} />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoFileChange}
        className="hidden"
        aria-hidden="true"
      />

      {!hudHidden && (
        <>
          {chapter === 1 && (
            <Chapter1PadlockCard
              onUnlockStart={handleChapter1UnlockStart}
              onComplete={handleChapter1Complete}
            />
          )}

          {chapter === 2 && (
            <Chapter2MilestonesPanel
              isHologramActive={isHologramActive}
              isDepthBusy={depthProgress !== null}
              customPhotoPreviewUrl={customPhotoPreviewUrl}
              onToggleHologram={handleToggleHologram}
              onRequestPhotoUpload={handleRequestPhotoUpload}
              onNext={() => navigateToChapter(3)}
            />
          )}

          {chapter === 3 && (
            <Chapter3LetterModal
              voicePlaying={voicePlaying}
              onToggleVoice={handleToggleVoiceLetter}
              onNext={() => navigateToChapter(4)}
            />
          )}

          {chapter === 4 && (
            <Chapter4WishBox
              wishText={wishText}
              flightPhase={wishFlightPhase}
              onWishTextChange={setWishText}
              onLaunchWish={handleLaunchWish}
              onNext={() => navigateToChapter(5)}
            />
          )}

          {chapter === 5 && (
            <Chapter5FinaleCard wishText={wishText} onReplay={handleReplay} />
          )}
        </>
      )}

      <PowerDock
        cinematicMode={hudHidden}
        onToggleCinematic={() => setHudHidden((prev) => !prev)}
        activeMorphState={stats?.morphTarget ?? stats?.morphState ?? MorphState.Tree}
        onSelectMorph={handleSelectMorph}
        handPhase={handPhase}
        handError={handError}
        onToggleHand={handleToggleHandMagic}
        quality={quality}
        onSelectQuality={handleSelectQuality}
        onCapturePostcard={handleCapturePostcard}
        isDepthBusy={depthProgress !== null}
        onRequestPhotoUpload={handleRequestPhotoUpload}
      />

      <HandMagicDock
        phase={handPhase}
        errorMessage={handError}
        frame={handFrame}
        videoRef={handVideoRef}
        onToggle={handleToggleHandMagic}
        hideDockButton
      />
    </main>
  );
}
