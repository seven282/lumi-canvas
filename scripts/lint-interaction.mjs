// Interaction-state + native-control gates (review #426:
// split out of lint.mjs). Global state rules defined once in
// stylesheets; raw controls outside components/ui stay zero.
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** @param {{root:string,srcFiles:string[],fail:(f:string,l:number,r:string,d:string)=>void}} ctx */
export function checkInteractionAndNative({ root, srcFiles, fail }) {
  const stylesText = ["base", "motion", "components-utilities", "components-dialogs",
    "components-controls", "components-chrome", "components-forms", "chrome"]
    .map((name) => readFileSync(join(root, `client/src/styles/${name}.css`), "utf8"))
    .join("\n");
  for (const [needle = "", detail] of /** @type {[string,string][]} */ ([
    [":focus-visible", "键盘焦点环"],
    ["button:disabled", "禁用态"],
    ['[aria-busy="true"]', "加载态"],
    ['[aria-invalid="true"]', "错误态"],
    ["prefers-reduced-motion", "减动效"],
    ["pointer: coarse", "粗指针触控区"],
    ["min-height: var(--touch)", "44px 触控目标（--touch 令牌）"],
  ])) {
    if (!stylesText.includes(needle)) {
      fail("client/src/styles", 0, "interaction-states", `缺少${detail}全局规则（${needle}）`);
    }
  }

  /** @type {[string,number][]} */ const NATIVE_CAPS = [["button", 0], ["input", 0], ["textarea", 0], ["select", 0]]; // all -> ui primitives
  const nativeScope = srcFiles.filter(
    (f) =>
      (f.startsWith("client/src/components/") &&
        !f.startsWith("client/src/components/ui/")) ||
      f === "client/src/App.tsx",
  );
  for (const [tag, cap] of NATIVE_CAPS) {
    const re = new RegExp(`<${tag}\\b`, "g");
    let count = 0;
    for (const file of nativeScope) {
      count += (readFileSync(join(root, file), "utf8").match(re) ?? []).length;
    }
    if (count > cap) {
      fail(
        "client/src/components",
        0,
        "native-control-ratchet",
        `原生 <${tag}> ${count} 处超过棘轮上限 ${cap}，用 components/ui 组件，不要新增原生控件`,
      );
    }
  }
  // #519: native title is hover-only; icon buttons/truncated text use ui/Tooltip or data-tooltip-text
  // (hover/focus-visible/long-press). Truncate sites keep title= as native fallback (lint truncate-title
  // rule) alongside data-tooltip-text; count only shrinks, remainder incl. component title props.
  { const TITLE_MAX = 266; let titles = 0; // measured after migration; only down
    for (const file of srcFiles.filter((f) => f.startsWith("client/src/") && f.endsWith(".tsx")))
      titles += (readFileSync(join(root, file), "utf8").match(/(?<![\w.-])title=/g) ?? []).length;
    if (titles > TITLE_MAX) fail("client/src", 0, "native-title-ratchet", `title= ${titles} 处超过棘轮 ${TITLE_MAX}：改用 ui/Tooltip 或 data-tooltip-text（触屏长按可达）`); }
  for (const [type, component] of [
    ["color", "ColorInput"],
    ["range", "Slider"],
    ["file", "FileInput"],
  ]) {
    let count = 0;
    for (const file of nativeScope) {
      count += (
        readFileSync(join(root, file), "utf8").match(
          new RegExp(`type="${type}"`, "g"),
        ) ?? []
      ).length;
    }
    if (count > 0) {
      fail(
        "client/src/components",
        0,
        "native-control-ratchet",
        `原生 type="${type}" ${count} 处，统一用 ui 的 ${component}`,
      );
    }
  }
}
