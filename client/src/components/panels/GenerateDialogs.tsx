// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../../api";

import { ANGLE_DEFS, batchTags, parseTags } from "../../lib/core";
import { COLOR_MARKS, batchRenameTitles, batchResizePatches, colorMarkPatches, type BatchResizeMode } from "../../lib/batch-edit";
import { CARD_COLORS } from "../../lib/tokens";
import { referencePayloadFor } from "../../lib/image-tools";
import { tagsOf } from "../../lib/node-utils";
import { suggestedBatchTags } from "../../lib/smart-assets";
import { collectionPatches } from "../../lib/collections";
import { type BatchDialogMode, type CanvasNode } from "../../lib/types";
import { Chip, DialogHeader, DialogPanel, DialogShell, Input, Spinner } from "../ui";
import { useMutation } from "@tanstack/react-query";
import { Bot, Check, LayoutGrid, Loader2, Play, RefreshCw, Sparkles, Square } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { FIELDS } from "../../lib/fields";

// ---- Round 4 components: AI story project / variant picker /
// image editor / trash-activity-backup panel ----

export function StoryProjectDialog(props: {
  onClose: () => void;
  showNotice: (t: string) => void;
  onCreated: (id: number, name: string, nodeCount: number) => void;
}) {
  const [story, setStory] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const create = useMutation({
    mutationFn: () =>
      api.createProjectFromStory({ story: story.trim(), name: name.trim() }),
    onSuccess: ({ id, name: createdName, nodeCount }) =>
      props.onCreated(id, createdName, nodeCount),
    onError: (e) =>
      setError(
        e instanceof Error ? e.message : "AI 建项目失败，请再试一次",
      ),
  });
  const examples = [
    "一只怕黑的小鹿在雨夜给迷路的小女孩送伞，最后发现星星一直陪着它",
    "外卖员在除夕夜送最后一单，意外帮一家人团聚",
    "机器人管家学会做奶奶的拿手菜，家里人从嫌弃到感动",
  ];
  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel label="一句话 AI 建项目" size="lg" scroll roomy maxHeight="88%">
        <DialogHeader
          title={<><Bot size={19} className="text-[var(--accent)]" />一句话 AI 建项目</>}
          onClose={props.onClose}
          closeLabel="关闭一句话建项目"
        />
        <label
          className="mt-4 block text-xs font-medium text-[var(--dim)]"
          htmlFor="story-input"
        >
          剧情梗概
        </label>
        <textarea
          id="story-input"
          aria-label="剧情梗概"
          className="mt-1 w-full rounded-2xl border border-transparent bg-[var(--surface-2)] px-3.5 py-3 text-sm leading-relaxed outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]"
          rows={4}
          {...FIELDS.createProjectFromStory.story}
          value={story}
          onChange={(e) => {
            setStory(e.target.value);
            setError("");
          }}
          placeholder="如：一只怕黑的小鹿在雨夜给迷路的小女孩送伞，最后发现星星一直陪着它"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {examples.map((ex) => (
            <button
              key={ex}
              type="button"
              aria-label={`用示例梗概：${ex}`}
              onClick={() => setStory(ex)}
              className="rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--dim)] hover:text-[var(--text)]"
            >
              {ex.slice(0, 18)}…
            </button>
          ))}
        </div>
        <label
          className="mt-3 block text-xs font-medium text-[var(--dim)]"
          htmlFor="story-name"
        >
          项目名（可选）
        </label>
        <Input
          id="story-name"
          aria-label="项目名可选"
          className="mt-1"
          {...FIELDS.createProjectFromStory.name}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="如：小鹿雨夜送伞"
        />
        {error && <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
        <button
          type="button"
          aria-label="AI 生成项目"
          disabled={create.isPending || story.trim().length < 4}
          onClick={() => {
            if (story.trim().length < 4) {
              setError("梗概太短了，多写一点剧情再生成");
              return;
            }
            create.mutate();
          }}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          {create.isPending ? (
            <>
              <Spinner size={16} />
              AI 正在拆人物和分镜，稍等…
            </>
          ) : (
            <>
              <Sparkles size={16} /> 生成人物与分镜项目
            </>
          )}
        </button>
      </DialogPanel>
    </DialogShell>
  );
}

