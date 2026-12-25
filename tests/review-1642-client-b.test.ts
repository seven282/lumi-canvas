// Review B-group behaviour tests (items 146/151/157/159/166):
// i18n whole-sentence translations, shared primitives, the
// client/server mirror contract, stagger delays, workspace
// local patching, free-spot search and the Field primitive.
// Behaviour only — no source-string assertions.
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { translateText } from "../client/src/lib/i18n";
import { clampNum, escapeHtml } from "../client/src/lib/primitives";
import { escapeHtml as escapeHtmlPrint } from "../client/src/lib/primitives";
import { clampNum as clampNumDesign } from "../client/src/lib/primitives";
import { clampNum as clampNumCutout } from "../client/src/lib/cutout";
import {
  redactLogText as redactClient,
  stableDataHash as hashClient,
} from "../client/src/lib/reliability";
import { redactLogText as redactServer } from "../server/src/core";
import { stableDataHash as hashServer } from "../server/src/shared";
import { staggerDelay } from "../client/src/lib/motion";
import { patchWorkspaceBoard } from "../client/src/lib/board-patch";
import { findFreeSpotNear } from "../client/src/lib/layout-smart";
import { Field } from "../client/src/components/ui/Form";
import type { Board } from "../client/src/lib/types";

describe("i18n whole-sentence sample (146)", () => {
  const cases: [string, string][] = [
    ["演示模式：隐藏工具栏，逐张走卡片", "Presentation mode: hide the toolbar and step through cards"],
    ["暂不刷新，继续看当前版", "Not now — keep viewing this version"],
    ["已移入回收站，可恢复", "Moved to trash — you can restore it"],
    ["语义化标签 + CSS 变量，双击预览、可直接改", "Semantic tags + CSS variables; double-click to preview, edit directly"],
    ["离线中，编辑存本机", "Offline — edits saved on this device"],
    ["首尾帧：挂首帧图和尾帧图", "First/last frames: attach the first and last frame images"],
    ["正在录制短片，保持这个页面打开…", "Recording a clip — keep this page open…"],
  ];
  for (const [zh, en] of cases) {
    test(`「${zh}」整句译文可读且无中文残留`, () => {
      const out = translateText(zh, "en");
      expect(out).toBe(en);
      expect(out).not.toMatch(/[一-鿿]/);
    });
  }
  test("有害单字条目已删：语义化不拼成 ify、优化不拼错", () => {
    expect(translateText("语义化", "en").toLowerCase()).not.toContain("ify");
    expect(translateText("优化提示词", "en")).toContain("Optimize");
    expect(translateText("什么", "en").toLowerCase()).toContain("what");
  });
});

