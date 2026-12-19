// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { ANIMATABLE_KINDS } from "../../lib/anim-export";
import { animLabel, animSettingsOf } from "../../lib/animation";
import { copyText } from "../../lib/app-shared";
import { SHAPE_TYPES, type ShapeStyle, hasCardImage, isDraftFresh, parseDurationSeconds, shapeStyleOf, shapeStyleData } from "../../lib/core";
import { KIND_META } from "../../lib/kind-meta";
import { lottieSummaryOf } from "../../lib/lottie";
import { SLOT_DEFS, audioDurationOf, formatDuration, sortedShots } from "../../lib/node-utils";
import { INSPECTOR_DEFAULT_W, INSPECTOR_MAX_W, INSPECTOR_MIN_W } from "../../lib/prefs";
import { frameTitlesOf, shotVideoPrompt } from "../../lib/prompt-pack";
import { TEXT_COLORS, TEXT_PRESETS, type TextStyle, textStyleOf, textStyleData } from "../../lib/text-style";
import { CARD_COLORS, tintOf } from "../../lib/tokens";
import { type CanvasNode, type FieldDef, type Kind } from "../../lib/types";
import { designSummary } from "../../lib/ui-design";
import { audioMixHint, dialogueFit, formatModelPrompt, frameLinkHint, imageConsistencyChecks, parseVolumeDb, qcSummary, shotPartsOf, shotQcChecks, videoModelOf } from "../../lib/video";
import { IconButton } from "../ui";
import { ImageAnimSection, LottieSection } from "./AnimSections";
import { parseDesign } from "./UiDesign";
import { AlignCenter, AlignLeft, AlignRight, AudioLines, Bold, Check, ChevronDown, Clapperboard, Copy, Fingerprint, ImagePlus, LayoutDashboard, Lock, X } from "lucide-react";
import { type CSSProperties, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { FIELDS } from "../../lib/fields";

export function InspectorSection(props: {
  title: string;
  hint?: string;
  open: boolean;
  onToggle: () => void;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={props.id}
      aria-label={props.title}
      className="mt-1 scroll-mt-3 border-t border-[var(--border)]"
    >
      <button
        type="button"
        aria-expanded={props.open}
        aria-label={`${props.open ? "收起" : "展开"}${props.title}`}
        onClick={props.onToggle}
        className="flex w-full items-center gap-2 py-2.5 text-left"
      >
        <span className="shrink-0 text-[13px] font-semibold">{props.title}</span>
        {props.hint && (
          <span className="min-w-0 flex-1 truncate text-right text-[11px] text-[var(--dim)]">
            {props.hint}
          </span>
        )}
        <ChevronDown
          size={15}
          className="chevron-rotate shrink-0 text-[var(--dim)]"
        />
      </button>
      {props.open && <div className="pb-3">{props.children}</div>}
    </section>
  );
}

/** Fields shown up front per kind; the rest fold into 「更多设定」.
 *  Adapters keep every parameter visible (they are the point).
 *  `category` is always pulled into the one-line 分类/标签 row. */
export const PRIMARY_FIELDS: Partial<Record<Kind, string[]>> = {
  text: ["text"],
  shape: ["label"],
  audio: ["note", "transcript", "speaker"],
  lottie: ["note"],
  subject: ["appearance", "outfit", "vibe", "prompt"],
  character: ["appearance", "outfit", "vibe", "prompt"],
  image: [],
  prompt: ["prompt"],
  shot: ["seq", "shotSize", "scene", "action", "camera", "lighting", "dialogue", "duration"],
  note: ["text"],
  comment: ["text", "status"],
  frame: ["note"],
  ui: ["note"],
};

export function Inspector(props: {
  leaving: boolean;
  node: CanvasNode;
  linkedCharacters: CanvasNode[];
  linkedPrompts: CanvasNode[];
  linkedAudio: CanvasNode[];
  onToggleShotLink: (target: CanvasNode) => void;
  onVideoPack: () => void;
  onOpenUiDesign: () => void;
  onPickLottie: () => void;
  memberCount: number;
  width: number;
  onWidthChange: (w: number) => void;
  registerFlush: (fn: (() => Promise<boolean>) | null) => void;
  onClose: () => void;
  onSave: (patch: {
    title?: string;
    data: Record<string, string>;
    color: string;
  }) => Promise<void>;
  invalidate: () => void;
  showNotice: (t: string) => void;
  onSelectNode: (id: number) => void;
  allNodes: CanvasNode[];
  onCreateAngleSlots: () => Promise<Record<string, string>>;
  focusSection?: { section: "frames" | "anim"; nonce: number } | null;
}) {
  const { node } = props;
  const meta = KIND_META[node.kind];
  const [title, setTitle] = useState(node.title);
  const [data, setData] = useState<Record<string, string>>({ ...node.data });
  const [color, setColor] = useState(node.color);
  const [baseline, setBaseline] = useState(() =>
    JSON.stringify({ title: node.title, data: node.data, color: node.color }),
  );
  const [saveState, setSaveState] = useState<
    "saved" | "pending" | "saving" | "error"
  >("saved");
  // Figma groups, all open by default so one screen shows the whole
  // card; each folds from its title row. Actions (upload / edit /
  // export / delete / template) live on the card's top bar; this
  // panel only edits properties.
  const [propsOpen, setPropsOpen] = useState(true);
  const [textStyleOpen, setTextStyleOpen] = useState(true);
  const [moreFieldsOpen, setMoreFieldsOpen] = useState(false);
  const [lockOpen, setLockOpen] = useState(false);
  const [shotExtraOpen, setShotExtraOpen] = useState(false);
  const [qcOpen, setQcOpen] = useState(true);
  const [imageQcOpen, setImageQcOpen] = useState(true);
  const [animOpen, setAnimOpen] = useState(true);
  const [audioMixOpen, setAudioMixOpen] = useState(true);
  const focusSection = props.focusSection;
  useEffect(() => {
    if (!focusSection) return;
    if (focusSection.section === "anim") setAnimOpen(true);
    else setShotExtraOpen(true);
    const t = window.setTimeout(() => {
      document
        .getElementById(
          focusSection.section === "anim"
            ? `inspector-anim-${node.id}`
            : `inspector-frames-${node.id}`,
        )
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
    return () => window.clearTimeout(t);
  }, [focusSection, node.id]);

  const dirty =
    JSON.stringify({ title: title.trim(), data, color }) !== baseline;

  // Auto-save: edits debounce-save on their own; the header shows the
  // state instead of a big save button. flushSave() is awaited before
  // actions that read the card server-side (generate / template /
  // workflow export / AI assistant) and on unmount, so nothing typed
  // is ever left behind unsaved.
  const stateRef = useRef({ title, data, color, baseline });
  stateRef.current = { title, data, color, baseline };
  const propsRef = useRef(props);
  propsRef.current = props;
  const savePromiseRef = useRef<Promise<boolean> | null>(null);
  const flushSave = useCallback((): Promise<boolean> => {
    if (savePromiseRef.current) {
      return savePromiseRef.current.then(() => flushSave());
    }
    const cur = stateRef.current;
    const snapshot = JSON.stringify({
      title: cur.title.trim(),
      data: cur.data,
      color: cur.color,
    });
    if (snapshot === cur.baseline) return Promise.resolve(true);
    setSaveState("saving");
    const base = JSON.parse(cur.baseline) as { title: string };
    let p!: Promise<boolean>;
    p = (async () => {
      try {
        await propsRef.current.onSave({
          // Title only rides along when it changed, so field edits
          // don't spam the activity log with an edit entry per burst.
          title: cur.title.trim() !== base.title ? cur.title.trim() : undefined,
          data: cur.data,
          color: cur.color,
        });
        stateRef.current = { ...stateRef.current, baseline: snapshot };
        setBaseline(snapshot);
        setSaveState("saved");
        return true;
      } catch {
        setSaveState("error");
        return false;
      } finally {
        if (savePromiseRef.current === p) savePromiseRef.current = null;
      }
    })();
    savePromiseRef.current = p;
    return p.then((ok) => {
      if (!ok) return false;
      const now = stateRef.current;
      const nowSnap = JSON.stringify({
        title: now.title.trim(),
        data: now.data,
        color: now.color,
      });
      return nowSnap === snapshot ? true : flushSave();
    });
  }, []);

  useEffect(() => {
    if (!dirty) return;
    setSaveState((s) => (s === "saved" ? "pending" : s));
    const t = window.setTimeout(() => void flushSave(), 900);
    return () => window.clearTimeout(t);
  }, [dirty, title, data, color, flushSave]);

  /* Crash recovery: unsaved edits persist as a local draft the moment
     they diverge, so an abnormal close (WebView killed, battery,
     crash) loses nothing. The draft clears once the save lands;
     reopening the card restores a fresh draft and autosaves it. */
  const draftKey = `canvas-draft-${node.id}`;
  const draftRestoredRef = useRef(false);
  useEffect(() => {
    if (draftRestoredRef.current) return;
    draftRestoredRef.current = true;
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) return;
      const draft = JSON.parse(raw) as {
        title?: string;
        data?: Record<string, string>;
        color?: string;
        savedAt?: number;
        baseline?: string;
      };
      if (!isDraftFresh(draft.savedAt ?? 0, Date.now())) {
        window.localStorage.removeItem(draftKey);
        return;
      }
      // Only restore when the card itself has not moved on since the
      // draft was taken (same baseline) — otherwise the server copy
      // is newer and wins.
      if (draft.baseline !== baseline) {
        window.localStorage.removeItem(draftKey);
        return;
      }
      if (typeof draft.title === "string") setTitle(draft.title);
      if (draft.data && typeof draft.data === "object") setData(draft.data);
      if (typeof draft.color === "string") setColor(draft.color);
      propsRef.current.showNotice("已恢复上次没保存完的编辑，正在自动保存");
    } catch {
      /* draft is best-effort */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const draftPersistArmedRef = useRef(false);
  useEffect(() => {
    // First run is the pre-restore render: don't delete the draft
    // the restore effect just read.
    if (!draftPersistArmedRef.current) {
      draftPersistArmedRef.current = true;
      return undefined;
    }
    try {
      if (!dirty) {
        window.localStorage.removeItem(draftKey);
        return undefined;
      }
      const t = window.setTimeout(() => {
        try {
          window.localStorage.setItem(
            draftKey,
            JSON.stringify({
              title,
              data,
              color,
              baseline,
              savedAt: Date.now(),
            }),
          );
        } catch {
          /* quota */
        }
      }, 250);
      return () => window.clearTimeout(t);
    } catch {
      return undefined;
    }
  }, [dirty, title, data, color, baseline, draftKey]);
  // Last-moment draft write if the page is being hidden/killed.
  useEffect(() => {
    const onHide = () => {
      const cur = stateRef.current;
      const snapshot = JSON.stringify({
        title: cur.title.trim(),
        data: cur.data,
        color: cur.color,
      });
      if (snapshot === cur.baseline) return;
      try {
        window.localStorage.setItem(
          draftKey,
          JSON.stringify({
            title: cur.title,
            data: cur.data,
            color: cur.color,
            baseline: cur.baseline,
            savedAt: Date.now(),
          }),
        );
      } catch {
        /* best-effort */
      }
    };
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [draftKey]);

  // Flush on unmount (deselect / switch card / close).
  useEffect(() => () => void flushSave(), [flushSave]);

  // Let the card action bar save pending property edits before it
  // generates / exports / duplicates this card server-side.
  const registerFlush = props.registerFlush;
  useEffect(() => {
    registerFlush(flushSave);
    // No unregister on unmount: the 生成 / AI panel that replaces
    // this one awaits flushInspector() before reading the card
    // server-side, and flushSave is idempotent once saved. The
    // next inspector mount overwrites the registration.
  }, [registerFlush, flushSave]);

  // Adopt outside changes (toolbar favourite, image-editor annotations…)
  // when the user has no unsaved edits of their own in flight.
  const nodeSnapshot = JSON.stringify({
    title: node.title,
    data: node.data,
    color: node.color,
  });
  useEffect(() => {
    if (dirty || nodeSnapshot === baseline) return;
    setTitle(node.title);
    setData({ ...node.data });
    setColor(node.color);
    setBaseline(nodeSnapshot);
  }, [nodeSnapshot, dirty, baseline, node.title, node.data, node.color]);

  const locked =
    (node.kind === "character" || node.kind === "subject") && data.locked === "1";
  const imageOptions = props.allNodes.filter(
    (n) => n.id !== node.id && hasCardImage(n) && n.kind !== "frame",
  );
  const nodeTitle = (raw: string | undefined) => {
    const id = Number(raw);
    if (!Number.isFinite(id) || id <= 0) return null;
    return props.allNodes.find((n) => n.id === id) ?? null;
  };
  const inputCls =
    "w-full rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm leading-relaxed outline-none transition-colors placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]";

  const categoryField = meta.fields.find((f) => f.key === "category") ?? null;
  const primaryKeys = PRIMARY_FIELDS[node.kind];
  const primaryFields = primaryKeys
    ? primaryKeys
        .map((k) => meta.fields.find((f) => f.key === k))
        .filter((f): f is FieldDef => f != null)
    : meta.fields.filter((f) => f.key !== "category");
  const secondaryFields = primaryKeys
    ? meta.fields.filter(
        (f) =>
          f.key !== "category" &&
          !primaryKeys.includes(f.key) &&
          // Image cards have no 说明/提示词 fields in the sidebar;
          // stored values still feed generation server-side.
          !(node.kind === "image" && (f.key === "caption" || f.key === "prompt")),
      )
    : [];
  const secondaryFilled = secondaryFields.filter((f) =>
    (data[f.key] ?? "").trim(),
  ).length;

  const renderField = (f: FieldDef) => (
    <div key={f.key} className="mt-3" title={f.hint}>
      <div className="flex items-center gap-2">
        <label
          className="flex-1 text-xs font-medium text-[var(--dim)]"
          htmlFor={`field-${f.key}`}
        >
          {f.label}
        </label>
        {f.key === "prompt" && (data.prompt ?? "").trim() && (
          <button
            type="button"
            aria-label={`复制${f.label}`}
            onClick={() =>
              void copyText(data.prompt ?? "").then((ok) =>
                props.showNotice(ok ? "提示词已复制" : "复制失败，请手动选中"),
              )
            }
            className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium"
          >
            <Copy size={12} /> 复制
          </button>
        )}
      </div>
      {f.type === "select" && f.options ? (
        <select
          id={`field-${f.key}`}
          aria-label={f.label}
          disabled={locked && (f.key === "prompt" || f.key === "negative")}
          className={`${inputCls} mt-1 disabled:opacity-60`}
          value={data[f.key] ?? f.options[0]?.value ?? ""}
          onChange={(e) => setData((d) => ({ ...d, [f.key]: e.target.value }))}
        >
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : f.rows ? (
        <textarea
          id={`field-${f.key}`}
          aria-label={f.label}
          disabled={locked && (f.key === "prompt" || f.key === "negative")}
          className={`${inputCls} mt-1 disabled:opacity-60`}
          rows={f.rows}
          value={data[f.key] ?? ""}
          placeholder={f.placeholder}
          onChange={(e) => setData((d) => ({ ...d, [f.key]: e.target.value }))}
        />
      ) : (
        <input
          id={`field-${f.key}`}
          aria-label={f.label}
          disabled={locked && (f.key === "prompt" || f.key === "negative")}
          className={`${inputCls} mt-1 disabled:opacity-60`}
          type={f.type === "number" ? "number" : "text"}
          inputMode={f.type === "number" ? "decimal" : undefined}
          min={f.min}
          max={f.max}
          step={f.step}
          value={data[f.key] ?? ""}
          placeholder={f.placeholder}
          onChange={(e) => setData((d) => ({ ...d, [f.key]: e.target.value }))}
        />
      )}
    </div>
  );

  return (
    <aside
      aria-label={`编辑${meta.label}卡片`}
      className={`glass-panel inspector-float ${props.leaving ? "inspector-out leaving" : "inspector-in"} absolute inset-x-0 bottom-0 z-40 flex max-h-[62%] flex-col rounded-t-[24px] sm:inset-x-auto sm:bottom-[76px] sm:right-4 sm:top-[76px] sm:max-h-none sm:rounded-[24px]`}
      style={{ "--insp-w": `${props.width}px` } as CSSProperties}
    >
      {/* Drag to resize (desktop); double-click resets. */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="拖动调整侧边栏宽度"
        aria-valuenow={Math.round(props.width)}
        aria-valuemin={INSPECTOR_MIN_W}
        aria-valuemax={INSPECTOR_MAX_W}
        tabIndex={0}
        title="拖动调整侧边栏宽度，双击恢复默认"
        className="inspector-resizer absolute bottom-0 left-0 top-0 z-10 hidden w-2 sm:block"
        onDoubleClick={() => props.onWidthChange(INSPECTOR_DEFAULT_W)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            props.onWidthChange(props.width + 16);
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            props.onWidthChange(props.width - 16);
          }
        }}
        onPointerDown={(e) => {
          e.preventDefault();
          const startX = e.clientX;
          const startW = props.width;
          const onMove = (ev: PointerEvent) =>
            props.onWidthChange(startW + (startX - ev.clientX));
          const onUp = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        }}
      />
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-3.5 py-2.5">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]"
          style={{
            background: tintOf(color, 0.16),
            color: CARD_COLORS[color] ?? CARD_COLORS.orange,
          }}
        >
          {meta.icon}
        </span>
        <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-medium">
          {meta.label}卡
          {saveState === "error" ? (
            <button
              type="button"
              aria-label="保存失败，点此重试"
              onClick={() => void flushSave()}
              className="shrink-0 rounded-full bg-[var(--danger-soft)] px-2 py-0.5 text-xs font-medium text-[var(--danger)]"
            >
              保存失败 · 重试
            </button>
          ) : (
            <span className="flex shrink-0 items-center gap-1 text-xs font-normal text-[var(--dim)]">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${saveState === "saved" ? "bg-emerald-500" : "save-dot-busy bg-amber-500"}`}
              />
              {saveState === "saved"
                ? "已保存"
                : saveState === "saving"
                  ? "保存中…"
                  : "待保存…"}
            </span>
          )}
        </p>
        <IconButton
          type="button"
          aria-label="关闭编辑面板"
          onClick={() => {
            void flushSave();
            props.onClose();
          }}
          variant="plain"
        >
          <X size={18} />
        </IconButton>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-4 pt-3">
        <input
          id="node-title"
          aria-label="卡片名称"
          className={`${inputCls} text-[15px] font-semibold tracking-tight`}
          {...FIELDS.expandPrompt.name}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={meta.defaultTitle}
        />

        {primaryFields.map(renderField)}

        {node.kind === "text" &&
          (() => {
            const style = textStyleOf(data);
            const apply = (patch: Partial<TextStyle>) =>
              setData((d) => ({
                ...d,
                ...textStyleData({ ...textStyleOf(d), ...patch }),
              }));
            const swatch = (
              hex: string,
              field: "color" | "bg",
              label: string,
            ) => (
              <button
                key={`${field}-${hex || "none"}`}
                type="button"
                aria-label={label}
                aria-pressed={style[field] === hex}
                title={label}
                onClick={() => apply({ [field]: hex, preset: "" })}
                className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                style={{
                  background: hex
                    ? hex
                    : "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)",
                  borderColor:
                    style[field] === hex ? "var(--text)" : "var(--border)",
                }}
              />
            );
            return (
              <InspectorSection
                title="文字样式"
                hint={
                  TEXT_PRESETS.find((pr) => pr.key === style.preset)
                    ?.label ?? `${Math.round(style.fontSize)}px`
                }
                open={textStyleOpen}
                onToggle={() => setTextStyleOpen((o) => !o)}
              >
                <div className="flex flex-wrap gap-1.5">
                  {TEXT_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      aria-label={`套用${preset.label}预设`}
                      aria-pressed={style.preset === preset.key}
                      onClick={() =>
                        apply({ ...preset.style, preset: preset.key })
                      }
                      className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium ${
                        style.preset === preset.key
                          ? "bg-[var(--accent)] text-[var(--on-accent)]"
                          : "bg-[var(--surface-2)]"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    字号
                  </span>
                  <input
                    type="range"
                    aria-label="字号"
                    min={12}
                    max={96}
                    step={1}
                    value={Math.round(style.fontSize)}
                    onChange={(e) =>
                      apply({ fontSize: Number(e.target.value), preset: "" })
                    }
                    className="min-w-0 flex-1"
                  />
                  <span className="w-10 shrink-0 text-right text-[13px] tabular-nums">
                    {Math.round(style.fontSize)}px
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={style.bold ? "取消加粗" : "加粗"}
                    aria-pressed={style.bold}
                    onClick={() => apply({ bold: !style.bold, preset: "" })}
                    className={`flex h-9 w-9 items-center justify-center rounded-full ${
                      style.bold
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface-2)]"
                    }`}
                  >
                    <Bold size={16} />
                  </button>
                  {(
                    [
                      ["left", AlignLeft, "左对齐"],
                      ["center", AlignCenter, "居中对齐"],
                      ["right", AlignRight, "右对齐"],
                    ] as const
                  ).map(([align, Icon, label]) => (
                    <button
                      key={align}
                      type="button"
                      aria-label={label}
                      aria-pressed={style.align === align}
                      onClick={() => apply({ align, preset: "" })}
                      className={`flex h-9 w-9 items-center justify-center rounded-full ${
                        style.align === align
                          ? "bg-[var(--accent)] text-[var(--on-accent)]"
                          : "bg-[var(--surface-2)]"
                      }`}
                    >
                      <Icon size={16} />
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label={style.stroke ? "关闭描边" : "开启描边"}
                    aria-pressed={style.stroke}
                    onClick={() =>
                      apply({ stroke: !style.stroke, preset: "" })
                    }
                    className={`rounded-full px-3.5 py-2 text-[13px] font-medium ${
                      style.stroke
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface-2)]"
                    }`}
                  >
                    描边
                  </button>
                </div>
                <div className="mt-3 flex items-center gap-1.5">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    颜色
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {swatch("", "color", "跟随主题颜色")}
                    {TEXT_COLORS.map((hex) =>
                      swatch(hex, "color", `文字颜色 ${hex}`),
                    )}
                    <label
                      className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border)] text-[11px] text-white"
                      title="自定义文字颜色"
                      style={{
                        background:
                          "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)",
                      }}
                    >
                      +
                      <input
                        type="color"
                        aria-label="自定义文字颜色"
                        className="absolute inset-0 cursor-pointer opacity-0"
                        value={style.color || "#f96302"}
                        onChange={(e) =>
                          apply({ color: e.target.value, preset: "" })
                        }
                      />
                    </label>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    背景
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {swatch("", "bg", "无背景")}
                    {TEXT_COLORS.map((hex) =>
                      swatch(hex, "bg", `背景色 ${hex}`),
                    )}
                    <label
                      className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border)] text-[11px] text-white"
                      title="自定义背景色"
                      style={{
                        background:
                          "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)",
                      }}
                    >
                      +
                      <input
                        type="color"
                        aria-label="自定义背景色"
                        className="absolute inset-0 cursor-pointer opacity-0"
                        value={style.bg || "#000000"}
                        onChange={(e) =>
                          apply({ bg: e.target.value, preset: "" })
                        }
                      />
                    </label>
                  </div>
                </div>
              </InspectorSection>
            );
          })()}

        {node.kind === "shape" &&
          (() => {
            const style = shapeStyleOf(data);
            const apply = (patch: Partial<ShapeStyle>) =>
              setData((d) => ({ ...d, ...shapeStyleData({ ...shapeStyleOf(d), ...patch }) }));
            const colorRow = (field: "fill" | "stroke", label: string) => (
              <div className="mt-2.5 flex items-center gap-1.5">
                <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">{label}</span>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={field === "fill" ? "无填充" : "无描边"}
                    aria-pressed={style[field] === ""}
                    onClick={() => apply({ [field]: "" })}
                    className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                    style={{ background: "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)", borderColor: style[field] === "" ? "var(--text)" : "var(--border)" }}
                  />
                  {TEXT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`${label} ${hex}`}
                      aria-pressed={style[field] === hex}
                      onClick={() => apply({ [field]: hex })}
                      className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                      style={{ background: hex, borderColor: style[field] === hex ? "var(--text)" : "var(--border)" }}
                    />
                  ))}
                  <label className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border)] text-[11px] text-white" title={`自定义${label}`} style={{ background: "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)" }}>
                    +
                    <input type="color" aria-label={`自定义${label}`} className="absolute inset-0 cursor-pointer opacity-0" value={style[field] || "#2f8fc4"} onChange={(e) => apply({ [field]: e.target.value })} />
                  </label>
                </div>
              </div>
            );
            const slider = (label: string, value: number, min: number, max: number, unit: string, onChange: (v: number) => void) => (
              <div className="mt-2.5 flex items-center gap-2">
                <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">{label}</span>
                <input type="range" aria-label={label} min={min} max={max} step={1} value={value} onChange={(e) => onChange(Number(e.target.value))} className="min-w-0 flex-1" />
                <span className="w-12 shrink-0 text-right text-[13px] tabular-nums">{value}{unit}</span>
              </div>
            );
            return (
              <InspectorSection title="图形样式" hint={SHAPE_TYPES.find((t) => t.key === style.shapeType)?.label} open={textStyleOpen} onToggle={() => setTextStyleOpen((o) => !o)}>
                <div className="flex flex-wrap gap-1.5">
                  {SHAPE_TYPES.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      aria-label={`改为${t.label}`}
                      aria-pressed={style.shapeType === t.key}
                      onClick={() => apply({ shapeType: t.key })}
                      className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium ${style.shapeType === t.key ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {colorRow("fill", "填充")}
                {colorRow("stroke", "描边")}
                {slider("描边宽", style.strokeWidth, 0, 16, "px", (v) => apply({ strokeWidth: v }))}
                {style.shapeType === "rect" && slider("圆角", style.radius, 0, 80, "px", (v) => apply({ radius: v }))}
                {slider("透明度", Math.round(style.opacity * 100), 5, 100, "%", (v) => apply({ opacity: v / 100 }))}
                {slider("旋转", Math.round(style.rotation), -180, 180, "°", (v) => apply({ rotation: v }))}
              </InspectorSection>
            );
          })()}

        {/* 属性组: 分类 / 标签 / 标记色 / 封面（收藏、置顶在卡片顶栏） */}
        <InspectorSection
          title="属性"
          hint={data.category || undefined}
          open={propsOpen}
          onToggle={() => setPropsOpen((o) => !o)}
        >
          <div className="flex items-center gap-1.5">
            {categoryField?.options && (
              <select
                aria-label={categoryField.label}
                className="w-[92px] shrink-0 rounded-xl border border-transparent bg-[var(--surface-2)] px-2 py-2 text-[13px] outline-none focus:border-[var(--accent)]"
                value={data.category ?? categoryField.options[0]?.value ?? ""}
                onChange={(e) =>
                  setData((d) => ({ ...d, category: e.target.value }))
                }
              >
                {categoryField.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            )}
            <input
              aria-label="标签，用空格分隔"
              className={`${inputCls} min-w-0 flex-1 text-[13px]`}
              value={data.tags ?? ""}
              placeholder="标签，空格分隔"
              onChange={(e) => setData((d) => ({ ...d, tags: e.target.value }))}
            />
          </div>
          <div className="mt-2.5 flex items-center gap-1.5">
            <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
              标记色
            </span>
            {Object.entries(CARD_COLORS).map(([key, hex]) => (
              <button
                key={key}
                type="button"
                aria-label={`标记色 ${key}`}
                aria-pressed={color === key}
                onClick={() => setColor(key)}
                className="color-swatch box-border h-6 w-6 min-h-0 shrink-0 rounded-full border-2 p-0"
                style={{
                  background: hex,
                  borderColor: color === key ? "var(--text)" : "transparent",
                }}
              />
            ))}
          </div>
          {node.kind !== "frame" && node.kind !== "text" && node.kind !== "shape" && node.kind !== "audio" && node.kind !== "lottie" && (
            <div className="mt-2.5 flex items-center gap-2">
              <label
                className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]"
                htmlFor="field-cover"
              >
                封面图
              </label>
              <select
                id="field-cover"
                aria-label="选择卡片封面图"
                title="可选，盖过本卡图片显示"
                className="min-w-0 flex-1 rounded-xl border border-transparent bg-[var(--surface-2)] px-2.5 py-2 text-[13px] outline-none focus:border-[var(--accent)]"
                value={data.coverNodeId ?? ""}
                onChange={(e) =>
                  setData((d) => ({ ...d, coverNodeId: e.target.value }))
                }
              >
                <option value="">不用封面</option>
                {imageOptions.map((n) => (
                  <option key={n.id} value={String(n.id)}>
                    {n.title || "未命名图片"}
                  </option>
                ))}
              </select>
            </div>
          )}
        </InspectorSection>

        {secondaryFields.length > 0 && (
          <InspectorSection
            title="更多设定"
            hint={
              secondaryFilled > 0
                ? `已填 ${secondaryFilled}/${secondaryFields.length} 项`
                : secondaryFields.map((f) => f.label.split("（")[0]).join(" / ")
            }
            open={moreFieldsOpen}
            onToggle={() => setMoreFieldsOpen((o) => !o)}
          >
            <div className="-mt-3">{secondaryFields.map(renderField)}</div>
          </InspectorSection>
        )}

        {(node.kind === "character" || node.kind === "subject") && (
          <InspectorSection
            title={node.kind === "subject" ? "主体参考图与一致性锁定" : "一致性锁定与多角度槽"}
            hint={node.kind === "subject" ? `${locked ? "已锁定" : "未锁定"} · 参考图 ${(data.refIds ?? "").split(",").filter(Boolean).length} 张` : `${locked ? "已锁定" : "未锁定"} · 角度 ${SLOT_DEFS.filter((slot) => nodeTitle(data[slot.key])).length}/4`}
            open={lockOpen}
            onToggle={() => setLockOpen((o) => !o)}
          >
            <div className="flex items-center gap-2">
              <Lock size={15} className={locked ? "text-[var(--accent)]" : "text-[var(--dim)]"} />
              <p className="flex-1 text-sm font-semibold">
                {locked ? "已锁定参考图与一致性提示词" : "锁定参考图与一致性提示词"}
              </p>
              <button
                type="button"
                aria-label={locked ? "解锁这张卡" : "锁定这张卡"}
                aria-pressed={locked}
                onClick={() =>
                  setData((d) => ({ ...d, locked: locked ? "" : "1" }))
                }
                className={`rounded-full px-3.5 py-2 text-[13px] font-medium ${locked ? "bg-[var(--surface-2)]" : "bg-[var(--accent)] text-[var(--on-accent)]"}`}
              >
                {locked ? "解锁" : "锁定"}
              </button>
            </div>
            {node.kind === "subject" && (
              <div className="mt-3 border-t border-[var(--border)] pt-3">
                <p className="text-xs font-medium text-[var(--dim)]">
                  参考图库 · 已挂 {(data.refIds ?? "").split(",").filter(Boolean).length} 张（点选挂上/摘下）
                </p>
                {imageOptions.length === 0 ? (
                  <p className="mt-2 text-sm text-[var(--dim)]">画布上还没有图片卡，先上传定稿图再回来挂。</p>
                ) : (
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {imageOptions.map((img) => {
                      const refIds = (data.refIds ?? "").split(",").map(Number).filter((v) => v > 0);
                      const active = refIds.includes(img.id);
                      return (
                        <button
                          key={img.id}
                          type="button"
                          aria-label={`${active ? "摘下" : "挂上"}参考图「${img.title || "未命名"}」`}
                          aria-pressed={active}
                          title={img.title || "未命名"}
                          onClick={() =>
                            setData((d) => {
                              const ids = (d.refIds ?? "").split(",").map(Number).filter((v) => v > 0);
                              const next = active ? ids.filter((id) => id !== img.id) : [...ids, img.id];
                              return { ...d, refIds: next.join(",") };
                            })
                          }
                          className={`relative overflow-hidden rounded-xl ${active ? "shadow-[0_0_0_2px_var(--selection)]" : "opacity-75"}`}
                        >
                          <img src={img.thumbUrl ?? img.imageUrl ?? ""} alt="" loading="lazy" decoding="async" className="h-14 w-full bg-[var(--surface-2)] object-cover" />
                          {active && (
                            <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--selection)] text-white"><Check size={12} /></span>
                          )}
                          <span className="block truncate px-1 py-1 text-[10px] font-medium">{img.title || "未命名"}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                  镜头引用这个主体后，生成与导出会自动带上一致性提示词、负面词和参考图清单。
                </p>
              </div>
            )}
            {node.kind === "character" && (
            <div className="mt-3 border-t border-[var(--border)] pt-3">
              <p className="text-xs font-medium text-[var(--dim)]">
                多角度资产槽 · {SLOT_DEFS.filter((slot) => nodeTitle(data[slot.key])).length}/4
              </p>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {SLOT_DEFS.map((slot) => {
                  const target = nodeTitle(data[slot.key]);
                  return (
                    <button
                      key={slot.key}
                      type="button"
                      aria-label={
                        target
                          ? `定位到${slot.label}槽位卡「${target.title || "未命名"}」`
                          : `${slot.label}槽位还没填`
                      }
                      disabled={!target}
                      onClick={() => target && props.onSelectNode(target.id)}
                      className="overflow-hidden rounded-xl bg-[var(--surface-2)] text-center disabled:opacity-70"
                    >
                      {target?.imageUrl ? (
                        <img
                          src={target.thumbUrl ?? target.imageUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-14 w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-14 items-center justify-center text-[var(--dim)]">
                          <ImagePlus size={16} />
                        </span>
                      )}
                      <span className="block py-1 text-[11px] font-medium">
                        {slot.label}
                        {target ? "" : " · 空"}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 space-y-2">
                {SLOT_DEFS.map((slot) => (
                  <div key={slot.key} className="flex items-center gap-2">
                    <label
                      className="w-14 shrink-0 text-xs font-medium text-[var(--dim)]"
                      htmlFor={`slot-${slot.key}`}
                    >
                      {slot.label}槽
                    </label>
                    <select
                      id={`slot-${slot.key}`}
                      aria-label={`选择${slot.label}资产槽图片卡`}
                      className={`${inputCls} min-w-0 flex-1`}
                      value={data[slot.key] ?? ""}
                      onChange={(e) =>
                        setData((d) => ({ ...d, [slot.key]: e.target.value }))
                      }
                    >
                      <option value="">未填（{slot.hint}）</option>
                      {imageOptions.map((n) => (
                        <option key={n.id} value={String(n.id)}>
                          {n.title || "未命名图片"}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              <button
                type="button"
                aria-label="一键创建多角度资产槽卡"
                onClick={() => {
                  void flushSave()
                    .then(() => props.onCreateAngleSlots())
                    .then((patch) => setData((d) => ({ ...d, ...patch })))
                    .catch(() =>
                      props.showNotice("创建资产槽失败，请再试一次"),
                    );
                }}
                className="mt-2.5 w-full rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium"
              >
                一键创建缺失的槽位卡（正 / 侧 / 背 / 表情集）
              </button>
            </div>
            )}
          </InspectorSection>
        )}

        {node.kind === "shot" && (
          <InspectorSection
            id={`inspector-frames-${node.id}`}
            title="首尾帧与视频提示词"
            hint={`${data.firstFrameId ? "首帧已挂" : "无首帧"} · ${data.lastFrameId ? "尾帧已挂" : "无尾帧"}`}
            open={shotExtraOpen}
            onToggle={() => setShotExtraOpen((o) => !o)}
          >
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["firstFrameId", "首帧图"],
                  ["lastFrameId", "尾帧图"],
                ] as const
              ).map(([key, label]) => {
                const target = nodeTitle(data[key]);
                return (
                  <div key={key}>
                    {target?.imageUrl ? (
                      <button
                        type="button"
                        aria-label={`定位到${label}卡「${target.title || "未命名"}」`}
                        onClick={() => props.onSelectNode(target.id)}
                        className="block w-full overflow-hidden rounded-xl"
                      >
                        <img
                          src={target.thumbUrl ?? target.imageUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-20 w-full bg-[var(--surface-2)] object-cover"
                        />
                      </button>
                    ) : (
                      <div className="flex h-20 items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] text-xs text-[var(--dim)]">
                        还没挂{label}
                      </div>
                    )}
                    <label className="mt-1.5 block text-xs font-medium text-[var(--dim)]" htmlFor={`frame-${key}`}>
                      {label}
                    </label>
                    <select
                      id={`frame-${key}`}
                      aria-label={`选择${label}图片卡`}
                      className={`${inputCls} mt-1`}
                      value={data[key] ?? ""}
                      onChange={(e) =>
                        setData((d) => ({ ...d, [key]: e.target.value }))
                      }
                    >
                      <option value="">不挂</option>
                      {imageOptions.map((n) => (
                        <option key={n.id} value={String(n.id)}>
                          {n.title || "未命名图片"}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 border-t border-[var(--border)] pt-3">
              <p className="text-xs font-medium text-[var(--dim)]">
                出场主体 / 人物（点选引用，生成自动带一致性提示词）
              </p>
              {props.allNodes.filter((n) => n.kind === "subject" || n.kind === "character").length === 0 ? (
                <p className="mt-1 text-sm text-[var(--dim)]">画布上还没有主体/人物卡，先在工具条「更多工具」建主体。</p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {props.allNodes
                    .filter((n) => n.kind === "subject" || n.kind === "character")
                    .map((c) => {
                      const active = props.linkedCharacters.some((x) => x.id === c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          aria-label={`${active ? "取消引用" : "引用"}主体「${c.title || "未命名"}」到这一镜`}
                          aria-pressed={active}
                          onClick={() => props.onToggleShotLink(c)}
                          className={`flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 text-xs font-medium ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                        >
                          {hasCardImage(c) ? (
                            <img src={c.thumbUrl ?? c.imageUrl ?? ""} alt="" className="h-6 w-6 rounded-full object-cover" />
                          ) : (
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--dim)]"><Fingerprint size={13} /></span>
                          )}
                          {c.title || "未命名"}
                          {active && <Check size={12} />}
                        </button>
                      );
                    })}
                </div>
              )}
              <p className="mt-3 text-xs font-medium text-[var(--dim)]">
                音频（点选连到这一镜，导出分镜与时间线预览会带上）
              </p>
              {props.allNodes.filter((n) => n.kind === "audio").length === 0 ? (
                <p className="mt-1 text-sm text-[var(--dim)]">还没有音频卡，在工具条「更多工具 → 音频」上传配音/音效。</p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {props.allNodes
                    .filter((n) => n.kind === "audio")
                    .map((a) => {
                      const active = props.linkedAudio.some((x) => x.id === a.id);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          aria-label={`${active ? "取消引用" : "引用"}音频「${a.title || "音频"}」到这一镜`}
                          aria-pressed={active}
                          onClick={() => props.onToggleShotLink(a)}
                          className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                        >
                          <AudioLines size={13} />
                          {a.title || "音频"}
                          {audioDurationOf(a) > 0 && <span className="tabular-nums opacity-75">{formatDuration(audioDurationOf(a))}</span>}
                          {active && <Check size={12} />}
                        </button>
                      );
                    })}
                </div>
              )}
              {props.linkedPrompts.length > 0 && (
                <>
                  <p className="mt-2 text-xs font-medium text-[var(--dim)]">
                    连线提示词卡
                  </p>
                  <p className="mt-1 text-sm">
                    {props.linkedPrompts.map((c) => c.title || "未命名").join("、")}
                  </p>
                </>
              )}
              <p className="mt-2 text-xs font-medium text-[var(--dim)]">
                视频提示词预览
              </p>
              <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-[var(--surface-2)] p-2.5 text-[13px] leading-relaxed text-[var(--dim)]">
                {shotVideoPrompt(
                  { ...node, title, data },
                  props.linkedCharacters,
                  props.linkedPrompts,
                  frameTitlesOf({ ...node, data }, props.allNodes),
                ) || "填好场景和动作后这里会自动拼好。"}
              </p>
              <button
                type="button"
                aria-label="复制拼好的视频提示词"
                onClick={() => {
                  const text = shotVideoPrompt(
                    { ...node, title, data },
                    props.linkedCharacters,
                    props.linkedPrompts,
                    frameTitlesOf({ ...node, data }, props.allNodes),
                  );
                  if (!text.trim()) {
                    props.showNotice("先填场景或动作，再复制");
                    return;
                  }
                  void copyText(text).then((ok) =>
                    props.showNotice(
                      ok ? "拼好的提示词已复制" : "复制失败，请手动选中文字复制",
                    ),
                  );
                }}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-medium text-[var(--on-accent)]"
              >
                <Copy size={15} /> 一键复制拼好的提示词
              </button>
              <button
                type="button"
                aria-label="导出视频提示词包，缺首尾帧时先自动生成"
                onClick={() => props.onVideoPack()}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium"
              >
                <Clapperboard size={15} /> 导出视频包（提示词 + 首尾帧 + 参考图）
              </button>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">没挂首尾帧时会先带参考图自动生成两帧再打包，ZIP 里有提示词、负面词、首帧、尾帧和出场主体参考图。</p>
              <div className="mt-3 border-t border-[var(--border)] pt-3">
                <p className="text-xs font-medium text-[var(--dim)]">
                  模型适配 · {videoModelOf(data.model).label}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">{videoModelOf(data.model).hint}在「更多设定 → 目标模型」切换，复制和逐镜导出自动按该格式打包。</p>
                <p className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-[var(--surface-2)] p-2.5 text-[13px] leading-relaxed text-[var(--dim)]">
                  {formatModelPrompt(
                    data.model ?? "",
                    shotPartsOf(
                      data,
                      props.linkedCharacters.map((c) => (c.data.prompt ?? "").trim() || c.title),
                      frameTitlesOf({ ...node, data }, props.allNodes),
                    ),
                  ) || "填好场景和动作后这里会按模型格式拼好。"}
                </p>
              </div>
            </div>
          </InspectorSection>
        )}

        {node.kind === "shot" && (() => {
          const order = sortedShots(props.allNodes);
          const idx = order.findIndex((x) => x.id === node.id);
          const prev = idx > 0 ? order[idx - 1] : undefined;
          const checks = shotQcChecks(data, {
            linkedSubjects: props.linkedCharacters.length,
            hasFirstFrame: !!data.firstFrameId,
            hasLastFrame: !!data.lastFrameId,
            durationSec: parseDurationSeconds(data.duration),
            prevDirection: prev?.data.screenDir,
            prevLighting: prev?.data.lighting,
            prevScene: prev?.data.scene,
          });
          const sum = qcSummary(checks);
          const verdict = data.qcVerdict || "未检";
          return (
            <InspectorSection
              title="镜头质检"
              hint={`${verdict} · ${sum.ok} 过${sum.warn ? ` / ${sum.warn} 警告` : ""}${sum.missing ? ` / ${sum.missing} 缺失` : ""}`}
              open={qcOpen}
              onToggle={() => setQcOpen((o) => !o)}
            >
              <ul className="space-y-1.5">
                {checks.map((c) => (
                  <li key={c.key} className="flex items-start gap-2 text-[13px] leading-relaxed">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        c.status === "ok"
                          ? "bg-[var(--success-soft)] text-[var(--success)]"
                          : c.status === "warn"
                            ? "bg-[var(--warning-soft)] text-[var(--warning)]"
                            : "bg-[var(--danger-soft)] text-[var(--danger)]"
                      }`}
                    >
                      {c.status === "ok" ? "✓" : c.status === "warn" ? "!" : "✗"}
                    </span>
                    <span className="min-w-0">
                      <span className="font-medium">{c.label}</span>
                      <span className="text-[var(--dim)]"> · {c.hint}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs font-medium text-[var(--dim)]">看完生成片段下结论（重点看尾 2 秒和接缝）</p>
              <div className="mt-1.5 flex gap-1.5" role="group" aria-label="质检结论">
                {["通过", "需修复", "废弃"].map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-label={`质检结论：${v}`}
                    aria-pressed={verdict === v}
                    onClick={() => setData((d) => ({ ...d, qcVerdict: verdict === v ? "未检" : v }))}
                    className={`flex-1 rounded-full px-3 py-2 text-[13px] font-medium ${verdict === v ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                  >
                    {v}
                  </button>
                ))}
              </div>
              {verdict === "需修复" && (
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">修复只改一个变量（运镜/负面词/首帧选一），改多了不知道是哪处起作用。备注写在「更多设定 → 质检备注」。</p>
              )}
            </InspectorSection>
          );
        })()}

        {node.kind === "image" && (() => {
          const checks = imageConsistencyChecks(data, hasCardImage(node));
          const sum = qcSummary(checks);
          const hint = frameLinkHint(data, title);
          return (
            <InspectorSection
              title="一致性与首尾帧衔接"
              hint={`${data.frameRole || data.category || "用途未定"} · ${sum.ok}/${checks.length} 齐`}
              open={imageQcOpen}
              onToggle={() => setImageQcOpen((o) => !o)}
            >
              <ul className="space-y-1.5">
                {checks.map((c) => (
                  <li key={c.key} className="flex items-start gap-2 text-[13px] leading-relaxed">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        c.status === "ok"
                          ? "bg-[var(--success-soft)] text-[var(--success)]"
                          : c.status === "warn"
                            ? "bg-[var(--warning-soft)] text-[var(--warning)]"
                            : "bg-[var(--danger-soft)] text-[var(--danger)]"
                      }`}
                    >
                      {c.status === "ok" ? "✓" : c.status === "warn" ? "!" : "✗"}
                    </span>
                    <span className="min-w-0">
                      <span className="font-medium">{c.label}</span>
                      <span className="text-[var(--dim)]"> · {c.hint}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs font-medium text-[var(--dim)]">衔接提示{data.frameLink ? "" : "（草稿，写入后可改）"}</p>
              <p className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-[var(--surface-2)] p-2.5 text-[13px] leading-relaxed text-[var(--dim)]">{hint}</p>
              {!data.frameLink && (
                <button
                  type="button"
                  aria-label="把衔接提示草稿写入这张卡"
                  onClick={() => setData((d) => ({ ...d, frameLink: hint }))}
                  className="mt-2 w-full rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium"
                >
                  写入衔接提示
                </button>
              )}
            </InspectorSection>
          );
        })()}

        {ANIMATABLE_KINDS.includes(node.kind) && hasCardImage(node) && (
          <InspectorSection
            id={`inspector-anim-${node.id}`}
            title="图片动画"
            hint={animLabel(animSettingsOf(data)) ?? "推拉摇移 / 弹跳 / 呼吸…"}
            open={animOpen}
            onToggle={() => setAnimOpen((o) => !o)}
          >
            <ImageAnimSection
              node={node}
              title={title}
              data={data}
              onPatch={(patch) => setData((d) => ({ ...d, ...patch }))}
              showNotice={props.showNotice}
            />
          </InspectorSection>
        )}

        {node.kind === "lottie" && (
          <InspectorSection
            title="Lottie 动画"
            hint={lottieSummaryOf(data)}
            open={animOpen}
            onToggle={() => setAnimOpen((o) => !o)}
          >
            <LottieSection
              node={node}
              title={title}
              data={data}
              onPatch={(patch) => setData((d) => ({ ...d, ...patch }))}
              onPickLottie={props.onPickLottie}
              showNotice={props.showNotice}
            />
          </InspectorSection>
        )}

        {node.kind === "audio" && (() => {
          const dur = audioDurationOf(node);
          const fit = dialogueFit(data.transcript ?? "", dur);
          const db = parseVolumeDb(data.volume);
          return (
            <InspectorSection
              title="混音与时间轴"
              hint={`${data.category || "配音"}${db != null ? ` · ${db > 0 ? "+" : ""}${db}dB` : ""}${dur > 0 ? ` · ${formatDuration(dur)}` : ""}`}
              open={audioMixOpen}
              onToggle={() => setAudioMixOpen((o) => !o)}
            >
              <p className="text-[13px] leading-relaxed">{audioMixHint(data)}</p>
              {(data.transcript ?? "").trim() && (
                <p className={`mt-1.5 text-[13px] leading-relaxed ${fit.level === "over" ? "text-[var(--danger)]" : "text-[var(--dim)]"}`}>
                  台词{dur > 0 ? fit.hint : `约需 ${fit.speechSec} 秒说完，上传音频后自动对时长`}
                </p>
              )}
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
                在镜头检查器里把这张音频连到镜头，时间线音频轨、字幕 SRT 和剪辑清单会自动带上{data.startAt ? `（开始偏移 ${data.startAt} 秒）` : ""}。说话人/音量/淡入淡出/节拍点在「更多设定」里改。
              </p>
            </InspectorSection>
          );
        })()}

        {node.kind === "frame" && (
          <p className="mt-3 text-xs font-medium text-[var(--dim)]">
            分组内有 {props.memberCount} 张卡 · 拖框整组移动
          </p>
        )}
        {node.kind === "ui" && (
          <div className="mt-3">
            <p className="text-xs font-medium text-[var(--dim)]">
              {designSummary(parseDesign(data.uiDesign))} · 双击卡片也可打开
            </p>
            <button
              type="button"
              aria-label="打开 UI 设计编辑器"
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)]"
              onClick={props.onOpenUiDesign}
            >
              <LayoutDashboard size={16} /> 打开 UI 设计编辑器
            </button>
          </div>
        )}


      </div>
    </aside>
  );
}

/** Generate panel: opens only from the card top-bar 生成 icon.
 *  Instruction + orientation + the one generate button, with
 *  多版本 / 换到本卡 / 扩写提示词 as small options and the
 *  generation history below — everything generation in one place,
 *  nothing duplicated in the property panel. */
