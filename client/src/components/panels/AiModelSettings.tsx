// AI 模型设置 (BYOK, v1.6.39; 弹窗优化 v1.6.40): configure
// own OpenAI-compatible models for the AI chat. The key is
// write-only — the form never receives it back, only a masked
// hint; editing with a blank key keeps the saved one. v1.6.40:
// panel height capped (was cut off on phones), vendor defaults
// prefilled, per-field errors, key visibility toggle, delete
// confirmation, use-in-place from the list, new model becomes
// the active one on save.
import { api, type ApiResponse } from "../../api";
import { FIELDS } from "../../lib/fields";
import {
  AI_MODEL_CHANGED_EVENT,
  AI_PROVIDER_PRESETS,
  aiProviderPreset,
  applyProviderPreset,
  rememberedAiModelId,
  rememberAiModelId,
} from "../../lib/ai-models";
import { Button, DialogHeader, DialogPanel, DialogShell, IconButton, Input, Select } from "../ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Eye, EyeOff, Pencil, Plus, Trash2, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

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

type FieldErrors = Partial<Record<"name" | "baseUrl" | "model" | "apiKey", string>>;

const emptyDraft = (): Draft => {
  const preset = aiProviderPreset("deepseek");
  return {
    id: null, name: preset.label, provider: preset.key,
    baseUrl: preset.baseUrl, model: preset.defaultModel,
    apiKey: "", keyHint: "",
  };
};

const KEY_REQUIRED_MESSAGE = "先填 API Key 再保存。";

/** Same rules the server enforces, shown at the field instead
 *  of after a round trip. `forTest` skips the display name. */
