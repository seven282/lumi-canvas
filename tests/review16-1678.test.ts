// Review16 batch-1 regressions: #514 z-stage below toast,
// #518 cat-amber token defined, #524 custom-skill validation.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import {
  parseCustomSkills, validateCustomSkill,
} from "../client/src/lib/studio-skills";

describe("review16 tokens", () => {
  const css = read("client/src/styles/tokens.css");
  const zOf = (name: string) =>
    Number(new RegExp(`--z-${name}:\\s*(\\d+)`).exec(css)?.[1] ?? NaN);
  test("#514 stage sits below toast, above dialog", () => {
    expect(zOf("stage")).toBeLessThan(zOf("toast"));
    expect(zOf("stage")).toBeGreaterThan(zOf("dialog"));
  });
  test("#518 every cat colour used has a token + theme mapping", () => {
    for (const c of ["orange", "rose", "violet", "indigo", "sky", "teal", "green", "amber"]) {
      expect(css.includes(`--cat-${c}:`)).toBe(true);
      expect(css.includes(`--color-cat-${c}:`)).toBe(true);
    }
  });
});

describe("review16 #524 custom skills", () => {
  test("parse drops malformed rows, dedupes, bounds fields", () => {
    const raw = JSON.stringify([
      { id: "a", name: " 好技能 ", prompt: " 做事 ", mode: "drama" },
      { id: "a", name: "重复", prompt: "x", mode: "create" },
      { id: "", name: "无id", prompt: "x" },
      { id: "b", name: "", prompt: "x" },
      { id: "c", name: "坏模式", prompt: "x", mode: "nope" },
      { id: "d", name: "长".repeat(80), prompt: "p".repeat(3000) },
      "junk", null,
    ]);
    const out = parseCustomSkills(raw);
    expect(out.map((s) => s.id)).toEqual(["a", "c", "d"]);
    expect(out[0]).toEqual({ id: "a", name: "好技能", prompt: "做事", mode: "drama" });
    expect(out[1]?.mode).toBe("create");
    expect(out[2]?.name.length).toBe(40);
    expect(out[2]?.prompt.length).toBe(2000);
    expect(parseCustomSkills("not json")).toEqual([]);
    expect(parseCustomSkills(null)).toEqual([]);
  });
  test("validate rejects empty/overlong/duplicate/full", () => {
    const existing = [{ id: "a", name: "已有", prompt: "x", mode: "create" as const }];
    expect(validateCustomSkill(" ", "p", []).includes("不能为空")).toBe(true);
    expect(validateCustomSkill("n", " ", []).includes("不能为空")).toBe(true);
    expect(validateCustomSkill("长".repeat(41), "p", []).includes("最多")).toBe(true);
    expect(validateCustomSkill("已有", "p", existing).includes("同名")).toBe(true);
    const full = Array.from({ length: 50 }, (_, i) => ({
      id: `m${i}`, name: `s${i}`, prompt: "p", mode: "create" as const,
    }));
    expect(validateCustomSkill("新", "p", full).includes("最多")).toBe(true);
    expect(validateCustomSkill("新技能", "提示词", existing)).toBe("");
  });
});
