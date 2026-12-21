// Composer integrated toolbar: icon-only +添加 / 技能 / 模型 /
// @资产 on the left of the input box, send on the right
// (major-product pattern: no text labels, tooltip + aria-label
// name each icon); selected skill, attachments and references
// show as removable chips that keep their names.
import { ArrowUp, AtSign, Plus, Wand2, X } from "lucide-react";
import { useRef, useState } from "react";
import { ICON_SIZE } from "../../lib/tokens";
import type { Skill } from "../../lib/studio-skills";
import type { CanvasNode } from "../../lib/types";
import { KIND_META } from "../../lib/kind-meta";
import { MentionChips } from "./MentionPicker";
import { IconButton, Pressable } from "../ui/Button";
import { FileInput } from "../ui/Input";
import { AiModelPicker } from "./AiModelSettings";

export interface ComposerUpload {
  name: string; thumb: string | null; nodeId: number | null;
}

export function ComposerChips(props: {
  skill: Skill | null; uploads: ComposerUpload[];
  onRemoveSkill: () => void; onRemoveUpload: (i: number) => void;
}) {
  if (!props.skill && props.uploads.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5 px-1 pt-1" aria-label="已选技能与附件">
      {props.skill && (
        <span className="flex items-center gap-1 rounded-full bg-accent-soft py-1 pl-2.5 pr-1 text-xs">
          <Wand2 size={ICON_SIZE.xs} /> {props.skill.name}
          <IconButton aria-label={`去掉技能「${props.skill.name}」`} size={ICON_SIZE.xl}
            className="shrink-0 justify-center min-h-0" onClick={props.onRemoveSkill}>
            <X size={ICON_SIZE.xs} /></IconButton>
        </span>
      )}
      {props.uploads.map((u, i) => (
        <span key={i} className="flex min-w-0 items-center gap-1.5 rounded-full bg-surface py-1 pl-1 pr-1 text-xs">
          {u.thumb
            ? <img src={u.thumb} alt={u.name} className="h-7 w-7 shrink-0 rounded-full object-cover" loading="lazy" decoding="async" />
            : <span className="pl-2">附件</span>}
          <span className="max-w-28 overflow-hidden text-ellipsis whitespace-nowrap">{u.name}</span>
          <IconButton aria-label={`去掉附件「${u.name}」`} size={ICON_SIZE.xl}
            className="shrink-0 justify-center min-h-0"
            onClick={() => props.onRemoveUpload(i)}>
            <X size={ICON_SIZE.xs} /></IconButton>
        </span>
      ))}
    </div>
  );
}

export function RefChips(props: {
  activeRefs: CanvasNode[]; nodeChip: CanvasNode | null;
  mentioned: CanvasNode[];
  onRemoveMention: (id: number) => void;
  onDismiss: (id: number) => void;
}) {
  if (!props.activeRefs.length && !props.nodeChip && !props.mentioned.length)
    return null;
  const chip = (n: CanvasNode, label: string) => (
    <span key={n.id}
      className="flex min-w-0 items-center gap-1.5 rounded-full bg-surface-2 py-1 pl-1 pr-1">
      {(n.thumbUrl ?? n.imageUrl)
        ? <img src={n.thumbUrl ?? n.imageUrl ?? ""} alt={label}
            className="h-9 w-9 shrink-0 rounded-full bg-surface object-cover"
            loading="lazy" decoding="async" />
        : <span className="shrink-0 pl-2 text-dim">{KIND_META[n.kind].icon}</span>}
      <span className="max-w-32 overflow-hidden text-ellipsis whitespace-nowrap text-label text-text"
        title={label} data-i18n-ignore={n.title ? true : undefined}>{label}</span>
      <IconButton aria-label={`去掉引用「${label}」`} size={ICON_SIZE.xl}
        className="shrink-0 justify-center min-h-0 text-dim hover:bg-border"
        onClick={() => props.onDismiss(n.id)}>
        <X size={ICON_SIZE.xs} /></IconButton>
    </span>
  );
  return (
    <div className="mt-2 flex flex-wrap gap-1.5 px-1">
      {props.activeRefs.map((n) => chip(n, n.title || "未命名"))}
      {props.nodeChip && chip(props.nodeChip,
        props.nodeChip.title || KIND_META[props.nodeChip.kind].label)}
      <MentionChips mentioned={props.mentioned}
        excludeIds={[...props.activeRefs.map((r) => r.id),
          ...(props.nodeChip ? [props.nodeChip.id] : [])]}
        onRemove={props.onRemoveMention} />
      {props.activeRefs.length > 12 && (
        <span className="self-center text-xs text-dim">一次最多带 12 张</span>)}
    </div>
  );
}

