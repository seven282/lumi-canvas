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
import { translateAttr } from "./i18n-attr";
export { translateAttr } from "./i18n-attr";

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
// `let`, not `const`: after a zh restore pass the maps are reset
// wholesale (WeakMap has no clear), which is what lets the
// observer disconnect in zh mode — nothing left to restore.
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
// True once any en translation has actually been written and not
// yet restored. zh + !translatedAny means the DOM is already
// verbatim Chinese: no subtree walk, no observer at all.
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

// Inside a skipped zone (.node-card user content, ignore, code…)
// text is never translated, so walking every text node / element
// of a big card subtree is pure waste. Prune: only the zone
// root's own attributes (card aria-label frame), attribute-
// bearing descendants (alt / in-card button labels, still
// frame-only via translateAttr), and data-i18n-force system copy
// are visited — one selector scan, no per-node JS for the rest.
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

/** Registered as the DOM applier: setLocale() calls this after
 *  the locale flips, installI18n() calls it once at startup.
 *  en: (re)connect the observer and translate the whole tree.
 *  zh: restore verbatim only if something was translated, then
 *  disconnect — Chinese is the source language, React renders it
 *  directly, so observing/walking every added subtree (cards
 *  included) in zh mode was pure overhead. Switching back to en
 *  reconnects here; no other install step is needed. */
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
  // applyLocaleToDom owns the observer lifecycle: en connects
  // and translates, zh (nothing translated yet) stays disconnected.
  const start = () => applyLocaleToDom();
  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });
}
