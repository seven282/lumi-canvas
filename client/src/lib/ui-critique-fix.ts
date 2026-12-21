// Critique helpers + one-tap fixes (v1.4.0 split from
// ui-critique.ts): re-exported by ui-critique.ts, which keeps
// critiqueDesign / spacing / contrast. UiFinding lives in the
// ui-critique-types leaf (#396), so no import cycle either way.
import { CONTENT_BLACK, CONTENT_INK, CONTENT_IOS_BLUE, CONTENT_IOS_BLUE_DARK, CONTENT_PAPER } from "./tokens";
import {
  HEX,
  IOS_LAYOUT,
  IOS_TYPE_SCALE,
  TOKEN_KEYS,
  resolveColor,
  safeHex,
  type ThemeColorKey,
  type UiDesign,
  type UiElement,
} from "./ui-design";
import { fontHierarchyIssues } from "./ui-font";
import type { UiFinding } from "./ui-critique-types";

const EMOJI_RE = /[\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{1FA70}-\u{1FAFF}\u{2600}-\u{2604}\u{2614}\u{2615}\u{2693}\u{26A1}\u{2708}\u{2712}\u{2764}\u{2B50}\u{FE0F}]/u;
export function hasEmoji(s: string): boolean {
  return EMOJI_RE.test(s);
}
export function stripEmojiText(s: string): string {
  return s.replace(new RegExp(EMOJI_RE.source, "gu"), "").replace(/[ \t]{2,}/g, " ").trim();
}
/** Indigo/violet — the default AI palette (hue 238–292, saturated). */
export function isIndigoPurple(hex: string): boolean {
  if (!HEX.test(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max - min < 0.18) return false;
  let hue = 0;
  if (max === r) hue = ((g - b) / (max - min)) % 6;
  else if (max === g) hue = (b - r) / (max - min) + 2;
  else hue = (r - g) / (max - min) + 4;
  hue = (hue * 60 + 360) % 360;
  return hue >= 238 && hue <= 292;
}
/** Vanity / placeholder copy: numbers and phrases with no source,
 *  the filler real products never ship. */
const SLOP_COPY = [
  "99.99%", "99.9%", "10x", "100x", "50k+", "行业领先", "业界领先",
  "极致体验", "赋能", "一站式", "全方位", "颠覆式", "重新定义",
  "Lorem ipsum", "lorem ipsum", "示例一", "示例二", "示例三",
  "占位文字", "占位图", "XXX", "xxx",
];
export function slopCopyIn(s: string): string | null {
  return SLOP_COPY.find((p) => s.includes(p)) ?? null;
}
export function stripSlopCopy(s: string): string {
  let out = s;
  for (const p of SLOP_COPY) out = out.split(p).join("");
  return out.replace(/[ \t]{2,}/g, " ").replace(/^[\s·,，、:：-]+|[\s·,，、:：-]+$/g, "").trim();
}

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
}
export function uiContrast(a: string, b: string): number {
  const la = luminance(safeHex(a, CONTENT_BLACK));
  const lb = luminance(safeHex(b, CONTENT_PAPER));
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}



/** One spacing problem: `targetId` sits `gap`pt from its nearest
 *  neighbour along `axis`; `standard` is the gap it should have. */
export interface SpacingIssue {
  targetId: string;
  axis: "x" | "y";
  gap: number;
  standard: number;
}

const SPACING_SCALE = [8, 12, 16, 20, 24, 32];

/** Component spacing check （组件间距检查， v1.2.2): neighbours
 *  closer than 8pt are too tight, and a column whose stacked gaps
 *  disagree by 8pt+ breaks rhythm. Contained elements (text
 *  inside a card) never count — the neighbour must end before the
 *  element starts — and the system tab-bar zone is exempt. */
