// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { memo } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { queueEtaMs, formatDurationMs } from "../../lib/reliability";
import { generationCostHint } from "../../lib/core";
import { Button, Spinner, IconButton } from "../ui";
import { Check, ChevronDown, Square, RefreshCw, X, AlertTriangle, Clock } from "lucide-react";
import { type RefObject, type Dispatch, type SetStateAction } from "react";
import { type GenJob, type BatchGenState } from "../../lib/app-shared";

export const GenerationQueue = memo(function GenerationQueue(props: {
  batchCancelRef: RefObject<boolean>;
  batchGen: BatchGenState | null;
  batchSkipRef: RefObject<Set<string>>;
  queueExpanded: boolean;
  queueNow: number;
  runGenerationQueue: (label: string, jobs: GenJob[]) => Promise<Map<string, number> | null>;
  setBatchGen: Dispatch<SetStateAction<BatchGenState | null>>;
  setQueueExpanded: Dispatch<SetStateAction<boolean>>;
}) {
  const { batchCancelRef, batchGen, batchSkipRef, queueExpanded, queueNow, runGenerationQueue, setBatchGen, setQueueExpanded } = props;
  return (
    <>
        {/* Generation queue: per-job 排队/生成中/完成/失败, ETA,
            cancel one waiting job or the whole queue, retry failures */}
        {batchGen && (() => {
          const elapsed = Math.max(0, queueNow - batchGen.startedAt);
          const finishedCount = batchGen.items.filter((i) => i.status === "done" || i.status === "failed").length;
          const eta = batchGen.finished ? null : queueEtaMs(finishedCount, batchGen.total, elapsed);
          const failedItems = batchGen.items.filter((i) => i.status === "failed");
          const statusMeta = {
            waiting: { label: "排队中", cls: "text-[var(--dim)]" },
            running: { label: "生成中", cls: "text-[var(--accent)]" },
            done: { label: "完成", cls: "text-[var(--success)]" },
            failed: { label: "失败", cls: "text-[var(--danger)]" },
            cancelled: { label: "已取消", cls: "text-[var(--dim)]" },
          } as const;
          return (
          <div
            role="status"
            aria-label="生成队列"
            className="glass-panel banner-in absolute left-2 right-2 top-18 z-panel mx-auto w-105 max-w-gutter r-lg px-4 py-3"
          >
            <div className="flex items-center gap-2.5">
              {batchGen.finished ? (
                <Check size={17} className="shrink-0 text-[var(--success)]" />
              ) : (
                <Spinner size={17} className="shrink-0 text-[var(--accent)]" />
              )}
              <p className="min-w-0 flex-1 text-sm font-medium">
                {batchGen.finished
                  ? batchGen.cancelled
                    ? `${batchGen.label}已取消（${batchGen.items.filter((i) => i.status === "done").length}/${batchGen.total} 完成）`
                    : `${batchGen.label}完成（${batchGen.items.filter((i) => i.status === "done").length}/${batchGen.total} 成功）`
                  : `${batchGen.label}队列 ${batchGen.done}/${batchGen.total} · 正在生成「${batchGen.current}」`}
                {!batchGen.finished && (
                  <span className="block text-xs font-normal text-[var(--dim)]">
                    {generationCostHint(batchGen.total)} · 已用 {formatDurationMs(elapsed)}{eta != null ? ` · 预计还需 ${formatDurationMs(eta)}` : " · 第一张出来后显示预计时间"}
                  </span>
                )}
              </p>
              <IconButton
                aria-label={queueExpanded ? "收起生成队列明细" : "展开生成队列明细"}
                aria-expanded={queueExpanded}
                onClick={() => setQueueExpanded((v) => !v)}
                variant="plain" size={32} className="shrink-0 justify-center"
              >
                <ChevronDown size={15} className={`chevron-rotate ${queueExpanded ? "rotate-180" : ""}`} />
              </IconButton>
              {!batchGen.finished && (
                <Button variant="ghost" size="sm" className="shrink-0 gap-1"
                  aria-label="取消整个生成队列"
                  onClick={() => { batchCancelRef.current = true; }}
                >
                  <Square size={13} /> 取消队列
                </Button>
              )}
              {batchGen.finished && failedItems.length > 0 && (
                <Button variant="primary" size="sm" className="shrink-0 gap-1"
                  aria-label="重试生成队列里失败的任务"
                  onClick={() => {
                    const jobs = failedItems.map((it) => ({
                      key: it.key, nodeId: it.nodeId, title: it.title,
                      instruction: it.instruction, orientation: it.orientation,
                      titleOverride: it.titleOverride,
                    }));
                    void runGenerationQueue(`${batchGen.label}重试`, jobs);
                  }}
                >
                  <RefreshCw size={13} /> 重试失败 {failedItems.length}
                </Button>
              )}
              {batchGen.finished && (
                <IconButton
                  aria-label="关闭生成队列"
                  onClick={() => setBatchGen(null)}
                  variant="plain" size={32} className="shrink-0 justify-center"
                >
                  <X size={15} />
                </IconButton>
              )}
            </div>
            <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] trans-all dur-panel"
                style={{ width: `${batchGen.total > 0 ? Math.round((batchGen.done / batchGen.total) * 100) : 0}%` }}
              />
            </div>
            {queueExpanded && (
              <ul className="scroll-fade-y mt-2 max-h-44 space-y-0.5 overflow-y-auto" aria-label="生成队列明细">
                {batchGen.items.map((it, idx) => (
                  <li key={it.key} className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-label hover:bg-[var(--surface-2)]">
                    <span className="w-5 shrink-0 text-center text-xs tabular-nums text-[var(--dim)]">{idx + 1}</span>
                    {it.status === "running"
                      ? <Spinner size={15} className="shrink-0 text-[var(--accent)]" />
                      : it.status === "done"
                        ? <Check size={15} className="shrink-0 text-[var(--success)]" />
                        : it.status === "failed"
                          ? <AlertTriangle size={15} className="shrink-0 text-[var(--danger)]" />
                          : <Clock size={15} className="shrink-0 text-[var(--dim)]" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate" title={it.title} data-i18n-ignore>
                        {it.title}
                        {it.priority && (
                          <span className="ml-1.5 rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-caption font-semibold text-[var(--accent)]">
                            {it.priority}
                          </span>
                        )}
                      </span>
                      {it.status === "failed" && it.errorLabel && (
                        <span className="block text-xs leading-relaxed text-[var(--danger)]">
                          {it.errorLabel}{it.errorHint ? ` · ${it.errorHint}` : ""}
                          {it.errorFallback ? ` ${it.errorFallback}` : ""}
                        </span>
                      )}
                    </span>
                    <span className={`shrink-0 text-xs font-medium ${statusMeta[it.status].cls}`}>
                      {statusMeta[it.status].label}{it.attempts > 0 && it.status === "running" ? " · 自动重试中" : it.attempts > 0 && it.status === "failed" ? " · 已自动重试" : ""}
                    </span>
                    {!batchGen.finished && it.status === "waiting" && (
                      <Button variant="ghost" size="sm" className="shrink-0"
                        aria-label={`取消排队任务「${it.title}」`}
                        onClick={() => {
                          batchSkipRef.current.add(it.key);
                          setBatchGen((prev) => prev
                            ? { ...prev, items: prev.items.map((x) => x.key === it.key ? { ...x, status: "cancelled" as const } : x) }
                            : prev);
                        }}
                      >
                        取消
                      </Button>
                    )}
                    {batchGen.finished && it.status === "failed" && (
                      <Button variant="ghost" size="sm" className="shrink-0 text-[var(--accent)]"
                        aria-label={`重试失败任务「${it.title}」`}
                        onClick={() => void runGenerationQueue(`${batchGen.label}重试`, [{
                          key: it.key, nodeId: it.nodeId, title: it.title,
                          instruction: it.instruction, orientation: it.orientation,
                          titleOverride: it.titleOverride,
                        }])}
                      >
                        重试
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          );
        })()}
    </>
  );
}, chromePropsEqual);
