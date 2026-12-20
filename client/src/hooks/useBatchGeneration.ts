// Batch generation runners （批量扩图/提示词 A/B/批量风格统一，
// v1.3.2 split from useGenerationQueue): preset-driven batches on
// top of the one queue engine — no second generation channel.
import { GENERATABLE_KINDS, type BatchGenState, type GenJob } from "../lib/app-shared";
import { prioritizeGenerationTargets } from "../lib/generation-queue";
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
  runGenerationQueue: (label: string, jobs: GenJob[]) => Promise<Map<string, number> | null>;
  logClient: (action: string, detail: string) => void;
  showNotice: (text: string) => void;
}) {
  const { batchCancelRef, batchGen, runGenerationQueue, logClient, showNotice } = props;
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
      if (!results) return;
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

  // Batch style unification （批量风格统一， v1.3.2): every selected
  // card re-rendered in one shared style, same queue as outpaint.
  const runBatchStyleUnify = useCallback(
    async (targets: CanvasNode[], presetKey: string) => {
      const preset = styleUnifyPresetOf(presetKey);
      if (!preset) return;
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
      const jobs = styleUnifyJobs(
        queue.map((n) => ({ id: n.id, title: n.title || KIND_META[n.kind].label })),
        presetKey,
      );
      const results = await runGenerationQueue(`批量风格统一 · ${preset.label}`, jobs);
      if (!results) return;
      logClient("批量风格统一", `${preset.label} ${queue.length} 张卡，成功 ${results.size}`);
      showNotice(
        batchCancelRef.current
          ? `批量风格统一已取消，完成 ${results.size}/${jobs.length}`
          : results.size < jobs.length
            ? `批量风格统一完成，${jobs.length - results.size} 张失败可在队列里重试`
            : `批量风格统一完成，${results.size} 张统一版已落到画布`,
      );
    },
    [batchGen, runGenerationQueue, logClient, showNotice],
  );


  return { runBatchOutpaint, runPromptAb, runBatchStyleUnify };
}
