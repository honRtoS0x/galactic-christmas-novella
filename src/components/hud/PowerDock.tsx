import { useState } from 'react';
import {
  Camera,
  Check,
  Expand,
  Gauge,
  Hand,
  Heart,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Minimize2,
  Orbit,
  Star,
  TreePine,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { GIFT_CONFIG, type QualityPresetKey } from '../../config/giftConfig';
import { MorphState, type MorphStateId } from '../../webgl/ParticleSystem';
import type { HandMagicPhase } from './HandMagicDock';

const QUALITY_KEYS: readonly QualityPresetKey[] = ['ultra', 'high', 'balanced', 'eco'];

interface QuickMorphItem {
  state: MorphStateId;
  label: string;
  Icon: LucideIcon;
}

export const QUICK_MORPH_ITEMS: readonly QuickMorphItem[] = [
  { state: MorphState.Galaxy, label: 'Galaxy', Icon: Orbit },
  { state: MorphState.Tree, label: 'Tree', Icon: TreePine },
  { state: MorphState.Photo, label: 'Photo Hologram', Icon: ImageIcon },
  { state: MorphState.Heart, label: 'Heart', Icon: Heart },
  { state: MorphState.Supernova, label: 'Supernova', Icon: Zap },
];

interface PowerDockProps {
  cinematicMode: boolean;
  onToggleCinematic: () => void;
  activeMorphState: MorphStateId;
  onSelectMorph: (state: MorphStateId) => void;
  handPhase: HandMagicPhase;
  handError: string | null;
  onToggleHand: () => void;
  quality: QualityPresetKey;
  onSelectQuality: (quality: QualityPresetKey) => void;
  onCapturePostcard: () => void;
  isDepthBusy?: boolean;
  onRequestPhotoUpload: () => void;
  constellationActive: boolean;
  canOpenConstellation: boolean;
  onToggleConstellation: () => void;
}

/**
 * Bottom-left minimalist desktop control dock:
 *   - Cinematic Mode (Ngắm toàn cảnh · H) + quick morph strip (Space to cycle)
 *   - Magic Hand Toggle (Phép thuật bàn tay ✋)
 *   - Adaptive Quality Selector (Ultra 180K / High 110K / Balanced 60K / Eco 30K)
 *   - Capture Postcard (Chụp ảnh kỷ niệm 📸)
 */
export function PowerDock({
  cinematicMode,
  onToggleCinematic,
  activeMorphState,
  onSelectMorph,
  handPhase,
  handError,
  onToggleHand,
  quality,
  onSelectQuality,
  onCapturePostcard,
  isDepthBusy = false,
  onRequestPhotoUpload,
  constellationActive,
  canOpenConstellation,
  onToggleConstellation,
}: PowerDockProps) {
  const [qualityOpen, setQualityOpen] = useState(false);
  const [captured, setCaptured] = useState(false);

  const isHandRunning = handPhase === 'loading' || handPhase === 'active';
  const currentPreset = GIFT_CONFIG.qualityPresets[quality];

  const handleCapture = () => {
    onCapturePostcard();
    setCaptured(true);
    window.setTimeout(() => setCaptured(false), 1800);
  };

  return (
    <>
      {/* Quick Morph Trigger Strip (visible only in Cinematic Mode) */}
      {cinematicMode && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-2">
          <nav
            aria-label="Cinematic quick morphs"
            className="glass-panel pointer-events-auto flex items-center gap-1 rounded-full p-1.5"
          >
            {QUICK_MORPH_ITEMS.map(({ state, label, Icon }) => {
              const selected = activeMorphState === state;
              return (
                <button
                  key={state}
                  type="button"
                  onClick={() => onSelectMorph(state)}
                  aria-pressed={selected}
                  className={[
                    'flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 font-sans text-[11px] font-medium tracking-wide transition-all duration-300',
                    selected
                      ? 'border border-[#E5B96F]/55 bg-[#E5B96F]/20 text-[#FFF7F1] shadow-[0_0_20px_rgba(229,185,111,0.28)]'
                      : 'border border-transparent text-[#FFF7F1]/68 hover:bg-white/[0.06] hover:text-[#FFF7F1]',
                  ].join(' ')}
                >
                  <Icon className="h-3.5 w-3.5 text-[#E5B96F]" />
                  <span className="whitespace-nowrap">{label}</span>
                </button>
              );
            })}

            <span className="mx-0.5 h-4 w-px bg-amber-200/20" />

            <button
              type="button"
              disabled={isDepthBusy}
              onClick={onRequestPhotoUpload}
              className="flex cursor-pointer items-center gap-1.5 rounded-full border border-[#E5B96F]/45 bg-[#E5B96F]/14 px-3.5 py-1.5 font-sans text-[11px] font-medium text-[#E5B96F] transition-all duration-300 hover:bg-[#E5B96F]/25 hover:text-[#FFF7F1] disabled:cursor-wait disabled:opacity-60"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span className="whitespace-nowrap">Tạo Hologram 3D từ ảnh bất kỳ ✨</span>
            </button>
          </nav>
          <p className="font-sans text-[10px] tracking-wide text-[#FFF7F1]/45 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            Nhấn Space để chuyển cảnh · Nhấn H để hiện lại câu chuyện
          </p>
        </div>
      )}

      {/* Bottom-left unified Power Dock */}
      <div className="pointer-events-auto fixed bottom-5 left-7 z-30 flex flex-col items-start gap-2">
        {handError && (
          <div className="max-w-xs rounded-2xl border border-rose-300/30 bg-[#100A14]/85 px-3.5 py-2 font-sans text-[11px] leading-snug text-rose-200 backdrop-blur-xl shadow-xl">
            {handError}
          </div>
        )}

        {/* Quality Popover */}
        {qualityOpen && (
          <div className="glass-panel mb-0.5 flex flex-col gap-1 rounded-2xl p-2">
            {QUALITY_KEYS.map((key) => {
              const preset = GIFT_CONFIG.qualityPresets[key];
              const active = key === quality;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    onSelectQuality(key);
                    setQualityOpen(false);
                  }}
                  className={[
                    'flex cursor-pointer items-center justify-between gap-4 rounded-xl px-3 py-1.5 text-left font-sans text-[11px] transition-all',
                    active
                      ? 'border border-[#E5B96F]/45 bg-[#E5B96F]/16 text-[#E5B96F]'
                      : 'border border-transparent text-[#FFF7F1]/75 hover:bg-white/[0.06] hover:text-[#FFF7F1]',
                  ].join(' ')}
                >
                  <span className="font-medium">{preset.label}</span>
                  <span className="text-[10px] opacity-65">{preset.description}</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="glass-panel flex items-center gap-1 rounded-full p-1">
          {/* 1. Cinematic Mode Toggle */}
          <button
            type="button"
            onClick={onToggleCinematic}
            aria-pressed={cinematicMode}
            title="Phím tắt: H"
            className={[
              'flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 font-sans text-[11px] font-medium transition-all',
              cinematicMode
                ? 'border border-[#E5B96F]/60 bg-[#E5B96F]/20 text-[#E5B96F]'
                : 'border border-transparent text-[#FFF7F1]/80 hover:bg-white/[0.06] hover:text-[#FFF7F1]',
            ].join(' ')}
          >
            {cinematicMode ? (
              <Minimize2 className="h-3.5 w-3.5 text-[#E5B96F]" />
            ) : (
              <Expand className="h-3.5 w-3.5 text-[#E5B96F]/85" />
            )}
            <span className="whitespace-nowrap">
              {cinematicMode ? 'Hiện truyện' : 'Ngắm toàn cảnh'}
            </span>
          </button>

          <span className="h-3.5 w-px bg-amber-200/18" />

          {/* Constellation Mode Toggle (available after Chapter 1 or anytime in Cinematic Mode) */}
          {(canOpenConstellation || cinematicMode || constellationActive) && (
            <>
              <button
                type="button"
                onClick={onToggleConstellation}
                aria-pressed={constellationActive}
                className={[
                  'flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 font-sans text-[11px] font-medium transition-all',
                  constellationActive
                    ? 'border border-[#E5B96F]/60 bg-[#E5B96F]/20 text-[#E5B96F]'
                    : 'border border-transparent text-[#FFF7F1]/80 hover:bg-white/[0.06] hover:text-[#FFF7F1]',
                ].join(' ')}
              >
                <Star
                  className={
                    constellationActive
                      ? 'h-3.5 w-3.5 fill-[#E5B96F] text-[#E5B96F]'
                      : 'h-3.5 w-3.5 text-[#E5B96F]/85'
                  }
                />
                <span className="whitespace-nowrap">Chòm sao ký ức ⭐</span>
              </button>

              <span className="h-3.5 w-px bg-amber-200/18" />
            </>
          )}

          {/* 2. Magic Hand Toggle */}
          <button
            type="button"
            onClick={onToggleHand}
            aria-pressed={isHandRunning}
            className={[
              'flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 font-sans text-[11px] font-medium transition-all',
              handPhase === 'active'
                ? 'border border-[#E5B96F]/60 bg-[#E5B96F]/18 text-[#E5B96F]'
                : handPhase === 'loading'
                  ? 'border border-[#E5B96F]/35 bg-white/[0.04] text-[#FFF7F1]/85'
                  : 'border border-transparent text-[#FFF7F1]/80 hover:bg-white/[0.06] hover:text-[#FFF7F1]',
            ].join(' ')}
          >
            {handPhase === 'loading' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E5B96F]" />
            ) : (
              <Hand className="h-3.5 w-3.5 text-[#E5B96F]/85" />
            )}
            <span className="whitespace-nowrap">
              {handPhase === 'loading' ? 'Đang mở…' : 'Phép thuật bàn tay ✋'}
            </span>
            {handPhase === 'active' && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_#6ee7b7]" />
            )}
          </button>

          <span className="h-3.5 w-px bg-amber-200/18" />

          {/* 3. Adaptive Quality Selector */}
          <button
            type="button"
            onClick={() => setQualityOpen((prev) => !prev)}
            aria-expanded={qualityOpen}
            title="Chọn chất lượng hạt 3D"
            className="flex cursor-pointer items-center gap-1.5 rounded-full border border-transparent px-3 py-1.5 font-sans text-[11px] font-medium text-[#FFF7F1]/80 transition-all hover:bg-white/[0.06] hover:text-[#E5B96F]"
          >
            <Gauge className="h-3.5 w-3.5 text-[#E5B96F]/85" />
            <span className="whitespace-nowrap">{currentPreset.label}</span>
          </button>

          <span className="h-3.5 w-px bg-amber-200/18" />

          {/* 4. Capture Postcard */}
          <button
            type="button"
            onClick={handleCapture}
            title="Xuất ảnh kỷ niệm PNG"
            className="flex cursor-pointer items-center gap-1.5 rounded-full border border-transparent px-3 py-1.5 font-sans text-[11px] font-medium text-[#FFF7F1]/80 transition-all hover:bg-white/[0.06] hover:text-[#FFF7F1]"
          >
            {captured ? (
              <Check className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <Camera className="h-3.5 w-3.5 text-[#E5B96F]/85" />
            )}
            <span className="whitespace-nowrap">
              {captured ? 'Đã lưu PNG ✓' : 'Chụp ảnh kỷ niệm 📸'}
            </span>
          </button>
        </div>
      </div>
    </>
  );
}
