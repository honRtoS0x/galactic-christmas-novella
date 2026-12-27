import { Activity, Layers, Sparkles } from 'lucide-react';
import type { EngineStats } from '../../webgl/GalaxyEngine';

interface EngineStatusBadgeProps {
  stats: EngineStats | null;
  error: string | null;
}

const STATUS_STYLES = {
  compiling: { dot: 'bg-amber-300', text: 'Đang biên dịch shader…' },
  ok: { dot: 'bg-emerald-300', text: 'Shader OK' },
  error: { dot: 'bg-rose-400', text: 'Lỗi shader' },
} as const;

/** Compact status pill: shader health, attribute budget, grain count, and FPS. */
export function EngineStatusBadge({ stats, error }: EngineStatusBadgeProps) {
  if (error) {
    return (
      <div className="glass-panel pointer-events-auto fixed right-6 top-6 z-20 max-w-sm rounded-2xl px-4 py-3 text-xs text-rose-200">
        {error}
      </div>
    );
  }

  const status = STATUS_STYLES[stats?.shaderStatus ?? 'compiling'];
  const warnCount = stats?.shaderWarnings.length ?? 0;

  return (
    <div className="glass-panel pointer-events-none fixed right-6 top-6 z-20 flex items-center gap-3.5 rounded-full px-4 py-2 font-sans text-[11px] tracking-wide text-white/70">
      <span className="flex items-center gap-1.5">
        <span className={`h-1.5 w-1.5 rounded-full ${status.dot} shadow-[0_0_8px_currentColor]`} />
        {stats?.shaderStatus === 'ok'
          ? `${status.text} · 0 lỗi · ${warnCount} cảnh báo`
          : status.text}
      </span>
      {stats && (
        <>
          <span className="flex items-center gap-1 text-[#9fd8ff]/80">
            <Layers className="h-3 w-3" />
            {stats.attributeCount} attr
          </span>
          <span className="flex items-center gap-1.5 text-[#f5d89a]/85">
            <Sparkles className="h-3 w-3" />
            {stats.particleCount.toLocaleString('vi-VN')} hạt · {stats.qualityLabel}
          </span>
          <span className="flex items-center gap-1.5 tabular-nums">
            <Activity className="h-3 w-3" />
            {stats.fps > 0 ? `${stats.fps} fps` : '— fps'}
          </span>
        </>
      )}
    </div>
  );
}
