// Batch dialog extras (v1.4.6 split from BatchEditDialog):
// 批量套版/尺寸延展 section + AI 重命名 block inside 智能命名.
// State and mutations stay in the dialog; this only renders.
import { SIZE_EXTEND_PRESETS, sizeExtendSummary } from "../../lib/size-extend";
import { Chip } from "../ui";

export interface AiRenamePlanItem {
  id: number;
  from: string;
  to: string;
}

export function AiRenameBlock(props: {
  nodeCount: number;
  aiPlan: AiRenamePlanItem[] | null;
  aiBusy: boolean;
  aiError: string;
  onClearPlan: () => void;
  onRunAiRename: () => void;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="命名方式">
        <Chip label="按内容规则命名" ariaLabel="命名方式：按内容规则命名" pressed={!props.aiPlan} onClick={props.onClearPlan} />
        <button type="button" aria-label="AI 重命名所选卡片：按每张卡内容起名字，先预览再应用"
          disabled={props.aiBusy} onClick={props.onRunAiRename}
          className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-semibold disabled:opacity-50">
          {props.aiBusy ? "AI 起名中…" : props.aiPlan ? "AI 重新起名" : "AI 重命名"}
        </button>
        {props.nodeCount > 30 && <span className="text-[11px] text-[var(--dim)]">AI 一次最多 30 张，先处理前 30 张</span>}
      </div>
      {props.aiError && <p role="alert" className="text-xs text-[var(--danger)]">{props.aiError}</p>}
      {props.aiPlan && (
        <ul className="max-h-48 space-y-1 overflow-y-auto rounded-2xl bg-[var(--surface-2)] p-3 text-[13px]" aria-label="AI 重命名预览">
          {props.aiPlan.slice(0, 12).map((p) => (
            <li key={p.id} className="truncate"><span className="text-[var(--dim)]">{p.from || "未命名"}</span> → <span className="font-medium">{p.to}</span></li>
          ))}
          {props.aiPlan.length > 12 && <li className="text-[var(--dim)]">…共 {props.aiPlan.length} 张要改名</li>}
        </ul>
      )}
    </>
  );
}

export function ExtendSection(props: {
  nodeCount: number;
  firstTitle: string;
  extendKeys: string[];
  templateFirst: boolean;
  extendError: string;
  onToggleKey: (key: string) => void;
  onTemplateFirst: (value: boolean) => void;
}) {
  return (
    <div className="mt-4 space-y-2.5">
      <p className="text-xs leading-relaxed text-[var(--dim)]">
        选平台尺寸，所选每张卡各延展一份副本（标题带尺寸、生成尺寸同步），整排落在选区右侧；原卡不动。
      </p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="平台尺寸选择">
        {SIZE_EXTEND_PRESETS.map((preset) => (
          <Chip key={preset.key} label={preset.label} ariaLabel={`延展尺寸：${preset.label}`}
            pressed={props.extendKeys.includes(preset.key)}
            onClick={() => props.onToggleKey(preset.key)} />
        ))}
      </div>
      <label className="flex items-start gap-2 text-[13px]">
        <input type="checkbox" aria-label="以第一张卡为版式源套版" checked={props.templateFirst}
          onChange={(e) => props.onTemplateFirst(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
        <span>批量套版：以第一张「{props.firstTitle || "未命名"}」为版式源，把它的颜色标记、标签、收藏夹套到所有副本</span>
      </label>
      <p className="rounded-2xl bg-[var(--surface-2)] px-3 py-2 text-[13px]">{sizeExtendSummary(props.nodeCount, props.extendKeys)}</p>
      {props.extendError && <p role="alert" className="text-xs text-[var(--danger)]">{props.extendError}</p>}
    </div>
  );
}
