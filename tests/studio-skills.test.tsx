import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { ASSISTANT_MODES, FEATURE_REGISTRY, SKILLS, filterSkills, parseCustomSkills } from "../client/src/lib/studio-skills";
import { SkillPanel } from "../client/src/components/panels/SkillPanel";
import { ComposerBar, ComposerChips } from "../client/src/components/panels/AiComposerBar";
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
  test("技能面板渲染搜索/分类/卡片", () => {
    const html = renderToString(<SkillPanel mode="drama" onPick={() => {}} />);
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
  });
  test("每模式都有工作流卡片素材", () => {
    for (const [mode] of ASSISTANT_MODES)
      expect(SKILLS.filter((s) => s.mode === mode).length).toBeGreaterThan(0);
  });
});
