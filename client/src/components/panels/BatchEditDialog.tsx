// Batch edit dialog （批量重命名/智能命名/标签/收藏夹/颜色/尺寸，
// v1.3.2 split from GenerateDialogs): one dialog, one mode at a
// time; patch building stays in lib/batch-edit + lib/smart-name.
import { useState } from "react";
import { batchTags, parseTags } from "../../lib/core";
import { COLOR_MARKS, batchRenameTitles, batchResizePatches, colorMarkPatches, type BatchResizeMode } from "../../lib/batch-edit";
import { CARD_COLORS } from "../../lib/tokens";
import { tagsOf } from "../../lib/node-utils";
import { suggestedBatchTags } from "../../lib/smart-assets";
import { collectionPatches } from "../../lib/collections";
import { smartNamePlan, smartNameSummary } from "../../lib/smart-name";
import type { BatchDialogMode, CanvasNode } from "../../lib/types";
import { Chip, DialogHeader, DialogPanel, DialogShell } from "../ui";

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
  const smartPlan = smartNamePlan(props.nodes);
  const titleOf = props.mode === "smart-name" ? "智能命名"
    : props.mode === "rename" ? "批量重命名"
    : props.mode === "collection" ? "加入收藏夹"
    : props.mode === "color" ? "颜色标记"
    : props.mode === "resize" ? "尺寸批量调整" : "批量打标签";
  const inputCls = "w-full rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]";
  const apply = () => {
    if (props.mode === "smart-name") {
      props.onApply(smartPlan.filter((p) => p.changed).map((p) => ({ id: p.id, title: p.to })));
    } else if (props.mode === "rename") {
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
        {props.mode === "smart-name" ? (
          <div className="mt-4 space-y-2.5">
            <p className="text-xs leading-relaxed text-[var(--dim)]">
              {smartNameSummary(smartPlan)}。只改「未命名/参考图/镜头 01」这类通用名，按卡里写的场景、动作、说明取名；你起的好名字不动。
            </p>
            <ul className="max-h-48 space-y-1 overflow-y-auto rounded-2xl bg-[var(--surface-2)] p-3 text-[13px]">
              {smartPlan.slice(0, 12).map((p) => (
                <li key={p.id} className="truncate">
                  <span className="text-[var(--dim)]">{p.from || "未命名"}</span>
                  {p.changed ? <> → <span className="font-medium">{p.to}</span></> : <span className="text-[var(--dim)]">（{p.reason}）</span>}
                </li>
              ))}
              {smartPlan.length > 12 && <li className="text-[var(--dim)]">…共 {smartPlan.length} 张</li>}
            </ul>
          </div>
        ) : props.mode === "rename" ? (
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
          disabled={props.mode === "smart-name" ? !smartPlan.some((p) => p.changed) : props.mode === "rename" ? renameMode === "prefix" && !prefix.trim() && !find : props.mode === "tags" ? !addTags.trim() && !removeTags.trim() : props.mode === "resize" && resizeMode !== "same" ? !(resizeValue > 0) : false}
          onClick={apply}
          className="mt-4 w-full rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50">
          应用到 {props.nodes.length} 张卡
        </button>
      </DialogPanel>
    </DialogShell>
  );
}
