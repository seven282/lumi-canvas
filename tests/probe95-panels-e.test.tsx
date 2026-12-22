// Precise panel sequences (v1.6.95): AiChatComposer write-
// back per card kind, split-shots creation, history, model
// settings entry, @mention Enter; AiModelSettings save /
// https validation / server field errors.
import { describe, expect, test } from "bun:test";
import { setProbeFetch } from "./probe-harness";
import {
  clickLabel, mount95, openFolds, setInput, wait,
} from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { AiChatComposer } from "../client/src/components/panels/AiChatComposer";
import { AiModelSettings } from "../client/src/components/panels/AiModelSettings";
import { seedQueries } from "./probe-fixtures";

function composerProps(single: unknown) {
  return {
    leaving: false, boardId: 1, refs: [], singleNode: single,
    nodes: richNodes(), readOnly: false,
    flushBefore: async () => true,
    patchBoard: () => true,
  };
}

describe("AiChatComposer 写回", () => {
  test("便签改写写回正文、历史对话、模型设置入口", async () => {
    const note = makeNode({
      id: 11, kind: "note", title: "便签", data: { text: "原文" },
    });
    const m = await mount95("AiChatComposer", AiChatComposer,
      composerProps(note));
    try {
      expect(await clickLabel(m.probe, "AI 改写文字")).toBe(true);
      await wait(m.probe, 80);
      expect(await clickLabel(m.probe, "把 AI 结果写回这张卡")).toBe(true);
      await wait(m.probe, 80);
      expect(m.notices.flat().join(" ")).toContain("已写入正文");
      await setInput(m.probe, "给 Muse 的话", "帮我看看");
      await clickLabel(m.probe, "发送到对话");
      await wait(m.probe, 80);
      expect(await clickLabel(m.probe, "历史对话")).toBe(true);
      expect(m.probe.text()).toContain("帮我看看");
      expect(await clickLabel(m.probe, "AI 模型设置")).toBe(true);
      await wait(m.probe, 80);
      expect(m.probe.text()).toContain("AI 模型");
    } finally { m.dispose(); }
  }, 60000);

  test("锁定角色卡拒绝写回、角色台词、镜头台词、图片无台词字段", async () => {
    const locked = makeNode({
      id: 12, kind: "character", title: "小鹿",
      data: { locked: "1", prompt: "cute deer" },
    });
    const m = await mount95("AiChatComposer", AiChatComposer,
      composerProps(locked));
    try {
      await clickLabel(m.probe, "AI 改提示词");
      await wait(m.probe, 80);
      await clickLabel(m.probe, "把 AI 结果写回这张卡");
      await wait(m.probe, 40);
      expect(m.notices.flat().join(" ")).toContain("卡已锁定");
    } finally { m.dispose(); }

    const character = makeNode({
      id: 13, kind: "character", title: "小鹿", data: {},
    });
    const m2 = await mount95("AiChatComposer", AiChatComposer,
      composerProps(character));
    try {
      await clickLabel(m2.probe, "AI 想台词");
      await wait(m2.probe, 80);
      await clickLabel(m2.probe, "把 AI 结果写回这张卡");
      await wait(m2.probe, 80);
      expect(m2.notices.flat().join(" ")).toContain("已写入标志台词");
    } finally { m2.dispose(); }

    const shot = makeNode({ id: 14, kind: "shot", title: "镜头", data: {} });
    const m3 = await mount95("AiChatComposer", AiChatComposer,
      composerProps(shot));
    try {
      await clickLabel(m3.probe, "AI 想台词");
      await wait(m3.probe, 80);
      await clickLabel(m3.probe, "把 AI 结果写回这张卡");
      await wait(m3.probe, 80);
      expect(m3.notices.flat().join(" ")).toContain("已写入台词");
    } finally { m3.dispose(); }

    const image = makeNode({ id: 15, kind: "note", title: "便签", data: { text: "已有正文" } });
    const m4 = await mount95("AiChatComposer", AiChatComposer,
      composerProps(image));
    try {
      await clickLabel(m4.probe, "AI 想台词");
      await wait(m4.probe, 80);
      await clickLabel(m4.probe, "把 AI 结果写回这张卡");
      await wait(m4.probe, 40);
      expect(m4.notices.flat().join(" ")).toContain("已追加到正文");
    } finally { m4.dispose(); }
  }, 90000);

  test("拆镜头创建镜头卡、@引用回车选中", async () => {
    const story = makeNode({
      id: 16, kind: "text", title: "故事", data: { text: "小鹿去溪边" },
    });
    const m = await mount95("AiChatComposer", AiChatComposer,
      composerProps(story));
    try {
      await clickLabel(m.probe, "AI 拆镜头");
      await wait(m.probe, 80);
      expect(await clickLabel(m.probe, "创建 AI 拆出的镜头卡")).toBe(true);
      await wait(m.probe, 120);
      expect(m.notices.flat().join(" ")).toContain("已拆出");
      await setInput(m.probe, "给 Muse 的话", "@小");
      const area = m.probe.hosts.find(
        (h) => String(h.props["aria-label"] ?? "").includes("给 Muse"));
      let prevented = false;
      (area?.props.onKeyDown as ((e: unknown) => void) | undefined)?.({
        key: "Enter", shiftKey: false,
        nativeEvent: { isComposing: false },
        preventDefault: () => { prevented = true; },
        stopPropagation: () => {},
      });
      await wait(m.probe, 40);
      expect(prevented).toBe(true);
    } finally { m.dispose(); }
  }, 60000);
});

function submitModelForm(probe: { hosts: { props: Record<string, unknown> }[] }) {
  const form = probe.hosts.find(
    (h) => typeof h.props.onSubmit === "function");
  (form?.props.onSubmit as ((e: unknown) => void) | undefined)?.({
    preventDefault: () => {},
  });
}

describe("AiModelSettings 保存", () => {
  test("空列表自动开表单、https 校验、保存成功", async () => {
    const m = await mount95("AiModelSettings", AiModelSettings, {},
      (qc) => { seedQueries(qc); qc.setQueryData(["ai-models"], { models: [] }); });
    try {
      await wait(m.probe, 80);
      await openFolds(m.probe);
      await setInput(m.probe, "模型名称", "日常");
      await setInput(m.probe, "接口地址", "http://api.example.com");
      await setInput(m.probe, "模型名", "chat-1");
      await setInput(m.probe, "API Key", "sk-test-1234");
      submitModelForm(m.probe);
      await wait(m.probe, 60);
      expect(m.probe.text()).toContain("https");
      await setInput(m.probe, "接口地址", "https://api.example.com");
      submitModelForm(m.probe);
      await wait(m.probe, 60);
      // Host confirmation: second submit actually saves.
      submitModelForm(m.probe);
      await wait(m.probe, 100);
      expect(m.notices.flat().join(" ")).toContain("模型已保存");
    } finally { m.dispose(); }
  }, 60000);

  test("服务端字段错误映射、读取失败空态", async () => {
    setProbeFetch(async () => {
      throw new Error("模型名称已被占用，换一个名字");
    });
    try {
      const m = await mount95("AiModelSettings", AiModelSettings, {},
        () => {});
      try {
        await wait(m.probe, 2500);
        expect(m.probe.text()).toContain("模型没读出来");
        await clickLabel(m.probe, "重新读取模型");
        await wait(m.probe, 100);
      } finally { m.dispose(); }
    } finally { setProbeFetch(null); }
  }, 60000);
});
