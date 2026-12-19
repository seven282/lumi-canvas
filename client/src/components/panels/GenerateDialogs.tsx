// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../../api";

import { ANGLE_DEFS } from "../../lib/core";
import { VIEW_PRESETS } from "../../lib/image-refine";
import { parseAnnotations, referencePayloadFor } from "../../lib/image-tools";
import { type CanvasNode } from "../../lib/types";
import { DialogHeader, DialogPanel, DialogShell, Input, Spinner } from "../ui";
import { Check, LayoutGrid, Loader2, Play, RefreshCw, Square } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { FIELDS } from "../../lib/fields";

// ---- Round 4 components: AI story project / variant picker /
// image editor / trash-activity-backup panel ----

export { StoryProjectDialog } from "./StoryProjectDialog";

export interface VariantSlot {
  status: "waiting" | "loading" | "done" | "error";
  generationId?: number;
  imageUrl?: string;
  placed?: boolean;
}


export { BatchEditDialog } from "./BatchEditDialog";

export function MultiAngleDialog(props: {
  node: CanvasNode;
  referenceNode: CanvasNode | null;
  onClose: () => void;
  onCreateSlots: () => void;
  onRun: (angleKeys: string[]) => void;
}) {
  const [picked, setPicked] = useState<string[]>(["front", "side", "back"]);
  const toggle = (key: string) =>
    setPicked((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel label={`多角度生成：${props.node.title || "主体"}`}>
        <DialogHeader
          title="多角度生成"
          subtitle={`${props.node.title || "主体"}${props.referenceNode ? ` · 带参考图「${props.referenceNode.title || "定稿图"}」${parseAnnotations(props.referenceNode.data).length ? `（含 ${parseAnnotations(props.referenceNode.data).length} 处标注，生成时自动带上）` : ""}` : " · 还没有参考图，建议先放定稿图"}`}
          onClose={props.onClose}
          closeLabel="关闭多角度生成"
        />
        <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="三视图预设">
          {VIEW_PRESETS.map((preset) => (
            <button key={preset.key} type="button" aria-label={`套用预设：${preset.label}（${preset.desc}）`}
              aria-pressed={preset.angleKeys.length === picked.length && preset.angleKeys.every((k) => picked.includes(k))}
              onClick={() => setPicked(preset.angleKeys)}
              className={`rounded-full px-3 py-1.5 text-[13px] font-medium ${preset.angleKeys.length === picked.length && preset.angleKeys.every((k) => picked.includes(k)) ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}>
              {preset.label}
            </button>
          ))}
        </div>
        <div className="mt-2.5 grid grid-cols-3 gap-2" role="group" aria-label="选择要生成的角度">
          {ANGLE_DEFS.map((def) => (
            <button key={def.key} type="button" aria-label={`生成${def.label}角度`} aria-pressed={picked.includes(def.key)} onClick={() => toggle(def.key)}
              className={`rounded-2xl px-3 py-3 text-sm font-medium ${picked.includes(def.key) ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}>
              {def.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">每个角度单独生成一张卡落到画布，正面/侧面/背面/表情集会自动填进资产槽。生成中可在顶部进度条取消。</p>
        <div className="mt-4 flex gap-2">
          <button type="button" aria-label="开始多角度生成" disabled={picked.length === 0}
            onClick={() => { props.onClose(); props.onRun(picked); }}
            className="flex-1 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50">
            生成 {picked.length} 个角度
          </button>
          {(props.node.kind === "character" || props.node.kind === "subject") && (
            <button type="button" aria-label="只建多角度资产槽不生成" onClick={() => { props.onClose(); props.onCreateSlots(); }}
              className="flex-1 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium">
              只建资产槽
            </button>
          )}
        </div>
      </DialogPanel>
    </DialogShell>
  );
}

export function VariantPicker(props: {
  node: CanvasNode;
  referenceNode: CanvasNode | null;
  initialInstruction: string;
  locked: boolean;
  onClose: () => void;
  showNotice: (t: string) => void;
  invalidate: () => void;
  onPlaced: (id: number) => void;
}) {
  const { node } = props;
  const [instruction, setInstruction] = useState(props.initialInstruction);
  const [count, setCount] = useState<4 | 9>(9);
  const [slots, setSlots] = useState<VariantSlot[]>([]);
  const [running, setRunning] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [busyAction, setBusyAction] = useState(false);
  const cancelRef = useRef(false);
  const doneCount = slots.filter((s) => s.status === "done").length;

  const runOne = useCallback(
    async (index: number) => {
      setSlots((prev) =>
        prev.map((s, i) => (i === index ? { ...s, status: "loading" } : s)),
      );
      try {
        const r = await api.generateVariant({
          sourceNodeId: node.id,
          instruction: instruction.trim(),
          variantIndex: index,
          reference: await referencePayloadFor(props.referenceNode),
        });
        setSlots((prev) =>
          prev.map((s, i) =>
            i === index
              ? {
                  status: "done",
                  generationId: r.generationId,
                  imageUrl: r.imageUrl,
                }
              : s,
          ),
        );
        setSelected((cur) => cur ?? index);
        return true;
      } catch {
        setSlots((prev) =>
          prev.map((s, i) => (i === index ? { status: "error" } : s)),
        );
        return false;
      }
    },
    [node.id, instruction, props.referenceNode],
  );

  const start = async () => {
    if (running) return;
    cancelRef.current = false;
    setSelected(null);
    setCompareIds([]);
    setSlots(
      Array.from({ length: count }, () => ({ status: "waiting" as const })),
    );
    setRunning(true);
    let ok = 0;
    for (let i = 0; i < count; i++) {
      if (cancelRef.current) break;
      if (await runOne(i)) ok += 1;
    }
    setRunning(false);
    props.invalidate();
    props.showNotice(
      cancelRef.current
        ? `已取消，生成了 ${ok} 版候选`
        : `生成了 ${ok}/${count} 版，点一张选中再放回画布`,
    );
  };

  const placeSlot = async (index: number, gridIndex: number) => {
    const slot = slots[index];
    if (!slot?.generationId || slot.placed) return;
    const col = gridIndex % 3;
    const row = Math.floor(gridIndex / 3);
    const { node: placed } = await api.placeGeneration({
      generationId: slot.generationId,
      x: Math.round(node.x + node.w + 64 + col * 300),
      y: Math.round(node.y + row * 370),
    });
    setSlots((prev) =>
      prev.map((s, i) => (i === index ? { ...s, placed: true } : s)),
    );
    return placed;
  };

  const placeSelected = async () => {
    if (selected == null || busyAction) return;
    setBusyAction(true);
    try {
      const placedCount = slots.filter((s) => s.placed).length;
      const placed = await placeSlot(selected, placedCount);
      props.invalidate();
      if (placed) {
        props.onPlaced(placed.id);
        props.showNotice("选中的版本已放回画布");
      }
    } catch {
      props.showNotice("放回画布失败，请再试一次");
    } finally {
      setBusyAction(false);
    }
  };

  const placeAll = async () => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      let grid = slots.filter((s) => s.placed).length;
      let lastId: number | null = null;
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        if (slot?.status === "done" && !slot.placed) {
          const placed = await placeSlot(i, grid);
          grid += 1;
          if (placed) lastId = placed.id;
        }
      }
      props.invalidate();
      if (lastId != null) props.onPlaced(lastId);
      props.showNotice("候选版本已全部排到画布上，慢慢挑");
      props.onClose();
    } catch {
      props.showNotice("放回画布失败，请再试一次");
    } finally {
      setBusyAction(false);
    }
  };

  const applySelected = async () => {
    if (selected == null || busyAction) return;
    const slot = slots[selected];
    if (!slot?.generationId) return;
    setBusyAction(true);
    try {
      await api.applyGeneration({
        generationId: slot.generationId,
        nodeId: node.id,
      });
      props.invalidate();
      props.showNotice("已设为这张卡的参考图");
      props.onClose();
    } catch {
      props.showNotice("设置失败，请再试一次");
    } finally {
      setBusyAction(false);
    }
  };

  const canApply = node.kind === "character" || node.kind === "image";

  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel label={`多版本生成挑选：${node.title || "未命名"}`} size="xl" scroll maxHeight="90%">
        <DialogHeader
          title={<><LayoutGrid size={19} className="text-[var(--accent)]" />多版本挑选</>}
          subtitle={node.title || "未命名"}
          onClose={props.onClose}
          closeLabel="关闭多版本挑选"
        />

        <label
          className="mt-3 block text-xs font-medium text-[var(--dim)]"
          htmlFor="variant-instruction"
        >
          {node.kind === "character" ? "想要的表情 / 动作" : "补充要求（可选）"}
        </label>
        <Input
          id="variant-instruction"
          aria-label="多版本生成补充要求"
          className="mt-1"
          {...FIELDS.generateVariant.instruction}
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder={
            node.kind === "character"
              ? "如：挥手打招呼，开心跳起来"
              : "如：夜景，暖色灯光"
          }
        />
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--dim)]">版本数</span>
          {([4, 9] as const).map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`生成 ${n} 版`}
              aria-pressed={count === n}
              disabled={running}
              onClick={() => setCount(n)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium disabled:opacity-50 ${
                count === n
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "bg-[var(--surface-2)]"
              }`}
            >
              {n} 版
            </button>
          ))}
          <span className="flex-1" />
          {running ? (
            <button
              type="button"
              aria-label="取消多版本生成"
              onClick={() => {
                cancelRef.current = true;
              }}
              className="flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-3.5 py-2 text-sm font-medium"
            >
              <Square size={13} /> 取消
            </button>
          ) : (
            <button
              type="button"
              aria-label="开始多版本生成"
              onClick={() => void start()}
              className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]"
            >
              <Play size={14} />
              {slots.length > 0 ? "重新生成" : `生成 ${count} 版`}
            </button>
          )}
        </div>

        {slots.length > 0 && (
          <>
            <p className="mt-3 text-xs text-[var(--dim)]" role="status">
              {running
                ? `生成中 ${doneCount}/${slots.length}，逐张排队…`
                : `已生成 ${doneCount}/${slots.length} 版，点一张选中`}
            </p>
            <p className="mt-1 text-xs text-[var(--dim)]">点候选图右下角「对比」选两版并排看，再选优放回。</p>
            {compareIds.length === 2 && (
              <div aria-label="两版候选并排对比" className="mt-2 grid grid-cols-2 gap-2 rounded-2xl bg-[var(--surface-2)] p-2">
                {compareIds.map((ci) => {
                  const slot = slots[ci];
                  if (!slot?.imageUrl) return null;
                  return (
                    <figure key={ci} className="min-w-0">
                      <img src={slot.imageUrl} alt={`第 ${ci + 1} 版对比大图`} className="aspect-[4/5] w-full rounded-xl object-cover" loading="lazy" decoding="async" />
                      <figcaption className="mt-1.5 flex items-center gap-1.5">
                        <span className="flex-1 text-center text-xs font-medium">第 {ci + 1} 版{selected === ci ? " · 已选" : ""}</span>
                        <button type="button" aria-label={`对比后选第 ${ci + 1} 版`}
                          aria-pressed={selected === ci}
                          onClick={() => setSelected(ci)}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold ${selected === ci ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)]"}`}>
                          选这版
                        </button>
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            )}
            <div className="mt-2 grid grid-cols-3 gap-2">
              {slots.map((slot, i) => (
                <div key={i} className="relative">
                  <button
                    type="button"
                    aria-label={
                      slot.status === "done"
                        ? `选中第 ${i + 1} 版${slot.placed ? "（已放回画布）" : ""}`
                        : slot.status === "error"
                          ? `第 ${i + 1} 版生成失败，点击重试`
                          : `第 ${i + 1} 版生成中`
                    }
                    aria-pressed={selected === i}
                    disabled={slot.status === "waiting" || slot.status === "loading"}
                    onClick={() => {
                      if (slot.status === "error") {
                        void runOne(i);
                      } else {
                        setSelected(i);
                      }
                    }}
                    className="block aspect-[4/5] w-full overflow-hidden rounded-2xl bg-[var(--surface-2)] disabled:opacity-70"
                    style={{
                      boxShadow:
                        selected === i
                          ? "0 0 0 2.5px var(--accent)"
                          : undefined,
                    }}
                  >
                    {slot.status === "done" && slot.imageUrl ? (
                      <img
                        src={slot.imageUrl}
                        alt={`第 ${i + 1} 版候选图`}
                        className="h-full w-full object-cover"
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <span className="flex h-full flex-col items-center justify-center gap-1.5 text-xs text-[var(--dim)]">
                        {slot.status === "error" ? (
                          <>
                            <RefreshCw size={16} className="text-[var(--danger)]" />
                            失败，点重试
                          </>
                        ) : (
                          <>
                            {slot.status === "loading" ? (
                              <Spinner size={16} className="text-[var(--accent)]" />
                            ) : (
                              <Loader2 size={16} />
                            )}
                            {slot.status === "loading" ? "生成中…" : "排队中"}
                          </>
                        )}
                      </span>
                    )}
                  </button>
                  <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[11px] font-medium text-white">
                    {i + 1}
                    {slot.placed ? " · 已放回" : ""}
                  </span>
                  {selected === i && slot.status === "done" && (
                    <span className="pointer-events-none absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]">
                      <Check size={14} />
                    </span>
                  )}
                  {slot.status === "done" && (
                    <button
                      type="button"
                      aria-label={`${compareIds.includes(i) ? "取消对比" : "加入对比"}第 ${i + 1} 版`}
                      aria-pressed={compareIds.includes(i)}
                      onClick={() => setCompareIds((prev) =>
                        prev.includes(i) ? prev.filter((x) => x !== i) : [...prev.slice(-1), i],
                      )}
                      className={`absolute bottom-1.5 right-1.5 rounded-full px-2 py-1 text-[11px] font-semibold ${compareIds.includes(i) ? "bg-[var(--selection)] text-white" : "bg-black/55 text-white"}`}
                      style={{ minHeight: 0 }}
                    >
                      对比
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                aria-label="把选中版本放回画布"
                disabled={selected == null || busyAction || running}
                onClick={() => void placeSelected()}
                className="flex-1 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
              >
                选中版放回画布
              </button>
              {canApply && (
                <button
                  type="button"
                  aria-label="把选中版本设为本卡参考图"
                  disabled={selected == null || busyAction || running || props.locked}
                  title={props.locked ? "已锁定，先解锁" : undefined}
                  onClick={() => void applySelected()}
                  className="flex-1 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium disabled:opacity-50"
                >
                  {props.locked ? "已锁定" : "设为本卡参考图"}
                </button>
              )}
              <button
                type="button"
                aria-label="把全部候选版本放到画布"
                disabled={doneCount === 0 || busyAction || running}
                onClick={() => void placeAll()}
                className="flex-1 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium disabled:opacity-50"
              >
                全部放到画布
              </button>
            </div>
          </>
        )}
      </DialogPanel>
    </DialogShell>
  );
}
