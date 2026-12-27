import { GIFT_CONFIG } from '../../config/giftConfig';

interface TitleMarkProps {
  peerCount?: number;
}

/** Minimal top-left title mark + optional real-time Co-Presence pill. */
export function TitleMark({ peerCount = 1 }: TitleMarkProps) {
  return (
    <header className="pointer-events-none fixed left-8 top-6 z-20 select-none">
      <p className="font-sans text-[10px] uppercase tracking-[0.42em] text-[#f5d89a]/60">
        {GIFT_CONFIG.dates.specialDateLabel}
      </p>
      <h1 className="mt-1 font-script text-3xl text-[#f8f5ef] drop-shadow-[0_0_18px_rgba(245,216,154,0.35)]">
        {GIFT_CONFIG.title}
      </h1>
      <p className="mt-0.5 font-serif text-base italic text-[#f2b5c4]/85">
        Dành tặng {GIFT_CONFIG.recipient.name} · {GIFT_CONFIG.recipient.nickname}
      </p>
      {peerCount >= 2 && (
        <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[#E5B96F]/40 bg-[#100A14]/65 px-3 py-1 font-sans text-[10px] font-medium text-[#E5B96F] backdrop-blur-xl shadow-lg">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-300 shadow-[0_0_8px_#fcd34d]" />
          <span>✨ Đang cùng ngắm thiên hà ({peerCount} người)</span>
        </div>
      )}
    </header>
  );
}
