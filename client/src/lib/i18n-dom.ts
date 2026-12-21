// Bilingual UI, DOM layer: applies the glossary to text
// nodes + title/aria-label/placeholder/alt so every surface
// switches together. User content never translates
// (.node-card, fields, contenteditable, data-i18n-ignore);
// originals in WeakMaps restore verbatim. The observer
// watches text/attributes only — pan/zoom pays nothing.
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
import { translateAttr } from "./i18n-attr";
export { translateAttr } from "./i18n-attr";

const SKIP_SELECTOR =
  "[data-i18n-ignore], .node-card, " +
  '[contenteditable="true"], code, pre, script, style';
// System copy inside a user card opts in via
// data-i18n-force; field values stay, labels translate.
const ATTRS = ["title", "aria-label", "placeholder", "alt", "data-tooltip-text"];

// Original text per node/attribute for verbatim restore.
// `let`: maps reset wholesale after a zh pass (WeakMap has
// no clear), letting the observer disconnect in zh mode.
let originalText = new WeakMap<Text, string>();
let originalAttrs = new WeakMap<Element, Map<string, string>>();
// Last translation we applied per node/attribute: our own
// writes must never be mistaken for fresh React copy (that
// would re-translate user titles embedded in aria-labels).
let appliedText = new WeakMap<Text, string>();
let appliedAttrs = new WeakMap<Element, Map<string, string>>();
let observer: MutationObserver | null = null;
let observing = false;
let applying = false;
// True once en text was written and not yet restored;
// zh + !translatedAny needs no walk and no observer.
let translatedAny = false;

function isSkipped(node: Node): boolean {
  const el =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as Element)
      : node.parentElement;
  if (!el) return true;
  if (el.closest("[data-i18n-force]")) return false;
  return el.closest(SKIP_SELECTOR) != null;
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
      translatedAny = true;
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
        translatedAny = true;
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

// Skipped zones (.node-card, ignore, code) are pruned: only
// root attributes, attribute-bearing descendants and
// data-i18n-force copy are visited — one selector scan.
const PRUNED_SCAN =
  "[data-i18n-force], " + ATTRS.map((attr) => `[${attr}]`).join(", ");

function applySubtree(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    applyTextNode(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (isSkipped(el)) {
    applyAttrs(el);
    el.querySelectorAll(PRUNED_SCAN).forEach((child) => {
      if (child.hasAttribute("data-i18n-force")) {
        // Nested force zones are covered by their ancestor's walk.
        if (!child.parentElement?.closest("[data-i18n-force]")) {
          applySubtree(child);
        }
      } else {
        applyAttrs(child);
      }
    });
    return;
  }
  applyAttrs(el);
  el.childNodes.forEach((child) => applySubtree(child));
}

function startObserving(): void {
  if (!observer || observing || !document.body) return;
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  });
  observing = true;
}

function stopObserving(): void {
  observer?.disconnect();
  observing = false;
}

/** DOM applier: setLocale/installI18n call this. en:
 *  connect observer + translate tree. zh: restore if needed,
 *  then disconnect (React renders Chinese directly). */
function applyLocaleToDom(): void {
  if (typeof document === "undefined" || !document.body) return;
  if (getLocale() === "zh" && !translatedAny) {
    stopObserving();
    return;
  }
  applying = true;
  try {
    if (getLocale() === "en") startObserving();
    applySubtree(document.body);
    if (getLocale() === "zh") {
      // Restored: forget originals/applied values (detached
      // nodes included) so zh stays observer-free until en.
      translatedAny = false;
      originalText = new WeakMap();
      originalAttrs = new WeakMap();
      appliedText = new WeakMap();
      appliedAttrs = new WeakMap();
      stopObserving();
    }
  } finally {
    applying = false;
  }
}

/** Install once at app start: resolve locale, keep surfaces
 *  translated via a text/attribute-scoped MutationObserver. */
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
  // applyLocaleToDom owns the observer lifecycle: en connects
  // and translates, zh (nothing translated yet) stays disconnected.
  const start = () => applyLocaleToDom();
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });
}
