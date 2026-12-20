// v1.6.9 copy honesty: in-canvas generation is text-only.
// Reference/style pictures go to the vision model and come back
// as a text description merged into the prompt; generate_media
// never receives the picture, and weight/seed sliders only change
// prompt wording. User-visible copy must say so and must not
// imply face-locking or a numeric weight reaching the model.
// ComfyUI adapter cards are the exception: their weight/identity
// parameters really apply after export, and copy says so.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(root, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(root, rel)).isDirectory()) out.push(...sourceFiles(rel));
    else if (/\.(ts|tsx)$/.test(name)) out.push(rel);
  }
  return out;
}

const BANNED = [
  "带参考图",
  "已带参考",
  "锁定长相",
  "锁定同一",
  "锁人物",
  "锁身份",
  "锁定身份",
  "锁定主体",
  "保证每次都是",
  "保证每集都是",
  "参考图权重",
  "风格参考权重",
  "参考权重与",
  "保持主体、构图、姿势不变",
  // v1.6.33: annotation notes are prompt text, not a guarantee;
  // subject lock is edit-protection, not identity locking.
  "生成时必须遵守",
  "挂参考图可锁定",
];

describe("v1.6.9 生成文案与真实通道一致", () => {
  test("用户可见源码与 README 不出现误导说法", () => {
    const files = [...sourceFiles("client/src"), ...sourceFiles("server/src")];
    for (const rel of files) {
      const text = read(rel);
      for (const phrase of BANNED) {
        expect(text.includes(phrase), `${rel} 含误导说法「${phrase}」`).toBe(false);
      }
    }
    const readme = read("README.md");
    for (const phrase of BANNED) {
      expect(readme.includes(phrase), `README 含误导说法「${phrase}」`).toBe(false);
    }
  });

  test("关键位置写明参考图转文字描述、不能锁脸", () => {
    expect(read("client/src/components/panels/GenerateReference.tsx")).toContain(
      "参考图转文字描述",
    );
    expect(read("client/src/components/panels/GenerateReference.tsx")).toContain("不能锁脸");
    expect(read("client/src/lib/help-content.ts")).toContain(
      "出图模型不直接收图、不能锁脸",
    );
    expect(read("client/src/components/panels/inspector/LockSection.tsx")).toContain(
      "锁定只是防改参考图与提示词，不能锁脸",
    );
    expect(read("client/src/components/panels/SubjectPanel.tsx")).toContain("不能锁脸");
  });

  test("强度与种子只改提示词措辞，文案明说", () => {
    const strength = read("client/src/components/panels/GenerateStrength.tsx");
    expect(strength).toContain("参考描述强度");
    expect(strength).toContain("风格描述强度");
    expect(strength).toContain("出图模型不收数值权重");
    expect(read("client/src/components/panels/AiPanels.tsx")).toContain(
      "出图模型不收种子参数",
    );
  });

  test("ComfyUI 适配器参数注明导出后生效", () => {
    expect(read("client/src/lib/kind-meta-adapter.tsx")).toContain(
      "导出到 ComfyUI 后生效",
    );
    expect(read("client/src/lib/help-content.ts")).toContain(
      "画布内生成不走这两个节点",
    );
  });

  test("服务端真实行为：参考图只进视觉描述，出图只收文字", () => {
    const gen = read("server/src/actions/generation.ts");
    // generate_media receives a prompt string + orientation only.
    expect(gen).toContain("ctx.tool.generate_media(seededPrompt.slice(0, 3000)");
    expect(gen).toContain("ctx.tool.generate_media(finalPrompt.slice(0, 3000)");
    expect(gen).not.toContain("generate_media(finalPrompt.slice(0, 3000), {\n        orientation,\n        reference");
    // Reference/style pictures are vision-described via inference.
    expect(read("server/src/shared-generation.ts")).toContain(
      "generate_media is text-only",
    );
    expect(read("server/src/shared-generation.ts")).toContain("images: [{ dataBase64: reference.dataBase64");
    expect(read("server/src/shared-style.ts")).toContain("images: [{ dataBase64: styleReference.dataBase64");
  });
});
