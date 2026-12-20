// Attribute translation guard: aria-labels embed user titles
// in 「…」 (播放「小鹿」) — the quoted title is user content and
// must survive verbatim in English mode; only the system frame
// around it translates. Also locks the zh observer lifecycle:
// Chinese mode with nothing translated must not observe/walk.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { translateAttr } from "../client/src/lib/i18n-dom";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("translateAttr 「」标题保护", () => {
  test("引号内用户标题原文保留，外框翻译", () => {
    const play = translateAttr("播放「小鹿的春天」");
    expect(play).toContain("“小鹿的春天”");
    expect(play).not.toContain("「");
    expect(play.replace("“小鹿的春天”", "")).not.toMatch(/[\u4e00-\u9fff]/);

    const layer = translateAttr("图层「封面图」，已锁定");
    expect(layer).toContain("“封面图”");
    expect(layer.replace("“封面图”", "")).not.toMatch(/[\u4e00-\u9fff]/);

    const ref = translateAttr("摘下参考图「主体定稿」");
    expect(ref).toContain("“主体定稿”");
    expect(ref.replace("“主体定稿”", "")).not.toMatch(/[\u4e00-\u9fff]/);
  });

  test("多个引号段与未闭合引号都保护", () => {
    const two = translateAttr("把「青禾」放入「健康」画布");
    expect(two).toContain("“青禾”");
    expect(two).toContain("“健康”");
    expect(translateAttr("播放「未闭合标题")).toContain("“未闭合标题”");
  });

  test("无引号的旧模式不回退：卡片前缀、参考图后缀", () => {
    const card = translateAttr("图片卡片：我的标题");
    expect(card).toContain("我的标题");
    expect(card).toContain(": ");
    expect(translateAttr("我的标题参考图")).toBe("我的标题 reference image");
    expect(translateAttr("删除")).toBe("Delete");
  });
});

describe("zh 模式观察器生命周期", () => {
  test("zh 且无已翻译内容时断开，en 时重连，卡片子树剪枝", () => {
    const dom = read("client/src/lib/i18n-dom.ts");
    expect(dom).toContain('getLocale() === "zh" && !translatedAny');
    expect(dom).toContain("stopObserving()");
    expect(dom).toContain("startObserving()");
    // .node-card pruning: selector scan, not a full text walk.
    expect(dom).toContain("PRUNED_SCAN");
    expect(dom).not.toContain("createTreeWalker");
  });
});