export function ComposerBar(props: {
  readOnly: boolean; canSend: boolean; sending: boolean;
  showSkills: boolean; sendLabel: string;
  onToggleSkills: () => void;
  onModelChange: (id: number | null) => void;
  onOpenModelSettings: () => void;
  onUpload: (file: File) => void;
  onOpenAssets: () => void;
  onPasteText: () => void;
  onRefSelected: () => void;
  onSend: () => void;
}) {
  const [showPlus, setShowPlus] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const item = (label: string, aria: string, fn: () => void) => (
    <Pressable type="button" role="menuitem" aria-label={aria}
      className="min-h-11 rounded-lg px-2 text-left text-sm hover:bg-surface-2"
      onClick={() => { setShowPlus(false); fn(); }}>{label}</Pressable>
  );
  return (
    <div className="flex items-center gap-1">
      <span className="relative shrink-0">
        <IconButton aria-label="添加：本地上传、素材库、粘贴文本、引用选中卡"
          data-tooltip-text="添加"
          aria-haspopup="menu" aria-expanded={showPlus} size={44}
          className="justify-center" onClick={() => setShowPlus(!showPlus)}>
          <Plus size={ICON_SIZE.md} /></IconButton>
        {showPlus && (
          <span role="menu" aria-label="添加菜单"
            className="absolute bottom-full left-0 z-menu mb-1 flex w-52 flex-col rounded-xl border border-border bg-surface p-1 shadow-lg">
            {item("本地上传", "本地上传", () => fileRef.current?.click())}
            {item("素材库", "素材库：引用画布资产", props.onOpenAssets)}
            {item("粘贴文本", "粘贴文本", props.onPasteText)}
            {item("引用当前选中卡", "引用当前选中卡", props.onRefSelected)}
          </span>
        )}
      </span>
      <FileInput ref={fileRef} aria-label="选择本地文件上传"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) props.onUpload(f);
          e.target.value = "";
        }} />
      <IconButton aria-label="技能：打开技能面板" data-tooltip-text="技能"
        aria-expanded={props.showSkills} active={props.showSkills}
        size={44} className="shrink-0 justify-center"
        onClick={props.onToggleSkills}>
        <Wand2 size={ICON_SIZE.md} /></IconButton>
      {!props.readOnly && (
        <AiModelPicker onModelChange={props.onModelChange}
          onOpenSettings={props.onOpenModelSettings} />
      )}
      <IconButton aria-label="@资产：引用角色场景道具分镜音频"
        data-tooltip-text="@资产" size={44}
        className="shrink-0 justify-center" onClick={props.onOpenAssets}>
        <AtSign size={ICON_SIZE.md} /></IconButton>
      <span className="min-w-0 flex-1" />
      <IconButton aria-label={props.sendLabel} data-tooltip-text={props.sendLabel}
        disabled={!props.canSend} loading={props.sending}
        onClick={props.onSend} variant="toggle" size={44}
        active={props.canSend} className="shrink-0 justify-center">
        <ArrowUp size={ICON_SIZE.md} />
      </IconButton>
    </div>
  );
}
