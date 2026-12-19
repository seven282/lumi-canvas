// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.

import { copyText } from "../../lib/app-shared";
import { hasCardImage, isDraftFresh } from "../../lib/core";
import { KIND_META } from "../../lib/kind-meta";

import { INSPECTOR_DEFAULT_W, INSPECTOR_MAX_W, INSPECTOR_MIN_W } from "../../lib/prefs";

import { CARD_COLORS, tintOf } from "../../lib/tokens";
import { type CanvasNode, type FieldDef, type Kind } from "../../lib/types";
import { designSummary } from "../../lib/ui-design";

import { IconButton } from "../ui";

import { parseDesign } from "./UiDesign";
import { Copy, LayoutDashboard, X } from "lucide-react";
import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { FIELDS } from "../../lib/fields";

import { AudioMixSection } from "./inspector/AudioMixSection";
import { LottieInspectorSection } from "./inspector/LottieInspectorSection";
import { AnimInspectorSection } from "./inspector/AnimInspectorSection";
import { ImageQcSection } from "./inspector/ImageQcSection";
import { ShotQcSection } from "./inspector/ShotQcSection";
import { ShotFramesSection } from "./inspector/ShotFramesSection";
import { LockSection } from "./inspector/LockSection";
import { MoreFieldsSection } from "./inspector/MoreFieldsSection";
import { PropsSection } from "./inspector/PropsSection";
import { ShapeStyleSection } from "./inspector/ShapeStyleSection";
import { TextStyleSection } from "./inspector/TextStyleSection";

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

export interface InspectorProps {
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
}

export function Inspector(props: InspectorProps) {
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

        <TextStyleSection data={data} node={node} setData={setData} setTextStyleOpen={setTextStyleOpen} textStyleOpen={textStyleOpen} />
        <ShapeStyleSection data={data} node={node} setData={setData} setTextStyleOpen={setTextStyleOpen} textStyleOpen={textStyleOpen} />
        <PropsSection categoryField={categoryField} color={color} data={data} imageOptions={imageOptions} inputCls={inputCls} node={node} propsOpen={propsOpen} setColor={setColor} setData={setData} setPropsOpen={setPropsOpen} />
        <MoreFieldsSection moreFieldsOpen={moreFieldsOpen} renderField={renderField} secondaryFields={secondaryFields} secondaryFilled={secondaryFilled} setMoreFieldsOpen={setMoreFieldsOpen} />
        <LockSection data={data} flushSave={flushSave} imageOptions={imageOptions} inputCls={inputCls} lockOpen={lockOpen} locked={locked} node={node} nodeTitle={nodeTitle} props={props} setData={setData} setLockOpen={setLockOpen} />
        <ShotFramesSection data={data} imageOptions={imageOptions} inputCls={inputCls} node={node} nodeTitle={nodeTitle} props={props} setData={setData} setShotExtraOpen={setShotExtraOpen} shotExtraOpen={shotExtraOpen} title={title} />
        <ShotQcSection data={data} node={node} props={props} qcOpen={qcOpen} setData={setData} setQcOpen={setQcOpen} />
        <ImageQcSection data={data} imageQcOpen={imageQcOpen} node={node} setData={setData} setImageQcOpen={setImageQcOpen} title={title} />
        <AnimInspectorSection animOpen={animOpen} data={data} node={node} props={props} setAnimOpen={setAnimOpen} setData={setData} title={title} />
        <LottieInspectorSection animOpen={animOpen} data={data} node={node} props={props} setAnimOpen={setAnimOpen} setData={setData} title={title} />
        <AudioMixSection audioMixOpen={audioMixOpen} data={data} node={node} setAudioMixOpen={setAudioMixOpen} />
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
