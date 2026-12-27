import { useEffect, useState } from 'react';
import { Heart, Infinity as InfinityIcon, Lock, Mail, Sparkles, Star, TreePine, X } from 'lucide-react';
import { getTimeCapsuleCountdown, isMemoryStarUnlocked, type MemoryStar } from '../../config/memories';
import type { HoveredStarInfo } from '../../webgl/ConstellationSystem';
import type { SeasonalPresetId } from '../../webgl/ParticleSystem';

const SEASONAL_OPTIONS: readonly {
  id: SeasonalPresetId;
  label: string;
  Icon: typeof TreePine;
}[] = [
  { id: 'tree', label: 'Cây thông Noel', Icon: TreePine },
  { id: 'heart', label: 'Trái tim tinh vân', Icon: Heart },
  { id: 'infinity', label: 'Vòng vô cực kỷ niệm', Icon: InfinityIcon },
];

interface MemoryConstellationHudProps {
  visible: boolean;
  hoveredStar: HoveredStarInfo | null;
  selectedStar: MemoryStar | null;
  seasonalPreset: SeasonalPresetId;
  handPipOpen?: boolean;
  onSelectSeasonalPreset: (preset: SeasonalPresetId) => void;
  onBackToTree: () => void;
  onDismissLockedModal: () => void;
  onOpenChristmasLetter?: () => void;
}

/**
 * HUD layer for Living Memory Universe ("Vũ Trụ Kỷ Niệm của Hổ Con"):
 *   1. Seasonal Morph Preset switcher (Tree · Cosmic Heart · 3D Infinity Lemniscate)
 *   2. Floating 3D hover tooltip (Date + Title)
 *   3. Bottom-right Unlocked Memory Story Card ("Quay lại cây thông")
 *   4. Romantic Live Countdown Overlay for Time-Capsule Locked Stars
 */
