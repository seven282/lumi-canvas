// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../api";
import { type GenJob, type BatchGenState, GENERATABLE_KINDS } from "../lib/app-shared";
import { shouldAutoRetryGeneration } from "../lib/core";
import { classifyGenerationFailure } from "../lib/generation-failure";
import { generationPriorityLabel, prioritizeGenerationTargets } from "../lib/generation-queue";
import { batchVariantJobs } from "../lib/style-presets";
import { outpaintJobs, outpaintPresetOf } from "../lib/outpaint";
import { promptAbJobs } from "../lib/prompt-ab";
import { hasCardImage } from "../lib/core";
import { referencePayloadFor, referenceNodeFor } from "../lib/image-tools";
import { KIND_META } from "../lib/kind-meta";
import { type CanvasEdge, type CanvasNode } from "../lib/types";
import { useCallback, type RefObject, type Dispatch, type SetStateAction } from "react";

export function useGenerationQueue(props: {
  batchCancelRef: RefObject<boolean>;
  batchGen: BatchGenState | null;
  batchSkipRef: RefObject<Set<string>>;
  edges: CanvasEdge[];
  invalidateBoard: () => void;
  logClient: (action: string, detail: string) => void;
  markFreshNode: (id: number) => void;
  nodeById: Map<number, CanvasNode>;
  nodes: CanvasNode[];
  setBatchGen: Dispatch<SetStateAction<BatchGenState | null>>;
  setGeneratingId: Dispatch<SetStateAction<number | null>>;
  setQueueExpanded: Dispatch<SetStateAction<boolean>>;
  setQueueNow: Dispatch<SetStateAction<number>>;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
}) {
  const {
    batchCancelRef, batchGen, batchSkipRef, edges, invalidateBoard, logClient,
    markFreshNode, nodeById, nodes, setBatchGen, setGeneratingId, setQueueExpanded,
    setQueueNow, showNotice,
  } = props;
  const runGenerationQueue = useCallback(
    async (label: string, jobs: GenJob[]): Promise<Map<string, number>> => {
      const results = new Map<string, number>();
      if (jobs.length === 0) return results;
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
        invalidateBoard();
      }
      setGeneratingId(null);
      const cancelled = batchCancelRef.current;
      setBatchGen((prev) => prev ? { ...prev, finished: true, cancelled, current: "" } : prev);
      return results;
    },
    [invalidateBoard, nodes, edges, nodeById, markFreshNode],
  );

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

  // Batch outpaint （批量扩图预设， v1.3.0): every selected card with
  // a picture extends in the preset direction, own image as reference.
  const runBatchOutpaint = useCallback(
    async (targets: CanvasNode[], presetKey: string) => {
      const preset = outpaintPresetOf(presetKey);
      if (!preset) return;
      const queue = prioritizeGenerationTargets(
        targets.filter(
          (n) => GENERATABLE_KINDS.includes(n.kind) && hasCardImage(n),
        ),
      );
      if (queue.length === 0) {
        showNotice("扩图要选有图的卡（人物/主体/图片，或已生成图的镜头）");
        return;
      }
      if (batchGen && !batchGen.finished) {
        showNotice("生成队列正在跑，等这一批跑完");
        return;
      }
      const jobs = outpaintJobs(
        queue.map((n) => ({ id: n.id, title: n.title || KIND_META[n.kind].label })),
        presetKey,
      );
      const results = await runGenerationQueue(`批量扩图 · ${preset.label}`, jobs);
      logClient("批量扩图", `${preset.label} ${queue.length} 张卡，成功 ${results.size}`);
      showNotice(
        batchCancelRef.current
          ? `批量扩图已取消，完成 ${results.size}/${jobs.length}`
          : results.size < jobs.length
            ? `批量扩图完成，${jobs.length - results.size} 张失败可在队列里重试`
            : `批量扩图完成，${results.size} 张扩好的图已落到画布`,
      );
    },
    [batchGen, runGenerationQueue, logClient, showNotice],
  );

  // Prompt A/B test （提示词 A/B 测试， v1.3.0): two variants of one
  // card through the same queue, titled A 版 / B 版 for comparison.
  const runPromptAb = useCallback(
    async (
      node: CanvasNode,
      instructionA: string,
      instructionB: string,
      orientation: "portrait" | "square" | "landscape",
    ) => {
      if (batchGen && !batchGen.finished) {
        showNotice("生成队列正在跑，等这一批跑完");
        return;
      }
      const jobs = promptAbJobs(
        { id: node.id, title: node.title || KIND_META[node.kind].label },
        instructionA,
        instructionB,
      ).map((job) => ({ ...job, orientation }));
      const results = await runGenerationQueue("提示词 A/B 测试", jobs);
      logClient("提示词 A/B", `${node.title}，成功 ${results.size}/2`);
      showNotice(
        results.size === 2
          ? "A、B 两版都生成好了，在画布上挨着比，留好的那张"
          : `A/B 测试完成 ${results.size}/2，失败的可在队列里重试`,
      );
    },
    [batchGen, runGenerationQueue, logClient, showNotice],
  );

  return { runGenerationQueue, runBatchGenerate, runBatchVariants, runBatchOutpaint, runPromptAb };
}
