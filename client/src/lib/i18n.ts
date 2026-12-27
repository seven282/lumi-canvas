// Bilingual UI zh/en (docs/I18N.md): t(key) catalog for new copy, glossary longest-match for hard-coded Chinese,
// installI18n() applies it to rendered text/attrs. User content never translated.
import { api } from "../api";

export type Locale = "zh" | "en";

export const LOCALE_KEY = "canvas-locale";

export function parseLocale(raw: string | null | undefined): Locale | null {
  return raw === "zh" || raw === "en" ? raw : null;
}

/** Saved choice wins; otherwise the first system language that is Chinese or English; otherwise Chinese (existing
 *  users never wake up in a language they did not pick). */
export function resolveLocale(
  saved: string | null | undefined,
  languages: readonly string[] = [],
): Locale {
  const picked = parseLocale(saved);
  if (picked) return picked;
  for (const lang of languages) {
    const lower = lang.toLowerCase();
    if (lower.startsWith("zh")) return "zh";
    if (lower.startsWith("en")) return "en";
  }
  return "zh";
}

export function localeTag(locale: Locale = getLocale()): string {
  return locale === "en" ? "en-US" : "zh-CN";
}

/* ---- message catalog: new copy is born bilingual here ---- */

const MESSAGES = {
  language: { zh: "语言", en: "Language" },
  languageZh: { zh: "中文", en: "中文" },
  languageEn: { zh: "English", en: "English" },
  switchToZh: { zh: "切换到中文", en: "Switch to Chinese" },
  switchToEn: { zh: "切换到 English", en: "Switch to English" },
  readOnlyExitPill: { zh: "只读中 · 退出", en: "Read-only · Exit" },
  readOnlyExitLabel: { zh: "只读预览中，点击退出只读", en: "Read-only preview on, tap to exit" },
  dataAndBackup: { zh: "数据与备份", en: "Data & backup" },
  appearancePrefs: { zh: "外观与偏好", en: "Appearance & preferences" },
  canvasAppearance: { zh: "画布外观", en: "Canvas appearance" },
  languageRow: { zh: "语言", en: "Language" },
  appName: { zh: "无限画布工作台", en: "Infinite Canvas Studio" },
  actionFailed: { zh: "刚才的操作没成功，内容还在，请再试一次。", en: "That action did not go through. Your content is safe — please try again." },
  minimapLabel: { zh: "小地图导航", en: "Minimap navigation" },
  minimapHint: { zh: "小地图：点击或拖动跳转，方向键平移（Shift 加大步长），+/- 缩放，Esc 关闭", en: "Minimap: click or drag to jump, arrow keys pan (Shift for a larger step), +/- zoom, Esc closes" },
  dotLottieNotice: { zh: ".lottie 是压缩打包格式，暂不能直接导入；请在 LottieFiles 导出 Lottie JSON（.json）后再导入", en: ".lottie is a packaged (zipped) format and can't be imported directly yet — export Lottie JSON (.json) from LottieFiles, then import that" },
  dotLottieSkipped: { zh: "个 .lottie 未导入（压缩包格式，请导出 Lottie JSON）", en: ".lottie file(s) skipped (packaged format — export Lottie JSON instead)" },
  autoSnapshotFailed: { zh: "自动快照连续失败，版本历史可能没更新；内容还在，可在历史面板手动建版本。", en: "Auto snapshots keep failing, so version history may be stale. Your content is safe — you can create a version manually in the history panel." },
} as const;

type MessageKey = keyof typeof MESSAGES;

export function t(key: MessageKey, locale: Locale = getLocale()): string {
  return MESSAGES[key][locale];
}

/** Tab-cycle selection announcement (aria-live via the notice): kind + title + n/total in the UI
 *  language; total 0 is the empty-board feedback, untitled cards announce by kind alone. */
export function selectionAnnounce(kindLabel: string, title: string, index: number, total: number, state?: "readOnly" | "locked"): string {
  const en = getLocale() === "en";
  if (total <= 0) return en ? "No cards on this canvas yet" : "画布上还没有卡片";
  const pos = `${index + 1}/${total}`;
  const hints = en
    ? ["Enter opens properties, arrow keys move it.", "Read-only preview.", "Locked — unlock it from the top bar."]
    : ["回车打开属性，方向键移动", "只读预览，退出只读后可编辑", "已锁定，点顶栏锁图标解锁"];
  const hint = hints[state === "readOnly" ? 1 : state === "locked" ? 2 : 0];
  if (en) {
    const kind = translateText(kindLabel, "en");
    return `Selected ${title ? `${kind} “${title}”` : kind} (${pos}). ${hint}`;
  }
  return `已选${title ? `${kindLabel}「${title}」` : `「${kindLabel}」`}（${pos}），${hint}`;
}

/* ---- locale state: single source, whole app subscribes ---- */

let current: Locale = "zh";
let installed = false;
// Registered by i18n-dom.ts (the DOM consistency layer) so the core stays DOM-free and unit-testable.
let domApplier: (() => void) | null = null;
export function registerDomApplier(fn: () => void): void { domApplier = fn; }
export function markInstalled(): void { installed = true; }
export function isInstalled(): boolean {
  return installed;
}
export function setResolvedLocale(next: Locale): void {
  current = next;
}
const listeners = new Set<() => void>();

