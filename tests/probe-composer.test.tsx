// AiChatComposer send sequence (v1.6.94): mode switch,
// input, send mutation success, AI quick actions and
// write-back, through the probe harness.
import { describe, expect, test } from "bun:test";
import { autoProps, el, flush, mount } from "./probe-harness";
import {
  commonProps, richNodes, seedQueries,
} from "./probe-fixtures";
// Dynamic import: api.ts captures globalThis.fetch at load;
 // the probe fetch wrapper must be installed first.
const { AiChatComposer } = await import(
  "../client/src/components/panels/AiChatComposer");

describe("AiChatComposer 发送序列", () => {
  test("逐模式输入并发送、结果回写", async () => {
    const nodes = richNodes();
    const { props } = autoProps({
      ...commonProps(), boardId: 1,
      singleNode: nodes[2], refs: nodes.slice(0, 3), nodes,
      flushBefore: async () => true,
    });
    const { probe, dispose } = mount(
      el(AiChatComposer, props), seedQueries);
    try {
      const byLabel = (part: string) => (h: { props: Record<string, unknown> }) =>
        String(h.props["aria-label"] ?? "").includes(part);
      for (const mode of ["创作", "短剧", "剪辑", "资产", "UI", "工具"]) {
        await probe.fire(byLabel(`模式${mode}`), "onClick")
          .catch(() => undefined);
        probe.render();
        await probe.fire(byLabel("给 Muse 的话"), "onChange")
          .catch(() => undefined);
        probe.render();
        await probe.fire(byLabel("发送到对话"), "onClick")
          .catch(() => undefined);
        await new Promise((r) => setTimeout(r, 40));
        await flush(8);
        probe.render();
        if (mode === "创作") {
                    expect(probe.text()).toContain("探针回复");
        }
        for (const ai of ["AI 改提示词", "AI 想台词", "AI 拆镜头"]) {
          await probe.fire(byLabel(ai), "onClick")
            .catch(() => undefined);
          await new Promise((r) => setTimeout(r, 30));
          await flush(6);
          probe.render();
          await probe.fireAll(1, true);
          await flush(4);
          probe.render();
        }
        probe.render();
        await probe.fireAll(2, true);
        await flush(6);
        probe.render();
      }
      expect(probe.renderErrors).toEqual([]);
    } finally {
      dispose();
    }
  }, 60000);
});

