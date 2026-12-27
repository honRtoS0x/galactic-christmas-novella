import { useEffect, useState } from 'react';
import { ImagePlus, Sparkles } from 'lucide-react';
import { GIFT_CONFIG } from '../../config/giftConfig';
import { PeekingTigerCubSvg, RomanticPortraitFallbackSvg } from './HolidayIllustrations';

interface AnimatedCounterProps {
  target: number;
  durationMs?: number;
}

function AnimatedDaysCounter({ target, durationMs = 1550 }: AnimatedCounterProps) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs]);

  return <>{value}</>;
}

interface Chapter2MilestonesPanelProps {
  isHologramActive: boolean;
  isDepthBusy?: boolean;
  customPhotoPreviewUrl?: string | null;
  onToggleHologram: () => void;
  onRequestPhotoUpload: () => void;
  onNext: () => void;
}

/**
 * Chapter 2 — "Những Dấu Mốc Bình Yên"
 * Right-side luxury glass panel with animated Cormorant Garamond counters,
 * couple Polaroid + peeking tiger cub, 3D Photo Hologram toggle, and live photo upload.
 */
export function Chapter2MilestonesPanel({
  isHologramActive,
  isDepthBusy = false,
  customPhotoPreviewUrl = null,
  onToggleHologram,
  onRequestPhotoUpload,
  onNext,
}: Chapter2MilestonesPanelProps) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const copy = GIFT_CONFIG.story.chapter2;
  const photoUrl = customPhotoPreviewUrl || GIFT_CONFIG.links.couplePhotoUrl;

  useEffect(() => {
    setPhotoFailed(false);
  }, [photoUrl]);

  return (
    <aside
      aria-label={copy.eyebrow}
      className={[
        'pointer-events-auto fixed right-7 top-1/2 z-20 w-[min(90vw,392px)] -translate-y-1/2',
        'rounded-3xl bg-[#100A14]/55 p-6 backdrop-blur-xl',
        'border border-amber-200/20 shadow-2xl transition-all duration-500',
      ].join(' ')}
    >
      <p className="font-sans text-[10px] uppercase tracking-[0.32em] text-[#E5B96F]/85">
        {copy.eyebrow}
      </p>
      <h2 className="mt-1 font-serif text-2xl font-semibold text-[#FFF7F1]">
        {copy.heading}
      </h2>

      {/* Animated Milestone Counters */}
      <div className="mt-3.5 grid grid-cols-1 gap-2.5">
        {copy.milestones.map((m) => (
          <div
            key={m.id}
            className="rounded-2xl border border-amber-200/15 bg-white/[0.03] px-4 py-3"
          >
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-serif text-3xl font-bold tracking-tight text-[#E5B96F]">
                <AnimatedDaysCounter target={m.days} />{' '}
                <span className="font-serif text-lg font-medium text-[#FFF7F1]/85">
                  {m.unitLabel}
                </span>
              </p>
              <span className="rounded-full border border-amber-200/20 bg-[#100A14]/60 px-2.5 py-0.5 font-sans text-[10px] tracking-wider text-[#E5B96F]/85">
                {m.dateRange}
              </span>
            </div>
            <p className="mt-1 font-sans text-xs leading-relaxed text-[#FFF7F1]/75">
              “{m.caption}”
            </p>
          </div>
        ))}
      </div>

      {/* Polaroid Frame + Peeking Tiger Cub */}
      <div className="relative mt-5 pt-4">
        <div className="pointer-events-none absolute -top-2 right-4 z-10">
          <PeekingTigerCubSvg />
        </div>

        <div className="mx-auto w-[86%] -rotate-1 rounded-xl bg-[#FFF7F1] p-2.5 pb-3.5 text-[#100A14] shadow-[0_16px_34px_rgba(0,0,0,0.55)] transition-transform duration-500 hover:rotate-0">
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg bg-[#160D1C]">
            {!photoFailed && photoUrl ? (
              <img
                src={photoUrl}
                alt={copy.polaroidCaption}
                onError={() => setPhotoFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <RomanticPortraitFallbackSvg />
            )}
          </div>
          <p className="mt-2 text-center font-script text-lg text-[#5E1C28]">
            {copy.polaroidCaption}
          </p>
        </div>
      </div>

      {/* Hologram Magic & Live Photo Upload Pills */}
      <div className="mt-4 flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={onToggleHologram}
          aria-pressed={isHologramActive}
          className={[
            'group flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-4 py-2.5 font-sans text-xs font-semibold tracking-wide transition-all duration-300',
            isHologramActive
              ? 'border border-[#FFF7F1]/55 bg-gradient-to-r from-[#E5B96F] via-[#F5D89A] to-[#E5B96F] text-[#100A14] shadow-[0_0_28px_rgba(229,185,111,0.55)]'
              : 'border border-[#E5B96F]/55 bg-[#E5B96F]/16 text-[#E5B96F] shadow-[0_0_22px_rgba(229,185,111,0.22)] hover:bg-[#E5B96F]/28 hover:text-[#FFF7F1]',
          ].join(' ')}
        >
          <Sparkles className="h-3.5 w-3.5 transition-transform duration-300 group-hover:rotate-12" />
          <span>{isHologramActive ? copy.hologramButtonActive : copy.hologramButtonIdle}</span>
        </button>

        <button
          type="button"
          disabled={isDepthBusy}
          onClick={onRequestPhotoUpload}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-amber-200/25 bg-white/[0.04] px-4 py-2 font-sans text-[11px] font-medium text-[#FFF7F1]/88 transition-all duration-300 hover:border-[#E5B96F]/55 hover:bg-[#E5B96F]/14 hover:text-[#FFF7F1] disabled:cursor-wait disabled:opacity-60"
        >
          <ImagePlus className="h-3.5 w-3.5 text-[#E5B96F]" />
          <span>Tạo Hologram 3D từ ảnh bất kỳ ✨</span>
        </button>

        {isHologramActive && (
          <p className="text-center font-sans text-[11px] text-[#E5B96F]/85">
            {copy.hologramHint}
          </p>
        )}
      </div>

      {/* Next Chapter CTA */}
      <button
        type="button"
        onClick={onNext}
        className="mt-3.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-amber-200/25 bg-[#9E2A3B]/80 px-4 py-2.5 font-sans text-xs font-semibold tracking-wide text-[#FFF7F1] shadow-lg transition-all duration-300 hover:border-[#E5B96F]/60 hover:bg-[#9E2A3B]"
      >
        <span>{copy.nextButton}</span>
      </button>
    </aside>
  );
}