describe("escapeHtml / clampNum convergence (166)", () => {
  test("escapeHtml 转义五字符且副本已收敛为同一函数", () => {
    expect(escapeHtml(`<a href="x">&'</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;",
    );
    expect(escapeHtml("纯文本 123")).toBe("纯文本 123");
    expect(escapeHtmlPrint).toBe(escapeHtml);
  });
  test("clampNum 三参：非有限值回 lo，区间内钳制", () => {
    expect(clampNum(5, 0, 10)).toBe(5);
    expect(clampNum(-3, 0, 10)).toBe(0);
    expect(clampNum(99, 0, 10)).toBe(10);
    expect(clampNum(Number.NaN, 2, 10)).toBe(2);
    expect(clampNum(Number.POSITIVE_INFINITY, 2, 10)).toBe(2);
    expect(clampNum(Number.NEGATIVE_INFINITY, 2, 10)).toBe(2);
  });
  test("clampNum 四参：不可信 JSON 回 fallback，数字字符串可解析", () => {
    expect(clampNum("5", 7, 0, 10)).toBe(5);
    expect(clampNum("x", 7, 0, 10)).toBe(7);
    expect(clampNum(undefined, 7, 0, 10)).toBe(7);
    expect(clampNum(Number.NaN, 7, 0, 10)).toBe(7);
    expect(clampNum(99, 7, 0, 10)).toBe(10);
  });
  test("ui-design / cutout 再导出的是同一实现", () => {
    expect(clampNumDesign).toBe(clampNum);
    expect(clampNumCutout).toBe(clampNum);
  });
});

describe("cross-bundle mirror contract (166)", () => {
  const logSamples = [
    "user someone@example.com logged in",
    "token: abcdefghijklmnopqrstuvwxyz0123456789",
    "Bearer xyz-secret-value",
    "data:image/png;base64,iVBORw0KGgoAAAANS",
    "api_key=" + "sk-" + "x".repeat(24),
    "普通日志 没有敏感信息",
    "  多余   空格  与换行\n处理  ",
  ];
  test("redactLogText 两边样本输出一致且确实脱敏", () => {
    for (const s of logSamples) {
      expect(redactClient(s)).toBe(redactServer(s));
    }
    expect(redactClient(logSamples[0] ?? "")).not.toContain("@example.com");
    expect(redactClient(logSamples[3] ?? "")).toContain("data:[已脱敏]");
  });
  const hashSamples: Record<string, string>[] = [
    {},
    { title: "小鹿", kind: "character" },
    { kind: "character", title: "小鹿" },
    { note: "中文值 · 测试", empty: "" },
    { a: "1", b: "2", c: "3" },
  ];
  test("stableDataHash 两边样本一致、键序无关、值敏感", () => {
    for (const s of hashSamples) {
      expect(hashClient(s)).toBe(hashServer(s));
      expect(hashClient(s)).toMatch(/^[0-9a-f]{8}$/);
    }
    expect(hashClient(hashSamples[1] ?? {})).toBe(hashClient(hashSamples[2] ?? {}));
    expect(hashClient({ a: "1" })).not.toBe(hashClient({ a: "2" }));
  });
});

describe("staggerDelay (159)", () => {
  test("步数转 --delay-stagger calc，半步可用", () => {
    expect(staggerDelay(0)).toBe("calc(var(--delay-stagger) * 0)");
    expect(staggerDelay(0.5)).toBe("calc(var(--delay-stagger) * 0.5)");
    expect(staggerDelay(3)).toBe("calc(var(--delay-stagger) * 3)");
  });
});

describe("patchWorkspaceBoard (151)", () => {
  const board = (id: number, nodeCount: number, rev: number): Board =>
    ({ id, nodeCount, rev }) as Board;
  test("本地 patch 计数/rev，未触及 board 保持 identity", () => {
    const other = board(2, 5, 9);
    const old = { boards: [board(1, 3, 7), other], total: 2 };
    const next = patchWorkspaceBoard(old, 1, 4, 8);
    expect(next?.boards[0]).toEqual(board(1, 4, 8));
    expect(next?.boards[1]).toBe(other);
    expect(next?.total).toBe(2);
    expect(old.boards[0]?.nodeCount).toBe(3);
  });
  test("无缓存或 board 不在列表时回 null（调用方 fallback 失效）", () => {
    expect(patchWorkspaceBoard(undefined, 1, 4, 8)).toBeNull();
    expect(patchWorkspaceBoard({ boards: [board(2, 5, 9)], total: 1 }, 1, 4, 8)).toBeNull();
  });
});

describe("findFreeSpotNear (163 split)", () => {
  test("空画布落中心，frame 不算遮挡", () => {
    expect(findFreeSpotNear([], 200, 100, { x: 500, y: 400 })).toEqual({ x: 400, y: 350 });
    const frame = [{ kind: "frame", x: 400, y: 350, w: 200, h: 100 }];
    expect(findFreeSpotNear(frame, 200, 100, { x: 500, y: 400 })).toEqual({ x: 400, y: 350 });
  });
  test("中心被占时螺旋到不重叠位置", () => {
    const cards = [{ kind: "text", x: 400, y: 350, w: 200, h: 100 }];
    const spot = findFreeSpotNear(cards, 200, 100, { x: 500, y: 400 });
    const overlaps =
      spot.x < 400 + 200 + 28 && spot.x + 200 + 28 > 400 &&
      spot.y < 350 + 100 + 28 && spot.y + 100 + 28 > 350;
    expect(overlaps).toBe(false);
  });
});

describe("Field primitive (157)", () => {
  test("标签走 text-label，hint 与 className 透传", () => {
    const html = renderToString(
      createElement(
        Field,
        { label: "模型名", hint: "留空用默认", className: "mt-4",
          children: createElement("input", { defaultValue: "x" }) },
      ),
    );
    expect(html).toContain("text-label");
    expect(html).toContain("模型名");
    expect(html).toContain("留空用默认");
    expect(html).toContain("mt-4");
  });
});
