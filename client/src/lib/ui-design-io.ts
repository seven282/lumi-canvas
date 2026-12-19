// Component engineering (v1.3.4): design JSON parse/serialise
// split verbatim from lib/ui-design.ts — see docs/COMPONENTS.md.
// Behaviour unchanged; ui-design.ts re-exports it. Function-only
// module, so the ui-design <-> ui-design-io import cycle never
// touches a binding at evaluation time.
import {
  FRAME_PRESETS, HEX, IOS_TYPE_SCALE, TOKEN_KEYS, UI_ELEMENT_TYPES,
  clampNum, defaultDesign, makeElement, newElementId, safeHex, str,
  type UiDesign, type UiElement, type UiTheme,
} from "./ui-design";

/** Parse + sanitise stored/AI design JSON. Never throws. */
export function parseDesign(raw: string | undefined, fallbackPreset = "phone"): UiDesign {
  try {
    const v: unknown = JSON.parse(raw ?? "");
    if (!v || typeof v !== "object" || Array.isArray(v)) return defaultDesign(fallbackPreset);
    const o = v as Record<string, unknown>;
    const base = defaultDesign(fallbackPreset);
    const frameRaw = (o.frame ?? {}) as Record<string, unknown>;
    const preset = FRAME_PRESETS.find((p) => p.key === frameRaw.preset);
    const w = clampNum(frameRaw.w, preset?.w ?? base.frame.w, 200, 3000);
    const h = clampNum(frameRaw.h, preset?.h ?? base.frame.h, 200, 3000);
    const themeRaw = (o.theme ?? {}) as Record<string, unknown>;
    const theme: UiTheme = { ...base.theme };
    for (const k of TOKEN_KEYS) theme[k] = safeHex(themeRaw[k], base.theme[k]);
    theme.radius = clampNum(themeRaw.radius, base.theme.radius, 0, 48);
    theme.fontSize = clampNum(themeRaw.fontSize, base.theme.fontSize, 11, 22);
    theme.space = clampNum(themeRaw.space, base.theme.space, 2, 16);
    const seen = new Set<string>();
    const elements = (Array.isArray(o.elements) ? o.elements : [])
      .slice(0, 200)
      .flatMap((rawEl) => {
        if (!rawEl || typeof rawEl !== "object") return [];
        const e = rawEl as Record<string, unknown>;
        const type = UI_ELEMENT_TYPES.find((t) => t === e.type);
        if (!type) return [];
        const el = makeElement({ ...(e as Partial<UiElement>), type });
        if (seen.has(el.id)) el.id = newElementId();
        seen.add(el.id);
        // Colour fields: token or hex only, anything else dropped.
        for (const f of ["fill", "color"] as const) {
          if (el[f] && !(TOKEN_KEYS as readonly string[]).includes(el[f]) && !HEX.test(el[f])) el[f] = "";
        }
        return [el];
      });
    const checklistRaw = (o.checklist ?? {}) as Record<string, unknown>;
    const checklist: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(checklistRaw).slice(0, 32)) {
      if (v === true && /^[a-z-]{1,32}$/.test(k)) checklist[k] = true;
    }
    return {
      version: 1,
      name: str(o.name, 60) || "UI 设计",
      frame: { preset: preset?.key ?? "custom", w, h },
      theme,
      elements,
      ...(Object.keys(checklist).length ? { checklist } : {}),
    };
  } catch {
    return defaultDesign(fallbackPreset);
  }
}

export function serializeDesign(design: UiDesign): string {
  return JSON.stringify(design);
}

/** design.json in the ui-designer skill shape (frames/nodes/theme). */
export function toSkillDesignJson(design: UiDesign): string {
  const nodes: Record<string, unknown> = {
    "f-main-root": {
      id: "f-main-root", type: "box", name: design.name, parent: null,
      children: design.elements.map((e) => e.id),
      x: 0, y: 0, w: design.frame.w, h: design.frame.h, opacity: 1,
      hidden: false, locked: false,
      layout: { mode: "absolute", gap: 0, padding: 0, align: "start", justify: "start" },
      style: { fill: "bg" }, props: {},
    },
  };
  for (const e of design.elements) {
    nodes[e.id] = {
      id: e.id, type: e.type, name: e.name, parent: "f-main-root", children: [],
      x: Math.round(e.x), y: Math.round(e.y), w: Math.round(e.w), h: Math.round(e.h),
      opacity: e.opacity, hidden: e.hidden, locked: e.locked,
      layout: { mode: "absolute", gap: 0, padding: 0, align: "start", justify: "start" },
      style: {
        ...(e.fill ? { fill: e.fill } : {}),
        ...(e.radius >= 0 ? { radius: e.radius } : {}),
        font: { size: e.fontSize, weight: e.weight, ...(e.color ? { color: e.color } : {}) },
      },
      props: {
        ...(e.text ? { text: e.text, label: e.text, placeholder: e.text } : {}),
        ...(e.items.length ? { items: e.items, columns: e.items } : {}),
        ...(e.rows.length ? { rows: e.rows } : {}),
        ...(e.data.length ? { data: e.data, kind: e.chartKind } : {}),
        ...(e.icon ? { name: e.icon } : {}),
        ...(e.type === "lottie" ? { lottieSrc: e.text || "animation.json" } : {}),
        checked: e.checked,
        ...(e.state !== "default" ? { state: e.state } : {}),
        ...(e.linkNodeId > 0 ? { prototypeTargetNodeId: e.linkNodeId } : {}),
        ...(e.note ? { note: e.note } : {}),
      },
    };
  }
  return JSON.stringify({
    version: 1, name: design.name,
    theme: {
      font: "system-ui",
      colors: {
        bg: design.theme.bg, surface: design.theme.surface, surface2: design.theme.surface2,
        text: design.theme.text, muted: design.theme.muted, primary: design.theme.primary,
        onPrimary: design.theme.onPrimary, border: design.theme.border,
        success: design.theme.success, warning: design.theme.warning, danger: design.theme.danger,
      },
      radius: { sm: 6, md: design.theme.radius, lg: design.theme.radius + 6, xl: 24, full: 999 },
      space: {
        xs: design.theme.space / 2, sm: design.theme.space, md: design.theme.space * 2,
        lg: design.theme.space * 3, xl: design.theme.space * 4, "2xl": design.theme.space * 6,
      },
      fontSize: Object.fromEntries(IOS_TYPE_SCALE.map((s) => [s.key, s.size])),
      shadow: { sm: "0 1px 3px rgba(0,0,0,.12)", md: "0 8px 24px rgba(0,0,0,.16)", lg: "0 16px 44px rgba(0,0,0,.22)" },
    },
    frames: [{ id: "f-main", name: design.name, x: 0, y: 0, width: design.frame.w, height: design.frame.h, background: "bg" }],
    rootIds: { "f-main": "f-main-root" },
    nodes,
  }, null, 2);
}
