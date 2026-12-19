// Ops tab （运行状态， v1.4.0 split from DataPanel.tsx): canvas
// performance, service health, generation/AI counts and the
// anomaly log. Rendered by DataPanel when tab === "ops".
import { api } from "../../api";
import { parseOpsLog, perfAssessment, summarizeOps } from "../../lib/core";
import { Button, Spinner } from "../ui";
import { useQuery } from "@tanstack/react-query";
import { Coins, Gauge, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { frameStats, type FrameStats } from "../../lib/perf-profile";


/** 画布性能剖析 (v1.4.0): 3s rAF frame sampling while the user
 *  pans/zooms, verdict from lib/perf-profile. Same 运行状态 entry
 *  as the static perf card above — no second menu. */
function PerfProfile(props: {
  smoothMode: boolean;
  onToggleSmoothMode: (on: boolean) => void;
}) {
  const [profiling, setProfiling] = useState(false);
  const [result, setResult] = useState<FrameStats | null>(null);
  const [longTasks, setLongTasks] = useState<number | null>(null);
  const rafRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    },
    [],
  );
  const start = () => {
    if (profiling) return;
    setProfiling(true);
    setResult(null);
    let longCount = 0;
    let observer: PerformanceObserver | null = null;
    try {
      observer = new PerformanceObserver((list) => {
        longCount += list.getEntries().length;
      });
      observer.observe({ entryTypes: ["longtask"] });
    } catch {
      observer = null;
    }
    const deltas: number[] = [];
    let last = performance.now();
    const startedAt = last;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      observer?.disconnect();
      setLongTasks(observer ? longCount : null);
      setResult(frameStats(deltas));
      setProfiling(false);
    };
    const tick = (ts: number) => {
      deltas.push(ts - last);
      last = ts;
      if (ts - startedAt < 3000) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        finish();
      }
    };
    rafRef.current = requestAnimationFrame(tick);
    // rAF can be throttled (background tab / older WebView):
    // finish on time with whatever frames were sampled.
    window.setTimeout(finish, 3200);
  };
  return (
    <div aria-label="画布性能剖析" className="mb-2 rounded-2xl bg-[var(--surface-2)] p-3.5">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <Play size={16} className="text-[var(--accent)]" /> 性能剖析
        {result && (
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${result.level === "high" ? "bg-[var(--danger-soft)] text-[var(--danger)]" : result.level === "warn" ? "bg-[var(--warning-soft)] text-[var(--warning)]" : "bg-[var(--success-soft)] text-[var(--success)]"}`}>
            {result.level === "high" ? "卡顿" : result.level === "warn" ? "略卡" : "流畅"}
          </span>
        )}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
        点开始后拖动画布、缩放 3 秒，按真实帧时间算 FPS 与卡顿帧。
      </p>
      <button
        type="button"
        aria-label={profiling ? "性能剖析采样中" : "开始性能剖析"}
        disabled={profiling}
        onClick={start}
        className="mt-2 w-full rounded-full bg-[var(--surface)] px-3 py-2 text-[13px] font-medium disabled:opacity-60"
      >
        {profiling ? "采样中…拖动画布试试" : result ? "再测一次" : "开始 3 秒剖析"}
      </button>
      {result && (
        <>
          <div className="mt-2 grid grid-cols-2 gap-2 text-[13px]">
            <p>FPS<br /><span className="font-semibold tabular-nums">{result.fps}</span></p>
            <p>平均 / P95 帧<br /><span className="font-semibold tabular-nums">{result.avgMs} / {result.p95Ms} ms</span></p>
            <p>最慢一帧<br /><span className="font-semibold tabular-nums">{result.worstMs} ms</span></p>
            <p>卡顿帧（&gt;50ms）<br /><span className="font-semibold tabular-nums">{result.jankFrames} / {result.frames} 帧</span>{longTasks != null && <span className="text-[var(--dim)]"> · 长任务 {longTasks}</span>}</p>
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-[var(--dim)]">{result.advice}</p>
          {result.level !== "ok" && !props.smoothMode && (
            <button
              type="button"
              aria-label="剖析后开启流畅模式"
              onClick={() => props.onToggleSmoothMode(true)}
              className="mt-2 w-full rounded-full bg-[var(--accent)] px-3 py-2 text-[13px] font-semibold text-[var(--on-accent)]"
            >
              开启流畅模式
            </button>
          )}
        </>
      )}
    </div>
  );
}

/** 生成成本统计 (v1.4.0): counts in 生成次数 from the generations
 *  table — no invented money figure. */
function GenerationCost() {
  const statsQuery = useQuery({
    queryKey: ["generation-stats"],
    queryFn: () =>
      api.generationStats({ tzOffsetMin: -new Date().getTimezoneOffset() }),
    retry: 1,
  });
  const data = statsQuery.data;
  const maxDay = Math.max(1, ...(data?.byDay.map((d) => d.count) ?? [1]));
  const orientationLabel = (o: string) =>
    o === "portrait" ? "竖版" : o === "landscape" ? "横版" : o === "square" ? "方图" : o;
  return (
    <div aria-label="生成成本统计" className="mb-2 rounded-2xl bg-[var(--surface-2)] p-3.5">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <Coins size={16} className="text-[var(--accent)]" /> 生成成本统计
        <span className="text-[11px] font-normal text-[var(--dim)]">按生成次数计</span>
      </p>
      {statsQuery.isPending && (
        <p className="flex items-center gap-2 py-4 text-sm text-[var(--dim)]">
          <Spinner size={16} /> 统计生成记录…
        </p>
      )}
      {statsQuery.isError && (
        <div className="py-3 text-center">
          <p className="text-sm text-[var(--dim)]">生成统计没读出来。</p>
          <button
            type="button"
            aria-label="重新读取生成成本统计"
            onClick={() => void statsQuery.refetch()}
            className="mt-2 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-medium"
          >
            重新读取
          </button>
        </div>
      )}
      {data && data.total === 0 && (
        <p className="py-3 text-sm text-[var(--dim)]">还没有生成记录，生成第一张图后这里开始计数。</p>
      )}
      {data && data.total > 0 && (
        <>
          <div className="mt-2 grid grid-cols-4 gap-2 text-center text-[13px]">
            {([
              ["今天", data.today],
              ["近 7 天", data.last7Days],
              ["近 30 天", data.last30Days],
              ["累计", data.total],
            ] as const).map(([label, value]) => (
              <p key={label} className="rounded-xl bg-[var(--surface)] px-1 py-2">
                <span className="block text-base font-semibold tabular-nums">{value}</span>
                <span className="text-[11px] text-[var(--dim)]">{label} 次</span>
              </p>
            ))}
          </div>
          <div aria-label="近 14 天生成趋势" className="mt-3 flex h-16 items-end gap-1">
            {data.byDay.map((d) => (
              <div key={d.day} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className="text-[10px] tabular-nums text-[var(--dim)]">{d.count > 0 ? d.count : ""}</span>
                <div
                  className="w-full rounded-t bg-[var(--accent)]"
                  style={{ height: `${Math.max(4, (d.count / maxDay) * 40)}px`, opacity: d.count > 0 ? 1 : 0.25 }}
                />
                <span className="text-[9px] tabular-nums text-[var(--dim)]">{d.day.slice(8)}</span>
              </div>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-[var(--dim)]">近 14 天（柱下为日期）</p>
          {data.byOrientation.length > 0 && (
            <p className="mt-2 text-[13px]">
              {data.byOrientation
                .map((o) => `${orientationLabel(o.orientation)} ${o.count} 次`)
                .join(" · ")}
            </p>
          )}
          {data.byBoard.length > 0 && (
            <ul className="mt-1.5 space-y-0.5 text-[13px] text-[var(--dim)]">
              {data.byBoard.map((b) => (
                <li key={b.boardId} className="flex justify-between gap-2">
                  <span className="min-w-0 truncate">「{b.boardName}」</span>
                  <span className="shrink-0 tabular-nums">{b.count} 次</span>
                </li>
              ))}
            </ul>
          )}
          {data.truncated && (
            <p className="mt-1.5 text-[11px] text-[var(--dim)]">
              记录超过 10000 次，趋势与排行按最近 10000 次统计，累计为总数。
            </p>
          )}
        </>
      )}
    </div>
  );
}

export function OpsTab(props: {
  offlineQueueCount: number;
  onSyncNow: () => void;
  perf: {
    openMs: number | null;
    nodeCount: number;
    imageCount: number;
    visibleCount: number;
    smoothMode: boolean;
  };
  onToggleSmoothMode: (on: boolean) => void;
  onDetectDuplicates: () => void;
}) {
  const opsQuery = useQuery({
    queryKey: ["ops"],
    queryFn: () => api.listOps({ limit: 80 }),
    retry: 1,
  });
  const healthQuery = useQuery({
    queryKey: ["health"],
    queryFn: () => api.getHealth({}),
    retry: 1,
  });
  const localOps = (() => {
    try {
      return parseOpsLog(window.localStorage.getItem("canvas-ops-log-v1"));
    } catch {
      return [];
    }
  })();
  const localSummary = summarizeOps(localOps);
  return (
    <>
              {(() => {
                const mem = (performance as unknown as {
                  memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
                }).memory;
                const heapUsedMb = mem ? mem.usedJSHeapSize / 1048576 : null;
                const heapLimitMb = mem ? mem.jsHeapSizeLimit / 1048576 : null;
                const deviceMemoryGb =
                  (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? null;
                const assessment = perfAssessment({
                  nodeCount: props.perf.nodeCount,
                  imageCount: props.perf.imageCount,
                  visibleCount: props.perf.visibleCount,
                  heapUsedMb, heapLimitMb, deviceMemoryGb,
                });
                return (
                  <div aria-label="画布性能" className="mb-2 rounded-2xl bg-[var(--surface-2)] p-3.5">
                    <p className="flex items-center gap-1.5 text-sm font-semibold">
                      <Gauge size={16} className="text-[var(--accent)]" /> 画布性能
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${assessment.level === "high" ? "bg-[var(--danger-soft)] text-[var(--danger)]" : assessment.level === "warn" ? "bg-[var(--warning-soft)] text-[var(--warning)]" : "bg-[var(--success-soft)] text-[var(--success)]"}`}>
                        {assessment.level === "high" ? "偏重" : assessment.level === "warn" ? "略重" : "流畅"}
                      </span>
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-[13px]">
                      <p>打开耗时<br /><span className="font-semibold tabular-nums">{props.perf.openMs != null ? `${props.perf.openMs} ms` : "测量中…"}</span></p>
                      <p>卡片 / 图片卡<br /><span className="font-semibold tabular-nums">{props.perf.nodeCount} / {props.perf.imageCount} 张</span></p>
                      <p>当前渲染<br /><span className="font-semibold tabular-nums">{props.perf.visibleCount} 张</span><span className="text-[var(--dim)]">（画布外不渲染）</span></p>
                      <p>页面内存<br /><span className="font-semibold tabular-nums">{heapUsedMb != null ? `${Math.round(heapUsedMb)} MB` : "浏览器不提供"}</span>{deviceMemoryGb != null && <span className="text-[var(--dim)]"> · 设备约 {deviceMemoryGb}GB</span>}</p>
                    </div>
                    {assessment.reasons.length > 0 && (
                      <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[13px] leading-relaxed text-[var(--dim)]">
                        {assessment.reasons.map((r) => <li key={r}>{r}</li>)}
                      </ul>
                    )}
                    <div className="mt-2.5 flex items-center gap-2">
                      <button type="button" role="switch" aria-checked={props.perf.smoothMode}
                        aria-label="流畅模式开关"
                        onClick={() => props.onToggleSmoothMode(!props.perf.smoothMode)}
                        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${props.perf.smoothMode ? "bg-emerald-500" : "bg-[var(--border)]"}`}>
                        <span className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all"
                          style={{ left: props.perf.smoothMode ? 22 : 2 }} />
                      </button>
                      <p className="min-w-0 flex-1 text-[13px]">
                        流畅模式<span className="block text-xs text-[var(--dim)]">画布外的卡更早卸载、图片渐进加载（先缩略图后大图）</span>
                      </p>
                    </div>
                    {assessment.level !== "ok" && (
                      <button type="button" aria-label="检测重复图片并合并减负"
                        onClick={props.onDetectDuplicates}
                        className="mt-2.5 w-full rounded-full bg-[var(--surface)] px-3 py-2 text-[13px] font-medium">
                        检测重复图片并合并（少加载大图）
                      </button>
                    )}
                  </div>
                );
              })()}
              <PerfProfile smoothMode={props.perf.smoothMode} onToggleSmoothMode={props.onToggleSmoothMode} />
              <GenerationCost />
              <div className="grid grid-cols-2 gap-2" role="status" aria-label="运行状态概览">
                <div className="rounded-2xl bg-[var(--surface-2)] p-3">
                  <p className="text-xs text-[var(--dim)]">服务状态</p>
                  <p className="mt-1 text-sm font-semibold">
                    {healthQuery.isPending
                      ? "检查中…"
                      : healthQuery.isError
                        ? "连不上服务"
                        : `正常 · ${healthQuery.data?.boards ?? 0} 个项目 / ${healthQuery.data?.nodes ?? 0} 张卡`}
                  </p>
                  {healthQuery.isError && (
                    <button
                      type="button"
                      aria-label="重新检查服务状态"
                      onClick={() => void healthQuery.refetch()}
                      className="mt-2 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-medium"
                    >
                      重新检查
                    </button>
                  )}
                </div>
                <div className="rounded-2xl bg-[var(--surface-2)] p-3">
                  <p className="text-xs text-[var(--dim)]">待同步离线编辑</p>
                  <p className="mt-1 text-sm font-semibold">
                    {props.offlineQueueCount} 项
                  </p>
                  {props.offlineQueueCount > 0 && (
                    <button
                      type="button"
                      aria-label="立即同步离线编辑"
                      onClick={props.onSyncNow}
                      className="mt-2 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)]"
                    >
                      立即同步
                    </button>
                  )}
                </div>
                <div className="rounded-2xl bg-[var(--surface-2)] p-3">
                  <p className="text-xs text-[var(--dim)]">近 1 小时生成 / AI</p>
                  <p className="mt-1 text-sm font-semibold">
                    {opsQuery.data
                      ? `${opsQuery.data.counts.generateLastHour} 次生成 · ${opsQuery.data.counts.aiLastHour} 次 AI`
                      : "—"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--dim)]">
                    防刷上限：每分钟 60 次
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--surface-2)] p-3">
                  <p className="text-xs text-[var(--dim)]">本机记录</p>
                  <p className="mt-1 text-sm font-semibold">
                    错误 {localSummary.errors} · 慢操作 {localSummary.slow} ·
                    离线排队 {localSummary.offline}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--dim)]">
                    保存冲突 {localSummary.conflicts} 次
                    {localSummary.slowestMs > 0
                      ? ` · 最慢 ${(localSummary.slowestMs / 1000).toFixed(1)} 秒`
                      : ""}
                  </p>
                </div>
              </div>
              {opsQuery.isPending && (
                <p className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--dim)]">
                  <Spinner size={16} /> 读取运行记录…
                </p>
              )}
              {opsQuery.isError && (
                <div className="py-8 text-center">
                  <p className="text-sm text-[var(--dim)]">
                    运行记录没读出来，画布数据不受影响。
                  </p>
                  <Button
                    type="button"
                    aria-label="重新读取运行记录"
                    onClick={() => void opsQuery.refetch()}
                    variant="ghost" className="mt-3"
                  >
                    重新读取
                  </Button>
                </div>
              )}
              {!opsQuery.isPending &&
                !opsQuery.isError &&
                (opsQuery.data?.entries.length ?? 0) === 0 && (
                  <p className="py-8 text-center text-sm text-[var(--dim)]">
                    还没有异常记录：没触发限流、没保存冲突、没慢操作。
                  </p>
                )}
              <ul className="mt-2 divide-y divide-[var(--border)]">
                {(opsQuery.data?.entries ?? []).map((entry) => (
                  <li key={entry.id} className="py-2.5">
                    <p className="text-sm">
                      <span className="font-medium">
                        {entry.kind === "rate-rejected"
                          ? "触发限流"
                          : entry.kind === "conflict"
                            ? "保存冲突"
                            : entry.kind === "slow"
                              ? "慢操作"
                              : "错误"}
                      </span>
                      <span className="text-[var(--dim)]">
                        {" "}
                        · {entry.action}
                        {entry.detail ? ` · ${entry.detail}` : ""}
                        {entry.durationMs > 0
                          ? ` · ${(entry.durationMs / 1000).toFixed(1)} 秒`
                          : ""}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--dim)]">
                      {new Date(entry.createdAt).toLocaleString("zh-CN", {
                        hour12: false,
                      })}
                    </p>
                  </li>
                ))}
              </ul>
    </>
  );
}
