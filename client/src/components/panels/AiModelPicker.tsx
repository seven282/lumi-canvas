// AI model picker + shared models query.
import { api, type ApiResponse } from "../../api";
import { AI_MODEL_CHANGED_EVENT, isVideoProviderKey, rememberedAiModelId, rememberAiModelId } from "../../lib/ai-models";
import { IconButton, Pressable } from "../ui/Button";
import { Bot } from "lucide-react";
import { ICON_SIZE } from "../../lib/tokens";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

export type AiModelConfig = ApiResponse<typeof api, "listAiModels">["models"][number];
/** Shared query: tiny, rarely changes. */
export function useAiModels() {
  return useQuery({ queryKey: ["ai-models"], queryFn: () => api.listAiModels({}), staleTime: 5 * 60_000, });
}
// Model icon in composer toolbar (single entry, icon-only;
// tooltip/aria names it, menu shows the current model).
export function AiModelPicker(props: {
  onModelChange: (id: number | null) => void;
  onOpenSettings?: () => void;
}) {
  const [modelId, setModelId] = useState<number | null>(rememberedAiModelId);
  const [open, setOpen] = useState(false);
  const modelsQuery = useAiModels();
  const models = (modelsQuery.data?.models ?? []).filter((m) => !isVideoProviderKey(m.provider),);
  const active = models.find((m) => m.id === modelId) ?? null;
  const activeId = active?.id ?? null;
  const { onModelChange } = props;
  useEffect(() => { onModelChange(activeId); }, [activeId, onModelChange]);
  useEffect(() => {
    const sync = () => setModelId(rememberedAiModelId());
    window.addEventListener(AI_MODEL_CHANGED_EVENT, sync);
    return () => window.removeEventListener(AI_MODEL_CHANGED_EVENT, sync);
  }, []);
  const pick = (id: number | null) => { setModelId(id); rememberAiModelId(id); setOpen(false); };
  if (modelsQuery.isPending)
    return <span className="skeleton h-11 w-11 shrink-0" aria-hidden="true" />;
  if (modelsQuery.isError) return (
    <IconButton aria-label="模型读取失败 · 重试" data-tooltip-text="模型读取失败 · 重试"
      size={44} className="shrink-0 justify-center text-danger"
      onClick={() => void modelsQuery.refetch()}>
      <Bot size={ICON_SIZE.md} /></IconButton>);
  if (models.length === 0) return (
    <IconButton aria-label="添加自己的模型" data-tooltip-text="添加自己的模型"
      size={44} className="shrink-0 justify-center"
      onClick={props.onOpenSettings}>
      <Bot size={ICON_SIZE.md} /></IconButton>);
  const currentLabel = `模型：${active ? active.name : "内置模型"}，点击切换`;
  return (
    <span className="relative shrink-0">
      <IconButton aria-haspopup="menu" aria-expanded={open} active={open}
        aria-label={currentLabel} data-tooltip-text={currentLabel}
        size={44} className="justify-center"
        onClick={() => setOpen(!open)}>
        <Bot size={ICON_SIZE.md} />
      </IconButton>
      {open && (
        <span role="menu" aria-label="选择 AI 模型"
          className="absolute bottom-full left-0 z-menu mb-1 flex w-56 flex-col rounded-xl border border-border bg-surface p-1 shadow-lg">
          <span className="overflow-hidden text-ellipsis whitespace-nowrap px-2 pb-1 pt-1.5 text-xs text-dim">
            当前模型：{active ? `${active.name} · ${active.model}` : "内置模型"}
          </span>
          <Pressable type="button" role="menuitem" aria-label="使用内置模型"
            onClick={() => pick(null)}
            className="min-h-11 rounded-lg px-2 text-left text-sm hover:bg-surface-2">
            内置模型{activeId == null ? " ✓" : ""}
          </Pressable>
          {models.map((m) => (
            <Pressable key={m.id} type="button" role="menuitem"
              aria-label={`使用模型 ${m.name}`}
              onClick={() => pick(m.id)}
              className="min-h-11 overflow-hidden text-ellipsis whitespace-nowrap rounded-lg px-2 text-left text-sm hover:bg-surface-2">
              {m.name} · {m.model}{activeId === m.id ? " ✓" : ""}
            </Pressable>
          ))}
        </span>
      )}
    </span>
  );
}
