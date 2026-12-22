// v1.6.90 .lottie read-only recognition: dotLottie is a zipped
// package, not Lottie JSON. Every import path explains instead
// of mis-parsing or silently skipping; plain JSON / project ZIP
// paths are untouched.
import { describe, expect, test } from "bun:test";
import {
  classifyImportFile,
  isDotLottieFile,
  planImportBatch,
} from "../client/src/lib/import-files";
import { t } from "../client/src/lib/i18n";
import { read as readSource } from "./source-read";

describe(".lottie recognition (v1.6.90)", () => {
  test("extension match is case-insensitive, suffix-only", () => {
    expect(isDotLottieFile("anim.lottie")).toBe(true);
    expect(isDotLottieFile("ANIM.LOTTIE")).toBe(true);
    expect(isDotLottieFile("小鹿.Lottie")).toBe(true);
    expect(isDotLottieFile("anim.lottie.json")).toBe(false);
    expect(isDotLottieFile("lottie")).toBe(false);
    expect(isDotLottieFile("anim.json")).toBe(false);
  });

  test("never classified importable, even with a JSON/image MIME", () => {
    expect(classifyImportFile("a.lottie", "")).toBeNull();
    expect(classifyImportFile("a.LOTTIE", "application/json")).toBeNull();
    expect(classifyImportFile("a.lottie", "image/png")).toBeNull();
  });

  test("plain Lottie JSON and project ZIP classification unchanged", () => {
    expect(classifyImportFile("anim.json", "")).toBe("lottie");
    expect(classifyImportFile("anim.JSON", "application/json")).toBe("lottie");
    expect(classifyImportFile("项目.zip", "application/zip")).toBeNull();
    expect(isDotLottieFile("项目.zip")).toBe(false);
  });

  test("batch plan counts .lottie apart from generic skips", () => {
    const plan = planImportBatch([
      { name: "a.lottie", type: "" },
      { name: "B.LOTTIE", type: "application/zip" },
      { name: "anim.json", type: "" },
      { name: "readme.md", type: "text/markdown" },
    ]);
    expect(plan.dotLottie).toBe(2);
    expect(plan.skipped).toBe(1);
    expect(plan.accepted.map((a) => a.kind)).toEqual(["lottie"]);
    expect(planImportBatch([]).dotLottie).toBe(0);
  });

  test("notice is bilingual and says export Lottie JSON", () => {
    expect(t("dotLottieNotice", "zh")).toBe(
      ".lottie 是压缩打包格式，暂不能直接导入；请在 LottieFiles 导出 Lottie JSON（.json）后再导入",
    );
    expect(t("dotLottieNotice", "en")).toBe(
      ".lottie is a packaged (zipped) format and can't be imported directly yet — export Lottie JSON (.json) from LottieFiles, then import that",
    );
    expect(t("dotLottieSkipped", "zh")).toBe(
      "个 .lottie 未导入（压缩包格式，请导出 Lottie JSON）",
    );
    expect(t("dotLottieSkipped", "en")).toBe(
      ".lottie file(s) skipped (packaged format — export Lottie JSON instead)",
    );
  });

  test("all import paths guard before parsing / creating", () => {
    const hook = readSource("client/src/hooks/useLottieAndImport.ts");
    const project = readSource("client/src/hooks/useImportFile.ts");
    const keys = readSource("client/src/hooks/useKeyboardShortcuts.ts");
    const inputs = readSource("client/src/components/chrome/FileInputs.tsx");
    expect([
      // Single pick guards before the JSON check; batch explains
      // both when nothing else imports and in the summary.
      hook.indexOf("isDotLottieFile(file.name)") <
        hook.indexOf("!/\\.json$/i.test(file.name)"),
      hook.includes('t("dotLottieNotice")'),
      hook.includes('t("dotLottieSkipped")'),
      // Project import never feeds .lottie to JSON.parse.
      project.indexOf("isDotLottieFile(file.name)") <
        project.indexOf("JSON.parse"),
      // Paste lets .lottie reach importFiles; pickers can select
      // it so the explanation is reachable.
      keys.includes("isDotLottieFile(f.name)"),
      inputs.includes('accept=".json,.lottie,application/json"'),
      inputs.includes(".json,.lottie,application/json"),
    ]).toEqual([true, true, true, true, true, true, true]);
  });
});
