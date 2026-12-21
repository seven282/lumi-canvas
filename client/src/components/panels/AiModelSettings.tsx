// AI 模型设置 (BYOK): own models for chat + video. Key is
// write-only (masked hint); dirty drafts confirm discard.
import { api } from "../../api";
import { ICON_SIZE } from "../../lib/tokens";
import { FIELDS } from "../../lib/fields";
import { AI_MODEL_CHANGED_EVENT, AI_PROVIDER_PRESETS, VIDEO_PROVIDER_PRESETS,
  aiProviderPreset, applyProviderPreset, rememberedAiModelId, rememberAiModelId, videoErrorText,
} from "../../lib/ai-models";
import { Button, IconButton, TextButton } from "../ui/Button";
import { DialogHeader, DialogPanel, DialogShell } from "../ui/Dialog";
import { EmptyState, SkeletonRows } from "../ui/Feedback";
import { Input, Select } from "../ui/Input";
import { Field as FormField } from "../ui/Form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAiModels, type AiModelConfig } from "./AiModelPicker";
export { AiModelPicker, useAiModels, type AiModelConfig } from "./AiModelPicker";
import { Check, Eye, EyeOff, Pencil, Plus, Trash2, XCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
interface Draft {
  id: number | null;
  version: number | null;
  name: string;
  provider: string;
  baseUrl: string;
  model: string;
  apiKey: string;
  keyHint: string;
}
type Field = "name" | "baseUrl" | "model" | "apiKey";
type FieldErrors = Partial<Record<Field, string>>;
const KEY_REQUIRED_MESSAGE = "先填 API Key 再保存。";
const ADDRESS_CHANGED_MESSAGE = "改地址后需重新填 Key 才能保存。";
const emptyDraft = (): Draft => {
  const preset = aiProviderPreset("deepseek");
  return {
    id: null, version: null, name: preset.label, provider: preset.key,
    baseUrl: preset.baseUrl, model: preset.defaultModel, apiKey: "", keyHint: "",
  };
};
const draftOf = (m: AiModelConfig): Draft => ({
  id: m.id, version: m.version, name: m.name, provider: m.provider,
  baseUrl: m.baseUrl, model: m.model, apiKey: "", keyHint: m.keyHint,
});
const fingerprint = (d: Draft) =>
  JSON.stringify([d.id, d.name, d.provider, d.baseUrl, d.model, d.apiKey]);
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
  if (!draft.apiKey.trim() && (draft.id == null || !draft.keyHint))
    errors.apiKey = KEY_REQUIRED_MESSAGE;
  return errors;
}
// Server errors land on their field when recognizable.
function serverFieldError(message: string): FieldErrors {
  if (/Key/.test(message)) return { apiKey: message };
  if (/地址|内网|https/.test(message)) return { baseUrl: message };
  if (/同名|名字/.test(message)) return { name: message };
  if (/模型名/.test(message)) return { model: message };
  return {};
}
export function AiModelSettings(props: {
  onClose: () => void;
  showNotice: (t: string) => void;
}) {
  const queryClient = useQueryClient();
  const modelsQuery = useAiModels();
  const models = modelsQuery.data?.models ?? [];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [origin, setOrigin] = useState<Draft | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [testNote, setTestNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState<(() => void) | null>(null);
  const [confirmHost, setConfirmHost] = useState("");
  const [activeId, setActiveId] = useState<number | null>(rememberedAiModelId);
  const autoOpened = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const fieldRefs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({});
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const draftRef = useRef<Draft | null>(null);
  draftRef.current = draft;
  const dirty = !!draft && !!origin && fingerprint(draft) !== fingerprint(origin);
  const addressChanged =
    !!draft && !!origin && draft.id != null &&
    draft.baseUrl.trim().replace(/\/+$/, "") !== origin.baseUrl;
  const testBlocked = addressChanged && !draft?.apiKey.trim();
  const setModels = (next: AiModelConfig[]) =>
    queryClient.setQueryData(["ai-models"], { models: next });
  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: ["ai-models"] });
  useEffect(() => {
    if (!autoOpened.current && modelsQuery.isSuccess && models.length === 0) {
      autoOpened.current = true;
      setDraft((d) => d ?? emptyDraft());
      setOrigin((o) => o ?? emptyDraft());
    }
  }, [modelsQuery.isSuccess, models.length]);
  useEffect(() => {
    const sync = () => setActiveId(rememberedAiModelId());
    window.addEventListener(AI_MODEL_CHANGED_EVENT, sync);
    return () => window.removeEventListener(AI_MODEL_CHANGED_EVENT, sync);
  }, []);
  // Form opens below the list: scroll to it; focus name only
  // on fine pointers (no keyboard jump on touch).
  useEffect(() => {
    if (!draft) return;
    formRef.current?.scrollIntoView({ block: "nearest" });
    if (window.matchMedia?.("(pointer: fine)").matches)
      fieldRefs.current.name?.focus({ preventScroll: true });
  }, [draft?.id, origin]);
  const save = useMutation({
    mutationFn: (d: Draft) =>
      api.saveAiModel({
        id: d.id, version: d.version, name: d.name.trim(),
        provider: d.provider as "custom", baseUrl: d.baseUrl.trim(),
        model: d.model.trim(), apiKey: d.apiKey.trim(),
      }),
    onSuccess: (r, d) => {
      setModels(
        d.id == null
          ? [...models, r.model]
          : models.map((m) => (m.id === r.model.id ? r.model : m)),
      );
      closeDraft();
      if (d.id == null) {
        rememberAiModelId(r.model.id);
        props.showNotice("模型已保存，已切换到这个模型");
      } else props.showNotice("模型已保存");
    },
    onError: (e) => {
      const message = e instanceof Error ? e.message : "保存失败，请再试一次";
      const mapped = serverFieldError(message);
      if (Object.keys(mapped).length) {
        setFieldErrors(mapped);
        focusFirst(mapped);
      } else setError(message);
      if (/已被别处修改/.test(message)) refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteAiModel({ id }),
    onSuccess: (_r, id) => {
      setModels(models.filter((m) => m.id !== id));
      closeDraft();
      if (rememberedAiModelId() === id) rememberAiModelId(null);
      props.showNotice("模型配置已删除，Key 一并删掉");
    },
    onError: (e) => setError(e instanceof Error ? e.message : "删除失败，请再试一次"),
  });
  const clearKeys = useMutation({
    mutationFn: () => api.clearAiModelKeys({}),
    onSuccess: () => {
      setModels(models.map((m) => ({ ...m, keyHint: "", version: m.version + 1 })));
      setConfirmClear(false);
      rememberAiModelId(null);
      props.showNotice("全部 Key 已清空，配置保留");
    },
    onError: (e) => setError(e instanceof Error ? e.message : "清空失败，请再试一次"),
  });
  const test = useMutation({
    mutationFn: (d: Draft) =>
      api.testAiModel({
        id: d.id, baseUrl: d.baseUrl.trim(),
        model: d.model.trim(), apiKey: d.apiKey.trim(),
      }),
    onSuccess: (r, d) => {
      if (!draftRef.current || fingerprint(draftRef.current) !== fingerprint(d)) return;
      setTestNote({
        ok: r.ok,
        text: r.ok ? `${videoErrorText(r.message)}（${r.latencyMs}ms）` : videoErrorText(r.message),
      });
    },
    onError: (e, d) => {
      if (!draftRef.current || fingerprint(draftRef.current) !== fingerprint(d)) return;
      setTestNote({
        ok: false,
        text: e instanceof Error ? e.message : "测试失败，请再试一次",
      });
    },
  });
  const busy = save.isPending || remove.isPending || test.isPending || clearKeys.isPending;
  function focusFirst(errors: FieldErrors) {
    const first = (["name", "baseUrl", "model", "apiKey"] as Field[]).find(
      (f) => errors[f],
    );
    if (first) fieldRefs.current[first]?.focus({ preventScroll: true });
  }
  function closeDraft() {
    setDraft(null);
    setOrigin(null);
    setConfirmDelete(false);
    setConfirmHost("");
    returnFocusRef.current?.focus({ preventScroll: true });
  }
  function openDraft(d: Draft | null, trigger?: HTMLElement) {
    const apply = () => {
      setDraft(d);
      setOrigin(d);
      setFieldErrors({});
      setError("");
      setTestNote(null);
      setShowKey(false);
      setConfirmDelete(false);
      setConfirmHost("");
      if (trigger) returnFocusRef.current = trigger;
    };
    if (dirty) setConfirmDiscard(() => apply);
    else apply();
  }
  function requestClose() {
    if (busy) return;
    if (dirty) setConfirmDiscard(() => props.onClose);
    else props.onClose();
  }
  const patch = (p: Partial<Draft>) => {
    setDraft((d) => (d ? { ...d, ...p } : d));
    setFieldErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(p) as (keyof Draft)[])
        if (key in next) delete next[key as Field];
      return next;
    });
    setError("");
    setTestNote(null);
    setConfirmDelete(false);
    setConfirmHost("");
  };
  const submit = () => {
    if (!draft || busy) return;
    const errors = validateDraft(draft, false);
    if (testBlocked) errors.apiKey = ADDRESS_CHANGED_MESSAGE;
    setFieldErrors(errors);
    if (Object.keys(errors).length) return focusFirst(errors);
    // Custom host: confirm where data will go.
    let host = "";
    try { host = new URL(draft.baseUrl.trim()).hostname; } catch { /* validated */ }
    const presetHosts = [...AI_PROVIDER_PRESETS, ...VIDEO_PROVIDER_PRESETS]
      .map((p) => { try { return new URL(p.baseUrl).hostname; } catch { return ""; } })
      .filter(Boolean);
    if (host && !presetHosts.includes(host) && confirmHost !== host)
      return setConfirmHost(host);
    save.mutate(draft);
  };
  const runTest = () => {
    if (!draft || busy || testBlocked) return;
    const errors = validateDraft(draft, true);
    setFieldErrors(errors);
    if (Object.keys(errors).length) return focusFirst(errors);
    test.mutate(draft);
  };
  const preset = draft ? aiProviderPreset(draft.provider) : null;
  const showDefaultAddress =
    !!draft && !!preset?.baseUrl && draft.baseUrl.trim() !== preset.baseUrl;
  return createPortal(
    <div className="fixed inset-0 z-dialog-nested">
    <DialogShell onClose={requestClose}>
      <DialogPanel label="AI 模型设置" scroll maxHeight="92%">
        <DialogHeader
          title="AI 模型"
          subtitle="自己的模型，失败回落内置"
          onClose={requestClose}
          closeLabel="关闭 AI 模型设置"
        />
        <div className="mt-3 space-y-2">
          {modelsQuery.isPending && <SkeletonRows rows={2} label="正在读取已配置的模型" />}
          {modelsQuery.isError && (
            <EmptyState compact title="模型没读出来"
              hint="配置还在，可能是网络问题。"
              actionLabel="重新读取" actionAriaLabel="重新读取模型"
              onAction={() => void modelsQuery.refetch()} />
          )}
          {modelsQuery.isSuccess && models.length === 0 && !draft && (
            <EmptyState compact title="还没有配置自己的模型"
              hint="选厂商或填自定义的 OpenAI 兼容地址、模型名和 Key。"
              actionLabel="添加模型" onAction={() => openDraft(emptyDraft())} />
          )}
          {models.map((m) => (
            <div key={m.id}
              className="flex items-center gap-2 rounded-card bg-surface-2 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium" data-i18n-ignore
                  title={`${m.name} · ${m.model}`}>
                  {m.name}
                  <span className="ui-hint-inline">
                    {aiProviderPreset(m.provider).label} · {m.model}
                  </span>
                </p>
                <p className="truncate text-xs text-dim" data-i18n-ignore
                  title={`${m.baseUrl} · Key ${m.keyHint || "未保存"}`}>
                  {m.baseUrl} · Key {m.keyHint || "未保存"}
                </p>
              </div>
              {activeId === m.id ? (
                <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-success">
                  <Check size={ICON_SIZE.sm} /> 使用中
                </span>
              ) : (
                <Button variant="ghost" size="sm" className="shrink-0" disabled={busy}
                  aria-label={`使用模型「${m.name}」`}
                  onClick={() => {
                    rememberAiModelId(m.id);
                    props.showNotice("已切换到这个模型");
                  }}>
                  使用
                </Button>
              )}
              <Button variant="ghost" size="sm" className="shrink-0" disabled={busy}
                aria-label={`编辑模型「${m.name}」`}
                onClick={(e) => openDraft(draftOf(m), e.currentTarget)}>
                <Pencil size={ICON_SIZE.sm} /> 编辑
              </Button>
            </div>
          ))}
          {!draft && modelsQuery.isSuccess && models.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" size="sm" aria-label="添加模型" disabled={busy || models.length >= 12}
                onClick={(e) => openDraft(emptyDraft(), e.currentTarget)}>
                <Plus size={ICON_SIZE.sm} /> 添加模型
              </Button>
              {models.length >= 10 && (
                <span className="text-xs text-dim">已配 {models.length}/12 个</span>
              )}
              {models.some((m) => m.keyHint) && !confirmClear && (
                <TextButton tone="danger" className="ml-auto" disabled={busy}
                  aria-label="清空全部 Key" onClick={() => setConfirmClear(true)}>
                  清空全部 Key
                </TextButton>
              )}
            </div>
          )}
          {confirmClear && (
            <div className="flex flex-wrap items-center gap-2 rounded-card bg-danger-soft px-3 py-2">
              <p className="min-w-0 flex-1 text-sm text-danger">
                确认清空全部 Key？配置保留，Key 全部抹掉。
              </p>
              <Button variant="danger" size="sm" aria-label="确认清空全部 Key"
                loading={clearKeys.isPending} disabled={busy}
                onClick={() => clearKeys.mutate()}>
                确认清空
              </Button>
              <Button variant="ghost" size="sm" aria-label="取消清空"
                disabled={busy} onClick={() => setConfirmClear(false)}>
                再想想
              </Button>
            </div>
          )}
          {confirmDiscard && (
            <div className="flex flex-wrap items-center gap-2 rounded-card bg-danger-soft px-3 py-2" role="alert">
              <p className="min-w-0 flex-1 text-sm text-danger">
                放弃未保存的修改？
              </p>
              <Button variant="danger" size="sm" aria-label="确认放弃修改"
                onClick={() => { const act = confirmDiscard; setConfirmDiscard(null); act(); }}>
                放弃修改
              </Button>
              <Button variant="ghost" size="sm" aria-label="继续编辑"
                onClick={() => setConfirmDiscard(null)}>
                继续编辑
              </Button>
            </div>
          )}
        </div>
        {draft && (
          <form ref={formRef} className="mt-4 space-y-3 border-t border-border pt-4"
            onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <p className="text-sm font-medium">
              {draft.id == null ? "添加模型" : "编辑模型"}
            </p>
            <FormField label="厂商">
              <Select variant="compact" aria-label="厂商" disabled={busy}
                value={draft.provider}
                onChange={(e) => patch(applyProviderPreset(draft, e.target.value))}>
                <optgroup label="对话模型">
                  {AI_PROVIDER_PRESETS.map((p) => (
                    <option key={p.key} value={p.key}>{p.label}</option>
                  ))}
                </optgroup>
                <optgroup label="图生视频模型">
                  {VIDEO_PROVIDER_PRESETS.map((p) => (
                    <option key={p.key} value={p.key}>{p.label}</option>
                  ))}
                </optgroup>
              </Select>
            </FormField>
            <FormField label="名称">
              <Input variant="compact" aria-label="模型名称" disabled={busy}
                ref={(el) => { fieldRefs.current.name = el; }}
                {...FIELDS.saveAiModel.name}
                value={draft.name} error={fieldErrors.name}
                onChange={(e) => patch({ name: e.target.value })}
                placeholder="如 DeepSeek 日常"
                enterKeyHint="next" autoComplete="off" />
            </FormField>
            <FormField label="接口地址（Base URL）">
              <Input variant="compact" aria-label="接口地址" disabled={busy}
                ref={(el) => { fieldRefs.current.baseUrl = el; }}
                {...FIELDS.saveAiModel.baseUrl}
                value={draft.baseUrl} error={fieldErrors.baseUrl}
                onChange={(e) => patch({ baseUrl: e.target.value })}
                placeholder="https://api.example.com/v1"
                inputMode="url" autoCapitalize="off" autoCorrect="off"
                enterKeyHint="next" autoComplete="off" />
            </FormField>
            {showDefaultAddress && preset && (
              <TextButton aria-label="使用厂商默认地址" disabled={busy}
                onClick={() => patch({ baseUrl: preset.baseUrl })}>
                使用厂商默认地址
              </TextButton>
            )}
            <FormField label="模型名">
              <Input variant="compact" aria-label="模型名" disabled={busy}
                ref={(el) => { fieldRefs.current.model = el; }}
                {...FIELDS.saveAiModel.model}
                value={draft.model} error={fieldErrors.model}
                onChange={(e) => patch({ model: e.target.value })}
                placeholder={preset?.modelHint}
                autoCapitalize="off" autoCorrect="off"
                enterKeyHint="next" autoComplete="off" />
            </FormField>
            <FormField label="API Key">
              <span className="relative block">
                <Input variant="compact" aria-label="API Key" disabled={busy}
                  ref={(el) => { fieldRefs.current.apiKey = el; }}
                  type={showKey ? "text" : "password"}
                  {...FIELDS.saveAiModel.apiKey}
                  value={draft.apiKey} error={fieldErrors.apiKey}
                  onChange={(e) => patch({ apiKey: e.target.value })}
                  placeholder={
                    draft.id != null && draft.keyHint
                      ? testBlocked
                        ? "改地址后重新填 Key"
                        : `已保存（${draft.keyHint}），留空不改`
                      : draft.id != null
                        ? "Key 已清空，重新填"
                        : "粘贴服务商给的 Key"
                  }
                  autoCapitalize="off" autoCorrect="off" autoComplete="off"
                  enterKeyHint="done" className="w-full" />
                <IconButton type="button" size={32} variant="plain" disabled={busy}
                  className="center-y absolute right-1 top-1/2"
                  aria-label={showKey ? "隐藏 Key" : "显示 Key"}
                  onClick={() => setShowKey((v) => !v)}>
                  {showKey ? <EyeOff size={ICON_SIZE.md} /> : <Eye size={ICON_SIZE.md} />}
                </IconButton>
              </span>
            </FormField>
            {testBlocked && (
              <p className="text-xs text-danger" role="alert">
                改地址后需重新填 Key 才能测试或保存，避免已存的 Key 被发到新地址。
              </p>
            )}
            <p className="ui-hint">
              Key 以明文存服务端数据库（平台无密钥托管），不回传页面，
              导出/备份不含它。选自有模型时，卡片标题、内容与连线上下文
              会发往该地址；失败回落内置时同一内容再发内置模型。
            </p>
            {confirmHost && (
              <p className="text-sm text-danger" role="alert">
                卡片上下文将发送到 {confirmHost}，确认无误再点一次保存。
              </p>
            )}
            {error && (
              <p className="text-sm text-danger" role="alert">{error}</p>
            )}
            {testNote && (
              <p className={`flex items-start gap-1.5 text-sm ${
                  testNote.ok ? "text-success" : "text-danger"
                }`} role="status">
                {testNote.ok ? (
                  <Check size={ICON_SIZE.md} className="mt-0.5 shrink-0" />
                ) : (
                  <XCircle size={ICON_SIZE.md} className="mt-0.5 shrink-0" />
                )}
                <span>{testNote.text}</span>
              </p>
            )}
            {confirmDelete && draft.id != null ? (
              <div className="flex flex-wrap items-center gap-2 rounded-card bg-danger-soft px-3 py-2">
                <p className="min-w-0 flex-1 text-sm text-danger">
                  确定删除这个模型？Key 一并删掉，不能恢复。
                </p>
                <Button variant="danger" size="sm" aria-label="确认删除模型"
                  loading={remove.isPending} disabled={busy}
                  onClick={() => draft.id != null && remove.mutate(draft.id)}>
                  确认删除
                </Button>
                <Button variant="ghost" size="sm" aria-label="取消删除模型"
                  disabled={busy} onClick={() => setConfirmDelete(false)}>
                  再想想
                </Button>
              </div>
            ) : (
              <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t border-border bg-surface pb-1 pt-3">
                <Button type="submit" variant="primary" size="sm" aria-label="保存模型"
                  loading={save.isPending} disabled={busy}>
                  保存
                </Button>
                <Button variant="ghost" size="sm" aria-label="测试连接"
                  loading={test.isPending} disabled={busy || testBlocked}
                  onClick={runTest}>
                  测试连接
                </Button>
                <Button variant="ghost" size="sm" aria-label="取消编辑模型"
                  disabled={busy} onClick={() => openDraft(null)}>
                  取消
                </Button>
                {draft.id != null && (
                  <Button variant="ghost" size="sm" className="ml-auto text-danger"
                    aria-label={`删除模型「${draft.name}」`} disabled={busy}
                    onClick={() => setConfirmDelete(true)}>
                    <Trash2 size={ICON_SIZE.sm} /> 删除
                  </Button>
                )}
              </div>
            )}
          </form>
        )}
      </DialogPanel>
    </DialogShell>
    </div>,
    document.body,
  );
}
