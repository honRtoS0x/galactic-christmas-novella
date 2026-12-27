import { useState } from 'react';
import { Sparkles, Wind } from 'lucide-react';
import { GIFT_CONFIG } from '../../config/giftConfig';

export type WishFlightPhase = 'compose' | 'flying' | 'landed';

interface Chapter4WishBoxProps {
  wishText: string;
  flightPhase: WishFlightPhase;
  micBlowListening?: boolean;
  micStatusHint?: string | null;
  onWishTextChange: (value: string) => void;
  onLaunchWish: () => void;
  onToggleMicBlow?: () => void;
  onNext: () => void;
}

/**
 * Chapter 4 — "Hộp Điều Ước Giữa Thiên Hà"
 * Luxury glass wish composer with 3 quick chips, primary comet launch CTA,
 * microphone blow pill hook (for Step 5), and post-impact sweet reply.
 */
export function Chapter4WishBox({
  wishText,
  flightPhase,
  micBlowListening = false,
  micStatusHint = null,
  onWishTextChange,
  onLaunchWish,
  onToggleMicBlow,
  onNext,
}: Chapter4WishBoxProps) {
  const [localHint, setLocalHint] = useState<string | null>(null);
  const copy = GIFT_CONFIG.story.chapter4;

  const handleChipClick = (chip: string) => {
    if (flightPhase === 'flying') return;
    const trimmed = wishText.trim();
    if (!trimmed) {
      onWishTextChange(chip);
    } else if (!trimmed.includes(chip)) {
      onWishTextChange(`${trimmed}, ${chip.toLowerCase()}`);
    }
  };

  const handleMicPillClick = () => {
    if (onToggleMicBlow) {
      onToggleMicBlow();
    } else {
      setLocalHint('Cảm biến thổi Micro sẽ kích hoạt cùng hệ thống âm thanh ở bước tiếp theo ✨');
    }
  };

  const hintMessage = micStatusHint ?? localHint;

  return (
    <section
      aria-label={copy.eyebrow}
      className={[
        'pointer-events-auto fixed right-7 top-1/2 z-20 w-[min(92vw,430px)] -translate-y-1/2',
        'rounded-3xl bg-[#100A14]/55 p-6 backdrop-blur-xl',
        'border border-amber-200/20 shadow-2xl transition-all duration-500',
      ].join(' ')}
    >
      <p className="font-sans text-[10px] uppercase tracking-[0.32em] text-[#E5B96F]/85">
        {copy.eyebrow}
      </p>

      {flightPhase !== 'landed' ? (
        <>
          <h2 className="mt-1.5 font-serif text-2xl font-semibold text-[#FFF7F1]">
            {copy.heading}
          </h2>
          <p className="mt-1.5 font-sans text-xs leading-relaxed text-[#FFF7F1]/72">
            {copy.description}
          </p>

          {/* Wish Textarea */}
          <div className="mt-4">
            <textarea
              rows={3}
              value={wishText}
              disabled={flightPhase === 'flying'}
              onChange={(e) => onWishTextChange(e.target.value)}
              placeholder={copy.placeholder}
              className="w-full resize-none rounded-2xl border border-amber-200/25 bg-[#0A060E]/65 px-4 py-3 font-sans text-xs leading-relaxed text-[#FFF7F1] placeholder:text-[#FFF7F1]/38 focus:border-[#E5B96F]/75 focus:outline-none disabled:opacity-60"
            />
          </div>

          {/* 3 Quick Chips */}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {copy.quickChips.map((chip) => {
              const active = wishText.includes(chip) || wishText.toLowerCase().includes(chip.toLowerCase());
              return (
                <button
                  key={chip}
                  type="button"
                  disabled={flightPhase === 'flying'}
                  onClick={() => handleChipClick(chip)}
                  className={[
                    'cursor-pointer rounded-full px-3 py-1 font-sans text-[11px] transition-all',
                    active
                      ? 'border border-[#E5B96F]/65 bg-[#E5B96F]/22 text-[#FFF7F1]'
                      : 'border border-amber-200/18 bg-white/[0.04] text-[#FFF7F1]/75 hover:border-[#E5B96F]/45 hover:text-[#FFF7F1]',
                  ].join(' ')}
                >
                  + {chip}
                </button>
              );
            })}
          </div>

          {/* Primary Launch Button */}
          <button
            type="button"
            disabled={flightPhase === 'flying'}
            onClick={onLaunchWish}
            className="mt-4 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-[#FFF7F1]/35 bg-gradient-to-r from-[#C89648] via-[#E5B96F] to-[#C89648] px-4 py-3 font-sans text-xs font-semibold tracking-wide text-[#100A14] shadow-[0_0_26px_rgba(229,185,111,0.38)] transition-all duration-300 hover:brightness-110 disabled:cursor-wait disabled:opacity-75"
          >
            <Sparkles className={flightPhase === 'flying' ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            <span>{flightPhase === 'flying' ? copy.launchingLabel : copy.launchButton}</span>
          </button>

          {/* Optional Microphone Blow Pill */}
          <button
            type="button"
            disabled={flightPhase === 'flying'}
            onClick={handleMicPillClick}
            className={[
              'mt-2.5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-full px-4 py-2 font-sans text-[11px] transition-all',
              micBlowListening
                ? 'border border-[#E5B96F] bg-[#E5B96F]/18 text-[#FFF7F1] shadow-[0_0_18px_rgba(229,185,111,0.28)]'
                : 'border border-amber-200/20 bg-white/[0.03] text-[#E5B96F]/90 hover:border-amber-200/40 hover:bg-white/[0.07]',
            ].join(' ')}
          >
            <Wind className={micBlowListening ? 'h-3.5 w-3.5 animate-pulse' : 'h-3.5 w-3.5'} />
            <span>{copy.micBlowPill}</span>
          </button>

          {hintMessage && (
            <p className="mt-2 text-center font-sans text-[11px] text-[#E5B96F]/85">
              {hintMessage}
            </p>
          )}
        </>
      ) : (
        /* Sweet Reply Revealed After Apex Star Comet Impact */
        <div className="mt-2 space-y-4">
          <div className="rounded-2xl border border-[#E5B96F]/45 bg-gradient-to-br from-[#E5B96F]/16 via-[#100A14]/60 to-[#9E2A3B]/20 p-4 shadow-[0_0_26px_rgba(229,185,111,0.16)]">
            <h2 className="font-serif text-2xl font-semibold text-[#FFF7F1]">
              {copy.replyTitle}
            </h2>
            <p className="mt-2 font-sans text-xs leading-relaxed text-[#FFF7F1]/82">
              {copy.replyBody}
            </p>
            {wishText.trim() && (
              <p className="mt-3 rounded-xl border border-amber-200/20 bg-[#0A060E]/55 px-3.5 py-2.5 font-serif text-base italic text-[#E5B96F]">
                “{wishText.trim()}”
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onNext}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-amber-200/25 bg-[#9E2A3B]/85 px-4 py-2.5 font-sans text-xs font-semibold tracking-wide text-[#FFF7F1] shadow-lg transition-all duration-300 hover:border-[#E5B96F]/60 hover:bg-[#9E2A3B]"
          >
            <span>{copy.nextButton}</span>
          </button>
        </div>
      )}
    </section>
  );
}