export function spacingIssues(design: UiDesign): SpacingIssue[] {
  const phone = design.frame.w <= 430;
  const visible = design.elements.filter(
    (e) =>
      !e.hidden &&
      e.type !== "divider" &&
      e.w < design.frame.w &&
      // Tab-bar zone is system-placed (icon over label, 2pt apart
      // by design) — not the designer's spacing to fix.
      !(phone && e.y >= design.frame.h - IOS_LAYOUT.tabBarTotalH),
  );
  const issues: SpacingIssue[] = [];
  const flagged = new Set<string>();
  // Too tight: nearest neighbour above / left closer than 8pt.
  for (const e of visible) {
    let best: { axis: "x" | "y"; gap: number } | null = null;
    for (const o of visible) {
      if (o.id === e.id) continue;
      const overlapX =
        Math.min(o.x + o.w, e.x + e.w) - Math.max(o.x, e.x);
      const gapY = e.y - (o.y + o.h);
      if (gapY >= 1 && gapY < 8 && overlapX >= Math.min(o.w, e.w) * 0.3) {
        if (!best || gapY < best.gap) best = { axis: "y", gap: gapY };
      }
      const overlapY =
        Math.min(o.y + o.h, e.y + e.h) - Math.max(o.y, e.y);
      const gapX = e.x - (o.x + o.w);
      if (gapX >= 1 && gapX < 8 && overlapY >= Math.min(o.h, e.h) * 0.3) {
        if (!best || gapX < best.gap) best = { axis: "x", gap: gapX };
      }
    }
    if (best) {
      issues.push({ targetId: e.id, axis: best.axis, gap: best.gap, standard: 8 });
      flagged.add(e.id);
    }
  }
  // Inconsistent column gaps: same left edge (within 4pt), stacked
  // with 8..48pt gaps that disagree by 8pt or more. The median
  // gap (snapped to the scale) is the standard for the outliers.
  const columns = new Map<number, UiElement[]>();
  for (const e of visible) {
    const key = Math.round(e.x / 4);
    columns.set(key, [...(columns.get(key) ?? []), e]);
  }
  for (const column of columns.values()) {
    if (column.length < 4) continue;
    const sorted = [...column].sort((a, b) => a.y - b.y);
    const gaps: { el: UiElement; gap: number }[] = [];
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1] as UiElement;
      const el = sorted[i] as UiElement;
      const gap = el.y - (prev.y + prev.h);
      if (gap >= 8 && gap <= 48) gaps.push({ el, gap });
    }
    if (gaps.length < 3) continue;
    const values = gaps.map((g) => g.gap).sort((a, b) => a - b);
    const median = values[Math.floor(values.length / 2)] ?? 16;
    if ((values[values.length - 1] ?? 0) - (values[0] ?? 0) < 8) continue;
    const standard =
      SPACING_SCALE.reduce((best, s) =>
        Math.abs(s - median) < Math.abs(best - median) ? s : best,
      );
    for (const { el, gap } of gaps) {
      if (Math.abs(gap - standard) >= 8 && !flagged.has(el.id)) {
        issues.push({ targetId: el.id, axis: "y", gap, standard });
        flagged.add(el.id);
      }
    }
  }
  return issues;
}
/** Apply a finding's one-tap fix. Returns a new design. Global
 *  fixes (theme / whole-screen) need no target element. */
