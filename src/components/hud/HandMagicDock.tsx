import { useEffect, useRef, useState, type RefObject } from 'react';
import { Eye, EyeOff, Hand, Loader2 } from 'lucide-react';
import type { HandTrackerFrame } from '../../vision/HandTracker';

const PIP_WIDTH = 140;
const PIP_HEIGHT = 105;

const SKELETON_EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const FINGERTIP_INDICES = new Set([4, 8, 12, 16, 20]);

export type HandMagicPhase = 'off' | 'loading' | 'active' | 'error';

interface HandMagicDockProps {
  phase: HandMagicPhase;
  errorMessage: string | null;
  frame: HandTrackerFrame | null;
  videoRef: RefObject<HTMLVideoElement | null>;
  onToggle: () => void;
  hideDockButton?: boolean;
}

/**
 * Bottom-left "Phép thuật bàn tay ✋" dock + toggleable bottom-right 140x105px
 * frosted-glass PiP hand-skeleton badge & Vietnamese gesture status pill.
 */
export function HandMagicDock({
  phase,
  errorMessage,
  frame,
  videoRef,
  onToggle,
  hideDockButton = false,
}: HandMagicDockProps) {
  const [pipVisible, setPipVisible] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const isRunning = phase === 'loading' || phase === 'active';

  // Draw stylized golden-ivory hand skeleton onto the 140x105 PiP overlay at 20 FPS
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, PIP_WIDTH, PIP_HEIGHT);
    const landmarks = frame?.landmarks;
    if (!landmarks || landmarks.length < 21) return;

    const isVortex = frame.wandMode === 'vortex';
    const boneStroke = isVortex ? 'rgba(242, 181, 196, 0.78)' : 'rgba(229, 185, 111, 0.78)';
    const tipFill = isVortex ? '#FF9EB5' : '#FFF3D1';

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = boneStroke;
    ctx.lineWidth = 1.35;

    ctx.beginPath();
    for (let i = 0; i < SKELETON_EDGES.length; i++) {
      const [a, b] = SKELETON_EDGES[i];
      const pa = landmarks[a];
      const pb = landmarks[b];
      ctx.moveTo(pa.x * PIP_WIDTH, pa.y * PIP_HEIGHT);
      ctx.lineTo(pb.x * PIP_WIDTH, pb.y * PIP_HEIGHT);
    }
    ctx.stroke();

    for (let i = 0; i < landmarks.length; i++) {
      const pt = landmarks[i];
      const x = pt.x * PIP_WIDTH;
      const y = pt.y * PIP_HEIGHT;
      const isTip = FINGERTIP_INDICES.has(i);
      const isWandTip = frame.wandActive && (i === 8 || (isVortex && i === 4));

      if (isWandTip) {
        ctx.fillStyle = isVortex ? 'rgba(242, 165, 196, 0.4)' : 'rgba(229, 185, 111, 0.42)';
        ctx.beginPath();
        ctx.arc(x, y, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = isTip ? tipFill : 'rgba(255, 247, 241, 0.75)';
      ctx.beginPath();
      ctx.arc(x, y, isWandTip ? 2.6 : isTip ? 2.0 : 1.25, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [frame]);

  return (
    <>
      {/* Bottom-left toggle dock (hidden when unified inside PowerDock) */}
      {!hideDockButton && (
        <div className="pointer-events-auto fixed bottom-5 left-7 z-30 flex flex-col items-start gap-2">
        {errorMessage && (
          <div className="max-w-xs rounded-2xl border border-rose-300/30 bg-[#100A14]/85 px-3.5 py-2 font-sans text-[11px] leading-snug text-rose-200 backdrop-blur-xl shadow-xl">
            {errorMessage}
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggle}
            aria-pressed={isRunning}
            className={[
              'group flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 font-sans text-xs font-medium tracking-wide backdrop-blur-xl shadow-2xl transition-all duration-300',
              phase === 'active'
                ? 'border border-[#E5B96F]/70 bg-[#100A14]/75 text-[#E5B96F] shadow-[0_0_24px_rgba(229,185,111,0.3)]'
                : phase === 'loading'
                  ? 'border border-[#E5B96F]/45 bg-[#100A14]/70 text-[#FFF7F1]/85'
                  : 'border border-amber-200/20 bg-[#100A14]/55 text-[#FFF7F1]/82 hover:border-[#E5B96F]/55 hover:text-[#FFF7F1]',
            ].join(' ')}
          >
            {phase === 'loading' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E5B96F]" />
            ) : (
              <Hand
                className={[
                  'h-3.5 w-3.5 transition-transform duration-300',
                  phase === 'active' ? 'text-[#E5B96F]' : 'text-[#E5B96F]/80 group-hover:rotate-12',
                ].join(' ')}
              />
            )}
            <span>
              {phase === 'loading' ? 'Đang đánh thức phép thuật…' : 'Phép thuật bàn tay ✋'}
            </span>
            {phase === 'active' && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_#6ee7b7]" />
            )}
          </button>

          <p className="pointer-events-none hidden select-none font-sans text-[11px] tracking-wide text-[#FFF7F1]/42 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] xl:block">
            Di chuột: gợn sóng · Giữ chuột phải / Space: hố đen · Kéo xoay · Cuộn thu phóng
          </p>
        </div>
        </div>
      )}

      {/* Bottom-right toggleable 140x105px frosted glass PiP badge */}
      {isRunning && (
        <div className="pointer-events-auto fixed bottom-5 right-7 z-30 flex flex-col items-end gap-1.5">
          {/* Keep the <video> mounted even when preview is visually collapsed so 20 FPS inference continues */}
          <div
            className={
              pipVisible
                ? 'relative h-[105px] w-[140px] overflow-hidden rounded-2xl border border-amber-200/25 bg-[#100A14]/65 backdrop-blur-xl shadow-2xl'
                : 'pointer-events-none fixed -left-[9999px] top-0 h-[105px] w-[140px] opacity-0'
            }
          >
            <video
              ref={videoRef}
              muted
              playsInline
              className="h-full w-full -scale-x-100 object-cover opacity-35 brightness-90 contrast-110"
            />
            <canvas
              ref={canvasRef}
              width={PIP_WIDTH}
              height={PIP_HEIGHT}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />

            {/* Subtle top bar inside PiP */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-2 py-1">
              <span className="flex items-center gap-1 font-sans text-[9px] uppercase tracking-widest text-[#E5B96F]/85">
                <span
                  className={
                    frame?.handDetected
                      ? 'h-1.5 w-1.5 rounded-full bg-emerald-300 shadow-[0_0_6px_#6ee7b7]'
                      : 'h-1.5 w-1.5 rounded-full bg-amber-300/60'
                  }
                />
                20fps
              </span>
              <button
                type="button"
                onClick={() => setPipVisible(false)}
                title="Thu gọn khung camera"
                className="pointer-events-auto cursor-pointer rounded-full bg-[#100A14]/60 p-0.5 text-[#FFF7F1]/65 transition-colors hover:text-[#FFF7F1]"
              >
                <EyeOff className="h-3 w-3" />
              </button>
            </div>

            {/* 450ms gesture confirmation progress bar */}
            {frame && frame.holdProgress > 0 && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/10">
                <div
                  className="h-full bg-gradient-to-r from-[#E5B96F] to-[#FFF7F1] transition-[width] duration-75"
                  style={{ width: `${Math.round(frame.holdProgress * 100)}%` }}
                />
              </div>
            )}
          </div>

          {/* Detected Vietnamese gesture label pill (+ PiP restore toggle when hidden) */}
          <div className="flex items-center gap-1.5 rounded-full border border-amber-200/20 bg-[#100A14]/65 px-3 py-1 font-sans text-[11px] text-[#FFF7F1]/90 backdrop-blur-xl shadow-xl">
            <span className="text-[#E5B96F]">✦</span>
            <span>
              {phase === 'loading'
                ? 'Đang mở camera…'
                : (frame?.gestureLabel ?? 'Đưa tay trước camera…')}
            </span>
            {!pipVisible && (
              <button
                type="button"
                onClick={() => setPipVisible(true)}
                title="Hiện khung camera"
                className="ml-1 cursor-pointer text-[#E5B96F]/85 hover:text-[#FFF7F1]"
              >
                <Eye className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
