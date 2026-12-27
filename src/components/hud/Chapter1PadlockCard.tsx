import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { GIFT_CONFIG } from '../../config/giftConfig';
import { ChristmasOrnamentSvg, TigerPadlockSvg } from './HolidayIllustrations';

interface Chapter1PadlockCardProps {
  /** Triggered immediately when love wins so the 3D galaxy coalesces into the Tree + starts music. */
  onUnlockStart: () => void;
  /** Triggered after the celebratory burst finishes so Chapter 2 glides in. */
  onComplete: () => void;
}

type TrollPhase = 'idle' | 'troll' | 'direct-love';

interface BurstParticle {
  id: number;
  kind: 'heart' | 'snow';
  tx: string;
  ty: string;
  rot: string;
  delay: string;
}

const BURST_PARTICLES: readonly BurstParticle[] = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2;
  const dist = 62 + (i % 3) * 30;
  return {
    id: i,
    kind: i % 2 === 0 ? 'heart' : 'snow',
    tx: `${Math.round(Math.cos(angle) * dist)}px`,
    ty: `${Math.round(Math.sin(angle) * dist - 18)}px`,
    rot: `${(i % 2 === 0 ? 1 : -1) * (18 + i * 7)}deg`,
    delay: `${(i % 5) * 35}ms`,
  };
});

/**
 * Chapter 1 — "Ổ Khóa Thiên Hà"
 * Centered luxury glass cover card with illustrated golden Tiger Padlock and
 * Signature Troll Choreography ornaments ("Ghéc anh" vs "Yêu anh").
 */
export function Chapter1PadlockCard({ onUnlockStart, onComplete }: Chapter1PadlockCardProps) {
  const [phase, setPhase] = useState<TrollPhase>('idle');
  const timerRef = useRef<number | null>(null);
  const copy = GIFT_CONFIG.story.chapter1;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const triggerUnlock = (mode: 'troll' | 'direct-love') => {
    if (phase !== 'idle') return;
    setPhase(mode);
    onUnlockStart();
    timerRef.current = window.setTimeout(() => {
      onComplete();
    }, 1450);
  };

  const unlocked = phase !== 'idle';

  return (
    <section
      aria-label={copy.eyebrow}
      className={[
        'pointer-events-auto fixed left-1/2 top-1/2 z-20 w-[min(92vw,460px)] -translate-x-1/2 -translate-y-1/2',
        'rounded-3xl bg-[#100A14]/55 px-8 py-8 text-center backdrop-blur-xl',
        'border border-amber-200/20 shadow-2xl transition-all duration-700',
        unlocked ? 'scale-[1.02] border-[#E5B96F]/45' : '',
      ].join(' ')}
    >
      <p className="font-sans text-[11px] uppercase tracking-[0.34em] text-[#E5B96F]/85">
        {copy.eyebrow}
      </p>

      <div className="mt-3 flex justify-center">
        <TigerPadlockSvg unlocked={unlocked} />
      </div>

      <h2 className="mt-2 font-serif text-3xl font-semibold tracking-wide text-[#FFF7F1]">
        {copy.prompt}
      </h2>

      <p className="mt-2 font-sans text-xs leading-relaxed text-[#FFF7F1]/68">
        {unlocked ? copy.unlockedToast : copy.subtext}
      </p>

      {/* Interactive Christmas Ornaments */}
      <div className="relative mt-6 flex min-h-[146px] items-start justify-center gap-12">
        {/* Pine green ornament: "Ghéc anh" */}
        <div className="relative flex flex-col items-center">
          {phase === 'troll' && (
            <span className="pointer-events-none absolute -top-7 whitespace-nowrap rounded-full border border-emerald-200/25 bg-[#100A14]/85 px-2.5 py-0.5 font-sans text-[10px] text-emerald-200 shadow-lg">
              Á á hông cho ghéc đâu!! 🏃‍♂️💨
            </span>
          )}
          <button
            type="button"
            disabled={unlocked}
            onClick={() => triggerUnlock('troll')}
            className={[
              'group flex cursor-pointer flex-col items-center focus:outline-none',
              phase === 'troll'
                ? 'animate-scurry-off pointer-events-none'
                : phase === 'direct-love'
                  ? 'pointer-events-none scale-75 opacity-0 transition-all duration-500'
                  : 'transition-transform duration-300 hover:-translate-y-1.5',
            ].join(' ')}
          >
            <ChristmasOrnamentSvg
              variant="pine"
              showLegs={phase === 'troll'}
              mood={phase === 'troll' ? 'panic' : 'idle'}
            />
            <span className="mt-1 rounded-full border border-emerald-300/25 bg-emerald-950/55 px-3.5 py-1 font-sans text-xs font-medium text-[#FFF7F1]/90 transition-colors group-hover:border-emerald-300/50">
              {copy.teaseOption}
            </span>
          </button>
        </div>

        {/* Burgundy ornament: "Yêu anh" */}
        <div className="relative flex flex-col items-center">
          <button
            type="button"
            disabled={unlocked}
            onClick={() => triggerUnlock('direct-love')}
            className={[
              'group relative flex cursor-pointer flex-col items-center focus:outline-none',
              phase === 'troll'
                ? 'animate-hop-center'
                : phase === 'direct-love'
                  ? '-translate-x-[84px] scale-110 transition-all duration-500'
                  : 'transition-transform duration-300 hover:-translate-y-1.5',
            ].join(' ')}
          >
            {/* Bursting hearts & snowflakes centered on the winning ornament */}
            {unlocked && (
              <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                {BURST_PARTICLES.map((item) => (
                  <span
                    key={item.id}
                    style={
                      {
                        '--tx': item.tx,
                        '--ty': item.ty,
                        '--rot': item.rot,
                        animationDelay: item.delay,
                      } as CSSProperties
                    }
                    className="animate-burst-particle absolute left-0 top-0 select-none text-base"
                  >
                    {item.kind === 'heart' ? '❤️' : '❄️'}
                  </span>
                ))}
              </div>
            )}

            <ChristmasOrnamentSvg
              variant="burgundy"
              showLegs={unlocked}
              mood={unlocked ? 'happy' : 'idle'}
            />
            <span className="mt-1 rounded-full border border-[#E5B96F]/45 bg-[#9E2A3B]/80 px-4 py-1 font-sans text-xs font-semibold text-[#FFF7F1] shadow-[0_0_18px_rgba(158,42,59,0.5)] transition-all group-hover:border-[#E5B96F] group-hover:bg-[#9E2A3B]">
              {copy.loveOption}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}
