import { Loader2, Sparkles } from 'lucide-react';
import type { DepthProgressEvent } from '../../ai/DepthPipeline';

interface DepthProgressPillProps {
  progress: DepthProgressEvent | null;
  toastMessage: string | null;
}

/**
 * Refined floating Vietnamese progress pill for first-time on-device AI depth
 * warmup & 3D point-cloud reconstruction (plus brief dev/status toasts).
 */
export function DepthProgressPill({ progress, toastMessage }: DepthProgressPillProps) {
  if (!progress && !toastMessage) return null;

  return (
    <div className="pointer-events-none fixed left-1/2 top-20 z-30 flex -translate-x-1/2 flex-col items-center gap-2">
      {progress && (
        <div className="glass-panel flex min-w-[300px] max-w-[90vw] flex-col gap-2 rounded-2xl px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E5B96F]" />
              <span className="font-sans text-xs font-medium text-[#FFF7F1]">
                {progress.label}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {progress.device && (
                <span className="rounded-full border border-amber-200/20 bg-white/[0.06] px-1.5 py-0.5 font-sans text-[9px] uppercase tracking-wider text-[#E5B96F]/90">
                  {progress.device}
                </span>
              )}
              <span className="font-sans text-[11px] font-semibold tabular-nums text-[#E5B96F]">
                {progress.progress}%
              </span>
            </div>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#C89648] via-[#E5B96F] to-[#FFF7F1] transition-[width] duration-200"
              style={{ width: `${Math.max(4, Math.min(100, progress.progress))}%` }}
            />
          </div>
        </div>
      )}

      {toastMessage && !progress && (
        <div className="glass-panel flex items-center gap-2 rounded-full px-4 py-2 font-sans text-xs text-[#FFF7F1]">
          <Sparkles className="h-3.5 w-3.5 text-[#E5B96F]" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
