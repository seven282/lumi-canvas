// UI design mode UI: live frame preview on the canvas card + a
// Figma-style editor dialog (component library / layer tree /
// inspector / theme tokens / AI generate-revise-critique / export).
import {
useCallback,
useEffect,
useRef,
useState,
type CSSProperties,
type PointerEvent as ReactPointerEvent,
} from "react";
import {
ArrowDown,
ArrowUp,
Bell,
Calendar,
Check,
ChevronDown,
CirclePlay,
Copy,
Download,
Eye,
EyeOff,
Folder,
Grid2x2,
Heart,
Home,
Inbox,
LayoutDashboard,
Lock,
LockOpen,
Activity,
ChevronLeft,
ChevronRight,
Clock,
MessageSquare,
Moon,
Plus,
Search,
Settings,
Shield,
Sparkles,
Star,
Trash2,
TrendingUp,
User,
Wand2,
X,
Zap,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../../server/src/actions";
import { api } from "../../api";
import { Chip, ChipRow, Spinner } from "../ui";
import { activeVariantKey, applyVariantToSameType, breakpointOverflow, designAtBreakpoint, UI_BREAKPOINTS, variantsForType } from "../../lib/ui-variants";
import {
addStateVariants,
applyFindingFix,
critiqueDesign,
defaultDesign,
designSummary,
FRAME_PRESETS,
insertComponent,
IOS_TYPE_SCALE,
makeElement,
parseDesign,
resolveColor,
serializeDesign,
THEME_PRESETS,
UI_ELEMENT_STATES,
UI_STATE_LABELS,
toSkillDesignJson,
uiContrast,
UI_COMPONENTS,
UI_ELEMENT_TYPES,
type UiDesign,
type UiElement,
type UiElementType,
type UiFinding,
} from "../../lib/ui-design";
import { exportHtml, exportReact, exportTokens } from "../../lib/ui-design-export";

const FIELDS = actionFields<typeof Actions>();

const ICONS: Record<string, typeof Star> = {
  search: Search, bell: Bell, user: User, settings: Settings, home: Home,
  plus: Plus, check: Check, star: Star, heart: Heart, chart: TrendingUp,
  calendar: Calendar, folder: Folder, message: MessageSquare, shield: Shield,
  zap: Zap, grid: Grid2x2, inbox: Inbox, layout: LayoutDashboard,
  moon: Moon, activity: Activity, clock: Clock, chevron: ChevronRight,
};

export function UiElementView(props: { design: UiDesign; element: UiElement }) {
  const { design, element: e } = props;
  const t = design.theme;
  const radius = e.radius >= 0 ? e.radius : t.radius;
  const style: CSSProperties = {
    position: "absolute",
    left: e.x, top: e.y, width: e.w, height: e.h,
    opacity: e.state === "disabled" ? Math.min(e.opacity, 0.4) : e.opacity,
    filter: e.state === "disabled" ? "grayscale(0.6)" : e.state === "pressed" ? "brightness(0.88)" : undefined,
    transform: e.state === "pressed" ? "scale(0.98)" : undefined,
    fontSize: e.fontSize,
    fontWeight: e.weight,
    color: resolveColor(t, e.color, e.type === "button" || e.type === "badge" ? "onPrimary" : "text"),
    // A chart's fill is its series colour, not a container
    // background — painting the box hides the bars in a solid block.
    background: e.fill && e.type !== "chart" ? resolveColor(t, e.fill, "surface") : undefined,
    borderRadius: radius,
    border: ["input", "select", "card", "table"].includes(e.type) ? `1px solid ${t.border}` : undefined,
    boxSizing: "border-box",
    overflow: "hidden",
    whiteSpace: "pre-wrap",
    lineHeight: e.fontSize >= 28 ? 1.2 : 1.35,
    fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    letterSpacing: e.fontSize >= 28 ? "-0.02em" : undefined,
    textAlign: e.align,
    pointerEvents: "none",
  };
  if (e.type === "button" || e.type === "badge" || e.type === "avatar") {
    style.display = "flex"; style.alignItems = "center"; style.justifyContent = "center"; style.textAlign = "center";
  }
  if (e.type === "card") style.padding = 18;
  if (e.type === "input" || e.type === "select") {
    style.padding = "0 14px"; style.display = "flex"; style.alignItems = "center";
  }
  let inner: React.ReactNode = e.text;
  if (e.type === "tabs") {
    inner = (
      <div style={{ display: "flex", gap: 20, height: "100%", alignItems: "center", overflow: "hidden" }}>
        {e.items.map((s, i) => (
          <span key={i} style={{ fontWeight: i === 0 ? 700 : 400, color: i === 0 ? t.primary : t.muted, whiteSpace: "nowrap" }}>{s}</span>
        ))}
      </div>
    );
  } else if (e.type === "table") {
    inner = (
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        <thead><tr>{e.items.map((s, i) => <th key={i} style={{ textAlign: "left", padding: "10px 12px", color: t.muted, fontWeight: 600 }}>{s}</th>)}</tr></thead>
        <tbody>{e.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} style={{ padding: "10px 12px", borderTop: `1px solid ${t.border}` }}>{c}</td>)}</tr>)}</tbody>
      </table>
    );
  } else if (e.type === "chart") {
    const max = Math.max(...e.data, 1);
    const series = e.fill ? resolveColor(t, e.fill, "primary") : t.primary;
    if (e.chartKind === "donut") {
      const total = e.data.reduce((a, b) => a + b, 0) || 1;
      const pct = Math.round(((e.data[0] ?? 0) / total) * 100);
      inner = (
        <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: 120, height: 120, borderRadius: "50%", background: `conic-gradient(${series} ${pct}%, ${t.surface2} 0)`, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ width: 76, height: 76, borderRadius: "50%", background: t.surface, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700 }}>{pct}%</div>
          </div>
        </div>
      );
    } else if (e.chartKind === "line") {
      const pts = e.data.map((v, i) => `${(i / Math.max(1, e.data.length - 1)) * 100},${100 - (v / max) * 92}`).join(" ");
      inner = (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" style={{ width: "100%", height: "100%" }} aria-hidden="true">
          <polyline points={pts} fill="none" stroke={series} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        </svg>
      );
    } else {
      inner = (
        <div style={{ display: "flex", flexDirection: "column", height: "100%", padding: "8px 4px 0", boxSizing: "border-box" }}>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 10, flex: 1, borderBottom: `1px solid ${t.border}`, padding: "0 4px" }}>
            {e.data.map((v, i) => <div key={i} style={{ flex: 1, background: series, borderRadius: "4px 4px 0 0", height: `${Math.max(4, (v / max) * 96)}%`, opacity: i === e.data.length - 1 ? 1 : 0.55 }} />)}
          </div>
          {e.items.length > 0 && (
            <div style={{ display: "flex", gap: 10, padding: "6px 4px 2px" }}>
              {e.data.map((_, i) => (
                <span key={i} style={{ flex: 1, textAlign: "center", fontSize: 11, color: t.muted }}>{e.items[i] ?? ""}</span>
              ))}
            </div>
          )}
        </div>
      );
    }
  } else if (e.type === "toggle") {
    inner = (
      <div style={{ width: 51, height: 31, borderRadius: 999, background: e.checked ? t.success : t.surface2, position: "relative", flexShrink: 0 }}>
        <div style={{ position: "absolute", top: 2, [e.checked ? "right" : "left"]: 2, width: 27, height: 27, borderRadius: "50%", background: "#fff", boxShadow: "0 2px 6px rgba(0,0,0,.25)" } as CSSProperties} />
      </div>
    );
    style.display = "flex"; style.alignItems = "center";
  } else if (e.type === "checkbox") {
    inner = (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <span style={{ width: 22, height: 22, borderRadius: 6, border: `1px solid ${t.border}`, background: e.checked ? t.primary : "transparent", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 14, flexShrink: 0 }}>{e.checked ? "✓" : ""}</span>
        {e.text}
      </span>
    );
    style.display = "flex"; style.alignItems = "center";
  } else if (e.type === "image") {
    inner = <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", color: t.muted, fontSize: 14 }}>{e.text || "图片"}</div>;
  } else if (e.type === "lottie") {
    // Placeholder component: the real animation file ships with
    // the exported code; on the canvas it reads as a play slot.
    inner = (
      <div style={{ display: "flex", height: "100%", flexDirection: "column", gap: 6, alignItems: "center", justifyContent: "center", color: t.muted, fontSize: 13 }}>
        <CirclePlay size={Math.max(22, Math.min(e.w, e.h) * 0.28)} strokeWidth={1.6} color={t.primary} />
        <span>Lottie · {e.text || "animation.json"}</span>
      </div>
    );
  } else if (e.type === "icon") {
    const Icon = ICONS[e.icon] ?? Star;
    inner = (
      <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center" }}>
        <Icon size={Math.max(14, Math.min(e.w, e.h) * 0.62)} strokeWidth={1.9} />
      </div>
    );
  } else if (e.type === "select") {
    inner = (<><span style={{ flex: 1 }}>{e.text}</span><ChevronDown size={16} /></>);
  } else if (e.type === "divider") {
    inner = null;
  }
  return <div aria-hidden="true" style={style}>{inner}</div>;
}

