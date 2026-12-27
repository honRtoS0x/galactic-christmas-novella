import { useState } from 'react';
import { Mic, Volume2 } from 'lucide-react';
import { GIFT_CONFIG } from '../../config/giftConfig';
import { WaxSealSvg } from './HolidayIllustrations';

interface Chapter3LetterModalProps {
  voicePlaying?: boolean;
  onToggleVoice?: () => void;
  onNext: () => void;
}

/**
 * Chapter 3 — "Tâm Thư Đêm Giáng Sinh"
 * Starts as a luxury wax-sealed envelope; clicking the burgundy heart seal
 * unfolds the scrollable literary Christmas letter + gold-bordered Promise Box.
 */
export function Chapter3LetterModal({
  voicePlaying = false,
  onToggleVoice,
  onNext,
}: Chapter3LetterModalProps) {
  const [opened, setOpened] = useState(
    () => new URLSearchParams(window.location.search).get('opened') === '1',
  );
  const copy = GIFT_CONFIG.story.chapter3;
  const hasVoiceUrl = GIFT_CONFIG.links.voiceLetterUrl.trim().length > 0;

  if (!opened) {
    return (
      <section
        aria-label={copy.eyebrow}
        className={[
          'pointer-events-auto fixed right-7 top-1/2 z-20 w-[min(92vw,440px)] -translate-y-1/2',
          'overflow-hidden rounded-3xl bg-[#100A14]/55 p-8 text-center backdrop-blur-xl',
          'border border-amber-200/20 shadow-2xl transition-all duration-500',
        ].join(' ')}
      >
        {/* Decorative envelope V-flap lines */}
        <svg
          viewBox="0 0 400 130"
          className="pointer-events-none absolute inset-x-0 top-0 h-32 w-full opacity-35"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 0 L200 118 L400 0"
            fill="rgba(229,185,111,0.06)"
            stroke="#E5B96F"
            strokeWidth="1.2"
          />
        </svg>

        <p className="relative z-10 font-sans text-[10px] uppercase tracking-[0.34em] text-[#E5B96F]/85">
          {copy.eyebrow}
        </p>

        <h2 className="relative z-10 mt-4 font-script text-3xl text-[#FFF7F1] drop-shadow-[0_2px_12px_rgba(229,185,111,0.28)]">
          {copy.envelopeTitle}
        </h2>

        <div className="relative z-10 mt-6 flex flex-col items-center">
          <button
            type="button"
            onClick={() => setOpened(true)}
            aria-label="Mở dấu sáp phong thư"
            className="group relative flex cursor-pointer flex-col items-center focus:outline-none"
          >
            <span className="absolute inset-0 rounded-full bg-[#9E2A3B]/35 blur-xl transition-opacity duration-300 group-hover:opacity-100" />
            <WaxSealSvg />
          </button>
          <p className="mt-3 font-sans text-xs text-[#FFF7F1]/70">
            {copy.envelopeHint}
          </p>
        </div>
      </section>
    );
  }

  return (
    <article
      aria-label={copy.eyebrow}
      className={[
        'pointer-events-auto fixed right-7 top-1/2 z-20 flex max-h-[82vh] w-[min(92vw,460px)] -translate-y-1/2 flex-col',
        'rounded-3xl bg-[#100A14]/55 p-7 backdrop-blur-xl',
        'border border-amber-200/20 shadow-2xl',
      ].join(' ')}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="font-sans text-[10px] uppercase tracking-[0.32em] text-[#E5B96F]/85">
          {copy.eyebrow}
        </p>
        <span className="font-serif text-xs italic text-[#FFF7F1]/55">
          {GIFT_CONFIG.dates.specialDateLabel}
        </span>
      </div>

      {/* Optional Voice Letter Pill (rendered only when VOICE_LETTER_URL is non-empty) */}
      {hasVoiceUrl && (
        <button
          type="button"
          onClick={onToggleVoice}
          className={[
            'mt-3 flex w-fit cursor-pointer items-center gap-2 rounded-full px-4 py-1.5 font-sans text-xs font-medium transition-all',
            voicePlaying
              ? 'border border-[#E5B96F] bg-[#E5B96F]/25 text-[#FFF7F1] shadow-[0_0_20px_rgba(229,185,111,0.35)]'
              : 'border border-amber-200/30 bg-white/[0.05] text-[#E5B96F] hover:bg-[#E5B96F]/15',
          ].join(' ')}
        >
          {voicePlaying ? <Volume2 className="h-3.5 w-3.5 animate-pulse" /> : <Mic className="h-3.5 w-3.5" />}
          <span>{voicePlaying ? copy.voicePillPlaying : copy.voicePillIdle}</span>
        </button>
      )}

      {/* Scrollable literary letter body */}
      <div className="luxury-scroll mt-4 flex-1 space-y-3.5 overflow-y-auto pr-2">
        <h2 className="font-script text-3xl text-[#E5B96F]">
          {copy.salutation}
        </h2>

        {copy.paragraphs.map((paragraph, idx) => (
          <p
            key={idx}
            className="font-serif text-[17px] leading-[1.72] text-[#FFF7F1]/92"
          >
            {paragraph}
          </p>
        ))}

        {/* Highlighted Gold-Bordered Promise Box */}
        <div className="my-4 rounded-2xl border border-[#E5B96F]/55 bg-gradient-to-br from-[#E5B96F]/14 via-[#100A14]/65 to-[#9E2A3B]/18 p-4 shadow-[0_0_25px_rgba(229,185,111,0.14)]">
          <p className="font-sans text-[10px] uppercase tracking-[0.28em] text-[#E5B96F]">
            ✦ {copy.promiseLabel}
          </p>
          <p className="mt-1.5 font-serif text-[17.5px] font-semibold italic leading-relaxed text-[#FFF7F1]">
            “{copy.promiseText}”
          </p>
        </div>

        <p className="pt-1 text-right font-script text-2xl text-[#F2B5C4]">
          {copy.signOff}
        </p>
      </div>

      <button
        type="button"
        onClick={onNext}
        className="mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-amber-200/25 bg-[#9E2A3B]/85 px-4 py-2.5 font-sans text-xs font-semibold tracking-wide text-[#FFF7F1] shadow-lg transition-all duration-300 hover:border-[#E5B96F]/60 hover:bg-[#9E2A3B]"
      >
        <span>{copy.nextButton}</span>
      </button>
    </article>
  );
}
