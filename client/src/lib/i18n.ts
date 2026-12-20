// Bilingual UI, zh / en (v1.6.26): one locale state for the
// whole app, switchable at runtime, remembered per device,
// following the system language until the user picks one —
// the Figma model. See docs/I18N.md for the full design.
//
// How copy reaches the screen, in order:
// 1. t(key) message catalog below — new UI copy goes here.
// 2. translateText() over the shared glossary (i18n-glossary*.ts)
//    for the existing hard-coded Chinese copy: longest-match
//    segmentation, so full labels match exactly and sentences
//    compose from the same dictionary. One dictionary, no
//    per-component string tables to drift apart.
// 3. installI18n() applies (2) globally to rendered text and
//    title/aria-label/placeholder/alt attributes, so every
//    surface — top bar, menus, dialogs, panels, help, toasts —
//    switches together. User content is never translated:
//    card bodies (.node-card), form fields, contenteditable
//    and anything marked data-i18n-ignore are skipped, and
//    switching back restores the original text verbatim.
// Dates/numbers go through Intl with the active locale tag.
import { GLOSSARY_A } from "./i18n-glossary";
import { GLOSSARY_B } from "./i18n-glossary2";
import { GLOSSARY_C } from "./i18n-glossary3";
import { GLOSSARY_D } from "./i18n-glossary4";
import { GLOSSARY_E } from "./i18n-glossary5";
import { GLOSSARY_F } from "./i18n-glossary6";

export type Locale = "zh" | "en";

export const LOCALE_KEY = "canvas-locale";

export function parseLocale(raw: string | null | undefined): Locale | null {
  return raw === "zh" || raw === "en" ? raw : null;
}

/** Saved choice wins; otherwise the first system language that
 *  is Chinese or English; otherwise Chinese (existing users
 *  never wake up in a language they did not pick). */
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
  readOnlyExitLabel: {
    zh: "只读预览中，点击退出只读",
    en: "Read-only preview on, tap to exit",
  },
  dataAndBackup: { zh: "数据与备份", en: "Data & backup" },
  appearancePrefs: { zh: "外观与偏好", en: "Appearance & preferences" },
  canvasAppearance: { zh: "画布外观", en: "Canvas appearance" },
  languageRow: { zh: "语言", en: "Language" },
  appName: { zh: "无限画布工作台", en: "Infinite Canvas Studio" },
  actionFailed: {
    zh: "刚才的操作没成功，内容还在，请再试一次。",
    en: "That action did not go through. Your content is safe — please try again.",
  },
  autoSnapshotFailed: {
    zh: "自动快照连续失败，版本历史可能没更新；内容还在，可在历史面板手动建版本。",
    en: "Auto snapshots keep failing, so version history may be stale. Your content is safe — you can create a version manually in the history panel.",
  },
} as const;

export type MessageKey = keyof typeof MESSAGES;

export function t(key: MessageKey, locale: Locale = getLocale()): string {
  return MESSAGES[key][locale];
}

/* ---- locale state: single source, whole app subscribes ---- */

let current: Locale = "zh";
let installed = false;
// Registered by i18n-dom.ts (the DOM consistency layer) so the
// core stays DOM-free and unit-testable.
let domApplier: (() => void) | null = null;
export function registerDomApplier(fn: () => void): void {
  domApplier = fn;
}
export function markInstalled(): void {
  installed = true;
}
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
}

/* ---- glossary translation (existing hard-coded copy) ---- */

let glossary: Map<string, string> | null = null;
let maxPhrase = 0;

function loadGlossary(): Map<string, string> {
  if (glossary) return glossary;
  glossary = new Map();
  for (const packed of [GLOSSARY_A, GLOSSARY_B, GLOSSARY_C, GLOSSARY_D, GLOSSARY_E, GLOSSARY_F]) {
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

/** Translate one UI string to English via the shared glossary.
 *  Full-label entries match exactly (longest match); sentences
 *  compose phrase by phrase; numbers, names in Latin script and
 *  punctuation survive. Unknown characters are kept as-is —
 *  visible, never silently dropped. */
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