export function MemoryConstellationHud({
  visible,
  hoveredStar,
  selectedStar,
  seasonalPreset,
  handPipOpen = false,
  onSelectSeasonalPreset,
  onBackToTree,
  onDismissLockedModal,
  onOpenChristmasLetter,
}: MemoryConstellationHudProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!selectedStar?.unlockAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [selectedStar]);

  if (!visible) return null;

  const selectedUnlocked = selectedStar ? isMemoryStarUnlocked(selectedStar, nowMs) : false;
  const countdown =
    selectedStar && selectedStar.unlockAt && !selectedUnlocked
      ? getTimeCapsuleCountdown(selectedStar.unlockAt, nowMs)
      : null;

  return (
    <>
      {/* Top-center Seasonal Morph Preset Bar */}
      <div className="pointer-events-auto fixed left-1/2 top-[68px] z-20 flex -translate-x-1/2 flex-col items-center gap-1.5">
        <div className="glass-panel flex items-center gap-1 rounded-full p-1">
          {SEASONAL_OPTIONS.map(({ id, label, Icon }) => {
            const active = seasonalPreset === id && !selectedStar;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectSeasonalPreset(id)}
                aria-pressed={active}
                className={[
                  'flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 font-sans text-[11px] font-medium transition-all duration-300',
                  active
                    ? 'border border-[#E5B96F]/60 bg-[#E5B96F]/22 text-[#FFF7F1] shadow-[0_0_18px_rgba(229,185,111,0.28)]'
                    : 'border border-transparent text-[#FFF7F1]/70 hover:bg-white/[0.06] hover:text-[#FFF7F1]',
                ].join(' ')}
              >
                <Icon className="h-3.5 w-3.5 text-[#E5B96F]" />
                <span className="whitespace-nowrap">{label}</span>
              </button>
            );
          })}
        </div>

        {!selectedStar && (
          <p className="pointer-events-none select-none font-sans text-[11px] text-[#E5B96F]/80 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
            Chạm vào từng ngôi sao quanh thiên hà để mở ký ức hoặc hộp thời gian ✨
          </p>
        )}
      </div>

      {/* Floating 3D Star Hover Tooltip */}
      {hoveredStar && (
        <div
          style={{
            left: `${Math.round(hoveredStar.screenX)}px`,
            top: `${Math.round(hoveredStar.screenY - 18)}px`,
          }}
          className="pointer-events-none fixed z-40 -translate-x-1/2 -translate-y-full"
        >
          <div className="glass-panel flex items-center gap-2 rounded-2xl px-3.5 py-2 shadow-2xl">
            {hoveredStar.unlocked ? (
              <Star className="h-3.5 w-3.5 fill-[#E5B96F] text-[#E5B96F]" />
            ) : (
              <Lock className="h-3.5 w-3.5 text-[#C8BAFF]" />
            )}
            <div className="text-left">
              <p className="font-sans text-[10px] font-semibold uppercase tracking-wider text-[#E5B96F]">
                {hoveredStar.star.dateLabel}
              </p>
              <p className="whitespace-nowrap font-serif text-sm font-medium text-[#FFF7F1]">
                {hoveredStar.star.title}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Unlocked Memory Story Card (delicate bottom-right glass panel) */}
      {selectedStar && selectedUnlocked && (
        <aside
          aria-label={selectedStar.title}
          className={[
            'pointer-events-auto fixed right-7 z-30 w-[min(90vw,390px)] rounded-3xl bg-[#100A14]/65 p-6 backdrop-blur-xl',
            'border border-amber-200/25 shadow-2xl transition-all duration-500',
            handPipOpen ? 'bottom-44' : 'bottom-7',
          ].join(' ')}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5B96F]/40 bg-[#E5B96F]/15 px-3 py-0.5 font-sans text-[10px] font-semibold tracking-wider text-[#E5B96F]">
              <Sparkles className="h-3 w-3" />
              {selectedStar.dateLabel}
            </span>

            <button
              type="button"
              onClick={onBackToTree}
              title="Đóng thẻ ký ức"
              className="cursor-pointer rounded-full p-1 text-[#FFF7F1]/55 transition-colors hover:bg-white/[0.08] hover:text-[#FFF7F1]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <h3 className="mt-2.5 font-serif text-2xl font-semibold leading-snug text-[#FFF7F1]">
            {selectedStar.title}
          </h3>

          <p className="mt-2 font-serif text-[16.5px] italic leading-relaxed text-[#FFF7F1]/88">
            “{selectedStar.story}”
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {selectedStar.kind === 'letter' && onOpenChristmasLetter && (
              <button
                type="button"
                onClick={onOpenChristmasLetter}
                className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-amber-200/25 bg-[#9E2A3B]/80 px-3.5 py-2 font-sans text-xs font-medium text-[#FFF7F1] transition-all hover:border-[#E5B96F]/60 hover:bg-[#9E2A3B]"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Đọc Tâm Thư Noel</span>
              </button>
            )}

            <button
              type="button"
              onClick={onBackToTree}
              className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-[#E5B96F]/50 bg-[#E5B96F]/18 px-4 py-2 font-sans text-xs font-semibold text-[#E5B96F] transition-all hover:bg-[#E5B96F]/30 hover:text-[#FFF7F1]"
            >
              <TreePine className="h-3.5 w-3.5" />
              <span>Quay lại cây thông</span>
            </button>
          </div>
        </aside>
      )}

      {/* Time-Capsule Locked Star Romantic Live Countdown Overlay */}
      {selectedStar && !selectedUnlocked && countdown && (
        <section
          aria-label={selectedStar.title}
          className="pointer-events-auto fixed left-1/2 top-1/2 z-30 w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-indigo-200/30 bg-[#100A14]/75 p-7 text-center backdrop-blur-xl shadow-[0_25px_60px_rgba(0,0,0,0.78)]"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#C8BAFF]/45 bg-[#C8BAFF]/15 text-[#DCE4FF] shadow-[0_0_24px_rgba(180,190,255,0.35)]">
            <Lock className="h-5 w-5" />
          </div>

          <p className="mt-3 font-sans text-[10px] uppercase tracking-[0.34em] text-[#C8BAFF]">
            Hộp Thời Gian Tinh Vân · {selectedStar.dateLabel}
          </p>

          <h3 className="mt-1.5 font-serif text-2xl font-semibold text-[#FFF7F1]">
            {selectedStar.title}
          </h3>

          <p className="mt-3 rounded-2xl border border-[#E5B96F]/35 bg-white/[0.04] px-4 py-3.5 font-serif text-[17px] leading-relaxed text-[#FFF7F1]">
            Ngôi sao này đang giữ một bí mật cho Hổ con · Sẽ tự mở khóa sau{' '}
            <span className="font-semibold text-[#E5B96F]">{countdown.days} ngày</span>{' '}
            <span className="font-semibold text-[#E5B96F]">{countdown.hours} giờ</span> nữa ✨
          </p>

          <p className="mt-2.5 font-sans text-xs leading-relaxed text-[#FFF7F1]/68">
            {selectedStar.story}
          </p>

          <button
            type="button"
            onClick={onDismissLockedModal}
            className="mt-5 inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border border-amber-200/25 bg-white/[0.06] px-5 py-2 font-sans text-xs font-medium text-[#FFF7F1]/90 transition-all hover:border-[#E5B96F]/55 hover:text-[#E5B96F]"
          >
            <span>Tiếp tục ngắm chòm sao ✨</span>
          </button>
        </section>
      )}
    </>
  );
}
