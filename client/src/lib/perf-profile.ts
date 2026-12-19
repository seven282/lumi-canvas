// Canvas performance profiling （画布性能剖析， v1.4.0): pure
// frame-time statistics for the 运行状态 panel. The panel samples
// requestAnimationFrame deltas for a few seconds while the user
// pans/zooms; this module turns those deltas into FPS / p95 /
// jank counts and a plain-language verdict. No DOM here.

export interface FrameStats {
  frames: number;
  fps: number;
  avgMs: number;
  p95Ms: number;
  worstMs: number;
  /** Frames slower than 50ms (visible hitch). */
  jankFrames: number;
  level: "ok" | "warn" | "high";
  advice: string;
}

export function frameStats(deltasMs: number[]): FrameStats {
  const usable = deltasMs.filter(
    (d) => Number.isFinite(d) && d > 0 && d <= 1000,
  );
  if (usable.length === 0) {
    return {
      frames: 0,
      fps: 0,
      avgMs: 0,
      p95Ms: 0,
      worstMs: 0,
      jankFrames: 0,
      level: "warn",
      advice: "采样不足：剖析时拖动画布或缩放，再测一次。",
    };
  }
  const sorted = [...usable].sort((a, b) => a - b);
  const sum = usable.reduce((a, b) => a + b, 0);
  const avgMs = sum / usable.length;
  const fps = 1000 / avgMs;
  const p95Ms =
    sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)] ??
    avgMs;
  const worstMs = sorted[sorted.length - 1] ?? avgMs;
  const jankFrames = usable.filter((d) => d > 50).length;
  const level: FrameStats["level"] =
    fps >= 50 && jankFrames === 0 ? "ok" : fps >= 30 ? "warn" : "high";
  const advice =
    level === "ok"
      ? "流畅：当前画布规模下拖动缩放跟手，不用开流畅模式。"
      : level === "warn"
        ? "略有卡顿：开启流畅模式，或把不常用的卡收进画框/归档项目。"
        : "明显卡顿：开启流畅模式，检测重复图片合并，并考虑拆分项目。";
  return {
    frames: usable.length,
    fps: Math.round(fps * 10) / 10,
    avgMs: Math.round(avgMs * 10) / 10,
    p95Ms: Math.round(p95Ms * 10) / 10,
    worstMs: Math.round(worstMs * 10) / 10,
    jankFrames,
    level,
    advice,
  };
}
