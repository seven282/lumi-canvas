// UI generation dialog + prototype preview (v1.2.4 split from
// UiDesign.tsx): one-sentence AI generation creating a UI card,
// and the Figma-Present style prototype player. The editor itself
// stays in UiDesign.tsx; old imports are re-exported from there.
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, Sparkles, Wand2, X } from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../../server/src/actions";

import { api } from "../../api";
import { IconButton, ScrollRow, Select, Spinner, useDialogKeyboard } from "../ui";
import { defaultDesign, FRAME_PRESETS, parseDesign, THEME_PRESETS, type UiDesign } from "../../lib/ui-design";
import { UiElementView } from "./UiPreview";

const FIELDS = actionFields<typeof Actions>();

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
  const dialogRef = useDialogKeyboard(props.onClose);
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
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="AI 生成 UI 界面"
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 p-3 sm:items-center"
      onPointerDown={(e) => { if (e.target === e.currentTarget) props.onClose(); }}>
      <div className="dialog-in w-full max-w-[480px] r-xl bg-[var(--surface)] p-5 shadow-[var(--shadow-panel)]">
        <div className="flex items-center gap-2">
          <Sparkles size={19} className="text-[var(--accent)]" />
          <h2 className="flex-1 text-base font-semibold">AI 生成 UI 界面</h2>
          <IconButton type="button" aria-label="关闭 AI 生成" onClick={props.onClose}>
            <X size={16} />
          </IconButton>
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
            <Select aria-label="画板尺寸" className={inputCls} value={preset} onChange={(e) => setPreset(e.target.value)}>
              {FRAME_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            </Select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--dim)]">
            主题
            <Select aria-label="主题" className={inputCls} value={theme} onChange={(e) => setTheme(e.target.value)}>
              {THEME_PRESETS.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </Select>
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
  const dialogRef = useDialogKeyboard(props.onClose);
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
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={`原型预览：${screen.title}`}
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
        <ScrollRow label="全部画板" regionLabel="全部画板" tone="dark" size="sm" contentClassName="items-center gap-1.5 pb-1">
          {props.screens.map((s) => (
            <button key={s.nodeId} type="button"
              aria-label={`原型切到画板「${s.title || "UI 画板"}」`}
              aria-pressed={s.nodeId === currentId}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[13px] font-medium ${s.nodeId === currentId ? "bg-[var(--accent)] text-white" : "bg-white/10"}`}
              onClick={() => go(s.nodeId)}>
              {s.title || "UI 画板"}
            </button>
          ))}
        </ScrollRow>
        {hotspots.length === 0 && outgoing.length === 0 && (
          <p className="pt-1 text-center text-xs leading-relaxed text-white/55">
            还没有流程：在 UI 编辑器里选中按钮设置「点击跳转」，或在画布上用连线把两张 UI 画板连起来。
          </p>
        )}
      </footer>
    </div>
  );
}
