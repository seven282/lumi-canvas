// generation channel.
import { GENERATABLE_KINDS, type BatchGenState, type ShowNotice, type LogClient, type RunGenerationQueueFn } from "../lib/app-shared";
import { batchQueue, batchDoneNotice, QUEUE_BUSY_NOTICE } from "../lib/generation-queue";
import { hasCardImage } from "../lib/card-layers";
import { outpaintJobs, outpaintPresetOf } from "../lib/outpaint";
import { promptAbJobs } from "../lib/prompt-ab";
import { styleUnifyJobs, styleUnifyPresetOf } from "../lib/style-unify";
import { KIND_META } from "../lib/kind-meta";
import type { CanvasNode } from "../lib/types";
import { useCallback, type RefObject } from "react";

export function useBatchGeneration(props: {
  batchCancelRef: RefObject<boolean>;
  batchGen: BatchGenState | null;
  runGenerationQueue: RunGenerationQueueFn;
  logClient: LogClient;
  showNotice: ShowNotice;
}) {
  const { batchCancelRef, batchGen, runGenerationQueue, logClient, showNotice } = props;
  // reference.
  const runBatchOutpaint = useCallback(
    async (targets: CanvasNode[], presetKey: string) => {
      const preset = outpaintPresetOf(presetKey);
      if (!preset) return;
      const queue = batchQueue(targets, GENERATABLE_KINDS, !!batchGen && !batchGen.finished, showNotice,
        "扩图要选有图的卡（人物/主体/图片，或已生成图的镜头）", hasCardImage);
      if (!queue) return;
      const jobs = outpaintJobs(
        queue.map((n) => ({ id: n.id, title: n.title || KIND_META[n.kind].label })),
        presetKey,
      );
      const results = await runGenerationQueue(`批量扩图 · ${preset.label}`, jobs);
      if (!results) return;
      logClient("批量扩图", `${preset.label} ${queue.length} 张卡，成功 ${results.size}`);
      showNotice(batchDoneNotice("批量扩图", jobs.length, results.size, batchCancelRef.current, "张", "张扩好的图已落到画布"));
    },
    [batchGen, runGenerationQueue, logClient, showNotice],
  );

  const runPromptAb = useCallback(
    async (
      node: CanvasNode,
      instructionA: string,
      instructionB: string,
      orientation: "portrait" | "square" | "landscape",
    ) => {
      if (batchGen && !batchGen.finished) { showNotice(QUEUE_BUSY_NOTICE); return; }
      const jobs = promptAbJobs(
        { id: node.id, title: node.title || KIND_META[node.kind].label },
        instructionA,
        instructionB,
      ).map((job) => ({ ...job, orientation }));
      const results = await runGenerationQueue("提示词 A/B 测试", jobs);
      if (!results) return;
      logClient("提示词 A/B", `${node.title}，成功 ${results.size}/2`);
      showNotice(
        results.size === 2
          ? "A、B 两版都生成好了，在画布上挨着比，留好的那张"
          : `A/B 测试完成 ${results.size}/2，失败的可在队列里重试`,
      );
    },
    [batchGen, runGenerationQueue, logClient, showNotice],
  );

  const runBatchStyleUnify = useCallback(
    async (targets: CanvasNode[], presetKey: string) => {
      const preset = styleUnifyPresetOf(presetKey);
      if (!preset) return;
      const queue = batchQueue(targets, GENERATABLE_KINDS, !!batchGen && !batchGen.finished, showNotice);
      if (!queue) return;
      const jobs = styleUnifyJobs(
        queue.map((n) => ({ id: n.id, title: n.title || KIND_META[n.kind].label })),
        presetKey,
      );
      const results = await runGenerationQueue(`批量风格统一 · ${preset.label}`, jobs);
      if (!results) return;
      logClient("批量风格统一", `${preset.label} ${queue.length} 张卡，成功 ${results.size}`);
      showNotice(batchDoneNotice("批量风格统一", jobs.length, results.size, batchCancelRef.current, "张", "张统一版已落到画布"));
    },
    [batchGen, runGenerationQueue, logClient, showNotice],
  );

  return { runBatchOutpaint, runPromptAb, runBatchStyleUnify };
}
