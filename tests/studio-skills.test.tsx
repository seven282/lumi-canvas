import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { ASSISTANT_MODES, FEATURE_REGISTRY, SKILLS, filterSkills, parseCustomSkills } from "../client/src/lib/studio-skills";
import { SkillPanel } from "../client/src/components/panels/SkillPanel";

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
    expect(html).toContain("一键套用");
  });
});
