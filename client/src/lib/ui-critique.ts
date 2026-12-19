// UI design critique (v1.2.2 split from lib/ui-design.ts): the
// deterministic HIG + anti-slop rubric and its one-tap fixes.
// Importers point here directly (ui-design.ts does not re-export,
// so there is no import cycle — same pattern as ui-design-export).
import {
HEX,
IOS_FONT_SIZES,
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

/* ---- Critique (deterministic, rubric-based) ----
   Two rubrics in one pass: Apple HIG (safe area / type scale /
   contrast / targets) and anti-slop (anti-slop-design skill: the
   generic-AI tropes — emoji icons, indigo/purple, cookie-cutter
   3-card grids, vanity stats, screaming eyebrows, duplicated
   metrics, badge clutter, placeholder copy, over-rounding).
   Every finding that can be fixed mechanically carries a one-tap
   fix; fixes are ordinary edits, so editor undo covers them. */
export interface UiFinding {
  id: string;
  severity: "high" | "medium" | "low";
  /** hig = iOS spec, slop = AI味 (anti-slop rubric) */
  category: "hig" | "slop";
  title: string;
  detail: string;
  targetId: string | null;
  fix:
    | "contrast" | "clamp-inside" | "target-size" | "snap-grid"
    | "font-size" | "safe-area" | "type-scale"
    | "strip-emoji" | "de-purple" | "break-card-grid" | "strip-copy"
    | "sentence-case" | "trim-badges" | "dedupe-metric"
    | "restrain-radius" | "tokenize-colors" | "demote-buttons"
    | "left-align" | "spacing" | "font-hierarchy"
    | null;
}

/** Pictographic emoji only — ★☆✓›· are typographic glyphs real
 *  products use (ratings, checks, chevrons) and stay. */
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
  const la = luminance(safeHex(a, "#000000"));
  const lb = luminance(safeHex(b, "#ffffff"));
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export function critiqueDesign(design: UiDesign): UiFinding[] {
  const out: UiFinding[] = [];
  const { theme, frame } = design;
  let seq = 0;
  const add = (f: Omit<UiFinding, "id" | "category"> & { category?: UiFinding["category"] }) => {
    seq += 1;
    out.push({ category: "hig", ...f, id: `f-${seq}` });
  };
  const visible = design.elements.filter((e) => !e.hidden);
  if (visible.length === 0) {
    add({ severity: "high", title: "画板是空的", detail: "先从组件库插入模块，或让 AI 一句话生成界面。", targetId: null, fix: null });
    return out;
  }
  const phone = frame.w <= 430;
  for (const e of visible) {
    if (e.x < 0 || e.y < 0 || e.x + e.w > frame.w + 1 || e.y + e.h > frame.h + 1) {
      add({ severity: "high", title: `「${e.name}」超出画板`, detail: `位置 ${Math.round(e.x)},${Math.round(e.y)} 尺寸 ${Math.round(e.w)}×${Math.round(e.h)}，画板 ${frame.w}×${frame.h}。`, targetId: e.id, fix: "clamp-inside" });
    }
    // HIG: default control size 44×44pt (the switch's visual 51×31 is
    // the system size, its hit area is larger — exempt).
    const interactive = ["button", "input", "select", "checkbox", "tabs"].includes(e.type);
    if (interactive && (e.h < IOS_LAYOUT.touchTarget || (e.type === "button" && e.w < IOS_LAYOUT.touchTarget))) {
      add({ severity: "medium", title: `「${e.name}」点击区域偏小`, detail: `高 ${Math.round(e.h)}pt，iOS 规范默认控件 44×44pt，太小容易误触。`, targetId: e.id, fix: "target-size" });
    }
    // HIG safe areas on phones: keep tappable content clear of the
    // Dynamic Island (top 59pt) and home indicator (bottom 34pt).
    if (phone && interactive && e.y < IOS_LAYOUT.safeTop && e.y + e.h > 20) {
      add({ severity: "medium", title: `「${e.name}」侵入顶部安全区`, detail: `y=${Math.round(e.y)}pt，灵动岛安全区高 ${IOS_LAYOUT.safeTop}pt，可点内容应下移到安全区以下。`, targetId: e.id, fix: "safe-area" });
    } else if (phone && interactive && e.y + e.h > frame.h - 20 && e.y < frame.h - IOS_LAYOUT.safeBottom) {
      add({ severity: "medium", title: `「${e.name}」侵入底部安全区`, detail: `底边距画板底 ${Math.round(frame.h - e.y - e.h)}pt，Home 指示条安全区 ${IOS_LAYOUT.safeBottom}pt，按钮应上移避开。`, targetId: e.id, fix: "safe-area" });
    }
    if (e.type === "tabs" && e.items.length > 5) {
      add({ severity: "medium", title: `「${e.name}」标签太多`, detail: `${e.items.length} 个标签，iOS 标签栏建议不超过 5 个，多了会挤进「更多」。`, targetId: e.id, fix: null });
    }
    if (e.state !== "disabled" && ["text", "button", "badge", "card"].includes(e.type) && e.text.trim()) {
      const fg = resolveColor(theme, e.color, e.type === "button" || e.type === "badge" ? "onPrimary" : "text");
      const bg = e.fill ? resolveColor(theme, e.fill, "surface") : theme.bg;
      const ratio = uiContrast(fg, bg);
      // HIG/WCAG AA: 4.5:1, relaxed to 3:1 at 18pt+ or semibold/bold.
      const need = e.fontSize >= 18 || e.weight >= 600 ? 3 : 4.5;
      if (ratio < need) {
        add({ severity: "high", title: `「${e.name}」对比度不足`, detail: `文字与背景对比度约 ${ratio.toFixed(1)}:1，低于 iOS 规范 ${need}:1。`, targetId: e.id, fix: "contrast" });
      }
    }
    if (e.type === "text" && e.fontSize < 11) {
      add({ severity: "medium", title: `「${e.name}」字号太小`, detail: `${Math.round(e.fontSize)}pt 低于 iOS 最小字号 11pt（说明2），难以阅读。`, targetId: e.id, fix: "font-size" });
    } else if (e.type === "text" && e.text.trim() && !IOS_FONT_SIZES.includes(Math.round(e.fontSize))) {
      const nearest = IOS_TYPE_SCALE.reduce((best, s) =>
        Math.abs(s.size - e.fontSize) < Math.abs(best.size - e.fontSize) ? s : best);
      add({ severity: "low", title: `「${e.name}」不在 iOS 字阶`, detail: `${Math.round(e.fontSize)}pt 不是系统字阶，建议用${nearest.label} ${nearest.size}pt，层级更成体系。`, targetId: e.id, fix: "type-scale" });
    }
    const offGrid = [e.x, e.y].some((v) => Math.abs(v % 4) > 0.01 && Math.abs(v % 4) < 3.99);
    // Full-bleed bars and the tab-bar zone sit where the system puts
    // them (83pt from the bottom), not on the content grid.
    const systemPlaced = (e.x === 0 && e.w >= frame.w) || (phone && e.y >= frame.h - IOS_LAYOUT.tabBarTotalH) || e.x + e.w === frame.w - IOS_LAYOUT.margin;
    if (offGrid && e.type !== "divider" && !systemPlaced) {
      add({ severity: "low", title: `「${e.name}」不在 4pt 网格`, detail: `位置 ${Math.round(e.x)},${Math.round(e.y)}，对齐到 4 的倍数间距更成体系。`, targetId: e.id, fix: "snap-grid" });
    }
  }
  const primaries = visible.filter((e) => e.type === "button" && e.state === "default" && (e.fill === "primary" || e.fill === theme.primary));
  if (primaries.length > 1) {
    add({ severity: "medium", title: "主按钮不唯一", detail: `有 ${primaries.length} 个主色按钮，iOS 规范每屏一个突出主行动，其余降为次按钮（浅底主色字）。`, targetId: primaries[1]?.id ?? null, fix: null });
  }
  const sizes = new Set(visible.filter((e) => e.type === "text").map((e) => Math.round(e.fontSize)));
  if (sizes.size > 6) {
    add({ severity: "low", title: "字号阶梯过多", detail: `用了 ${sizes.size} 种字号，建议收敛到 iOS 字阶的 4–5 级。`, targetId: null, fix: null });
  }

  // Component spacing （组件间距检查）: neighbours closer than
  // 8pt read as one blob; a column whose gaps disagree breaks
  // rhythm.
  for (const issue of spacingIssues(design).slice(0, 6)) {
    const el = visible.find((e) => e.id === issue.targetId);
    if (!el) continue;
    add({
      severity: issue.gap < 8 ? "medium" : "low",
      title: `「${el.name}」与上一个组件间距 ${Math.round(issue.gap)}pt`,
      detail: issue.gap < 8
        ? `间距小于 8pt，两个组件会糊成一团；修复拉开到 ${issue.standard}pt。`
        : `同列组件间距不一致（这一处 ${Math.round(issue.gap)}pt），节奏不齐；修复统一到 ${issue.standard}pt。`,
      targetId: el.id,
      fix: "spacing",
    });
  }

  // Font hierarchy （字体层级检查， ui-font.ts).
  for (const issue of fontHierarchyIssues(design).slice(0, 4)) {
    add({ severity: "low", title: issue.title, detail: issue.detail, targetId: issue.targetId, fix: "font-hierarchy" });
  }

  /* ---- Anti-slop rubric （去 AI 味） ---- */
  const slop = (f: Omit<UiFinding, "id" | "category">) => add({ ...f, category: "slop" });
  // Emoji as icons/copy decoration.
  let emojiCount = 0;
  for (const e of visible) {
    if (emojiCount >= 6) break;
    if (hasEmoji(e.text) || e.items.some(hasEmoji)) {
      emojiCount += 1;
      slop({ severity: "medium", title: `「${e.name}」用了 emoji`, detail: "大厂界面用统一线宽的矢量图标（SF Symbols / Lucide），emoji 当图标是典型的 AI 味。修复会去掉 emoji，图标改用图标元素。", targetId: e.id, fix: "strip-emoji" });
    }
  }
  // Indigo/purple default palette.
  const purpleFills = visible.filter((e) => isIndigoPurple(e.fill) || isIndigoPurple(e.color));
  if (isIndigoPurple(theme.primary) || purpleFills.length > 0) {
    slop({
      severity: "low", title: "靛蓝/紫色主色（AI 默认配色）",
      detail: `主色 ${theme.primary} 落在靛蓝紫区间，是生成式 UI 的默认套路色。真实产品用品牌色或系统色；若这就是品牌色可忽略。修复换回 iOS 系统蓝并把紫色元素收回令牌。`,
      targetId: purpleFills[0]?.id ?? null, fix: "de-purple",
    });
  }
  // Cookie-cutter equal card row （三等分功能卡）.
  const cards = visible.filter((e) => e.type === "card");
  const rowGroups = new Map<number, UiElement[]>();
  for (const c of cards) {
    const key = Math.round(c.y / 8);
    rowGroups.set(key, [...(rowGroups.get(key) ?? []), c]);
  }
  for (const group of rowGroups.values()) {
    if (group.length < 3) continue;
    const first = group[0] as UiElement;
    const identical = group.every((c) => Math.abs(c.w - first.w) <= 4 && Math.abs(c.h - first.h) <= 4);
    if (!identical || first.w >= frame.w * 0.45) continue;
    const stackedH = group.length * 76 + (group.length - 1) * 12;
    const fits = first.y + stackedH <= frame.h - 16;
    slop({
      severity: "medium", title: `${group.length} 张等宽等高卡片一字排开`,
      detail: "三等分功能卡是模板味最重的布局。真实产品按内容定宽高、主次分明（如 Apple 健康的数据卡大小不一）。修复改成整宽列表行，逐行读。",
      targetId: first.id, fix: fits ? "break-card-grid" : null,
    });
    break;
  }
  // Vanity / placeholder copy.
  let copyCount = 0;
  for (const e of visible) {
    if (copyCount >= 6) break;
    const hit = slopCopyIn(e.text) ?? e.items.map(slopCopyIn).find(Boolean) ?? null;
    if (hit) {
      copyCount += 1;
      slop({ severity: "medium", title: `「${e.name}」有空话/占位文案`, detail: `「${hit}」是没有来源的填充话术，真实产品写具体数据和动作（如「今日步数 8,432 步」）。修复删掉这句空话，位置留给真实内容。`, targetId: e.id, fix: "strip-copy" });
    }
  }
  // Screaming eyebrow labels.
  for (const e of visible) {
    if (e.type === "text" && e.fontSize <= 13 && /^[A-Z][A-Z0-9 &·-]{2,}$/.test(e.text.trim())) {
      slop({ severity: "low", title: `「${e.name}」是全大写眉题`, detail: `「${e.text.trim()}」这种字距拉开的全大写小标签每个区块都来一个，是 AI 模板腔。修复改成句首大写。`, targetId: e.id, fix: "sentence-case" });
    }
  }
  // Badge clutter.
  const badges = visible.filter((e) => e.type === "badge");
  if (badges.length > 3) {
    slop({ severity: "low", title: `徽章太多（${badges.length} 个）`, detail: "满屏徽章/标签会稀释层级，真实产品只给真正的状态留徽章，其余用文字或状态点。修复只保留前 2 个。", targetId: null, fix: "trim-badges" });
  }
  // Duplicated metric (same number as the whole content, twice+).
  const metricOwners = new Map<string, UiElement[]>();
  for (const e of visible) {
    if (e.type !== "text" && e.type !== "card") continue;
    const m = e.text.match(/\d{1,3}(?:,\d{3})+(?:\.\d+)?%?|\d+\.\d+%?/);
    if (!m) continue;
    const value = m[0];
    if (e.text.trim().length > value.length + 6) continue;
    metricOwners.set(value, [...(metricOwners.get(value) ?? []), e]);
  }
  for (const [value, owners] of metricOwners) {
    if (owners.length < 2) continue;
    slop({ severity: "medium", title: `数字「${value}」重复出现 ${owners.length} 次`, detail: "同一指标在标题区和卡片里各说一遍是生成稿的常见冗余。真实产品一个指标只出现一次，其余位置放下钻信息。修复保留字号最大的一处。", targetId: owners[0]?.id ?? null, fix: "dedupe-metric" });
    break;
  }
  // Over-rounding.
  const roundEls = visible.filter((e) => e.radius >= 24 && e.radius < 999);
  if (theme.radius > 20 || roundEls.length >= 3) {
    slop({ severity: "low", title: "圆角过大", detail: `主题圆角 ${Math.round(theme.radius)}pt${roundEls.length ? `，另有 ${roundEls.length} 个元素圆角 ≥24pt` : ""}。大厂克制用圆角（iOS 卡片 12、按钮 14），全屏大圆角显廉价。修复收回 12/16。`, targetId: null, fix: "restrain-radius" });
  }
  // Raw hex sprawl instead of tokens.
  const rawHex = new Set<string>();
  for (const e of visible) {
    if (HEX.test(e.fill)) rawHex.add(e.fill.toLowerCase());
    if (HEX.test(e.color)) rawHex.add(e.color.toLowerCase());
  }
  if (rawHex.size > 4) {
    slop({ severity: "low", title: `用了 ${rawHex.size} 种写死颜色`, detail: "元素颜色应引用语义令牌（主色/表面/文字…），写死 hex 换主题就漏。修复把每个写死色收回最接近的令牌。", targetId: null, fix: "tokenize-colors" });
  }
  // Too many equal-weight buttons (1-to-3 rule).
  const buttons = visible.filter((e) => e.type === "button" && e.state === "default");
  if (buttons.length > 4) {
    slop({ severity: "low", title: `${buttons.length} 个按钮同等权重`, detail: "一屏一个主行动、最多三个次级（1-to-3 规则）。按钮全是实心主色，用户找不到该点哪个。修复保留主按钮和两个次按钮，其余降为浅底。", targetId: null, fix: "demote-buttons" });
  }
  // Everything centred.
  const bodyTexts = visible.filter((e) => e.type === "text" && e.fontSize >= 13 && e.text.trim());
  const centred = bodyTexts.filter((e) => e.align === "center");
  if (bodyTexts.length >= 5 && centred.length / bodyTexts.length > 0.8) {
    slop({ severity: "low", title: "文字几乎全居中", detail: "真实 App 以左对齐建立阅读轴（微信/支付宝/Apple 健康都是），全居中是落地页模板腔。修复把正文改回左对齐。", targetId: null, fix: "left-align" });
  }

  const order = { high: 0, medium: 1, low: 2 };
  // Slop first within a severity: HIG grid nits are numerous and
  // would otherwise bury the AI味 findings below the fold.
  return out
    .sort((a, b) => order[a.severity] - order[b.severity]
      || (a.category === b.category ? 0 : a.category === "slop" ? -1 : 1))
    .slice(0, 32);
}

/** Apply a finding's one-tap fix. Returns a new design. Global
 *  fixes (theme / whole-screen) need no target element. */
export function applyFindingFix(design: UiDesign, finding: UiFinding): UiDesign {
  if (!finding.fix) return design;
  const margin = design.frame.w >= 1000 ? 32 : IOS_LAYOUT.margin;
  switch (finding.fix) {
    case "de-purple": {
      const darkBg = uiContrast("#ffffff", design.theme.bg) > uiContrast("#000000", design.theme.bg);
      return {
        ...design,
        theme: isIndigoPurple(design.theme.primary)
          ? { ...design.theme, primary: darkBg ? "#0a84ff" : "#007aff" }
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
        const dark = uiContrast("#17171a", bg) >= uiContrast("#ffffff", bg);
        return [{ ...e, color: dark ? "#17171a" : "#ffffff" }];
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

/** Accessibility contrast report （无障碍对比度， v1.2.2): the
 *  theme token pairs real screens rely on, each against its WCAG
 *  AA threshold (4.5:1 body text, 3:1 large text / controls). */
export interface ContrastRow {
  label: string;
  ratio: number;
  need: number;
  pass: boolean;
}

export function contrastReport(design: UiDesign): ContrastRow[] {
  const { theme } = design;
  const pairs: [string, string, string, number][] = [
    ["正文 / 背景", theme.text, theme.bg, 4.5],
    ["次要文字 / 背景", theme.muted, theme.bg, 4.5],
    ["正文 / 表面", theme.text, theme.surface, 4.5],
    ["次要文字 / 表面", theme.muted, theme.surface, 4.5],
    ["主按钮字 / 主色", theme.onPrimary, theme.primary, 3],
    ["主色 / 背景", theme.primary, theme.bg, 3],
  ];
  return pairs.map(([label, fg, bg, need]) => {
    const ratio = uiContrast(fg, bg);
    return { label, ratio, need, pass: ratio >= need };
  });
}
