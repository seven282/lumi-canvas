// Bilingual UI, DOM layer (v1.6.26): applies the shared
// glossary (lib/i18n.ts) to every rendered surface at once —
// text nodes plus title/aria-label/placeholder/alt — so top
// bar, menus, dialogs, panels, help and toasts switch
// together. User content is never translated: card bodies
// (.node-card), form fields, contenteditable and anything
// marked data-i18n-ignore are skipped; originals are kept in
// WeakMaps so switching back restores verbatim and React
// re-renders stay authoritative. The observer watches text
// and translatable attributes only — canvas pan/zoom mutates
// style/class, never observed, so dragging pays nothing.
import {
  getLocale,
  hasChinese,
  isInstalled,
  localeTag,
  markInstalled,
  readSavedLocale,
  registerDomApplier,
  resolveLocale,
  setResolvedLocale,
  t,
  translateText,
} from "./i18n";

const SKIP_SELECTOR =
  "[data-i18n-ignore], .node-card, " +
  '[contenteditable="true"], code, pre, script, style';
// System copy that lives inside a user card (empty-state
// placeholder, animation chip) opts back in with
// data-i18n-force; form fields keep their value untouched
// but their aria-label/placeholder still translate.
const ATTRS = ["title", "aria-label", "placeholder", "alt", "data-tooltip-text"];

// Original (Chinese) text per node/attribute, so switching back
// restores verbatim and React re-renders stay authoritative.
const originalText = new WeakMap<Text, string>();
const originalAttrs = new WeakMap<Element, Map<string, string>>();
// Last translation we applied per node/attribute: our own
// writes must never be mistaken for fresh React copy (that
// would re-translate user titles embedded in aria-labels).
const appliedText = new WeakMap<Text, string>();
const appliedAttrs = new WeakMap<Element, Map<string, string>>();
let observer: MutationObserver | null = null;
let applying = false;

function isSkipped(node: Node): boolean {
  const el =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as Element)
      : node.parentElement;
  if (!el) return true;
  if (el.closest("[data-i18n-force]")) return false;
  return el.closest(SKIP_SELECTOR) != null;
}

/** Attribute values that embed a user title: translate only
 *  the system frame ("参考图卡片：" prefix, "参考图" suffix),
 *  never the title itself. */
function translateAttr(value: string): string {
  const card = value.match(/^(.{1,8}卡片)：([\s\S]*)$/);
  if (card) return `${translateText(card[1] ?? "", "en")}: ${card[2] ?? ""}`;
  if (value.endsWith("参考图") && value.length > 3) {
    return `${value.slice(0, -3)} reference image`;
  }
  return translateText(value, "en");
}

function applyTextNode(node: Text): void {
  if (isSkipped(node)) return;
  const value = node.nodeValue ?? "";
  if (getLocale() === "en") {
    if (!hasChinese(value)) return;
    if (!originalText.has(node)) originalText.set(node, value);
    const next = translateText(originalText.get(node) ?? value, "en");
    if (next !== value) {
      appliedText.set(node, next);
      node.nodeValue = next;
    }
  } else {
    const original = originalText.get(node);
    if (original != null && original !== value) node.nodeValue = original;
  }
}

function applyAttrs(el: Element): void {
  const patternOnly =
    isSkipped(el) && el.closest(".node-card") != null && !el.closest("[data-i18n-ignore]");
  if (isSkipped(el) && !patternOnly) return;
  for (const attr of ATTRS) {
    const value = el.getAttribute(attr);
    if (value == null) continue;
    let saved = originalAttrs.get(el);
    if (getLocale() === "en") {
      if (!hasChinese(value)) continue;
      if (!saved) {
        saved = new Map();
        originalAttrs.set(el, saved);
      }
      if (!saved.has(attr)) saved.set(attr, value);
      const next = translateAttr(saved.get(attr) ?? value);
      if (next !== value) {
        let applied = appliedAttrs.get(el);
        if (!applied) {
          applied = new Map();
          appliedAttrs.set(el, applied);
        }
        applied.set(attr, next);
        el.setAttribute(attr, next);
      }
    } else {
      const original = saved?.get(attr);
      if (original != null && original !== value) {
        el.setAttribute(attr, original);
      }
    }
  }
}

function applySubtree(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    applyTextNode(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  applyAttrs(el);
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    applyTextNode(node as Text);
    node = walker.nextNode();
  }
  el.querySelectorAll("*").forEach((child) => applyAttrs(child));
}

function applyLocaleToDom(): void {
  if (typeof document === "undefined" || !document.body) return;
  applying = true;
  try {
    applySubtree(document.body);
  } finally {
    applying = false;
  }
}

/** Install once at app start (main.tsx, beside installTooltips).
 *  Resolves the locale, then keeps every rendered surface in
 *  that language via a MutationObserver scoped to text and the
 *  translatable attributes only — canvas pan/zoom mutates
 *  style/class, which is never observed, so dragging pays
 *  nothing for i18n. */
export function installI18n(): void {
  if (isInstalled() || typeof document === "undefined") return;
  markInstalled();
  registerDomApplier(applyLocaleToDom);
  setResolvedLocale(resolveLocale(
    readSavedLocale(),
    typeof navigator !== "undefined"
      ? (navigator.languages ?? [navigator.language])
      : [],
  ));
  document.documentElement.lang = localeTag(getLocale());
  document.documentElement.dataset.locale = getLocale();
  document.title = t("appName", getLocale());
  observer = new MutationObserver((mutations) => {
    if (applying) return;
    applying = true;
    try {
      for (const m of mutations) {
        if (m.type === "characterData") {
          const node = m.target as Text;
          // React wrote fresh copy: it becomes the new original.
          const value = node.nodeValue ?? "";
          if (value === appliedText.get(node)) continue;
          if (hasChinese(value)) originalText.set(node, value);
          applyTextNode(node);
        } else if (m.type === "attributes") {
          const el = m.target as Element;
          const attr = m.attributeName ?? "";
          const value = el.getAttribute(attr) ?? "";
          if (value === appliedAttrs.get(el)?.get(attr)) continue;
          if (hasChinese(value)) {
            let saved = originalAttrs.get(el);
            if (!saved) {
              saved = new Map();
              originalAttrs.set(el, saved);
            }
            saved.set(attr, value);
          }
          applyAttrs(el);
        } else {
          m.addedNodes.forEach((added) => applySubtree(added));
        }
      }
    } finally {
      applying = false;
    }
  });
  const start = () => {
    if (!document.body) return;
    applyLocaleToDom();
    observer?.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS,
    });
  };
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });
}
