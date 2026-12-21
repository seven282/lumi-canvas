import { api } from "../../api";
import { ICON_SIZE } from "../../lib/tokens";

import { ANGLE_DEFS } from "../../lib/generation-presets";
import { VIEW_PRESETS } from "../../lib/image-refine";
import { referencePayloadFor } from "../../lib/image-tools";
import { parseAnnotations } from "../../lib/image-hash-annotations";
import { type CanvasNode } from "../../lib/types";
import { type PatchBoard, patchOrRefetch } from "../../lib/board-patch";
import { attachGeneratedThumbnail } from "../../lib/generated-thumbnail";
import { Button, TileButton, ToggleChip } from "../ui/Button";
import { DialogHeader, DialogPanel, DialogShell } from "../ui/Dialog";
import { Input } from "../ui/Input";
import { Spinner } from "../ui/Feedback";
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
          subtitle={`${props.node.title || "主体"}${props.referenceNode ? ` · 参考转描述「${props.referenceNode.title || "定稿图"}」${parseAnnotations(props.referenceNode.data).length ? `（含 ${parseAnnotations(props.referenceNode.data).length} 处标注，拼进提示词）` : ""}` : " · 还没有参考图，建议先放定稿图"}`}
          onClose={props.onClose}
          closeLabel="关闭多角度生成"
        />
        <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="三视图预设">
          {VIEW_PRESETS.map((preset) => (
            <ToggleChip key={preset.key}  aria-label={`套用预设：${preset.label}（${preset.desc}）`}
              aria-pressed={preset.angleKeys.length === picked.length && preset.angleKeys.every((k) => picked.includes(k))}
              onClick={() => setPicked(preset.angleKeys)}
              active={preset.angleKeys.length === picked.length && preset.angleKeys.every((k) => picked.includes(k))} size="sm" className="py-1.5 text-label">
              {preset.label}
            </ToggleChip>
          ))}
        </div>
        <div className="mt-2.5 grid grid-cols-3 gap-2" role="group" aria-label="选择要生成的角度">
          {ANGLE_DEFS.map((def) => (
            <ToggleChip key={def.key}  aria-label={`生成${def.label}角度`} aria-pressed={picked.includes(def.key)} onClick={() => toggle(def.key)}
              active={picked.includes(def.key)} size="lg" className="rounded-card py-3 text-sm">
              {def.label}
            </ToggleChip>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-dim">每个角度生成一张卡，自动填进资产槽。</p>
        <div className="mt-4 flex gap-2">
          <Button variant="primary" className="flex-1"  aria-label="开始多角度生成" disabled={picked.length === 0}
            onClick={() => { props.onClose(); props.onRun(picked); }}
            >
            生成 {picked.length} 个角度
          </Button>
          {(props.node.kind === "character" || props.node.kind === "subject") && (
            <Button variant="ghost" className="flex-1"  aria-label="只建多角度资产槽不生成" onClick={() => { props.onClose(); props.onCreateSlots(); }}
              >
              只建资产槽
            </Button>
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
  invalidate: (reason: string) => void;
  patchBoard: PatchBoard;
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
    // Candidates live in generation history only (151): the
    // board did not change, so nothing refetches.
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
    const { node: placed, edge } = await api.placeGeneration({
      generationId: slot.generationId,
      x: Math.round(node.x + node.w + 64 + col * 300),
      y: Math.round(node.y + row * 370),
    });
    patchOrRefetch(props.patchBoard, props.invalidate, {
        nodes: [placed], edges: edge ? [edge] : [],
      });
    attachGeneratedThumbnail(placed.id, placed.imageBlobKey, placed.imageUrl,
      (patch) => patchOrRefetch(props.patchBoard, props.invalidate,
        { nodePatches: new Map([[placed.id, patch]]) }));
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
      const applied = await api.applyGeneration({
        generationId: slot.generationId,
        nodeId: node.id,
      });
      patchOrRefetch(props.patchBoard, props.invalidate, {
          nodePatches: new Map([[node.id, {
            imageUrl: applied.imageUrl, thumbUrl: null,
            imageBlobKey: applied.imageBlobKey, thumbBlobKey: null,
            updatedAt: applied.updatedAt,
          }]]),
        });
      attachGeneratedThumbnail(node.id, applied.imageBlobKey, applied.imageUrl,
        (patch) => patchOrRefetch(props.patchBoard, props.invalidate,
          { nodePatches: new Map([[node.id, patch]]) }));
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
          title={<><LayoutGrid size={ICON_SIZE.md} className="text-accent" />多版本挑选</>}
          subtitle={node.title || "未命名"}
          onClose={props.onClose}
          closeLabel="关闭多版本挑选"
        />

        <label
          className="mt-3 block text-xs font-medium text-dim"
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
          <span className="field-label">版本数</span>
          {([4, 9] as const).map((n) => (
            <ToggleChip
              key={n}
              aria-label={`生成 ${n} 版`}
              aria-pressed={count === n}
              disabled={running}
              onClick={() => setCount(n)}
              active={count === n} size="md" className="px-3.5 py-1.5 text-sm"
            >
              {n} 版
            </ToggleChip>
          ))}
          <span className="flex-1" />
          {running ? (
            <Button variant="ghost" className="gap-1"
              aria-label="取消多版本生成"
              onClick={() => {
                cancelRef.current = true;
              }}
            >
              <Square size={ICON_SIZE.xs} /> 取消
            </Button>
          ) : (
            <Button variant="primary"
              aria-label="开始多版本生成"
              onClick={() => void start()}
            >
              <Play size={ICON_SIZE.sm} />
              {slots.length > 0 ? "重新生成" : `生成 ${count} 版`}
            </Button>
          )}
        </div>

        {slots.length > 0 && (
          <>
            <p className="mt-3 text-xs text-dim" role="status">
              {running
                ? `生成中 ${doneCount}/${slots.length}，逐张排队…`
                : `已生成 ${doneCount}/${slots.length} 版，点一张选中`}
            </p>
            <p className="mt-1 text-xs text-dim">点候选图右下角「对比」选两版并排看，再选优放回。</p>
            {compareIds.length === 2 && (
              <div aria-label="两版候选并排对比" className="mt-2 grid grid-cols-2 gap-2 rounded-card bg-surface-2 p-2">
                {compareIds.map((ci) => {
                  const slot = slots[ci];
                  if (!slot?.imageUrl) return null;
                  return (
                    <figure key={ci} className="min-w-0">
                      <img src={slot.imageUrl} alt={`第 ${ci + 1} 版对比大图`} className="aspect-[4/5] w-full rounded-xl object-cover" loading="lazy" decoding="async" />
                      <figcaption className="mt-1.5 flex items-center gap-1.5">
                        <span className="flex-1 text-center text-xs font-medium">第 {ci + 1} 版{selected === ci ? " · 已选" : ""}</span>
                        <ToggleChip  aria-label={`对比后选第 ${ci + 1} 版`}
                          aria-pressed={selected === ci}
                          onClick={() => setSelected(ci)}
                          active={selected === ci} inactive="surface" size="xs" className="py-1.5 font-semibold text-xs">
                          选这版
                        </ToggleChip>
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            )}
            <div className="mt-2 grid grid-cols-3 gap-2">
              {slots.map((slot, i) => (
                <div key={i} className="relative">
                  <TileButton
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
                    variant="surface" className="w-full aspect-[4/5] rounded-card opacity-70"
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
                      <span className="flex h-full flex-col items-center justify-center gap-1.5 text-xs text-dim">
                        {slot.status === "error" ? (
                          <>
                            <RefreshCw size={ICON_SIZE.md} className="text-danger" />
                            失败，点重试
                          </>
                        ) : (
                          <>
                            {slot.status === "loading" ? (
                              <Spinner size={ICON_SIZE.md} className="text-accent" />
                            ) : (
                              <Loader2 size={ICON_SIZE.md} />
                            )}
                            {slot.status === "loading" ? "生成中…" : "排队中"}
                          </>
                        )}
                      </span>
                    )}
                  </TileButton>
                  <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full bg-overlay px-1.5 py-0.5 text-caption font-medium text-on-solid">
                    {i + 1}
                    {slot.placed ? " · 已放回" : ""}
                  </span>
                  {selected === i && slot.status === "done" && (
                    <span className="pointer-events-none absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-on-accent">
                      <Check size={ICON_SIZE.sm} />
                    </span>
                  )}
                  {slot.status === "done" && (
                    <ToggleChip
                      aria-label={`${compareIds.includes(i) ? "取消对比" : "加入对比"}第 ${i + 1} 版`}
                      aria-pressed={compareIds.includes(i)}
                      onClick={() => setCompareIds((prev) =>
                        prev.includes(i) ? prev.filter((x) => x !== i) : [...prev.slice(-1), i],
                      )}
                      active={compareIds.includes(i)} tone="selection" inactive="overlay" size="xs" className="absolute bottom-1.5 right-1.5 px-2 py-1 font-semibold text-caption"
                    >
                      对比
                    </ToggleChip>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="primary" className="flex-1"
                aria-label="把选中版本放回画布"
                disabled={selected == null || busyAction || running}
                onClick={() => void placeSelected()}
              >
                选中版放回画布
              </Button>
              {canApply && (
                <Button variant="ghost" className="flex-1"
                  aria-label="把选中版本设为本卡参考图"
                  disabled={selected == null || busyAction || running || props.locked}
                  title={props.locked ? "已锁定，先解锁" : undefined}
                  onClick={() => void applySelected()}
                >
                  {props.locked ? "已锁定" : "设为本卡参考图"}
                </Button>
              )}
              <Button variant="ghost" className="flex-1"
                aria-label="把全部候选版本放到画布"
                disabled={doneCount === 0 || busyAction || running}
                onClick={() => void placeAll()}
              >
                全部放到画布
              </Button>
            </div>
          </>
        )}
      </DialogPanel>
    </DialogShell>
  );
}