export function applyFindingFix(design: UiDesign, finding: UiFinding): UiDesign {
  if (!finding.fix) return design;
  const margin = design.frame.w >= 1000 ? 32 : IOS_LAYOUT.margin;
  switch (finding.fix) {
    case "de-purple": {
      const darkBg = uiContrast(CONTENT_PAPER, design.theme.bg) > uiContrast(CONTENT_BLACK, design.theme.bg);
      return {
        ...design,
        theme: isIndigoPurple(design.theme.primary)
          ? { ...design.theme, primary: darkBg ? CONTENT_IOS_BLUE_DARK : CONTENT_IOS_BLUE }
          : design.theme,
        elements: design.elements.map((e) => ({
          ...e,
          fill: isIndigoPurple(e.fill) ? "primary" : e.fill,
          color: isIndigoPurple(e.color) ? "primary" : e.color,
        })),
      };
    }
    case "break-card-grid": {
      const target = design.elements.find((e) => e.id === finding.targetId);
      if (!target) return design;
      const group = design.elements
        .filter((e) => e.type === "card" && !e.hidden && Math.abs(e.y - target.y) <= 8
          && Math.abs(e.w - target.w) <= 4 && Math.abs(e.h - target.h) <= 4)
        .sort((a, b) => a.x - b.x);
      if (group.length < 3) return design;
      const rowH = 76;
      const place = new Map(group.map((e, i) => [e.id, i]));
      return {
        ...design,
        elements: design.elements.map((e) => {
          const i = place.get(e.id);
          return i === undefined ? e : {
            ...e, x: margin, y: target.y + i * (rowH + 12),
            w: design.frame.w - margin * 2, h: rowH,
          };
        }),
      };
    }
    case "trim-badges": {
      let kept = 0;
      return {
        ...design,
        elements: design.elements.filter((e) => {
          if (e.type !== "badge" || e.hidden) return true;
          kept += 1;
          return kept <= 2;
        }),
      };
    }
    case "dedupe-metric": {
      const owners = new Map<string, UiElement[]>();
      for (const e of design.elements) {
        if (e.hidden || (e.type !== "text" && e.type !== "card")) continue;
        const m = e.text.match(/\d{1,3}(?:,\d{3})+(?:\.\d+)?%?|\d+\.\d+%?/);
        if (!m || e.text.trim().length > m[0].length + 6) continue;
        owners.set(m[0], [...(owners.get(m[0]) ?? []), e]);
      }
      const drop = new Set<string>();
      for (const group of owners.values()) {
        if (group.length < 2) continue;
        const keep = [...group].sort((a, b) => b.fontSize - a.fontSize)[0] as UiElement;
        for (const e of group) if (e.id !== keep.id) drop.add(e.id);
      }
      return { ...design, elements: design.elements.filter((e) => !drop.has(e.id)) };
    }
    case "restrain-radius":
      return {
        ...design,
        theme: { ...design.theme, radius: Math.min(design.theme.radius, 12) },
        elements: design.elements.map((e) => (
          e.radius >= 24 && e.radius < 999 ? { ...e, radius: 16 } : e
        )),
      };
    case "tokenize-colors": {
      const nearest = (hex: string): ThemeColorKey => {
        const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
        let best: ThemeColorKey = "text";
        let bestDist = Infinity;
        for (const k of TOKEN_KEYS) {
          const t = design.theme[k];
          const dist = [1, 3, 5].reduce((sum, i, j) => {
            const d = parseInt(t.slice(i, i + 2), 16) - (rgb[j] ?? 0);
            return sum + d * d;
          }, 0);
          if (dist < bestDist) { bestDist = dist; best = k; }
        }
        return best;
      };
      return {
        ...design,
        elements: design.elements.map((e) => ({
          ...e,
          fill: HEX.test(e.fill) ? nearest(e.fill) : e.fill,
          color: HEX.test(e.color) ? nearest(e.color) : e.color,
        })),
      };
    }
    case "demote-buttons": {
      const buttons = design.elements.filter((e) => e.type === "button" && !e.hidden);
      const primary = buttons.find((e) => e.fill === "primary" || e.fill === design.theme.primary);
      const keep = new Set<string>();
      if (primary) keep.add(primary.id);
      for (const b of [...buttons].sort((a, b) => a.y - b.y || a.x - b.x)) {
        if (keep.size >= 3) break;
        keep.add(b.id);
      }
      return {
        ...design,
        elements: design.elements.map((e) => (
          e.type === "button" && !keep.has(e.id)
            ? { ...e, fill: "surface2", color: "text" }
            : e
        )),
      };
    }
    case "left-align":
      return {
        ...design,
        elements: design.elements.map((e) => (
          e.type === "text" && e.fontSize >= 13 && e.align === "center"
            ? { ...e, align: "left" as const }
            : e
        )),
      };
    default:
      break;
  }
  if (!finding.targetId) return design;
  const elements = design.elements.flatMap((e) => {
    if (e.id !== finding.targetId) return [e];
    switch (finding.fix) {
      case "clamp-inside":
        return [{ ...e, x: Math.min(Math.max(0, e.x), Math.max(0, design.frame.w - e.w)), y: Math.min(Math.max(0, e.y), Math.max(0, design.frame.h - e.h)) }];
      case "target-size":
        return [{ ...e, h: Math.max(IOS_LAYOUT.touchTarget, e.h), w: e.type === "button" ? Math.max(IOS_LAYOUT.touchTarget, e.w) : e.w }];
      case "font-size":
        return [{ ...e, fontSize: 13 }];
      case "type-scale": {
        const nearest = IOS_TYPE_SCALE.reduce((best, s) =>
          Math.abs(s.size - e.fontSize) < Math.abs(best.size - e.fontSize) ? s : best);
        return [{ ...e, fontSize: nearest.size, weight: e.weight >= 600 ? Math.max(e.weight, nearest.weight) : nearest.weight }];
      }
      case "safe-area":
        return [e.y < IOS_LAYOUT.safeTop
          ? { ...e, y: IOS_LAYOUT.safeTop + 8 }
          : { ...e, y: Math.max(0, design.frame.h - IOS_LAYOUT.safeBottom - e.h - 8) }];
      case "snap-grid":
        return [{
          ...e,
          x: Math.min(Math.round(e.x / 4) * 4, Math.max(0, design.frame.w - e.w)),
          y: Math.min(Math.round(e.y / 4) * 4, Math.max(0, design.frame.h - e.h)),
        }];
      case "contrast": {
        const bg = e.fill ? resolveColor(design.theme, e.fill, "surface") : design.theme.bg;
        const dark = uiContrast(CONTENT_INK, bg) >= uiContrast(CONTENT_PAPER, bg);
        return [{ ...e, color: dark ? CONTENT_INK : CONTENT_PAPER }];
      }
      case "strip-emoji":
        return [{
          ...e,
          text: stripEmojiText(e.text),
          items: e.items.map(stripEmojiText),
        }];
      case "strip-copy": {
        const text = stripSlopCopy(e.text);
        const items = e.items.map(stripSlopCopy).filter(Boolean);
        // Nothing real left: drop the element rather than leave a
        // blank box (undo in the editor brings it back).
        if (!text && items.length === 0 && e.type !== "table") return [];
        return [{ ...e, text, items: items.length ? items : e.items }];
      }
      case "spacing": {
        const issue = spacingIssues(design).find((i) => i.targetId === e.id);
        if (!issue) return [e];
        const delta = issue.standard - issue.gap;
        return [issue.axis === "y"
          ? { ...e, y: Math.min(e.y + delta, Math.max(0, design.frame.h - e.h)) }
          : { ...e, x: Math.min(e.x + delta, Math.max(0, design.frame.w - e.w)) }];
      }
      case "font-hierarchy": {
        const issue = fontHierarchyIssues(design).find(
          (i) => i.targetId === e.id,
        );
        if (!issue) return [e];
        return [{
          ...e,
          fontSize: issue.fixSize,
          weight: issue.fixWeight ?? e.weight,
        }];
      }
      case "sentence-case": {
        const t = e.text.trim();
        return [{ ...e, text: t.charAt(0) + t.slice(1).toLowerCase() }];
      }
      default:
        return [e];
    }
  });
  return { ...design, elements };
}
