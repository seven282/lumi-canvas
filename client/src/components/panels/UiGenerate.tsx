// UI generation dialog + prototype preview (v1.2.4 split from
// UiDesign.tsx): one-sentence AI generation creating a UI card,
// and the Figma-Present style prototype player. The editor itself
// stays in UiDesign.tsx; old imports are re-exported from there.
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, Sparkles, Wand2, X } from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../../server/src/actions";

import { api } from "../../api";
import { Button, DialogHeader, DialogPanel, IconButton, ScrollRow, Select, Spinner, useDialogKeyboard, Textarea, Pressable, ToggleChip } from "../ui";
import { defaultDesign, FRAME_PRESETS, THEME_PRESETS, type UiDesign } from "../../lib/ui-design";
import { parseDesign } from "../../lib/ui-design-io";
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
  const [instructionError, setInstructionError] = useState("");
  const dialogRef = useDialogKeyboard(props.onClose);
  const examples = ["健康 App 首页，iOS 风格，大标题加步数卡和趋势图", "记账 App 首页，iOS 深色，本月支出图表", "小鹿表情包商店，iOS 浅色，分组列表加标签栏"];
  const run = async () => {
    if (busy) return;
    if (!instruction.trim()) {
      setInstructionError("先写一句界面描述，再生成");
      return;
    }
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
  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="AI 生成 UI 界面"
      className="fixed inset-0 z-stage flex items-end justify-center bg-[var(--overlay-soft)] p-3 sm:items-center"
      onPointerDown={(e) => { if (e.target === e.currentTarget) props.onClose(); }}>
      <DialogPanel label="AI 生成 UI 界面" size="lg" scroll maxHeight="92%">
        <DialogHeader
          title={
            <>
              <Sparkles size={19} className="shrink-0 text-[var(--accent)]" />
              AI 生成 UI 界面
            </>
          }
          onClose={props.onClose}
          closeLabel="关闭 AI 生成"
        />
        <label className="mt-4 flex flex-col gap-1.5 text-xs font-medium text-[var(--dim)]">
          一句话描述界面
          <Textarea variant="compact" {...FIELDS.generateUiDesign.instruction} aria-label="界面描述" rows={3} value={instruction} placeholder="如：健康 App 首页，iOS 风格，大标题、步数卡、趋势图、底部标签栏" error={instructionError || undefined} onChange={(e) => { setInstruction(e.target.value); setInstructionError(""); }} />
        </label>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {examples.map((ex) => (
            <Button variant="ghost" size="sm" key={ex}  aria-label={`示例：${ex}`}
              onClick={() => setInstruction(ex)}>
              {ex}
            </Button>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--dim)]">
            画板尺寸
            <Select variant="compact" aria-label="画板尺寸" value={preset} onChange={(e) => setPreset(e.target.value)}>
              {FRAME_PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
            </Select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--dim)]">
            主题
            <Select variant="compact" aria-label="主题" value={theme} onChange={(e) => setTheme(e.target.value)}>
              {THEME_PRESETS.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </Select>
          </label>
        </div>
        <Button variant="primary" className="mt-5 w-full"  aria-label="开始生成 UI" disabled={busy}
          onClick={() => void run()}>
          {busy ? <Spinner size={16} /> : <Wand2 size={16} />}
          {busy ? "生成中…" : "生成界面"}
        </Button>
        <p className="mt-3 text-center text-xs text-[var(--dim)]">默认按 iOS 规范 + 去 AI 味生成（大标题 / 语义色 / 安全区 / 标签栏，禁紫蓝渐变、emoji 图标、三等分卡），生成后点卡顶栏打开编辑器继续改，令牌页可视化调色。</p>
      </DialogPanel>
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
      className="fixed inset-0 z-stage flex flex-col bg-[var(--stage)] text-[var(--on-solid)]">
      <header className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-safe-offset-3">
        <IconButton  aria-label="原型返回上一屏" disabled={stack.length <= 1}
          variant="overlay" className="justify-center"
          onClick={() => setStack((prev) => prev.slice(0, -1))}>
          <ChevronLeft size={18} />
        </IconButton>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold" title={screen.title || design.name} data-i18n-ignore={screen.title ? true : undefined}>{screen.title || design.name}</p>
          <p className="truncate text-xs text-[var(--on-solid-faint)]">
            原型预览 · 第 {stack.length} 屏{hotspots.length > 0 ? ` · ${hotspots.length} 个可点区域（蓝框）` : " · 还没设置点击跳转"}
          </p>
        </div>
        <Button  aria-label="在画布上定位当前画板"
          variant="overlay" size="md" className="py-2 text-label"
          onClick={() => props.onLocate(screen.nodeId)}>
          定位画板
        </Button>
        <IconButton  aria-label="关闭原型预览"
          variant="overlay" className="justify-center"
          onClick={props.onClose}>
          <X size={17} />
        </IconButton>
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
              <Pressable key={el.id}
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
            <span className="text-xs text-[var(--on-solid-faint)]">流程连线</span>
            {outgoing.map((e, i) => (
              <Button key={i}
                aria-label={`沿连线去「${titleOf(e.toId)}」`}
                variant="overlay" size="sm" className="py-1.5 text-label"
                onClick={() => go(e.toId)}>
                {e.label ? `${e.label} → ` : "→ "}{titleOf(e.toId)}
              </Button>
            ))}
          </div>
        )}
        <ScrollRow label="全部画板" regionLabel="全部画板" tone="dark" size="sm" contentClassName="items-center gap-1.5 pb-1">
          {props.screens.map((s) => (
            <ToggleChip key={s.nodeId}
              aria-label={`原型切到画板「${s.title || "UI 画板"}」`}
              aria-pressed={s.nodeId === currentId}
              active={s.nodeId === currentId} tone="overlay" inactive="overlay" size="sm" className="shrink-0 py-1.5 text-label"
              onClick={() => go(s.nodeId)}>
              {s.title || "UI 画板"}
            </ToggleChip>
          ))}
        </ScrollRow>
        {hotspots.length === 0 && outgoing.length === 0 && (
          <p className="pt-1 text-center text-xs leading-relaxed text-[var(--on-solid-faint)]">
            还没有流程，给按钮设跳转或连线画板。
          </p>
        )}
      </footer>
    </div>
  );
}