export interface VariantSlot {
  status: "waiting" | "loading" | "done" | "error";
  generationId?: number;
  imageUrl?: string;
  placed?: boolean;
}


export function BatchEditDialog(props: {
  mode: BatchDialogMode;
  nodes: CanvasNode[];
  /** Existing collection names on this board （收藏夹）. */
  collections?: string[];
  onClose: () => void;
  onApply: (updates: { id: number; title?: string; data?: Record<string, string>; color?: "orange" | "lime" | "blue" | "rose" | "violet" | "sand" | "teal" | "indigo"; w?: number; h?: number }[]) => void;
}) {
  const [prefix, setPrefix] = useState("");
  const [suffix, setSuffix] = useState("");
  const [start, setStart] = useState(1);
  const [step, setStep] = useState(1);
  const [pad, setPad] = useState(2);
  const [renameMode, setRenameMode] = useState<"prefix" | "append">("prefix");
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [addTags, setAddTags] = useState("");
  const [removeTags, setRemoveTags] = useState("");
  const [collectionName, setCollectionName] = useState("");
  const [colorKey, setColorKey] = useState<string>("rose");
  const [resizeMode, setResizeMode] = useState<BatchResizeMode>("scale");
  const [resizeValue, setResizeValue] = useState(120);
  const titles = batchRenameTitles(props.nodes.map((n) => n.title), {
    prefix, start, find, replace, suffix, step, pad, mode: renameMode,
  });
  const resized = batchResizePatches(props.nodes, { mode: resizeMode, value: resizeValue });
  const titleOf = props.mode === "rename" ? "批量重命名"
    : props.mode === "collection" ? "加入收藏夹"
    : props.mode === "color" ? "颜色标记"
    : props.mode === "resize" ? "尺寸批量调整" : "批量打标签";
  const inputCls = "w-full rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]";
  const apply = () => {
    if (props.mode === "rename") {
      props.onApply(props.nodes.map((n, i) => ({ id: n.id, title: titles[i] ?? n.title })));
    } else if (props.mode === "collection") {
      props.onApply(collectionPatches(props.nodes, collectionName));
    } else if (props.mode === "color") {
      props.onApply(colorMarkPatches(props.nodes, colorKey) as { id: number; color: "orange" | "lime" | "blue" | "rose" | "violet" | "sand" | "teal" | "indigo" }[]);
    } else if (props.mode === "resize") {
      props.onApply(resized);
    } else {
      const add = parseTags(addTags);
      const remove = parseTags(removeTags);
      props.onApply(props.nodes.map((n) => ({
        id: n.id,
        data: { ...n.data, tags: batchTags(tagsOf(n), add, remove).join(" ") },
      })));
    }
    props.onClose();
  };
  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel label={titleOf}>
        <DialogHeader
          title={titleOf}
          subtitle={`已选 ${props.nodes.length} 张卡`}
          onClose={props.onClose}
          closeLabel="关闭批量编辑"
        />
        {props.mode === "rename" ? (
          <div className="mt-4 space-y-2.5">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="重命名方式">
              <Chip label="前缀加编号" ariaLabel="重命名方式：前缀加编号" pressed={renameMode === "prefix"} onClick={() => setRenameMode("prefix")} />
              <Chip label="原名加编号" ariaLabel="重命名方式：保留原名加编号" pressed={renameMode === "append"} onClick={() => setRenameMode("append")} />
            </div>
            <div className="flex gap-2">
              <input aria-label="新名前缀" value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="前缀，如：小鹿表情" disabled={renameMode === "append"} className={`${inputCls} min-w-0 flex-1 disabled:opacity-50`} />
              <input aria-label="新名后缀" value={suffix} onChange={(e) => setSuffix(e.target.value)} placeholder="后缀，如：定稿" className={`${inputCls} min-w-0 flex-1`} />
            </div>
            <div className="flex gap-2">
              <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">起始编号
                <input aria-label="起始编号" type="number" min={0} max={999} value={start} onChange={(e) => setStart(Number(e.target.value) || 0)} className={inputCls} />
              </label>
              <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">步长
                <input aria-label="编号步长" type="number" min={1} max={99} value={step} onChange={(e) => setStep(Math.max(1, Number(e.target.value) || 1))} className={inputCls} />
              </label>
              <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">位数
                <input aria-label="编号位数" type="number" min={1} max={6} value={pad} onChange={(e) => setPad(Math.min(6, Math.max(1, Number(e.target.value) || 2)))} className={inputCls} />
              </label>
            </div>
            <p className="text-xs text-[var(--dim)]">或者用查找替换（填了查找就按替换走）：</p>
            <div className="flex gap-2">
              <input aria-label="查找文字" value={find} onChange={(e) => setFind(e.target.value)} placeholder="查找" className={`${inputCls} min-w-0 flex-1`} />
              <input aria-label="替换文字" value={replace} onChange={(e) => setReplace(e.target.value)} placeholder="替换为" className={`${inputCls} min-w-0 flex-1`} />
            </div>
            <ul className="max-h-36 space-y-1 overflow-y-auto rounded-2xl bg-[var(--surface-2)] p-3 text-[13px]">
              {props.nodes.slice(0, 8).map((n, i) => (
                <li key={n.id} className="truncate"><span className="text-[var(--dim)]">{n.title || "未命名"}</span> → {titles[i]}</li>
              ))}
              {props.nodes.length > 8 && <li className="text-[var(--dim)]">…共 {props.nodes.length} 张</li>}
            </ul>
          </div>
        ) : props.mode === "color" ? (
          <div className="mt-4 space-y-2.5">
            <div className="flex flex-wrap gap-2" role="group" aria-label="颜色标记选择">
              {COLOR_MARKS.map((mark) => (
                <button key={mark.key} type="button"
                  aria-label={`颜色标记：${mark.label}`}
                  aria-pressed={colorKey === mark.key}
                  title={mark.label}
                  onClick={() => setColorKey(mark.key)}
                  className={`flex h-11 w-11 items-center justify-center rounded-full text-xs font-semibold text-white ${colorKey === mark.key ? "ring-2 ring-[var(--selection)] ring-offset-2 ring-offset-[var(--surface)]" : ""}`}
                  style={{ background: CARD_COLORS[mark.key] }}>
                  {mark.label}
                </button>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-[var(--dim)]">颜色点显示在卡片标题前，资产管理里也能按颜色认卡。当前所选：{[...new Set(props.nodes.map((n) => COLOR_MARKS.find((c) => c.key === n.color)?.label ?? "橙"))].join("、")}。</p>
          </div>
        ) : props.mode === "resize" ? (
          <div className="mt-4 space-y-2.5">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="尺寸调整方式">
              {([["scale", "等比缩放"], ["width", "统一宽度"], ["height", "统一高度"], ["same", "与第一张同尺寸"]] as [BatchResizeMode, string][]).map(([mode, label]) => (
                <Chip key={mode} label={label} ariaLabel={`尺寸调整方式：${label}`} pressed={resizeMode === mode}
                  onClick={() => { setResizeMode(mode); setResizeValue(mode === "scale" ? 120 : mode === "width" ? 280 : 320); }} />
              ))}
            </div>
            {resizeMode !== "same" && (
              <label className="flex flex-col gap-1 text-[11px] font-medium text-[var(--dim)]">
                {resizeMode === "scale" ? "缩放百分比（10–300）" : resizeMode === "width" ? "目标宽度 px（等比缩放高度）" : "目标高度 px（等比缩放宽度）"}
                <input aria-label={resizeMode === "scale" ? "缩放百分比" : resizeMode === "width" ? "目标宽度" : "目标高度"}
                  type="number" min={resizeMode === "scale" ? 10 : 40} max={resizeMode === "scale" ? 300 : 3000}
                  value={resizeValue} onChange={(e) => setResizeValue(Number(e.target.value) || 0)} className={inputCls} />
              </label>
            )}
            <ul className="max-h-36 space-y-1 overflow-y-auto rounded-2xl bg-[var(--surface-2)] p-3 text-[13px]">
              {props.nodes.slice(0, 8).map((n, i) => (
                <li key={n.id} className="truncate"><span className="text-[var(--dim)]">{n.title || "未命名"} {Math.round(n.w)}×{Math.round(n.h)}</span> → {resized[i]?.w}×{resized[i]?.h}</li>
              ))}
              {props.nodes.length > 8 && <li className="text-[var(--dim)]">…共 {props.nodes.length} 张</li>}
            </ul>
          </div>
        ) : props.mode === "collection" ? (
          <div className="mt-4 space-y-2.5">
            <input aria-label="收藏夹名称" value={collectionName} onChange={(e) => setCollectionName(e.target.value)} placeholder="收藏夹名，如：定稿 / 表情包 / 参考" className={inputCls} />
            {(props.collections ?? []).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="已有收藏夹">
                <span className="text-[11px] font-medium text-[var(--dim)]">已有</span>
                {(props.collections ?? []).map((name) => (
                  <Chip key={name} label={name} ariaLabel={`加入收藏夹「${name}」`} pressed={collectionName.trim() === name} onClick={() => setCollectionName(name)} />
                ))}
              </div>
            )}
            <p className="text-xs leading-relaxed text-[var(--dim)]">加入收藏夹的卡会自动收藏；在资产管理筛选里按收藏夹查看，并可批量导出。留空应用则移出收藏夹。</p>
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            <input aria-label="要添加的标签，空格分隔" value={addTags} onChange={(e) => setAddTags(e.target.value)} placeholder="添加标签，空格分隔，如：定稿 表情包" className={inputCls} />
            <input aria-label="要移除的标签，空格分隔" value={removeTags} onChange={(e) => setRemoveTags(e.target.value)} placeholder="移除标签（可选），空格分隔" className={inputCls} />
            {suggestedBatchTags(props.nodes).length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="智能标签建议">
                <span className="text-[11px] font-medium text-[var(--dim)]">智能建议</span>
                {suggestedBatchTags(props.nodes).map((tag) => (
                  <Chip
                    key={tag}
                    label={tag}
                    ariaLabel={`把智能标签「${tag}」加入批量添加`}
                    pressed={parseTags(addTags).includes(tag)}
                    onClick={() =>
                      setAddTags((cur) =>
                        parseTags(cur).includes(tag)
                          ? parseTags(cur).filter((t) => t !== tag).join(" ")
                          : [...parseTags(cur), tag].join(" "),
                      )
                    }
                  />
                ))}
              </div>
            )}
            <p className="text-xs leading-relaxed text-[var(--dim)]">现有标签：{[...new Set(props.nodes.flatMap((n) => tagsOf(n)))].join("、") || "无"}。添加会去重，每张最多 12 个标签。</p>
          </div>
        )}
        <button type="button" aria-label={`应用${titleOf}`}
          disabled={props.mode === "rename" ? renameMode === "prefix" && !prefix.trim() && !find : props.mode === "tags" ? !addTags.trim() && !removeTags.trim() : props.mode === "resize" && resizeMode !== "same" ? !(resizeValue > 0) : false}
          onClick={apply}
          className="mt-4 w-full rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50">
          应用到 {props.nodes.length} 张卡
        </button>
      </DialogPanel>
    </DialogShell>
  );
}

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
          subtitle={`${props.node.title || "主体"}${props.referenceNode ? ` · 带参考图「${props.referenceNode.title || "定稿图"}」` : " · 还没有参考图，建议先放定稿图"}`}
          onClose={props.onClose}
          closeLabel="关闭多角度生成"
        />
        <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="选择要生成的角度">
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
