import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { ASSISTANT_MODES, FEATURE_REGISTRY, SKILLS, filterSkills, parseCustomSkills } from "../client/src/lib/studio-skills";
import { SkillPickerDialog } from "../client/src/components/panels/SkillPanel";
import { ComposerBar, ComposerChips } from "../client/src/components/panels/AiComposerBar";
import { AiModelPicker } from "../client/src/components/panels/AiModelPicker";
import { translateText } from "../client/src/lib/i18n";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

describe("AI助手六模式与技能", () => {
  test("六模式齐全，短剧只是其一", () => {
    expect(ASSISTANT_MODES.map(([, l]) => l)).toEqual(["创作", "短剧", "剪辑", "资产", "UI设计", "工具"]);
  });
  test("内置技能与注册表状态诚实", () => {
    for (const name of ["从点子写剧本", "上传剧本创作", "剧本医生", "短剧宣发素材", "分镜资产设计", "角色音色定制", "爆款复刻"])
      expect(SKILLS.some((s) => s.name === name)).toBe(true);
    expect(SKILLS.find((s) => s.name === "爆款复刻")?.desc).toContain("不抄");
    expect(FEATURE_REGISTRY.length).toBe(SKILLS.length);
    expect(FEATURE_REGISTRY.every((f) => f.entry && f.input && f.output && f.status)).toBe(true);
  });
  test("按模式/收藏/搜索过滤", () => {
    expect(filterSkills(SKILLS, "", "drama", "all", [], []).every((s) => s.mode === "drama")).toBe(true);
    expect(filterSkills(SKILLS, "剧本医生", "create", "all", [], [])).toHaveLength(0);
    expect(filterSkills(SKILLS, "", "create", "fav", ["script-doctor"], []).map((s) => s.id)).toEqual(["script-doctor"]);
  });
  test("自定义技能解析容错", () => {
    expect(parseCustomSkills("bad")).toEqual([]);
    expect(parseCustomSkills('[{"id":"a","name":"x","prompt":"y","mode":"create"},42]')).toHaveLength(1);
  });
  test("技能弹窗渲染搜索/分类/卡片", () => {
    const html = renderToString(<SkillPickerDialog mode="drama" onPick={() => {}} onClose={() => {}} />);
    expect(html).toContain("搜索技能");
    expect(html).toContain("剧本医生");
    expect(html).toContain("套用到输入框");
  });
  test("输入框整合：+技能模型@在框内，技能附件 chips 可移除", () => {
    const qc = new QueryClient();
    const html = renderToString(
      <QueryClientProvider client={qc}>
        <ComposerBar readOnly={false} canSend sending={false}
          showSkills={false} sendLabel="发送到对话"
          onToggleSkills={() => {}} onModelChange={() => {}}
          onOpenModelSettings={() => {}} onUpload={() => {}}
          onOpenAssets={() => {}} onPasteText={() => {}}
          onRefSelected={() => {}} onSend={() => {}} />
        <ComposerChips skill={SKILLS[0]!} uploads={[{ name: "a.png", thumb: null, nodeId: 1 }]}
          onRemoveSkill={() => {}} onRemoveUpload={() => {}} />
      </QueryClientProvider>);
    for (const text of ["添加：本地上传", "技能：打开技能面板",
      "@资产：引用角色场景道具分镜音频", "发送到对话",
      "去掉技能", "去掉附件", "a.png"])
      expect(html).toContain(text);
    // Icon-only toolbar (v1.6.77): 技能 is a tooltip/aria name,
    // never visible button text; chips keep their names.
    expect(html).toContain('data-tooltip-text="技能"');
    expect(html).toContain('data-tooltip-text="添加"');
    expect(html).toContain('data-tooltip-text="@资产"');
    expect(html).not.toMatch(/>\s*技能\s*<\/button>/);
    expect(html).toContain(SKILLS[0]!.name);
  });
  test("模型图标：未配置/已配置都不显示文字，菜单内才有当前模型", () => {
    const visible = (html: string) =>
      html.replace(/\s(?:aria-label|data-tooltip-text)="[^"]*"/g, "");
    const empty = new QueryClient();
    empty.setQueryData(["ai-models"], { models: [] });
    const emptyHtml = renderToString(
      <QueryClientProvider client={empty}>
        <AiModelPicker onModelChange={() => {}} onOpenSettings={() => {}} />
      </QueryClientProvider>);
    expect(emptyHtml).toContain('aria-label="添加自己的模型"');
    expect(emptyHtml).toContain('data-tooltip-text="添加自己的模型"');
    expect(visible(emptyHtml)).not.toContain("添加自己的模型");

    const qc = new QueryClient();
    qc.setQueryData(["ai-models"], { models: [{
      id: 7, name: "我的长模型名", provider: "custom",
      baseUrl: "https://example.com/v1", model: "some-long-model-id",
      keyHint: "sk-…", version: 1,
    }] });
    const html = renderToString(
      <QueryClientProvider client={qc}>
        <AiModelPicker onModelChange={() => {}} onOpenSettings={() => {}} />
      </QueryClientProvider>);
    // Toolbar shows only the Bot icon; current model lives in
    // tooltip/aria and (once opened) the menu header.
    expect(html).toContain("模型：");
    expect(html).toContain("，点击切换");
    expect(visible(html)).not.toContain("我的长模型名");
    expect(visible(html)).not.toContain("内置模型");
    for (const zh of ["技能", "添加", "@资产", "添加自己的模型",
      "发送到对话", "发送到对话，带上 3 张引用图", "当前模型：",
      "模型：内置模型，点击切换", "选择 AI 模型"])
      expect(translateText(zh, "en")).not.toMatch(/[一-鿿]/);
  });
  test("每模式都有工作流卡片素材", () => {
    for (const [mode] of ASSISTANT_MODES)
      expect(SKILLS.filter((s) => s.mode === mode).length).toBeGreaterThan(0);
  });
});
