// Generation queue hook — see docs/COMPONENTS.md.
import { api } from "../api";
import { type GenJob, type BatchGenState, GENERATABLE_KINDS } from "../lib/app-shared";
import { shouldAutoRetryGeneration } from "../lib/generation-queue";
import { classifyGenerationFailure } from "../lib/generation-failure";
import { generationPriorityLabel, prioritizeGenerationTargets } from "../lib/generation-queue";
import { batchVariantJobs } from "../lib/style-presets";
import { referencePayloadFor, referenceNodeFor } from "../lib/image-tools";
import { KIND_META } from "../lib/kind-meta";
import { type CanvasEdge, type CanvasNode } from "../lib/types";
import { type PatchBoard, patchOrRefetch } from "../lib/board-patch";
import { attachGeneratedThumbnail } from "../lib/generated-thumbnail";
import { useCallback, useRef, type RefObject, type Dispatch, type SetStateAction } from "react";

export function useGenerationQueue(props: {
  batchCancelRef: RefObject<boolean>; batchGen: BatchGenState | null;
  batchSkipRef: RefObject<Set<string>>; edges: CanvasEdge[];
  invalidateBoard: (reason: string) => void; patchBoard: PatchBoard;
  logClient: (action: string, detail: string) => void;
  markFreshNode: (id: number) => void; nodeById: Map<number, CanvasNode>;
  nodes: CanvasNode[]; setBatchGen: Dispatch<SetStateAction<BatchGenState | null>>;
  setGeneratingId: Dispatch<SetStateAction<number | null>>;
  setQueueExpanded: Dispatch<SetStateAction<boolean>>;
  setQueueNow: Dispatch<SetStateAction<number>>;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
}) {
  const {
    batchCancelRef, batchGen, batchSkipRef, edges, invalidateBoard, patchBoard, logClient,
    markFreshNode, nodeById, nodes, setBatchGen, setGeneratingId, setQueueExpanded,
    setQueueNow, showNotice,
  } = props;
  const queueRunningRef = useRef(false); // re-entry guard (v1.6.4)
  const runGenerationQueue = useCallback(
    async (label: string, jobs: GenJob[]): Promise<Map<string, number> | null> => {
      const results = new Map<string, number>();
      if (jobs.length === 0) return results;
      if (queueRunningRef.current) { showNotice("生成队列正在跑，等这一批跑完"); return null; }
      queueRunningRef.current = true;
      try { return await runQueueInner(label, jobs, results); }
      finally { queueRunningRef.current = false; }
    },
    [invalidateBoard, patchBoard, nodes, edges, nodeById, markFreshNode],
  );
  const runQueueInner = async (label: string, jobs: GenJob[], results: Map<string, number>): Promise<Map<string, number>> => {
      batchCancelRef.current = false;
      batchSkipRef.current = new Set();
      setQueueExpanded(true);
      setQueueNow(Date.now());
      setBatchGen({
        label,
        total: jobs.length,
        done: 0,
        current: jobs[0]?.title ?? "",
        failed: [],
        finished: false,
        cancelled: false,
        startedAt: Date.now(),
        items: jobs.map((j) => ({
          key: j.key, nodeId: j.nodeId, title: j.title,
          status: "waiting" as const, instruction: j.instruction,
          orientation: j.orientation, titleOverride: j.titleOverride,
          attempts: 0, priority: j.priority,
        })),
      });
      const failed: { id: number; title: string }[] = [];
      let done = 0;
      const patchItem = (key: string, status: "waiting" | "running" | "done" | "failed" | "cancelled") =>
        setBatchGen((prev) => prev
          ? { ...prev, items: prev.items.map((it) => it.key === key ? { ...it, status } : it) }
          : prev);
      for (const job of jobs) {
        if (batchCancelRef.current || batchSkipRef.current.has(job.key)) {
          patchItem(job.key, "cancelled");
          done += 1;
          setBatchGen((prev) => prev ? { ...prev, done, failed: [...failed] } : prev);
          continue;
        }
        setGeneratingId(job.nodeId);
        patchItem(job.key, "running");
        setBatchGen((prev) => prev ? { ...prev, current: job.title } : prev);
        const attemptGenerate = async () => {
          const sourceNode = nodeById.get(job.nodeId);
          const reference = job.reference ?? (sourceNode
            ? await referencePayloadFor(referenceNodeFor(sourceNode, nodes, edges))
            : undefined);
          return api.generateFromCard({
            sourceNodeId: job.nodeId,
            instruction: job.instruction,
            orientation: job.orientation,
            reference,
            titleOverride: job.titleOverride,
          });
        };
        try {
          let r;
          try {
            r = await attemptGenerate();
          } catch (firstError) {
            const message = firstError instanceof Error ? firstError.message : "";
            if (batchCancelRef.current || !shouldAutoRetryGeneration(message, 0)) throw firstError;
            // Transient failure: one automatic retry after a short
            // backoff, visible in the queue as 第 2 次尝试.
            setBatchGen((prev) => prev
              ? { ...prev, items: prev.items.map((it) => it.key === job.key ? { ...it, attempts: 1 } : it) }
              : prev);
            await new Promise((resolve) => window.setTimeout(resolve, 1500));
            if (batchCancelRef.current) throw firstError;
            r = await attemptGenerate();
          }
          results.set(job.key, r.node.id);
          markFreshNode(r.node.id);
          // Land each result locally as it arrives (151) —
          // the queue used to refetch the whole board per job.
          patchOrRefetch(patchBoard, invalidateBoard, { nodes: [r.node], edges: [r.edge] });
          attachGeneratedThumbnail(r.node.id, r.node.imageBlobKey, r.node.imageUrl,
            (patch) => patchOrRefetch(patchBoard, invalidateBoard,
              { nodePatches: new Map([[r.node.id, patch]]) }));
          patchItem(job.key, "done");
        } catch (error) {
          failed.push({ id: job.nodeId, title: job.title });
          const failure = classifyGenerationFailure(
            error instanceof Error ? error.message : "",
          );
          setBatchGen((prev) => prev
            ? { ...prev, items: prev.items.map((it) => it.key === job.key
                ? { ...it, status: "failed" as const, errorLabel: failure.label, errorHint: failure.hint, errorFallback: failure.fallbackHint }
                : it) }
            : prev);
        }
        done += 1;
        setBatchGen((prev) => prev ? { ...prev, done, failed: [...failed] } : prev);
      }
      setGeneratingId(null);
      const cancelled = batchCancelRef.current;
      setBatchGen((prev) => prev ? { ...prev, finished: true, cancelled, current: "" } : prev);
      return results;
  };

  const runBatchGenerate = useCallback(
    async (targets: CanvasNode[]) => {
      // Priority order: pinned → favourite → characters/subjects
      // before shots, so the important art lands first.
      const queue = prioritizeGenerationTargets(
        targets.filter((n) => GENERATABLE_KINDS.includes(n.kind)),
      );
      if (queue.length === 0) {
        showNotice("选中的卡里没有可生成的（人物/镜头/参考图/提示词）");
        return;
      }
      if (batchGen && !batchGen.finished) {
        showNotice("生成队列正在跑，等这一批跑完");
        return;
      }
      const results = await runGenerationQueue(
        "批量出图",
        queue.map((n) => ({
          key: `card-${n.id}`,
          nodeId: n.id,
          title: n.title || KIND_META[n.kind].label,
          instruction: "",
          priority: generationPriorityLabel(n) ?? undefined,
        })),
      );
      if (!results) return;
      logClient("批量出图", `${queue.length} 张卡，成功 ${results.size}`);
      showNotice(
        batchCancelRef.current
          ? `批量出图已取消，完成 ${results.size}/${queue.length}`
          : results.size < queue.length
            ? `批量出图完成，${queue.length - results.size} 张失败可在队列里重试`
            : `批量出图完成，${results.size} 张新图已落到画布`,
      );
    },
    [batchGen, runGenerationQueue, logClient, showNotice],
  );

  // Batch variants （批量变体）: every selected card fans out into
  // directed variations (composition / light / ...) in one queue.
  const runBatchVariants = useCallback(
    async (targets: CanvasNode[]) => {
      const queue = prioritizeGenerationTargets(
        targets.filter((n) => GENERATABLE_KINDS.includes(n.kind)),
      );
      if (queue.length === 0) {
        showNotice("选中的卡里没有可生成的（人物/镜头/参考图/提示词）");
        return;
      }
      if (batchGen && !batchGen.finished) {
        showNotice("生成队列正在跑，等这一批跑完");
        return;
      }
      const jobs = batchVariantJobs(
        queue.map((n) => ({ id: n.id, title: n.title || KIND_META[n.kind].label })),
      );
      const results = await runGenerationQueue(
        "批量变体",
        jobs.map((job) => ({
          key: `variant-${job.nodeId}-${job.axisLabel}`,
          nodeId: job.nodeId,
          title: job.title,
          instruction: job.instruction,
          titleOverride: job.title,
        })),
      );
      if (!results) return;
      logClient("批量变体", `${queue.length} 张卡 ${jobs.length} 版，成功 ${results.size}`);
      showNotice(
        batchCancelRef.current
          ? `批量变体已取消，完成 ${results.size}/${jobs.length}`
          : results.size < jobs.length
            ? `批量变体完成，${jobs.length - results.size} 版失败可在队列里重试`
            : `批量变体完成，${results.size} 版新图已落到画布`,
      );
    },
    [batchGen, runGenerationQueue, logClient, showNotice],
  );

  return { runGenerationQueue, runBatchGenerate, runBatchVariants };
}
