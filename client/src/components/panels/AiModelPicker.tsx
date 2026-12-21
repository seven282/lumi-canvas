// AI model picker row + shared models query (split from
// AiModelSettings.tsx, review 163): the settings dialog and the
// composer picker share one query; the picker row is always
// present so async data never shifts layout.
import { api, type ApiResponse } from "../../api";
import { AI_MODEL_CHANGED_EVENT, isVideoProviderKey, rememberedAiModelId, rememberAiModelId } from "../../lib/ai-models";
import { Select } from "../ui/Input";
import { TextButton } from "../ui/Button";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

export type AiModelConfig =
  ApiResponse<typeof api, "listAiModels">["models"][number];
/** Shared query (item 129): tiny, rarely changes. */
export function useAiModels() {
  return useQuery({
    queryKey: ["ai-models"],
    queryFn: () => api.listAiModels({}),
    staleTime: 5 * 60_000,
  });
}
/** Composer model row: always present (placeholder / retry /
 *  add-entry / picker) so async data never shifts layout. */
export function AiModelPicker(props: {
  onModelChange: (id: number | null) => void;
  onOpenSettings?: () => void;
}) {
  const [modelId, setModelId] = useState<number | null>(rememberedAiModelId);
  const modelsQuery = useAiModels();
  const models = (modelsQuery.data?.models ?? []).filter(
    (m) => !isVideoProviderKey(m.provider),
  );
  const activeId =
    modelId != null && models.some((m) => m.id === modelId) ? modelId : null;
  const { onModelChange } = props;
  useEffect(() => {
    onModelChange(activeId);
  }, [activeId, onModelChange]);
  useEffect(() => {
    const sync = () => setModelId(rememberedAiModelId());
    window.addEventListener(AI_MODEL_CHANGED_EVENT, sync);
    return () => window.removeEventListener(AI_MODEL_CHANGED_EVENT, sync);
  }, []);
  return (
    <div className="mt-1.5 flex min-h-9 items-center gap-2 px-1">
      <span className="shrink-0 text-label text-dim">模型</span>
      {modelsQuery.isPending ? (
        <span className="skeleton h-8 min-w-0 flex-1" aria-hidden="true" />
      ) : modelsQuery.isError ? (
        <TextButton tone="danger" aria-label="重新读取模型"
          onClick={() => void modelsQuery.refetch()}>
          模型读取失败 · 重试
        </TextButton>
      ) : models.length === 0 ? (
        <TextButton aria-label="添加自己的模型" onClick={props.onOpenSettings}>
          添加自己的模型
        </TextButton>
      ) : (
        <Select variant="compact" aria-label="选择 AI 模型"
          value={activeId ?? ""}
          onChange={(e) => {
            const id = e.target.value ? Number(e.target.value) : null;
            setModelId(id);
            rememberAiModelId(id);
          }}
          className="min-w-0 flex-1">
          <option value="">内置模型</option>
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} · {m.model}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}