function validateDraft(draft: Draft, forTest: boolean): FieldErrors {
  const errors: FieldErrors = {};
  if (!forTest && !draft.name.trim()) errors.name = "先给这个模型起个名字。";
  const url = draft.baseUrl.trim();
  if (!url) errors.baseUrl = "先填接口地址（Base URL）。";
  else {
    try {
      if (new URL(url).protocol !== "https:")
        errors.baseUrl = "接口地址必须用 https，Key 不能明文传输。";
    } catch {
      errors.baseUrl = "接口地址格式不对，应是 https://… 的完整地址。";
    }
  }
  if (!draft.model.trim()) errors.model = "先填模型名。";
  if (draft.id == null && !draft.apiKey.trim())
    errors.apiKey = KEY_REQUIRED_MESSAGE;
  return errors;
}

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
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [testNote, setTestNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(rememberedAiModelId);
  const autoOpened = useRef(false);
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: ["ai-models"] });

  // First run: open the form directly instead of an empty list
  // plus a button hunt. Cancelling stays cancelled.
  useEffect(() => {
    if (!autoOpened.current && modelsQuery.isSuccess && models.length === 0) {
      autoOpened.current = true;
      setDraft((d) => d ?? emptyDraft());
    }
  }, [modelsQuery.isSuccess, models.length]);

  useEffect(() => {
    const sync = () => setActiveId(rememberedAiModelId());
    window.addEventListener(AI_MODEL_CHANGED_EVENT, sync);
    return () => window.removeEventListener(AI_MODEL_CHANGED_EVENT, sync);
  }, []);

  const save = useMutation({
    mutationFn: (d: Draft) =>
      api.saveAiModel({
        id: d.id, name: d.name.trim(), provider: d.provider,
        baseUrl: d.baseUrl.trim(), model: d.model.trim(), apiKey: d.apiKey.trim(),
      }),
    onSuccess: (r, d) => {
      refresh();
      setDraft(null);
      setError("");
      if (d.id == null) {
        rememberAiModelId(r.model.id);
        props.showNotice("模型已保存，已切换到这个模型");
      } else {
        props.showNotice("模型已保存");
      }
    },
    onError: (e) => setError(e instanceof Error ? e.message : "保存失败，请再试一次"),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteAiModel({ id }),
    onSuccess: (_r, id) => {
      refresh();
      setDraft(null);
      setConfirmDelete(false);
      if (rememberedAiModelId() === id) rememberAiModelId(null);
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
      setTestNote({
        ok: r.ok,
        text: r.ok ? `${r.message}（${r.latencyMs}ms）` : r.message,
      }),
    onError: (e) =>
      setTestNote({
        ok: false,
        text: e instanceof Error ? e.message : "测试失败，请再试一次",
      }),
  });

  const patch = (p: Partial<Draft>) => {
    setDraft((d) => (d ? { ...d, ...p } : d));
    setFieldErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(p) as (keyof Draft)[]) {
        if (key in next) delete next[key as keyof FieldErrors];
      }
      return next;
    });
    setError("");
    setTestNote(null);
    setConfirmDelete(false);
  };
  const openDraft = (d: Draft | null) => {
    setDraft(d);
    setFieldErrors({});
    setError("");
    setTestNote(null);
    setShowKey(false);
    setConfirmDelete(false);
  };
  const submit = () => {
    if (!draft) return;
    const errors = validateDraft(draft, false);
    setFieldErrors(errors);
    if (Object.keys(errors).length === 0) save.mutate(draft);
  };
  const runTest = () => {
    if (!draft) return;
    const errors = validateDraft(draft, true);
    setFieldErrors(errors);
    if (Object.keys(errors).length === 0) test.mutate(draft);
  };

  // Portal to body: the settings gear lives inside the chat
  // capsule, whose box would otherwise clip/cap the dialog
  // (the cut-off sheet in the user screenshot). The fixed
  // wrapper gives DialogShell the full viewport to centre in.
  return createPortal(
    <div className="fixed inset-0 z-dialog">
    <DialogShell onClose={props.onClose}>
      <DialogPanel label="AI 模型设置" scroll maxHeight="92%">
        <DialogHeader
          title="AI 模型"
          subtitle="自己的模型，失败回落内置"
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
                    {aiProviderPreset(m.provider).label} · {m.model}
                  </span>
                </p>
                <p className="truncate text-xs text-[var(--dim)]" data-i18n-ignore>
                  {m.baseUrl} · Key {m.keyHint || "未保存"}
                </p>
              </div>
              {activeId === m.id ? (
                <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--success)]">
                  <Check size={14} /> 使用中
                </span>
              ) : (
                <Button
                  variant="ghost" size="sm" className="shrink-0"
                  aria-label={`使用模型「${m.name}」`}
                  onClick={() => {
                    rememberAiModelId(m.id);
                    props.showNotice("已切换到这个模型");
                  }}
                >
                  使用
                </Button>
              )}
              <Button
                variant="ghost" size="sm" className="shrink-0"
                aria-label={`编辑模型「${m.name}」`}
                onClick={() =>
                  openDraft({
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
          {!draft && !modelsQuery.isPending && (
            <Button
              variant="ghost" size="sm"
              aria-label="添加模型"
              onClick={() => openDraft(emptyDraft())}
            >
              <Plus size={15} /> 添加模型
            </Button>
          )}
        </div>

        {draft && (
          <div className="mt-4 space-y-3 border-t border-[var(--border)] pt-4">
            <p className="text-sm font-medium">
              {draft.id == null ? "添加模型" : "编辑模型"}
            </p>
            <label className="flex flex-col gap-1 text-label font-medium text-[var(--dim)]">
              厂商
              <Select
                variant="compact" aria-label="厂商"
                value={draft.provider}
                onChange={(e) => patch(applyProviderPreset(draft, e.target.value))}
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
                error={fieldErrors.name}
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
                error={fieldErrors.baseUrl}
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
                error={fieldErrors.model}
                onChange={(e) => patch({ model: e.target.value })}
                placeholder={aiProviderPreset(draft.provider).modelHint}
                autoCapitalize="off" autoCorrect="off"
              />
            </label>
            <label className="flex flex-col gap-1 text-label font-medium text-[var(--dim)]">
              API Key
              <span className="relative block">
                <Input
                  variant="compact" aria-label="API Key"
                  type={showKey ? "text" : "password"}
                  {...FIELDS.saveAiModel.apiKey}
                  value={draft.apiKey}
                  error={fieldErrors.apiKey}
                  onChange={(e) => patch({ apiKey: e.target.value })}
                  placeholder={
                    draft.id != null
                      ? `已保存（${draft.keyHint}），留空不改`
                      : "粘贴服务商给的 Key"
                  }
                  autoCapitalize="off" autoCorrect="off" autoComplete="off"
                  className="w-full"
                />
                <IconButton
                  type="button" size={32} variant="plain"
                  className="absolute right-1 top-1/2 min-h-0 -translate-y-1/2"
                  aria-label={showKey ? "隐藏 Key" : "显示 Key"}
                  onClick={() => setShowKey((v) => !v)}
                >
                  {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                </IconButton>
              </span>
            </label>
            <p className="text-xs leading-relaxed text-[var(--dim)]">
              Key 只存在服务端，不会回传到页面；对话时由服务端带 Key
              请求你填的地址。
            </p>
            {error && (
              <p className="text-sm text-[var(--danger)]" role="alert">{error}</p>
            )}
            {testNote && (
              <p
                className={`flex items-start gap-1.5 text-sm ${
                  testNote.ok ? "text-[var(--success)]" : "text-[var(--danger)]"
                }`}
                role="status"
              >
                {testNote.ok ? (
                  <Check size={16} className="mt-0.5 shrink-0" />
                ) : (
                  <XCircle size={16} className="mt-0.5 shrink-0" />
                )}
                <span>{testNote.text}</span>
              </p>
            )}
            {confirmDelete && draft.id != null ? (
              <div className="flex flex-wrap items-center gap-2 rounded-card bg-[var(--danger-soft)] px-3 py-2">
                <p className="min-w-0 flex-1 text-sm text-[var(--danger)]">
                  确定删除这个模型？Key 一并删掉，不能恢复。
                </p>
                <Button
                  variant="danger" size="sm" aria-label="确认删除模型"
                  loading={remove.isPending} disabled={remove.isPending}
                  onClick={() => draft.id != null && remove.mutate(draft.id)}
                >
                  确认删除
                </Button>
                <Button
                  variant="ghost" size="sm" aria-label="取消删除模型"
                  onClick={() => setConfirmDelete(false)}
                >
                  再想想
                </Button>
              </div>
            ) : (
              <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t border-[var(--border)] bg-[var(--surface)] pb-1 pt-3">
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
                  onClick={runTest}
                >
                  测试连接
                </Button>
                <Button
                  variant="ghost" size="sm" aria-label="取消编辑模型"
                  onClick={() => openDraft(null)}
                >
                  取消
                </Button>
                {draft.id != null && (
                  <Button
                    variant="ghost" size="sm" className="ml-auto text-[var(--danger)]"
                    aria-label={`删除模型「${draft.name}」`}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 size={14} /> 删除
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </DialogPanel>
    </DialogShell>
    </div>,
    document.body,
  );
}

/** Model choice row in the composer: built-in or a configured
 *  own model; hidden until at least one config exists. Stays in
 *  sync when the settings dialog switches the active model. */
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
  useEffect(() => {
    const sync = () => setModelId(rememberedAiModelId());
    window.addEventListener(AI_MODEL_CHANGED_EVENT, sync);
    return () => window.removeEventListener(AI_MODEL_CHANGED_EVENT, sync);
  }, []);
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
