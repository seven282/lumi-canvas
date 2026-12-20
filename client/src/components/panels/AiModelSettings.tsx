// AI 模型设置 (BYOK, v1.6.39): configure own OpenAI-compatible
// models for the AI chat. The key is write-only — the form
// never receives it back, only a masked hint; editing with a
// blank key keeps the saved one.
import { api, type ApiResponse } from "../../api";
import { FIELDS } from "../../lib/fields";
import {
  AI_PROVIDER_PRESETS,
  aiProviderPreset,
  rememberedAiModelId,
  rememberAiModelId,
} from "../../lib/ai-models";
import { Button, DialogHeader, DialogPanel, DialogShell, Input, Select } from "../ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

export type AiModelConfig = ApiResponse<typeof api, "listAiModels">["models"][number];

interface Draft {
  id: number | null;
  name: string;
  provider: string;
  baseUrl: string;
  model: string;
  apiKey: string;
  keyHint: string;
}

const emptyDraft = (): Draft => ({
  id: null, name: "", provider: "deepseek",
  baseUrl: aiProviderPreset("deepseek").baseUrl, model: "", apiKey: "", keyHint: "",
});

export function AiModelSettings(props: {
  onClose: () => void;
  showNotice: (t: string) => void;
}) {
  const queryClient = useQueryClient();
  const modelsQuery = useQuery({
    queryKey: ["ai-models"],
    queryFn: () => api.listAiModels({}),
  });
  const models = modelsQuery.data?.models ?? [];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [testNote, setTestNote] = useState("");
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: ["ai-models"] });

  const save = useMutation({
    mutationFn: (d: Draft) =>
      api.saveAiModel({
        id: d.id, name: d.name.trim(), provider: d.provider,
        baseUrl: d.baseUrl.trim(), model: d.model.trim(), apiKey: d.apiKey.trim(),
      }),
    onSuccess: () => {
      refresh();
      setDraft(null);
      setError("");
      props.showNotice("模型已保存，在对话里选它就能用");
    },
    onError: (e) => setError(e instanceof Error ? e.message : "保存失败，请再试一次"),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteAiModel({ id }),
    onSuccess: () => {
      refresh();
      setDraft(null);
      props.showNotice("模型配置已删除，Key 一并删掉");
    },
    onError: (e) => setError(e instanceof Error ? e.message : "删除失败，请再试一次"),
  });
  const test = useMutation({
    mutationFn: (d: Draft) =>
      api.testAiModel({
        id: d.id, baseUrl: d.baseUrl.trim(),
        model: d.model.trim(), apiKey: d.apiKey.trim(),
      }),
    onSuccess: (r) =>
      setTestNote(r.ok ? `✓ ${r.message}（${r.latencyMs}ms）` : `✗ ${r.message}`),
    onError: (e) =>
      setTestNote(`✗ ${e instanceof Error ? e.message : "测试失败，请再试一次"}`),
  });

  const patch = (p: Partial<Draft>) => {
    setDraft((d) => (d ? { ...d, ...p } : d));
    setError("");
    setTestNote("");
  };
  const pickProvider = (key: string) => {
    const preset = aiProviderPreset(key);
    patch({
      provider: key,
      ...(key !== "custom" ? { baseUrl: preset.baseUrl } : {}),
      ...(draft && !draft.name.trim() && key !== "custom"
        ? { name: preset.label }
        : {}),
    });
  };
  const submit = () => {
    if (!draft) return;
    if (!draft.name.trim()) return setError("先给这个模型起个名字。");
    if (!draft.baseUrl.trim()) return setError("先填接口地址（Base URL）。");
    if (!draft.model.trim()) return setError("先填模型名。");
    if (draft.id == null && !draft.apiKey.trim())
      return setError("先填 API Key 再保存。");
    save.mutate(draft);
  };

  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel label="AI 模型设置" scroll>
        <DialogHeader
          title="AI 模型"
          subtitle="配自己的模型，失败回落内置"
          onClose={props.onClose}
          closeLabel="关闭 AI 模型设置"
        />
        <div className="mt-3 space-y-2">
          {modelsQuery.isPending && (
            <p className="text-sm text-[var(--dim)]">正在读取已配置的模型…</p>
          )}
          {modelsQuery.isError && (
            <p className="text-sm text-[var(--danger)]">读取失败，请关掉重开再试。</p>
          )}
          {!modelsQuery.isPending && models.length === 0 && !draft && (
            <p className="text-sm leading-relaxed text-[var(--dim)]">
              还没有配置自己的模型。点「添加模型」，选厂商或填自定义的
              OpenAI 兼容地址、模型名和 Key。
            </p>
          )}
          {models.map((m) => (
            <div
              key={m.id}
              className="flex items-center gap-2 rounded-card bg-[var(--surface-2)] px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium" data-i18n-ignore>
                  {m.name}
                  <span className="ml-2 text-xs font-normal text-[var(--dim)]">
                    {m.model}
                  </span>
                </p>
                <p className="truncate text-xs text-[var(--dim)]" data-i18n-ignore>
                  {m.baseUrl} · Key {m.keyHint || "未保存"}
                </p>
              </div>
              <Button
                variant="ghost" size="sm" className="shrink-0"
                aria-label={`编辑模型「${m.name}」`}
                onClick={() =>
                  setDraft({
                    id: m.id, name: m.name, provider: m.provider,
                    baseUrl: m.baseUrl, model: m.model, apiKey: "",
                    keyHint: m.keyHint,
                  })
                }
              >
                <Pencil size={14} /> 编辑
              </Button>
            </div>
          ))}
          {!draft && (
            <Button
              variant="ghost" size="sm"
              aria-label="添加模型"
              onClick={() => setDraft(emptyDraft())}
            >
              <Plus size={15} /> 添加模型
            </Button>
          )}
        </div>

        {draft && (
          <div className="mt-4 space-y-3 border-t border-[var(--border)] pt-4">
            <label className="flex flex-col gap-1 text-label font-medium text-[var(--dim)]">
              厂商
              <Select
                variant="compact" aria-label="厂商"
                value={draft.provider}
                onChange={(e) => pickProvider(e.target.value)}
              >
                {AI_PROVIDER_PRESETS.map((p) => (
                  <option key={p.key} value={p.key}>{p.label}</option>
                ))}
              </Select>
            </label>
            <label className="flex flex-col gap-1 text-label font-medium text-[var(--dim)]">
              名称
              <Input
                variant="compact" aria-label="模型名称"
                {...FIELDS.saveAiModel.name}
                value={draft.name}
                onChange={(e) => patch({ name: e.target.value })}
                placeholder="如 DeepSeek 日常"
              />
            </label>
            <label className="flex flex-col gap-1 text-label font-medium text-[var(--dim)]">
              接口地址（Base URL）
              <Input
                variant="compact" aria-label="接口地址"
                {...FIELDS.saveAiModel.baseUrl}
                value={draft.baseUrl}
                onChange={(e) => patch({ baseUrl: e.target.value })}
                placeholder="https://api.example.com/v1"
                inputMode="url" autoCapitalize="off" autoCorrect="off"
              />
            </label>
            <label className="flex flex-col gap-1 text-label font-medium text-[var(--dim)]">
              模型名
              <Input
                variant="compact" aria-label="模型名"
                {...FIELDS.saveAiModel.model}
                value={draft.model}
                onChange={(e) => patch({ model: e.target.value })}
                placeholder={aiProviderPreset(draft.provider).modelHint}
                autoCapitalize="off" autoCorrect="off"
              />
            </label>
            <label className="flex flex-col gap-1 text-label font-medium text-[var(--dim)]">
              API Key
              <Input
                variant="compact" aria-label="API Key" type="password"
                {...FIELDS.saveAiModel.apiKey}
                value={draft.apiKey}
                onChange={(e) => patch({ apiKey: e.target.value })}
                placeholder={
                  draft.id != null
                    ? `已保存（${draft.keyHint}），留空不改`
                    : "粘贴服务商给的 Key"
                }
                autoCapitalize="off" autoCorrect="off" autoComplete="off"
              />
            </label>
            <p className="text-xs leading-relaxed text-[var(--dim)]">
              Key 只存在服务端，不会回传到页面；对话时由服务端带 Key
              请求你填的地址。
            </p>
            {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
            {testNote && (
              <p className="text-sm text-[var(--dim)]" role="status">{testNote}</p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary" size="sm" aria-label="保存模型"
                loading={save.isPending} disabled={save.isPending}
                onClick={submit}
              >
                保存
              </Button>
              <Button
                variant="ghost" size="sm" aria-label="测试连接"
                loading={test.isPending} disabled={test.isPending}
                onClick={() => test.mutate(draft)}
              >
                测试连接
              </Button>
              <Button
                variant="ghost" size="sm" aria-label="取消编辑模型"
                onClick={() => setDraft(null)}
              >
                取消
              </Button>
              {draft.id != null && (
                <Button
                  variant="ghost" size="sm" className="ml-auto text-[var(--danger)]"
                  aria-label={`删除模型「${draft.name}」`}
                  loading={remove.isPending} disabled={remove.isPending}
                  onClick={() => draft.id != null && remove.mutate(draft.id)}
                >
                  <Trash2 size={14} /> 删除
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogPanel>
    </DialogShell>
  );
}

/** Model choice row in the composer: built-in or a configured
 *  own model; hidden until at least one config exists. */
export function AiModelPicker(props: {
  onModelChange: (id: number | null) => void;
}) {
  const [modelId, setModelId] = useState<number | null>(rememberedAiModelId);
  const modelsQuery = useQuery({
    queryKey: ["ai-models"],
    queryFn: () => api.listAiModels({}),
  });
  const models = modelsQuery.data?.models ?? [];
  const activeId =
    modelId != null && models.some((m) => m.id === modelId) ? modelId : null;
  const { onModelChange } = props;
  useEffect(() => {
    onModelChange(activeId);
  }, [activeId, onModelChange]);
  if (models.length === 0) return null;
  return (
    <div className="mt-1.5 flex items-center gap-2 px-1">
      <span className="shrink-0 text-label text-[var(--dim)]">模型</span>
      <Select
        variant="compact" aria-label="选择 AI 模型"
        value={activeId ?? ""}
        onChange={(e) => {
          const id = e.target.value ? Number(e.target.value) : null;
          setModelId(id);
          rememberAiModelId(id);
        }}
        className="min-w-0 flex-1"
      >
        <option value="">内置模型</option>
        {models.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name} · {m.model}
          </option>
        ))}
      </Select>
    </div>
  );
}
