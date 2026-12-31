// v1.7.33 source slimming back inside the CI source budget
// (client/src over by ~1.2KB at v1.7.32, CI #524): dead types /
// CSS / duplicate i18n entry removed, save-target cancel handling
// and uploaded-image patch folded to single sources, align menus
// pass icon components instead of JSX elements. Behaviour equal.
import { describe, expect, test } from "bun:test";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { installFakeDom, runTimers } from "./probe-harness";
import { read, root } from "./source-read";
import { saveTargetOrNotice } from "../client/src/lib/save-file";
import { uploadedImagePatch } from "../client/src/lib/board-patch";

function withDom<T>(fn: () => Promise<T>): Promise<T> {
  const restore = installFakeDom();
  return fn().finally(() => {
    runTimers();
    restore();
  });
}

describe("源码瘦身 v1.7.33", () => {
  test("saveTargetOrNotice：取消给提示并回 null，无选择器回下载目标", async () => {
    await withDom(async () => {
      const notices: string[] = [];
      const w = window as unknown as Record<string, unknown>;
      w.showSaveFilePicker = async () => {
        throw new DOMException("cancel", "AbortError");
      };
      expect(await saveTargetOrNotice("图.png", (m) => notices.push(m)))
        .toBeNull();
      expect(notices).toEqual(["已取消保存，没有导出文件"]);
      delete w.showSaveFilePicker;
      expect(await saveTargetOrNotice("图.png", (m) => notices.push(m)))
        .toEqual({ kind: "download" });
      expect(notices.length).toBe(1);
    });
  });

  test("uploadedImagePatch 只挑五字段", () => {
    expect(uploadedImagePatch({
      imageUrl: "u", thumbUrl: null, imageBlobKey: "k",
      thumbBlobKey: null, updatedAt: "t",
    })).toEqual({
      imageUrl: "u", thumbUrl: null, imageBlobKey: "k",
      thumbBlobKey: null, updatedAt: "t",
    });
  });

  test("死代码与重复词条不回潮", () => {
    const gone: [string, string][] = [
      ["client/src/lib/app-shared.ts", "UpdateShotDataFn"],
      ["client/src/lib/app-shared.ts", "OnBatchShotDataFn"],
      ["client/src/lib/app-shared.ts", "NoticeFn"],
      ["client/src/lib/shot-pipeline.ts", "PipelineShot"],
      ["client/src/lib/i18n.ts", "languageRow"],
      ["client/src/styles/components-utilities.css", ".u-kids0"],
    ];
    for (const [file, name] of gone)
      expect(read(file).includes(name)).toBe(false);
  });

  test("client/src 实测在 CI 源码预算内（不抬预算）", () => {
    const walk = (dir: string): number =>
      readdirSync(join(root, dir), { withFileTypes: true })
        .reduce((sum, e) => sum + (e.isDirectory()
          ? walk(`${dir}/${e.name}`)
          : statSync(join(root, dir, e.name)).size), 0);
    expect(walk("client/src")).toBeLessThanOrEqual(2_670_000);
    expect(read("scripts/check-bundle.mjs")
      .includes("SOURCE_BUDGET = 2_670_000")).toBe(true);
  });
});