export function getLocale(): Locale {
  return current;
}

export function subscribeLocale(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function readSavedLocale(): string | null {
  try {
    return window.localStorage.getItem(LOCALE_KEY);
  } catch {
    return null;
  }
}

function writeSavedLocale(locale: Locale): void {
  try {
    window.localStorage.setItem(LOCALE_KEY, locale);
  } catch {
    /* storage unavailable; the choice lasts this session */
  }
}

export function setLocale(next: Locale): void {
  if (next === current && installed) return;
  current = next;
  writeSavedLocale(next);
  if (typeof document !== "undefined") {
    document.documentElement.lang = localeTag(next);
    document.documentElement.dataset.locale = next;
    document.title = t("appName", next);
  }
  for (const fn of listeners) fn();
  domApplier?.();
  // Review17 #570: English dictionary loads on demand; the
  // DOM layer re-applies once it lands.
  if (next === "en") void ensureGlossary().then(() => domApplier?.());
}

/* ---- glossary translation (existing hard-coded copy) ---- */

let glossary: Map<string, string> | null = null;
let maxPhrase = 0;
let glossaryPromise: Promise<void> | null = null;

/** Register the packed dictionary (server fetch, or tests). */
export function registerGlossary(packedParts: string[]): void {
  glossary = null;
  maxPhrase = 0;
  loadGlossary(packedParts);
}

/** Fetch the dictionary once; failure keeps Chinese copy. */
export function ensureGlossary(): Promise<void> {
  if (glossary) return Promise.resolve();
  glossaryPromise ??= api.getGlossary({})
    .then((r) => registerGlossary(r.packed))
    .catch(() => { glossaryPromise = null; });
  return glossaryPromise;
}

function loadGlossary(packedParts: string[] = []): Map<string, string> {
  if (glossary) return glossary;
  glossary = new Map();
  for (const packed of packedParts) {
    for (const pair of packed.split(/[|\n]/)) {
      const eq = pair.indexOf("=");
      if (eq <= 0) continue;
      const zh = pair.slice(0, eq).trim();
      const en = pair.slice(eq + 1).trim();
      // Empty English is a deliberate drop-word （的/了/把…).
      if (!zh || glossary.has(zh)) continue;
      glossary.set(zh, en);
      if (zh.length > maxPhrase) maxPhrase = zh.length;
    }
  }
  return glossary;
}

// glossarySize: dictionary entry count for diagnostics/tests.
export function glossarySize(): number {
  return loadGlossary().size;
}

const ZH_CHAR = /[\u4e00-\u9fff]/;
const PUNCT: Record<string, string> = {
  "：": ": ", "，": ", ", "。": ". ", "、": ", ", "；": "; ",
  "？": "? ", "！": "! ", "（": " (", "）": ") ", "「": "“",
  "」": "”", "《": "“", "》": "”", "…": "…", "·": " · ",
};

export function hasChinese(text: string): boolean {
  return ZH_CHAR.test(text);
}

/** Translate one UI string to English via the shared glossary. Full-label entries match exactly (longest match);
 *  sentences compose phrase by phrase; numbers, names in Latin script and punctuation survive. Unknown characters
 *  are kept as-is — visible, never silently dropped. */
export function translateText(
  text: string,
  locale: Locale = getLocale(),
): string {
  if (locale === "zh" || !hasChinese(text)) return text;
  const dict = loadGlossary();
  const lead = text.match(/^\s*/)?.[0] ?? "";
  const trail = text.match(/\s*$/)?.[0] ?? "";
  const body = text.slice(lead.length, text.length - trail.length);
  const exact = dict.get(body);
  if (exact != null) return lead + exact + trail;
  let out = "";
  let i = 0;
  while (i < body.length) {
    const ch = body[i] ?? "";
    if (ZH_CHAR.test(ch)) {
      let hit = "";
      let hitEn = "";
      const limit = Math.min(maxPhrase, body.length - i);
      for (let len = limit; len >= 1; len--) {
        const cand = body.slice(i, i + len);
        const en = dict.get(cand);
        if (en != null) {
          hit = cand;
          hitEn = en;
          break;
        }
      }
      if (hit) {
        if (out && !/[\s(“]$/.test(out)) out += " ";
        out += hitEn;
        i += hit.length;
      } else {
        out += ch;
        i += 1;
      }
    } else if (PUNCT[ch]) {
      out += PUNCT[ch];
      i += 1;
    } else {
      out += ch;
      i += 1;
    }
  }
  out = out
    .replace(/\s+([,.;:!?%)”])/g, "$1")
    .replace(/\(\s+/g, "(")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (out && /^[a-z]/.test(out) && ZH_CHAR.test(body[0] ?? "")) {
    out = out[0]?.toUpperCase() + out.slice(1);
  }
  return lead + out + trail;
}

/* ---- locale-aware formatting ---- */

export function formatDate(
  value: Date | number,
  options?: Intl.DateTimeFormatOptions,
  locale: Locale = getLocale(),
): string {
  return new Date(value).toLocaleDateString(localeTag(locale), options);
}


export function formatNumber(
  value: number,
  options?: Intl.NumberFormatOptions,
  locale: Locale = getLocale(),
): string {
  return value.toLocaleString(localeTag(locale), options);
}
