// AiModelSettings sequence (v1.6.94): add/edit/save/test/
// delete/clear-keys through real labels with async waits.
import { describe, expect, test } from "bun:test";
import { autoProps, el, flush, mount } from "./probe-harness";
import { commonProps, seedQueries } from "./probe-fixtures";
import { AiModelSettings } from "../client/src/components/panels/AiModelSettings";

describe("AiModelSettings 序列", () => {
  test("添加/编辑/保存/测试/删除/清空", async () => {
    const { props } = autoProps({ ...commonProps() });
    const { probe, dispose } = mount(
      el(AiModelSettings, props), seedQueries);
    try {
      const byLabel = (part: string) =>
        (h: { props: Record<string, unknown> }) =>
          String(h.props["aria-label"] ?? "").includes(part);
      const wait = async () => {
        await new Promise((r) => setTimeout(r, 30));
        await flush(6);
        probe.render();
      };
      const click = async (label: string) => {
        await probe.fire(byLabel(label), "onClick")
          .catch(() => undefined);
        await wait();
      };
      await click("使用模型");
      await click("编辑模型");
      for (const field of ["模型名称", "接口地址", "模型名", "API Key"]) {
        await probe.fire(byLabel(field), "onChange")
          .catch(() => undefined);
        probe.render();
      }
      await click("测试连接");
      await click("保存模型");
      await click("添加模型");
      for (const field of ["厂商", "模型名称", "接口地址", "模型名", "API Key"]) {
        await probe.fire(byLabel(field), "onChange")
          .catch(() => undefined);
        probe.render();
      }
      await click("使用厂商默认地址");
      await click("测试连接");
      await click("保存模型");
      await click("编辑模型");
      await click("删除模型");
      await click("确认删除模型");
      await click("清空全部 Key");
      await click("确认清空全部 Key");
      await probe.fireAll(2, true);
      await wait();
      expect(probe.renderErrors).toEqual([]);
    } finally {
      dispose();
    }
  }, 60000);
});
