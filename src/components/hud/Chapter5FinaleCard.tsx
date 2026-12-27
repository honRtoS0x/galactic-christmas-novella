import { useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import { GIFT_CONFIG, MESSENGER_URL } from '../../config/giftConfig';
import { SleepingTigerUnderPineSvg } from './HolidayIllustrations';

interface Chapter5FinaleCardProps {
  wishText: string;
  onReplay: () => void;
}

function fireAndForgetCopy(text: string): void {
  if (!text) return;
  try {
    void navigator.clipboard?.writeText(text)?.catch(() => {});
  } catch {
    // Silent fallback — never block navigation
  }
}

/**
 * Chapter 5 — "Giáng Sinh An Lành"
 * Keepsake closing card displaying her wish, sleeping tiger cub under pine branches,
 * native Messenger anchor with non-blocking clipboard auto-copy, manual copy, and replay.
 */
export function Chapter5FinaleCard({ wishText, onReplay }: Chapter5FinaleCardProps) {
  const [copied, setCopied] = useState(false);
  const copy = GIFT_CONFIG.story.chapter5;
  const trimmedWish = wishText.trim();
  const displayWish = trimmedWish || copy.defaultWishFallback;

  const clipboardPayload = trimmedWish
    ? `Điều ước Giáng sinh của Hổ con ✨: "${trimmedWish}"`
    : `Giáng sinh an lành nhé anh 🎄✨`;

  const handleMessengerClick = () => {
    // Strictly synchronous fire-and-forget clipboard write: NO preventDefault, NO setTimeout
    fireAndForgetCopy(clipboardPayload);
    setCopied(true);
  };

  const handleManualCopy = () => {
    fireAndForgetCopy(clipboardPayload);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2600);
  };

  return (
    <section
      aria-label={copy.eyebrow}
      className={[
        'pointer-events-auto fixed right-7 top-1/2 z-20 w-[min(92vw,425px)] -translate-y-1/2',
        'rounded-3xl bg-[#100A14]/55 p-7 text-center backdrop-blur-xl',
        'border border-amber-200/20 shadow-2xl',
      ].join(' ')}
    >
      <p className="font-sans text-[10px] uppercase tracking-[0.34em] text-[#E5B96F]/85">
        {copy.eyebrow}
      </p>

      <div className="mt-2">
        <SleepingTigerUnderPineSvg />
      </div>

      <h2 className="mt-1 font-script text-4xl text-[#FFF7F1] drop-shadow-[0_0_20px_rgba(229,185,111,0.32)]">
        {copy.heading}
      </h2>

      <p className="mt-2.5 font-sans text-xs leading-relaxed text-[#FFF7F1]/78">
        {copy.blessing}
      </p>

      {/* Keepsake Wish Frame */}
      <div className="mt-4 rounded-2xl border border-[#E5B96F]/40 bg-[#0A060E]/55 px-4 py-3.5 text-left">
        <p className="font-sans text-[10px] uppercase tracking-[0.26em] text-[#E5B96F]/85">
          ✦ {copy.wishCardLabel}
        </p>
        <p className="mt-1.5 font-serif text-[17px] italic leading-snug text-[#FFF7F1]">
          “{displayWish}”
        </p>
      </div>

      {/* Primary Native Messenger Anchor (NO preventDefault, NO setTimeout) */}
      <a
        href={MESSENGER_URL}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleMessengerClick}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl border border-[#E5B96F]/65 bg-gradient-to-r from-[#8A2232] via-[#9E2A3B] to-[#8A2232] px-5 py-3 font-sans text-xs font-semibold tracking-wide text-[#FFF7F1] shadow-[0_0_28px_rgba(158,42,59,0.55)] transition-all duration-300 hover:border-[#FFF7F1]/75 hover:brightness-110"
      >
        <span>{copy.messengerCta}</span>
      </a>

      {/* Secondary Actions: Manual Copy Wish + Replay */}
      <div className="mt-3 flex items-center gap-2.5">
        <button
          type="button"
          onClick={handleManualCopy}
          className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-200/20 bg-white/[0.04] px-3 py-2 font-sans text-[11px] font-medium text-[#E5B96F] transition-all hover:border-[#E5B96F]/50 hover:bg-white/[0.08]"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? copy.copiedWishLabel : copy.copyWishButton}</span>
        </button>

        <button
          type="button"
          onClick={onReplay}
          className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-200/20 bg-white/[0.04] px-3.5 py-2 font-sans text-[11px] font-medium text-[#FFF7F1]/78 transition-all hover:border-amber-200/45 hover:text-[#FFF7F1]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{copy.replayButton}</span>
        </button>
      </div>
    </section>
  );
}