/** Scaled live preview used on the canvas card itself. */
export function UiDesignPreview(props: { design: UiDesign; width: number; height: number }) {
  const { design } = props;
  const scale = Math.min(props.width / design.frame.w, props.height / design.frame.h);
  const w = design.frame.w * scale;
  const h = design.frame.h * scale;
  return (
    <div aria-hidden="true" className="relative h-full w-full overflow-hidden" style={{ background: "var(--surface-2)" }}>
      <div
        className="absolute overflow-hidden"
        style={{
          left: (props.width - w) / 2, top: (props.height - h) / 2,
          width: design.frame.w, height: design.frame.h,
          transform: `scale(${scale})`, transformOrigin: "0 0",
          background: design.theme.bg, color: design.theme.text,
        }}
      >
        {design.elements.filter((e) => !e.hidden).map((e) => (
          <UiElementView key={e.id} design={design} element={e} />
        ))}
      </div>
    </div>
  );
}

function downloadText(filename: string, text: string, mime = "text/plain") {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const ELEMENT_LABELS: Record<UiElementType, string> = {
  box: "容器", text: "文字", button: "按钮", input: "输入框", image: "图片",
  icon: "图标", divider: "分割线", badge: "徽章", avatar: "头像", toggle: "开关",
  checkbox: "复选框", select: "下拉框", tabs: "标签页", table: "表格", chart: "图表", card: "卡片",
  lottie: "Lottie 动画",
};
const TOKEN_LABELS: [keyof UiDesign["theme"], string][] = [
  ["primary", "主色"], ["onPrimary", "主色上文字"], ["bg", "背景"], ["surface", "表面"],
  ["surface2", "次表面"], ["text", "文字"], ["muted", "次要文字"], ["border", "描边"],
  ["success", "成功"], ["warning", "警告"], ["danger", "危险"],
];

export function UiDesignEditor(props: {
  nodeId: number;
  title: string;
  designJson: string;
  readOnly: boolean;
  /** Other UI boards on the canvas: prototype jump targets. */
  flowTargets?: { nodeId: number; title: string }[];
  onSave: (design: UiDesign) => Promise<void>;
  onClose: () => void;
  showNotice: (t: string) => void;
}) {
  const [design, setDesign] = useState<UiDesign>(() => parseDesign(props.designJson));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<"components" | "layers">("components");
  const [rightTab, setRightTab] = useState<"props" | "tokens" | "ai" | "export">("props");
  const [mobileView, setMobileView] = useState<"canvas" | "left" | "right">("canvas");
  const [scale, setScale] = useState(0.7);
  const [breakpointKey, setBreakpointKey] = useState("frame");
  const [saveState, setSaveState] = useState<"saved" | "pending" | "saving" | "error">("saved");
  const [aiText, setAiText] = useState("");
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiFindings, setAiFindings] = useState<{ severity: string; title: string; detail: string }[]>([]);
  const [aiSummary, setAiSummary] = useState("");
  const [findings, setFindings] = useState<UiFinding[]>([]);
  const pastRef = useRef<UiDesign[]>([]);
  const futureRef = useRef<UiDesign[]>([]);
  const designRef = useRef(design);
  designRef.current = design;
  const savedRef = useRef(serializeDesign(design));
  const stageRef = useRef<HTMLDivElement>(null);

  const selected = design.elements.find((e) => e.id === selectedId) ?? null;

  const commit = useCallback((next: UiDesign) => {
    pastRef.current = [...pastRef.current.slice(-49), designRef.current];
    futureRef.current = [];
    setDesign(next);
  }, []);
  const patchElement = useCallback((id: string, patch: Partial<UiElement>, record = true) => {
    const next = {
      ...designRef.current,
      elements: designRef.current.elements.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    };
    if (record) commit(next); else setDesign(next);
  }, [commit]);

  // Autosave (debounced) back to the card.
  useEffect(() => {
    const json = serializeDesign(design);
    if (json === savedRef.current) return;
    setSaveState("pending");
    const t = window.setTimeout(() => {
      setSaveState("saving");
      void props.onSave(designRef.current)
        .then(() => { savedRef.current = serializeDesign(designRef.current); setSaveState("saved"); })
        .catch(() => setSaveState("error"));
    }, 800);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design]);

  const breakpoint = UI_BREAKPOINTS.find((b) => b.key === breakpointKey) ?? UI_BREAKPOINTS[0];
  const previewW = breakpoint?.width ?? design.frame.w;
  const overflowCount = breakpoint?.width != null
    ? breakpointOverflow(design.elements, breakpoint.width)
    : 0;
  const fit = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const d = designRef.current;
    const bp = UI_BREAKPOINTS.find((b) => b.key === breakpointKey);
    const w = bp?.width ?? d.frame.w;
    setScale(Math.max(0.08, Math.min((r.width - 48) / w, (r.height - 48) / d.frame.h, 1.6)));
  }, [breakpointKey]);
  useEffect(() => { fit(); }, [fit, design.frame.w, design.frame.h]);

  const undo = useCallback(() => {
    const prev = pastRef.current.pop();
    if (!prev) return;
    futureRef.current.push(designRef.current);
    setDesign(prev);
  }, []);
  const redo = useCallback(() => {
    const next = futureRef.current.pop();
    if (!next) return;
    pastRef.current.push(designRef.current);
    setDesign(next);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault(); if (e.shiftKey) redo(); else undo(); return;
      }
      if (!selectedId || props.readOnly) return;
      const el = designRef.current.elements.find((x) => x.id === selectedId);
      if (!el || el.locked) return;
      const step = e.shiftKey ? 10 : 1;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        commit({ ...designRef.current, elements: designRef.current.elements.filter((x) => x.id !== selectedId) });
        setSelectedId(null);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        const copy = makeElement({ ...el, id: undefined, x: el.x + 16, y: el.y + 16, name: `${el.name} 副本` });
        commit({ ...designRef.current, elements: [...designRef.current.elements, copy] });
        setSelectedId(copy.id);
      } else if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        patchElement(selectedId, { x: el.x + dx, y: el.y + dy }, false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, undo, redo, commit, patchElement, props.readOnly]);

  const dragRef = useRef<{ id: string; mode: "move" | "resize"; startX: number; startY: number; orig: UiElement } | null>(null);
  const onElementPointerDown = (e: ReactPointerEvent<HTMLDivElement>, el: UiElement, mode: "move" | "resize") => {
    if (props.readOnly) return;
    e.stopPropagation();
    setSelectedId(el.id);
    if (el.locked) return;
    dragRef.current = { id: el.id, mode, startX: e.clientX, startY: e.clientY, orig: el };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onElementPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = (e.clientX - d.startX) / scale;
    const dy = (e.clientY - d.startY) / scale;
    if (d.mode === "move") {
      patchElement(d.id, { x: Math.round(d.orig.x + dx), y: Math.round(d.orig.y + dy) }, false);
    } else {
      patchElement(d.id, {
        w: Math.max(8, Math.round(d.orig.w + dx)),
        h: Math.max(4, Math.round(d.orig.h + dy)),
      }, false);
    }
  };
  const onElementPointerUp = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    pastRef.current = [...pastRef.current.slice(-49), designRef.current];
  };

  const runCritique = () => {
    const list = critiqueDesign(designRef.current);
    setFindings(list);
    if (list.length === 0) {
      props.showNotice("检查通过：iOS 规范和去 AI 味都干净");
    } else {
      const hig = list.filter((f) => f.category === "hig").length;
      const slop = list.length - hig;
      props.showNotice(`检查发现 ${list.length} 条（HIG ${hig} · AI 味 ${slop}），逐条可一键修复`);
    }
  };
  const applyFix = (f: UiFinding) => {
    const fixed = applyFindingFix(designRef.current, f);
    commit(fixed);
    const rest = critiqueDesign(fixed);
    setFindings(rest);
    if (rest.length === 0) props.showNotice("全部修完：iOS 规范和去 AI 味都干净");
  };
  const runAiRevise = async () => {
    if (!aiText.trim() || aiBusy) return;
    setAiBusy("revise");
    try {
      // Flush pending edits first so AI revises the latest draft.
      await props.onSave(designRef.current);
      savedRef.current = serializeDesign(designRef.current);
      const res = await api.reviseUiDesign({ nodeId: props.nodeId, instruction: aiText.trim() });
      commit(parseDesign(res.designJson));
      setAiText("");
      props.showNotice(`AI 已改稿：${res.elementCount} 个元素，Ctrl+Z 可撤销`);
    } catch (err) {
      props.showNotice(err instanceof Error ? err.message : "AI 改稿失败，请再试一次");
    } finally { setAiBusy(null); }
  };
  const runAiCritique = async () => {
    if (aiBusy) return;
    setAiBusy("critique");
    try {
      await props.onSave(designRef.current);
      savedRef.current = serializeDesign(designRef.current);
      const res = await api.critiqueUiDesign({ nodeId: props.nodeId });
      setAiSummary(res.summary);
      setAiFindings(res.findings);
    } catch (err) {
      props.showNotice(err instanceof Error ? err.message : "AI 品评失败，请再试一次");
    } finally { setAiBusy(null); }
  };

  const inputCls = "w-full rounded-[10px] border border-transparent bg-[var(--surface-2)] px-2.5 py-1.5 text-sm outline-none focus:border-[var(--accent)]";
  const numField = (label: string, value: number, onChange: (v: number) => void) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
      {label}
      <input aria-label={label} type="number" className={inputCls} value={Math.round(value)}
        onChange={(e) => onChange(Number(e.target.value) || 0)} />
    </label>
  );

  const leftPanel = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex gap-1 p-2" role="tablist" aria-label="左侧面板">
        {(["components", "layers"] as const).map((tab) => (
          <button key={tab} type="button" role="tab" aria-selected={leftTab === tab}
            className={`flex-1 rounded-full px-3 py-1.5 text-[13px] font-medium ${leftTab === tab ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
            onClick={() => setLeftTab(tab)}>
            {tab === "components" ? "组件库" : `图层 ${design.elements.length}`}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {leftTab === "components" ? (
          <>
            <p className="px-1 pb-1 pt-2 text-[11px] font-semibold text-[var(--dim)]">基础元素</p>
            <div className="flex flex-wrap gap-1.5">
              {UI_ELEMENT_TYPES.map((type) => (
                <button key={type} type="button" aria-label={`添加${ELEMENT_LABELS[type]}`}
                  className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] hover:bg-[var(--accent-soft)]"
                  onClick={() => {
                    const bottom = design.elements.reduce((m, e) => Math.max(m, e.y + e.h), 0);
                    const el = makeElement({ type, x: 16, y: Math.min(bottom + 16, Math.max(16, design.frame.h - 120)) });
                    commit({ ...design, elements: [...design.elements, el] });
                    setSelectedId(el.id);
                  }}>
                  {ELEMENT_LABELS[type]}
                </button>
              ))}
            </div>
            {[...new Set(UI_COMPONENTS.map((c) => c.group))].map((group) => (
              <div key={group}>
                <p className="px-1 pb-1 pt-3 text-[11px] font-semibold text-[var(--dim)]">{group}模块</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {UI_COMPONENTS.filter((c) => c.group === group).map((c) => (
                    <button key={c.key} type="button" aria-label={`插入组件：${c.label}`}
                      className="rounded-[12px] bg-[var(--surface-2)] px-2.5 py-2.5 text-left text-[13px] font-medium hover:bg-[var(--accent-soft)]"
                      onClick={() => { commit(insertComponent(design, c.key)); props.showNotice(`已插入「${c.label}」，拖动调整位置`); }}>
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </>
        ) : (
          <div className="flex flex-col gap-0.5 pt-1">
            {[...design.elements].reverse().map((el) => (
              <div key={el.id}
                className={`flex items-center gap-1 rounded-[10px] px-2 py-1.5 text-[13px] ${selectedId === el.id ? "bg-[var(--accent-soft)] font-semibold" : "hover:bg-[var(--surface-2)]"}`}>
                <button type="button" aria-label={`选中图层「${el.name}」`} className="min-w-0 flex-1 truncate text-left"
                  onClick={() => { setSelectedId(el.id); setMobileView("canvas"); }}>
                  {el.name}
                  <span className="ml-1.5 text-[11px] font-normal text-[var(--dim)]">{ELEMENT_LABELS[el.type]}</span>
                </button>
                <button type="button" aria-label={`${el.hidden ? "显示" : "隐藏"}图层「${el.name}」`} className="shrink-0 rounded-md p-1 text-[var(--dim)]"
                  onClick={() => patchElement(el.id, { hidden: !el.hidden })}>
                  {el.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
                <button type="button" aria-label={`${el.locked ? "解锁" : "锁定"}图层「${el.name}」`} className="shrink-0 rounded-md p-1 text-[var(--dim)]"
                  onClick={() => patchElement(el.id, { locked: !el.locked })}>
                  {el.locked ? <Lock size={14} /> : <LockOpen size={14} />}
                </button>
              </div>
            ))}
            {design.elements.length === 0 && <p className="px-2 py-4 text-sm text-[var(--dim)]">还没有元素，去组件库插入。</p>}
          </div>
        )}
      </div>
    </div>
  );

  const renderFindings = () => findings.map((f) => (
    <div key={f.id} className="rounded-[14px] bg-[var(--surface-2)] p-3">
      <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
        <span className={f.severity === "high" ? "text-[var(--danger)]" : f.severity === "medium" ? "text-[var(--warning)]" : "text-[var(--dim)]"}>
          {f.severity === "high" ? "重要" : f.severity === "medium" ? "建议" : "打磨"}
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${f.category === "slop" ? "bg-[var(--warning-soft)] text-[var(--warning)]" : "bg-[var(--info-soft)] text-[var(--info)]"}`}>
          {f.category === "slop" ? "AI 味" : "HIG"}
        </span>
        <span>{f.title}</span>
      </p>
      <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">{f.detail}</p>
      {f.fix && (
        <button type="button" aria-label={`应用修复：${f.title}`}
          className="mt-2 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-[13px] font-medium text-[var(--on-accent)]"
          onClick={() => applyFix(f)}>
          应用修复
        </button>
      )}
    </div>
  ));

  const rightPanel = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex gap-1 p-2" role="tablist" aria-label="右侧面板">
        {([["props", "属性"], ["tokens", "令牌"], ["ai", "AI"], ["export", "导出"]] as const).map(([tab, label]) => (
          <button key={tab} type="button" role="tab" aria-selected={rightTab === tab}
            className={`flex-1 rounded-full px-2 py-1.5 text-[13px] font-medium ${rightTab === tab ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
            onClick={() => setRightTab(tab)}>
            {label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {rightTab === "props" && (
          selected ? (
            <div className="flex flex-col gap-3 pt-1">
              <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
                图层名
                <input aria-label="图层名" className={inputCls} value={selected.name}
                  onChange={(e) => patchElement(selected.id, { name: e.target.value }, false)} />
              </label>
              <div className="flex gap-2">
                {numField("X", selected.x, (v) => patchElement(selected.id, { x: v }, false))}
                {numField("Y", selected.y, (v) => patchElement(selected.id, { y: v }, false))}
                {numField("宽", selected.w, (v) => patchElement(selected.id, { w: Math.max(4, v) }, false))}
                {numField("高", selected.h, (v) => patchElement(selected.id, { h: Math.max(2, v) }, false))}
              </div>
              <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
                {selected.type === "lottie" ? "动画文件名（导出时同目录的 Lottie JSON）" : "文字内容"}
                <textarea aria-label={selected.type === "lottie" ? "Lottie 动画文件名" : "文字内容"} rows={selected.type === "lottie" ? 1 : 3} className={inputCls} value={selected.text}
                  onChange={(e) => patchElement(selected.id, { text: e.target.value }, false)} />
              </label>
              {(selected.type === "tabs" || selected.type === "table") && (
                <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
                  {selected.type === "tabs" ? "标签（逗号分隔）" : "列名（逗号分隔）"}
                  <input aria-label="标签项" className={inputCls} value={selected.items.join("，")}
                    onChange={(e) => patchElement(selected.id, { items: e.target.value.split(/[，,]/).map((s) => s.trim()).filter(Boolean) }, false)} />
                </label>
              )}
              {selected.type === "chart" && (
                <>
                  <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
                    图表类型
                    <select aria-label="图表类型" className={inputCls} value={selected.chartKind}
                      onChange={(e) => patchElement(selected.id, { chartKind: e.target.value as UiElement["chartKind"] })}>
                      <option value="bar">柱状</option><option value="line">折线</option><option value="donut">环形</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
                    数据（逗号分隔）
                    <input aria-label="图表数据" className={inputCls} value={selected.data.join(",")}
                      onChange={(e) => patchElement(selected.id, { data: e.target.value.split(/[，,]/).map((s) => Number(s) || 0) }, false)} />
                  </label>
                </>
              )}
              {(selected.type === "toggle" || selected.type === "checkbox") && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" aria-label="选中状态" checked={selected.checked}
                    onChange={(e) => patchElement(selected.id, { checked: e.target.checked })} />
                  已选中
                </label>
              )}
              <div className="flex gap-2">
                {numField("字号", selected.fontSize, (v) => patchElement(selected.id, { fontSize: Math.min(96, Math.max(8, v)) }, false))}
                <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
                  字重
                  <select aria-label="字重" className={inputCls} value={selected.weight}
                    onChange={(e) => patchElement(selected.id, { weight: Number(e.target.value) })}>
                    {[400, 500, 600, 700, 800].map((w) => <option key={w} value={w}>{w}</option>)}
                  </select>
                </label>
                {numField("圆角（-1 跟随）", selected.radius, (v) => patchElement(selected.id, { radius: Math.min(999, Math.max(-1, v)) }, false))}
              </div>
              <div>
                <p className="pb-1.5 text-[11px] font-medium text-[var(--dim)]">iOS 字阶</p>
                <div className="flex flex-wrap gap-1.5">
                  {IOS_TYPE_SCALE.map((scale) => (
                    <button key={scale.key} type="button"
                      aria-label={`应用字阶：${scale.label} ${scale.size}pt`}
                      aria-pressed={Math.round(selected.fontSize) === scale.size && selected.weight === scale.weight}
                      className={`rounded-full px-2.5 py-1 text-xs ${Math.round(selected.fontSize) === scale.size && selected.weight === scale.weight ? "bg-[var(--accent)] font-semibold text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                      onClick={() => patchElement(selected.id, { fontSize: scale.size, weight: scale.weight })}>
                      {scale.label} {scale.size}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2">
                <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
                  填充
                  <select aria-label="填充颜色" className={inputCls} value={selected.fill}
                    onChange={(e) => patchElement(selected.id, { fill: e.target.value })}>
                    <option value="">无</option>
                    {TOKEN_LABELS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </label>
                <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
                  文字色
                  <select aria-label="文字颜色" className={inputCls} value={selected.color}
                    onChange={(e) => patchElement(selected.id, { color: e.target.value })}>
                    <option value="">默认</option>
                    {TOKEN_LABELS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                  </select>
                </label>
                <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
                  对齐
                  <select aria-label="文字对齐" className={inputCls} value={selected.align}
                    onChange={(e) => patchElement(selected.id, { align: e.target.value as UiElement["align"] })}>
                    <option value="left">左</option><option value="center">中</option><option value="right">右</option>
                  </select>
                </label>
              </div>
              {variantsForType(selected.type).length > 0 && (
                <>
                  <ChipRow label="组件变体库">
                    {variantsForType(selected.type).map((variant) => (
                      <Chip
                        key={variant.key}
                        label={variant.label}
                        ariaLabel={`应用变体：${variant.label}`}
                        pressed={activeVariantKey(selected) === variant.key}
                        onClick={() => patchElement(selected.id, variant.patch)}
                      />
                    ))}
                  </ChipRow>
                  {(() => {
                    const active = variantsForType(selected.type).find(
                      (v) => v.key === activeVariantKey(selected),
                    );
                    if (!active) return null;
                    const sameType = design.elements.filter(
                      (e) => !e.locked && active.types.includes(e.type),
                    ).length;
                    if (sameType < 2) return null;
                    return (
                      <button type="button"
                        aria-label={`把变体「${active.label}」套用到全部 ${sameType} 个同类元素`}
                        className="w-full rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] font-medium"
                        onClick={() => {
                          const result = applyVariantToSameType(
                            designRef.current.elements,
                            active,
                          );
                          if (result.changed === 0) {
                            props.showNotice("同类元素已经都是这个变体了");
                            return;
                          }
                          commit({ ...designRef.current, elements: result.elements });
                          props.showNotice(
                            `已把「${active.label}」套用到 ${result.changed} 个同类元素`,
                          );
                        }}>
                        套用到全部同类（{sameType} 个）
                      </button>
                    );
                  })()}
                </>
              )}
              <div>
                <p className="pb-1.5 text-[11px] font-medium text-[var(--dim)]">组件状态（变体）</p>
                <div className="flex gap-1.5" role="group" aria-label="组件状态">
                  {UI_ELEMENT_STATES.map((state) => (
                    <button key={state} type="button"
                      aria-label={`设为${UI_STATE_LABELS[state]}状态`}
                      aria-pressed={selected.state === state}
                      className={`flex-1 rounded-full px-2.5 py-1.5 text-[13px] font-medium ${selected.state === state ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                      onClick={() => patchElement(selected.id, { state })}>
                      {UI_STATE_LABELS[state]}
                    </button>
                  ))}
                </div>
                <button type="button" aria-label="生成默认按下禁用三状态变体行"
                  className="mt-1.5 w-full rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] font-medium"
                  onClick={() => { commit(addStateVariants(designRef.current, selected.id)); props.showNotice("已生成默认 / 按下 / 禁用三状态变体行"); }}>
                  一键生成三状态变体行
                </button>
              </div>
              <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
                点击跳转（原型流程）
                <select aria-label="点击跳转目标画板" className={inputCls} value={selected.linkNodeId}
                  onChange={(e) => patchElement(selected.id, { linkNodeId: Number(e.target.value) || 0 })}>
                  <option value={0}>不跳转</option>
                  {(props.flowTargets ?? []).map((t) => (
                    <option key={t.nodeId} value={t.nodeId}>{t.title || "UI 画板"}</option>
                  ))}
                  {selected.linkNodeId > 0 && !(props.flowTargets ?? []).some((t) => t.nodeId === selected.linkNodeId) && (
                    <option value={selected.linkNodeId}>已删除的画板（{selected.linkNodeId}）</option>
                  )}
                </select>
                <span className="text-[11px] font-normal leading-relaxed">
                  {(props.flowTargets ?? []).length === 0
                    ? "画布上还没有别的 UI 画板；再建一张并用连线连起来，这里就能选跳转目标。"
                    : "选中卡点顶栏「原型」预览，点这个元素就跳到目标画板；画板间的连线也会出现在流程条里。"}
                </span>
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
                不透明度 {Math.round(selected.opacity * 100)}%
                <input aria-label="不透明度" type="range" min={5} max={100} value={Math.round(selected.opacity * 100)}
                  onChange={(e) => patchElement(selected.id, { opacity: Number(e.target.value) / 100 }, false)} />
              </label>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button type="button" aria-label="上移一层" className="flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px]"
                  onClick={() => {
                    const idx = design.elements.findIndex((e) => e.id === selected.id);
                    if (idx < 0 || idx >= design.elements.length - 1) return;
                    const els = [...design.elements];
                    const [moved] = els.splice(idx, 1);
                    if (moved) els.splice(idx + 1, 0, moved);
                    commit({ ...design, elements: els });
                  }}><ArrowUp size={14} /> 上移</button>
                <button type="button" aria-label="下移一层" className="flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px]"
                  onClick={() => {
                    const idx = design.elements.findIndex((e) => e.id === selected.id);
                    if (idx <= 0) return;
                    const els = [...design.elements];
                    const [moved] = els.splice(idx, 1);
                    if (moved) els.splice(idx - 1, 0, moved);
                    commit({ ...design, elements: els });
                  }}><ArrowDown size={14} /> 下移</button>
                <button type="button" aria-label="复制元素" className="flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px]"
                  onClick={() => {
                    const copy = makeElement({ ...selected, id: undefined, x: selected.x + 16, y: selected.y + 16, name: `${selected.name} 副本` });
                    commit({ ...design, elements: [...design.elements, copy] });
                    setSelectedId(copy.id);
                  }}><Copy size={14} /> 复制</button>
                <button type="button" aria-label="删除元素" className="flex items-center gap-1 rounded-full bg-[var(--danger-soft)] px-3 py-1.5 text-[13px] text-[var(--danger)]"
                  onClick={() => {
                    commit({ ...design, elements: design.elements.filter((e) => e.id !== selected.id) });
                    setSelectedId(null);
                  }}><Trash2 size={14} /> 删除</button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 pt-1">
              <p className="text-sm text-[var(--dim)]">点画板上的元素编辑属性；没选中时这里是画板设置。</p>
              <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
                画板尺寸
                <select aria-label="画板尺寸" className={inputCls} value={design.frame.preset}
                  onChange={(e) => {
                    const preset = FRAME_PRESETS.find((p) => p.key === e.target.value);
                    if (preset) commit({ ...design, frame: { preset: preset.key, w: preset.w, h: preset.h } });
                  }}>
                  {FRAME_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                  {design.frame.preset === "custom" && <option value="custom">自定义 {design.frame.w}×{design.frame.h}</option>}
                </select>
              </label>
              <p className="text-[13px] text-[var(--dim)]">{designSummary(design)}</p>
              <button type="button" aria-label="一键品评检查" className="rounded-full bg-[var(--surface-2)] px-4 py-2 text-sm font-medium" onClick={runCritique}>
                规范检查（iOS HIG + 去 AI 味）
              </button>
              {renderFindings()}
            </div>
          )
        )}
        {rightTab === "tokens" && (
          <div className="flex flex-col gap-4 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {THEME_PRESETS.map((preset) => {
                const active = design.theme.primary === preset.theme.primary
                  && design.theme.bg === preset.theme.bg
                  && design.theme.radius === preset.theme.radius;
                return (
                  <button key={preset.key} type="button" aria-label={`应用主题：${preset.label}`}
                    aria-pressed={active}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                    onClick={() => commit({ ...design, theme: { ...preset.theme } })}>
                    <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full border border-[var(--border)]" style={{ background: preset.theme.primary }} />
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Live preview: every token edit shows here (and on the
                frame) immediately, no apply step. */}
            <div aria-label="令牌实时预览" className="overflow-hidden border border-[var(--border)]"
              style={{ background: design.theme.bg, borderRadius: design.theme.radius + 6, padding: design.theme.space * 2 }}>
              <div style={{ background: design.theme.surface, borderRadius: design.theme.radius, padding: design.theme.space * 2 }}>
                <p style={{ color: design.theme.text, fontSize: 20, fontWeight: 700, lineHeight: 1.25 }}>今日步数</p>
                <p style={{ color: design.theme.muted, fontSize: 13, marginTop: design.theme.space / 2 }}>目标 10,000 步 · 已完成 84%</p>
                <p style={{ color: design.theme.text, fontSize: design.theme.fontSize, marginTop: design.theme.space }}>
                  正文 {Math.round(design.theme.fontSize)}pt，间距基准 {Math.round(design.theme.space)}pt，圆角 {Math.round(design.theme.radius)}pt。
                </p>
                <div className="flex items-center" style={{ gap: design.theme.space, marginTop: design.theme.space * 2 }}>
                  <span style={{
                    background: design.theme.primary, color: design.theme.onPrimary,
                    borderRadius: Math.min(999, design.theme.radius + 2),
                    padding: `${design.theme.space}px ${design.theme.space * 2.5}px`,
                    fontSize: 15, fontWeight: 600,
                  }}>主按钮</span>
                  <span style={{
                    background: design.theme.surface2, color: design.theme.text,
                    borderRadius: 999, padding: "4px 10px", fontSize: 12, fontWeight: 600,
                  }}>徽章</span>
                  <span style={{ color: design.theme.success, fontSize: 13, fontWeight: 600 }}>正常</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <p className="text-[11px] font-semibold text-[var(--dim)]">颜色（点色块选，或直接改色值）</p>
              {TOKEN_LABELS.map(([key, label]) => (
                <div key={key} className="flex items-center gap-2.5 text-sm">
                  <input aria-label={`${label}颜色`} type="color" className="h-9 w-12 shrink-0 cursor-pointer rounded-[10px] border border-[var(--border)] bg-transparent p-0.5"
                    value={design.theme[key] as string}
                    onChange={(e) => setDesign({ ...design, theme: { ...design.theme, [key]: e.target.value } })} />
                  <span className="flex-1">{label}</span>
                  <input key={design.theme[key] as string} aria-label={`${label}色值`}
                    className="w-[92px] rounded-[10px] border border-transparent bg-[var(--surface-2)] px-2 py-1.5 text-xs tabular-nums outline-none focus:border-[var(--accent)]"
                    defaultValue={design.theme[key] as string}
                    onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                    onBlur={(e) => {
                      const raw = e.target.value.trim().replace(/^#?/, "#");
                      if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
                        setDesign({ ...design, theme: { ...design.theme, [key]: raw.toLowerCase() } });
                      } else {
                        e.target.value = design.theme[key] as string;
                        props.showNotice("色值要写成 #rrggbb，如 #007aff");
                      }
                    }} />
                </div>
              ))}
              <div className="flex flex-col gap-1 pt-1">
                {([
                  ["正文 / 背景", design.theme.text, design.theme.bg, 4.5],
                  ["次要文字 / 背景", design.theme.muted, design.theme.bg, 4.5],
                  ["主按钮字 / 主色", design.theme.onPrimary, design.theme.primary, 3],
                ] as const).map(([label, fg, bg, need]) => {
                  const ratio = uiContrast(fg, bg);
                  const pass = ratio >= need;
                  return (
                    <p key={label} className="flex items-center gap-2 text-[13px]">
                      <span className="flex-1 text-[var(--dim)]">{label}对比度</span>
                      <span className="tabular-nums font-medium">{ratio.toFixed(1)}:1</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${pass ? "bg-[var(--success-soft)] text-[var(--success)]" : "bg-[var(--danger-soft)] text-[var(--danger)]"}`}>
                        {pass ? "达标" : `低于 ${need}:1`}
                      </span>
                    </p>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-[11px] font-semibold text-[var(--dim)]">圆角 / 字号 / 间距（拖动实时预览）</p>
              {([
                ["圆角", design.theme.radius, 0, 32, (v: number) => ({ radius: v })],
                ["基础字号", design.theme.fontSize, 11, 22, (v: number) => ({ fontSize: v })],
                ["间距基准", design.theme.space, 2, 16, (v: number) => ({ space: v })],
              ] as const).map(([label, value, min, max, patch]) => (
                <label key={label} className="flex items-center gap-2.5 text-sm">
                  <span className="w-[72px] shrink-0">{label}</span>
                  <input aria-label={label} type="range" min={min} max={max} step={1}
                    className="min-w-0 flex-1" value={Math.round(value)}
                    onChange={(e) => setDesign({ ...design, theme: { ...design.theme, ...patch(Number(e.target.value)) } })} />
                  <span className="w-[52px] shrink-0 text-right text-xs tabular-nums text-[var(--dim)]">{Math.round(value)}pt</span>
                </label>
              ))}
              <div aria-label="间距阶梯" className="flex items-end gap-2 pt-1">
                {([["xs", 0.5], ["sm", 1], ["md", 2], ["lg", 3], ["xl", 4], ["2xl", 6]] as const).map(([label, mult]) => (
                  <div key={label} className="flex flex-col items-center gap-1">
                    <span aria-hidden="true" className="block rounded-[4px] bg-[var(--accent-soft)]"
                      style={{ width: Math.max(4, design.theme.space * mult), height: Math.max(4, design.theme.space * mult) }} />
                    <span className="text-[10px] tabular-nums text-[var(--dim)]">{label} {Math.round(design.theme.space * mult)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <p className="text-[11px] font-semibold text-[var(--dim)]">iOS 字阶（导出令牌同名）</p>
              {IOS_TYPE_SCALE.map((scale) => (
                <p key={scale.key} className="flex items-baseline gap-2">
                  <span className="w-[76px] shrink-0 text-[11px] tabular-nums text-[var(--dim)]">{scale.label} {scale.size}</span>
                  <span style={{ fontSize: Math.min(scale.size, 28), fontWeight: scale.weight, lineHeight: 1.3 }}>健康 Health</span>
                </p>
              ))}
            </div>

            <button type="button" aria-label="复制设计令牌 CSS"
              className="rounded-full bg-[var(--surface-2)] px-4 py-2.5 text-sm font-medium"
              onClick={() => {
                const css = exportTokens(design);
                if (navigator.clipboard?.writeText) {
                  void navigator.clipboard.writeText(css)
                    .then(() => props.showNotice("令牌 CSS 已复制，粘到项目全局样式即可"))
                    .catch(() => downloadText("tokens.css", css, "text/css"));
                } else {
                  downloadText("tokens.css", css, "text/css");
                }
              }}>
              复制令牌 CSS
            </button>
            <p className="text-[13px] leading-relaxed text-[var(--dim)]">改令牌全局生效：引用主色/表面/文字的元素一起变，导出的 HTML/React 用同一套变量，改一处全屏换主题。</p>
          </div>
        )}
        {rightTab === "ai" && (
          <div className="flex flex-col gap-3 pt-1">
            <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
              一句话改稿
              <textarea {...FIELDS.reviseUiDesign.instruction} aria-label="AI 改稿要求" rows={3} className={inputCls} value={aiText}
                placeholder="如：改成记账 App 首页，主色换绿色，加本月支出图表和底部标签栏"
                onChange={(e) => setAiText(e.target.value)} />
            </label>
            <button type="button" aria-label="AI 改稿" disabled={!aiText.trim() || aiBusy != null}
              className="flex items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
              onClick={() => void runAiRevise()}>
              {aiBusy === "revise" ? <Spinner size={15} /> : <Wand2 size={15} />}
              AI 改稿
            </button>
            <button type="button" aria-label="AI 品评" disabled={aiBusy != null}
              className="flex items-center justify-center gap-1.5 rounded-full bg-[var(--surface-2)] px-4 py-2.5 text-sm font-medium disabled:opacity-50"
              onClick={() => void runAiCritique()}>
              {aiBusy === "critique" ? <Spinner size={15} /> : <Sparkles size={15} />}
              AI 品评
            </button>
            <button type="button" aria-label="规则品评检查" className="rounded-full bg-[var(--surface-2)] px-4 py-2.5 text-sm font-medium" onClick={runCritique}>
              规则检查（iOS HIG + 去 AI 味）
            </button>
            {aiSummary && <p className="rounded-[14px] bg-[var(--accent-soft)] p-3 text-sm leading-relaxed">{aiSummary}</p>}
            {aiFindings.map((f, i) => (
              <div key={i} className="rounded-[14px] bg-[var(--surface-2)] p-3">
                <p className="text-sm font-semibold">
                  <span className={f.severity === "high" ? "text-[var(--danger)]" : f.severity === "medium" ? "text-[var(--warning)]" : "text-[var(--dim)]"}>
                    {f.severity === "high" ? "重要" : f.severity === "medium" ? "建议" : "打磨"}
                  </span>{" "}{f.title}
                </p>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--dim)]">{f.detail}</p>
              </div>
            ))}
            {renderFindings()}
          </div>
        )}
        {rightTab === "export" && (
          <div className="flex flex-col gap-2 pt-1">
            {([
              ["导出 HTML", "语义化标签 + CSS 变量，双击预览、可直接改", () => downloadText(`${design.name || "ui-design"}.html`, exportHtml(design), "text/html")],
              ["导出 React + Tailwind", "独立组件 + 变量令牌，接入项目继续开发", () => downloadText(`${design.name || "UiDesign"}.tsx`, exportReact(design))],
              ["导出设计令牌 CSS", ":root 变量，并入全局样式", () => downloadText("tokens.css", exportTokens(design), "text/css")],
              ["导出 design.json", "ui-designer 格式，可被 Agent 读写", () => downloadText("design.json", toSkillDesignJson(design), "application/json")],
            ] as const).map(([label, hint, run]) => (
              <button key={label} type="button" aria-label={label}
                className="flex items-center gap-2.5 rounded-[14px] bg-[var(--surface-2)] px-3.5 py-3 text-left hover:bg-[var(--accent-soft)]"
                onClick={run}>
                <Download size={17} className="shrink-0 text-[var(--accent)]" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="block text-xs text-[var(--dim)]">{hint}</span>
                </span>
              </button>
            ))}
            <p className="pt-1 text-[13px] leading-relaxed text-[var(--dim)]">{designSummary(design)}。交互状态（hover/加载/空态）建议多建几张画板分别表达。</p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div role="dialog" aria-modal="true" aria-label={`UI 设计编辑器：${props.title}`}
      className="fixed inset-0 z-[70] flex flex-col bg-[var(--bg)]">
      <header className="flex shrink-0 items-center gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-3 py-2">
        <LayoutDashboard size={18} className="shrink-0 text-[var(--accent)]" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{props.title || design.name}</p>
          <p className="truncate text-xs text-[var(--dim)]">
            {designSummary(design)} · {saveState === "saved" ? "已保存" : saveState === "error" ? "保存失败" : "保存中…"}
          </p>
        </div>
        <div className="hidden items-center gap-1 sm:flex">
          <button type="button" aria-label="撤销" className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px]" onClick={undo}>撤销</button>
          <button type="button" aria-label="重做" className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px]" onClick={redo}>重做</button>
          <button type="button" aria-label="缩小画板" className="rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-[13px]" onClick={() => setScale((s) => Math.max(0.08, s / 1.25))}>−</button>
          <span className="min-w-[44px] text-center text-xs tabular-nums text-[var(--dim)]">{Math.round(scale * 100)}%</span>
          <button type="button" aria-label="放大画板" className="rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-[13px]" onClick={() => setScale((s) => Math.min(3, s * 1.25))}>+</button>
          <button type="button" aria-label="适应画板" className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px]" onClick={fit}>适应</button>
        </div>
        <button type="button" aria-label="关闭 UI 设计编辑器"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)]"
          onClick={props.onClose}>
          <X size={17} />
        </button>
      </header>
      <div className="flex shrink-0 gap-1 border-b border-[var(--border)] bg-[var(--surface)] p-1.5 sm:hidden" role="tablist" aria-label="编辑器视图">
        {([["left", "组件/图层"], ["canvas", "画板"], ["right", "属性/AI"]] as const).map(([view, label]) => (
          <button key={view} type="button" role="tab" aria-selected={mobileView === view}
            className={`flex-1 rounded-full px-2 py-1.5 text-[13px] font-medium ${mobileView === view ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
            onClick={() => setMobileView(view)}>
            {label}
          </button>
        ))}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[var(--border)] bg-[var(--surface)] px-3 py-1.5" role="group" aria-label="响应式断点预览">
        <span className="text-[11px] font-medium text-[var(--dim)]">断点预览</span>
        {UI_BREAKPOINTS.map((bp) => (
          <Chip
            key={bp.key}
            label={bp.label}
            ariaLabel={`断点预览：${bp.label}`}
            pressed={breakpointKey === bp.key}
            onClick={() => setBreakpointKey(bp.key)}
          />
        ))}
        {breakpoint?.width != null && (
          <>
            <span role="status" className={`text-xs ${overflowCount > 0 ? "font-medium text-[var(--danger)]" : "text-[var(--dim)]"}`}>
              {overflowCount > 0 ? `${overflowCount} 个元素超出 ${breakpoint.width} 宽` : `全部元素在 ${breakpoint.width} 宽内`}
            </span>
            <button type="button"
              aria-label={`导出 ${breakpoint.label} 断点 HTML（按 ${breakpoint.width} 宽缩放适配）`}
              className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium"
              onClick={() => {
                const width = breakpoint.width;
                if (width == null) return;
                downloadText(
                  `${design.name || "ui-design"}-${width}.html`,
                  exportHtml(designAtBreakpoint(design, width)),
                  "text/html",
                );
                props.showNotice(`已导出 ${breakpoint.label} 断点 HTML`);
              }}>
              导出此断点
            </button>
          </>
        )}
      </div>
      <div className="flex min-h-0 flex-1">
        <aside aria-label="组件与图层"
          className={`${mobileView === "left" ? "flex" : "hidden"} w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] sm:flex sm:w-[240px]`}>
          {leftPanel}
        </aside>
        <div ref={stageRef}
          className={`${mobileView === "canvas" ? "flex" : "hidden"} canvas-dots relative min-w-0 flex-1 items-start justify-center overflow-auto p-6 sm:flex`}
          style={{ backgroundSize: "22px 22px" }}
          onPointerDown={() => setSelectedId(null)}>
          <div className="relative shrink-0 shadow-[var(--shadow-panel)]"
            style={{
              width: previewW * scale, height: design.frame.h * scale,
            }}>
            <div className="absolute left-0 top-0 overflow-hidden"
              style={{
                width: previewW, height: design.frame.h,
                transform: `scale(${scale})`, transformOrigin: "0 0",
                background: design.theme.bg, color: design.theme.text,
                borderRadius: 4,
              }}>
              {design.elements.filter((e) => !e.hidden).map((el) => (
                <div key={el.id}>
                  <UiElementView design={design} element={el} />
                  <div
                    role="button"
                    aria-label={`元素「${el.name}」${el.locked ? "，已锁定" : "，拖动移动"}`}
                    tabIndex={0}
                    className="absolute"
                    style={{
                      left: el.x, top: el.y, width: el.w, height: el.h,
                      cursor: el.locked ? "default" : "move",
                      touchAction: "none",
                      boxShadow: selectedId === el.id ? "0 0 0 2px var(--selection)" : undefined,
                      borderRadius: el.radius >= 0 ? el.radius : design.theme.radius,
                    }}
                    onPointerDown={(e) => onElementPointerDown(e, el, "move")}
                    onPointerMove={onElementPointerMove}
                    onPointerUp={onElementPointerUp}
                    onPointerCancel={onElementPointerUp}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {el.linkNodeId > 0 && (
                      <span aria-hidden="true" className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--selection)] text-[10px] font-bold text-white">→</span>
                    )}
                    {selectedId === el.id && !el.locked && !props.readOnly && (
                      <span aria-hidden="true"
                        className="absolute -bottom-2 -right-2 block h-5 w-5 cursor-nwse-resize rounded-full border-2 border-white bg-[var(--selection)]"
                        style={{ touchAction: "none" }}
                        onPointerDown={(e) => onElementPointerDown(e as unknown as ReactPointerEvent<HTMLDivElement>, el, "resize")}
                        onPointerMove={onElementPointerMove as unknown as React.PointerEventHandler<HTMLSpanElement>}
                        onPointerUp={onElementPointerUp}
                      />
                    )}
                  </div>
                </div>
              ))}
              {design.elements.length === 0 && (
                <div className="flex h-full items-center justify-center p-8 text-center text-sm" style={{ color: design.theme.muted }}>
                  空画板：从组件库插入模块，或在 AI 页一句话生成。
                </div>
              )}
            </div>
          </div>
        </div>
        <aside aria-label="属性与导出"
          className={`${mobileView === "right" ? "flex" : "hidden"} w-full shrink-0 flex-col border-l border-[var(--border)] bg-[var(--surface)] sm:flex sm:w-[300px]`}>
          {rightPanel}
        </aside>
      </div>
    </div>
  );
}

/** AI one-sentence UI generation dialog (creates a new UI card). */
export function UiGenerateDialog(props: {
  onCreated: (title: string, design: UiDesign) => void;
  onClose: () => void;
  showNotice: (t: string) => void;
}) {
  const [instruction, setInstruction] = useState("");
  const [preset, setPreset] = useState("phone");
  const [theme, setTheme] = useState("ios-light");
  const [busy, setBusy] = useState(false);
  const examples = ["健康 App 首页，iOS 风格，大标题加步数卡和趋势图", "记账 App 首页，iOS 深色，本月支出图表", "小鹿表情包商店，iOS 浅色，分组列表加标签栏"];
  const run = async () => {
    if (!instruction.trim() || busy) return;
    setBusy(true);
    try {
      const res = await api.generateUiDesign({
        instruction: instruction.trim(),
        preset: preset as "phone" | "phone-sm" | "tablet" | "desktop" | "desktop-sm" | "square",
        theme: theme as "ios-light" | "ios-dark" | "dark" | "light" | "indigo" | "mint",
      });
      props.onCreated(res.title, parseDesign(res.designJson, preset));
    } catch (err) {
      props.showNotice(err instanceof Error ? err.message : "AI 生成失败，请再试一次");
    } finally { setBusy(false); }
  };
  const inputCls = "w-full rounded-[12px] border border-transparent bg-[var(--surface-2)] px-3 py-2.5 text-sm outline-none focus:border-[var(--accent)]";
  return (
    <div role="dialog" aria-modal="true" aria-label="AI 生成 UI 界面"
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 p-3 sm:items-center"
      onPointerDown={(e) => { if (e.target === e.currentTarget) props.onClose(); }}>
      <div className="dialog-in w-full max-w-[480px] rounded-[24px] bg-[var(--surface)] p-5 shadow-[var(--shadow-panel)]">
        <div className="flex items-center gap-2">
          <Sparkles size={19} className="text-[var(--accent)]" />
          <h2 className="flex-1 text-base font-semibold">AI 生成 UI 界面</h2>
          <button type="button" aria-label="关闭 AI 生成" className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-2)]" onClick={props.onClose}>
            <X size={16} />
          </button>
        </div>
        <label className="mt-4 flex flex-col gap-1.5 text-xs font-medium text-[var(--dim)]">
          一句话描述界面
          <textarea {...FIELDS.generateUiDesign.instruction} aria-label="界面描述" rows={3} className={inputCls} value={instruction}
            placeholder="如：健康 App 首页，iOS 风格，大标题、步数卡、趋势图、底部标签栏"
            onChange={(e) => setInstruction(e.target.value)} />
        </label>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {examples.map((ex) => (
            <button key={ex} type="button" aria-label={`示例：${ex}`}
              className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs"
              onClick={() => setInstruction(ex)}>
              {ex}
            </button>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--dim)]">
            画板尺寸
            <select aria-label="画板尺寸" className={inputCls} value={preset} onChange={(e) => setPreset(e.target.value)}>
              {FRAME_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--dim)]">
            主题
            <select aria-label="主题" className={inputCls} value={theme} onChange={(e) => setTheme(e.target.value)}>
              {THEME_PRESETS.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </select>
          </label>
        </div>
        <button type="button" aria-label="开始生成 UI" disabled={!instruction.trim() || busy}
          className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
          onClick={() => void run()}>
          {busy ? <Spinner size={16} /> : <Wand2 size={16} />}
          {busy ? "生成中…" : "生成界面"}
        </button>
        <p className="mt-3 text-center text-xs text-[var(--dim)]">默认按 iOS 规范 + 去 AI 味生成（大标题 / 语义色 / 安全区 / 标签栏，禁紫蓝渐变、emoji 图标、三等分卡），生成后点卡顶栏打开编辑器继续改，令牌页可视化调色。</p>
      </div>
    </div>
  );
}

export function blankUiDesign(): UiDesign {
  return defaultDesign("phone", "ios-light");
}
export { parseDesign, serializeDesign };

export interface PrototypeScreen {
  nodeId: number;
  title: string;
  design: UiDesign;
}

/** Prototype preview (Figma Present): tap hotspots to jump between UI
 *  boards. Hotspots come from elements' 点击跳转 targets; canvas
 *  connections between UI boards appear as flow chips under the frame
 *  so a linked flow is walkable even before hotspots are set. */
export function PrototypePreview(props: {
  screens: PrototypeScreen[];
  startNodeId: number;
  flowEdges: { fromId: number; toId: number; label: string }[];
  onClose: () => void;
  onLocate: (nodeId: number) => void;
}) {
  const [stack, setStack] = useState<number[]>([props.startNodeId]);
  const currentId = stack[stack.length - 1] ?? props.startNodeId;
  const screen = props.screens.find((s) => s.nodeId === currentId) ?? props.screens[0];
  const stageRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 390, h: 640 });
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (!screen) return null;
  const { design } = screen;
  const scale = Math.min((box.w - 24) / design.frame.w, (box.h - 24) / design.frame.h, 1.4);
  const titleOf = (id: number) =>
    props.screens.find((s) => s.nodeId === id)?.title || "UI 画板";
  const go = (id: number) => {
    if (id === currentId || !props.screens.some((s) => s.nodeId === id)) return;
    setStack((prev) => [...prev, id]);
  };
  const hotspots = design.elements.filter((e) => !e.hidden && e.linkNodeId > 0);
  const outgoing = props.flowEdges.filter(
    (e) => e.fromId === currentId && props.screens.some((s) => s.nodeId === e.toId),
  );
  return (
    <div role="dialog" aria-modal="true" aria-label={`原型预览：${screen.title}`}
      className="fixed inset-0 z-[70] flex flex-col bg-[#101012] text-white">
      <header className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-safe-offset-3">
        <button type="button" aria-label="原型返回上一屏" disabled={stack.length <= 1}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 disabled:opacity-35"
          onClick={() => setStack((prev) => prev.slice(0, -1))}>
          <ChevronLeft size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{screen.title || design.name}</p>
          <p className="truncate text-xs text-white/55">
            原型预览 · 第 {stack.length} 屏{hotspots.length > 0 ? ` · ${hotspots.length} 个可点区域（蓝框）` : " · 还没设置点击跳转"}
          </p>
        </div>
        <button type="button" aria-label="在画布上定位当前画板"
          className="rounded-full bg-white/10 px-3 py-2 text-[13px] font-medium"
          onClick={() => props.onLocate(screen.nodeId)}>
          定位画板
        </button>
        <button type="button" aria-label="关闭原型预览"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"
          onClick={props.onClose}>
          <X size={17} />
        </button>
      </header>
      <div ref={stageRef} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <div className="relative shrink-0 overflow-hidden shadow-2xl"
          style={{
            width: design.frame.w * scale, height: design.frame.h * scale,
            borderRadius: Math.min(28, 12 * scale + 6),
          }}>
          <div className="absolute left-0 top-0"
            style={{
              width: design.frame.w, height: design.frame.h,
              transform: `scale(${scale})`, transformOrigin: "0 0",
              background: design.theme.bg, color: design.theme.text,
            }}>
            {design.elements.filter((e) => !e.hidden).map((el) => (
              <UiElementView key={el.id} design={design} element={el} />
            ))}
            {hotspots.map((el) => (
              <button key={el.id} type="button"
                aria-label={`原型跳转：${el.name} → ${titleOf(el.linkNodeId)}`}
                className="absolute"
                style={{
                  left: el.x, top: el.y, width: el.w, height: el.h,
                  border: `${Math.max(1.5, 2 / scale)}px solid rgba(13,153,255,0.85)`,
                  borderRadius: el.radius >= 0 ? el.radius : design.theme.radius,
                  background: "rgba(13,153,255,0.08)",
                  minHeight: 0,
                }}
                onClick={() => go(el.linkNodeId)} />
            ))}
          </div>
        </div>
      </div>
      <footer className="shrink-0 px-3 pb-safe-offset-3 pt-2">
        {outgoing.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5" aria-label="连线流程">
            <span className="text-xs text-white/55">流程连线</span>
            {outgoing.map((e, i) => (
              <button key={i} type="button"
                aria-label={`沿连线去「${titleOf(e.toId)}」`}
                className="rounded-full bg-white/10 px-3 py-1.5 text-[13px] font-medium"
                onClick={() => go(e.toId)}>
                {e.label ? `${e.label} → ` : "→ "}{titleOf(e.toId)}
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-1.5 overflow-x-auto pb-1" aria-label="全部画板">
          {props.screens.map((s) => (
            <button key={s.nodeId} type="button"
              aria-label={`原型切到画板「${s.title || "UI 画板"}」`}
              aria-pressed={s.nodeId === currentId}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[13px] font-medium ${s.nodeId === currentId ? "bg-[var(--accent)] text-white" : "bg-white/10"}`}
              onClick={() => go(s.nodeId)}>
              {s.title || "UI 画板"}
            </button>
          ))}
        </div>
        {hotspots.length === 0 && outgoing.length === 0 && (
          <p className="pt-1 text-center text-xs leading-relaxed text-white/55">
            还没有流程：在 UI 编辑器里选中按钮设置「点击跳转」，或在画布上用连线把两张 UI 画板连起来。
          </p>
        )}
      </footer>
    </div>
  );
}
