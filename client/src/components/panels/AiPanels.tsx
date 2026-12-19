// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../../api";
import { referencePayloadFor } from "../../lib/image-tools";
import { NEGATIVE_GROUPS, negativeTermsOf, toggleNegativeTerm } from "../../lib/prompt-history";
import {
deleteGenPreset,
readGenPresets,
readLastSeed,
readPromptFavorites,
readPromptHistory,
recordPromptUse,
togglePromptFavoriteStored,
saveGenPreset,
writeLastSeed,
} from "../../lib/prefs";
import {
normalizeSeed,
presetNameOf,
randomSeed,
type GenPreset,
} from "../../lib/generation-presets";
import { KIND_META } from "../../lib/kind-meta";
import { fillTemplate, missingTemplateVars, templateVarsOf } from "../../lib/prompt-template";
import { SuffixPresetFolds, TemplateVarsField } from "./GenerateExtras";
import { StrengthSliders } from "./GenerateStrength";
import { PresetCompare, PromptHistoryFavorites } from "./GenerateFavorites";
import { applyGenStrength, type GenStrength } from "../../lib/gen-strength";
import { readGenStrength, writeGenStrength } from "../../lib/prefs";
import { type CanvasNode } from "../../lib/types";
import { AdvancedFold, Chip, Spinner } from "../ui";
import { SIDE_PANEL_CLS, SidePanelHeader } from "./SidePanelHeader";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Image as ImageIcon, LayoutGrid, RefreshCw, Sparkles, Wand2 } from "lucide-react";
import { useState } from "react";
import { FIELDS } from "../../lib/fields";

/** Generate panel: opens only from the card top-bar 生成 icon.
 *  Instruction + orientation + the one generate button, with
 *  多版本 / 换到本卡 / 扩写提示词 as small options and the
 *  generation history below — everything generation in one place,
 *  nothing duplicated in the property panel. */
export function GeneratePanel(props: {
  leaving: boolean;
  node: CanvasNode;
  generating: boolean;
  onClose: () => void;
  flushBefore: () => Promise<boolean>;
  invalidate: () => void;
  showNotice: (t: string) => void;
  referenceNode: CanvasNode | null;
  onGenerateFromCard: (
    instruction: string,
    orientation: "portrait" | "square" | "landscape",
    useReference: boolean,
    seed: string,
  ) => void;
  onOpenVariants: (instruction: string) => void;
  onSelectNode: (id: number) => void;
}) {
  const { node } = props;
  const meta = KIND_META[node.kind];
  const locked = node.kind === "character" && node.data.locked === "1";
  const [orientation, setOrientation] = useState<"portrait" | "square" | "landscape">(node.kind === "shot" ? "landscape" : "portrait");
  const [genInstruction, setGenInstruction] = useState("");
  // Template variables （提示词模板变量）: {{变量}} / {{变量:默认值}}
  // in the instruction render one input each; generation fills them.
  const [varValues, setVarValues] = useState<Record<string, string>>({});
  const templateVars = templateVarsOf(genInstruction);
  const [strength, setStrengthState] = useState<GenStrength>(readGenStrength);
  const setStrength = (next: GenStrength) => { setStrengthState(next); writeGenStrength(next); };
  const [useReference, setUseReference] = useState(true);
  const effectiveInstruction = applyGenStrength(fillTemplate(genInstruction, varValues), strength, useReference);
  const missingVars = missingTemplateVars(genInstruction, varValues);
  const [promptHistory, setPromptHistory] = useState<string[]>(readPromptHistory);
  const [promptFavorites, setPromptFavorites] = useState<string[]>(readPromptFavorites);
  const rememberInstruction = () => {
    if (genInstruction.trim()) {
      setPromptHistory(recordPromptUse(genInstruction));
    }
    if (normalizeSeed(seed)) writeLastSeed(seed);
  };
  // Seed reuse + parameter presets （种子复用 / 参数预设）: the seed
  // starts from the card's recorded genSeed, presets live on this
  // device and bundle instruction + orientation + seed + reference.
  const [seed, setSeed] = useState(() => normalizeSeed(node.data.genSeed));
  const [presets, setPresets] = useState<GenPreset[]>(() => readGenPresets());
  const lastSeed = readLastSeed();
  const applyPreset = (preset: GenPreset) => {
    setGenInstruction(preset.instruction);
    setOrientation(preset.orientation);
    setSeed(preset.seed);
    setUseReference(preset.useReference);
    if (preset.referenceWeight != null || preset.styleStrength != null) setStrength({ referenceWeight: preset.referenceWeight ?? strength.referenceWeight, styleStrength: preset.styleStrength ?? strength.styleStrength });
    props.showNotice(`已套用预设「${preset.name}」`);
  };
  const savePreset = () => {
    const draft = {
      instruction: genInstruction.trim(),
      orientation,
      seed: normalizeSeed(seed),
      useReference,
      referenceWeight: strength.referenceWeight,
      styleStrength: strength.styleStrength,
    };
    setPresets(saveGenPreset({ name: presetNameOf(draft), ...draft }));
    props.showNotice("参数预设已保存，下次一键套用");
  };
  const negativeTerms = negativeTermsOf(node.data.negative);
  const toggleNegative = async (term: string) => {
    if (locked) {
      props.showNotice("这张人物卡已锁定，先解锁再改负向词");
      return;
    }
    try {
      await props.flushBefore();
      await api.updateNode({
        id: node.id,
        data: { ...node.data, negative: toggleNegativeTerm(node.data.negative, term) },
      });
      props.invalidate();
    } catch {
      props.showNotice("负向词保存失败，请再试一次");
    }
  };
  const [selectedGenId, setSelectedGenId] = useState<number | null>(null);
  const [compareGenIds, setCompareGenIds] = useState<number[]>([]);
  const inputCls =
    "w-full rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm leading-relaxed outline-none transition-colors placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]";

  const expand = useMutation({
    mutationFn: async () => {
      await props.flushBefore();
      const r = await api.expandPrompt({
        name: node.title,
        appearance: node.data.appearance ?? "",
        outfit: node.data.outfit ?? "",
        vibe: node.data.vibe ?? "",
        style: node.data.style ?? "",
      });
      await api.updateNode({
        id: node.id,
        data: { ...node.data, prompt: r.prompt, negative: r.negative },
      });
    },
    onSuccess: () => {
      props.invalidate();
      props.showNotice("提示词已扩写并保存到卡片");
    },
    onError: (e) =>
      props.showNotice(e instanceof Error ? e.message : "扩写失败，请再试一次"),
  });

  // 换到本卡 prompt: stored prompt/caption if the card has one, else
  // its fields / title, plus the instruction typed here.
  const referencePrompt = () => {
    const data = node.data;
    const base = [
      (data.prompt ?? "").trim() ||
        [data.appearance, data.outfit, data.vibe, data.style, data.caption]
          .map((s) => (s ?? "").trim())
          .filter(Boolean)
          .join(", ") ||
        (node.kind === "image" &&
        node.title.trim() &&
        node.title.trim() !== "参考图"
          ? node.title.trim()
          : ""),
      effectiveInstruction.trim(),
    ]
      .filter(Boolean)
      .join(", ");
    if (!base) return "";
    const full =
      node.kind === "character" || node.kind === "subject"
        ? `${base}, character reference sheet, full body, front view, neutral plain background, consistent character design, no text, no watermark`
        : base;
    return full.slice(0, 2000);
  };

  const generate = useMutation({
    mutationFn: async () => {
      await props.flushBefore();
      return api.generateImage({
        nodeId: node.id,
        prompt: referencePrompt(),
        orientation,
        seed: normalizeSeed(seed) || undefined,
        reference: useReference ? await referencePayloadFor(props.referenceNode) : undefined,
      });
    },
    onSuccess: (r) => {
      props.showNotice(r.referenceUsed ? "参考图生成好了（已带参考图）" : "参考图生成好了");
      props.invalidate();
    },
    onError: () => props.showNotice("生成失败，请换个描述再试"),
  });

  const generationsQuery = useQuery({
    queryKey: ["generations", node.id],
    queryFn: () => api.listGenerations({ nodeId: node.id }),
    retry: 1,
  });
  const generations = generationsQuery.data?.generations ?? [];
  const selectedGen = generations.find((g) => g.id === selectedGenId) ?? null;
  const placeGeneration = useMutation({
    mutationFn: (generationId: number) =>
      api.placeGeneration({
        generationId,
        x: node.x + node.w + 56,
        y: node.y + node.h + 40,
      }),
    onSuccess: ({ node: placed }) => {
      props.showNotice("已放回画布");
      props.invalidate();
      props.onSelectNode(placed.id);
    },
    onError: () => props.showNotice("放回画布失败，请再试一次"),
  });
  const applyGeneration = useMutation({
    mutationFn: (generationId: number) =>
      api.applyGeneration({ generationId, nodeId: node.id }),
    onSuccess: () => {
      props.showNotice("已设为这张卡的参考图");
      props.invalidate();
    },
    onError: () => props.showNotice("设置失败，请再试一次"),
  });
  const deleteGeneration = useMutation({
    mutationFn: (id: number) => api.deleteGeneration({ id }),
    onSuccess: () => {
      setSelectedGenId(null);
      props.showNotice("生成记录已删除，画布上的卡不受影响");
      void generationsQuery.refetch();
    },
    onError: () => props.showNotice("删除失败，请再试一次"),
  });
  const setFrameFromGen = async (
    key: "firstFrameId" | "lastFrameId",
    resultNodeId: number,
  ) => {
    try {
      await props.flushBefore();
      await api.updateNode({
        id: node.id,
        data: { ...node.data, [key]: String(resultNodeId) },
      });
      props.invalidate();
      props.showNotice(key === "firstFrameId" ? "已设为首帧" : "已设为尾帧");
    } catch {
      props.showNotice("设置失败，请再试一次");
    }
  };

  return (
    <aside
      aria-label={`生成面板：${node.title || meta.label}`}
      className={`${SIDE_PANEL_CLS} ${props.leaving ? "inspector-out leaving" : "inspector-in"}`}
    >
      <SidePanelHeader
        icon={<Sparkles size={16} />}
        title="生成"
        subtitle={node.title || meta.label}
        onClose={props.onClose}
        closeLabel="关闭生成面板"
      />
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-safe-offset-4 pt-3 sm:pb-4">
        <input
          id="gen-instruction"
          aria-label={
            node.kind === "character" ? "想要的表情或动作" : "生成补充要求"
          }
          className={inputCls}
          {...FIELDS.generateFromCard.instruction}
          value={genInstruction}
          onChange={(e) => setGenInstruction(e.target.value)}
          placeholder={
            node.kind === "character"
              ? "想要的表情 / 动作，如：挥手打招呼"
              : node.kind === "shot"
                ? "补充要求（可选），如：夜景，暖色灯光"
                : node.kind === "image"
                  ? "想生成什么，如：同一只小鹿挥手，浅色背景"
                  : "补充要求（可选），如：换个角度，浅色背景"
          }
        />
        <PromptHistoryFavorites
          instruction={genInstruction}
          history={promptHistory}
          favorites={promptFavorites}
          onPick={setGenInstruction}
          onToggleFavorite={(entry) => {
            const next = togglePromptFavoriteStored(entry);
            setPromptFavorites(next);
            props.showNotice(
              next.some((f) => f.toLowerCase() === entry.trim().toLowerCase())
                ? "已收藏这句提示词，下次在收藏里点选"
                : "已取消收藏这句提示词",
            );
          }}
        />
        <TemplateVarsField vars={templateVars} values={varValues} missing={missingVars}
          onChange={(name, value) => setVarValues((cur) => ({ ...cur, [name]: value }))}
          onInsertExample={() => setGenInstruction((cur) => `${cur ? `${cur}，` : ""}{{表情:挥手打招呼}}，{{背景:浅色纯背景}}`)} />
        <div className="mt-2 flex gap-1.5">
          <select
            aria-label="生成图片方向"
            className="w-[76px] shrink-0 rounded-full border border-transparent bg-[var(--surface-2)] px-2.5 py-2 text-[13px] outline-none focus:border-[var(--accent)]"
            value={orientation}
            onChange={(e) =>
              setOrientation(
                e.target.value as "portrait" | "square" | "landscape",
              )
            }
          >
            <option value="portrait">竖版</option>
            <option value="square">方形</option>
            <option value="landscape">横版</option>
          </select>
          <button
            type="button"
            aria-label={
              node.kind === "shot"
                ? "生成分镜图"
                : node.kind === "character"
                  ? "生成新表情"
                  : "生成新图"
            }
            disabled={props.generating}
            onClick={() => {
              if (missingVars.length > 0) {
                props.showNotice(`先填模板变量：${missingVars.join("、")}`);
                return;
              }
              rememberInstruction();
              void props
                .flushBefore()
                .then(() =>
                  props.onGenerateFromCard(effectiveInstruction.trim(), orientation, useReference, normalizeSeed(seed)),
                );
            }}
            className="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
          >
            {props.generating ? (
              <>
                <Spinner size={15} /> 生成中…
              </>
            ) : (
              <>
                <Sparkles size={15} />
                {node.kind === "shot"
                  ? "生成分镜图"
                  : node.kind === "character"
                    ? "生成新表情"
                    : "生成新图"}
              </>
            )}
          </button>
        </div>
        {props.referenceNode?.imageUrl ? (
          <button
            type="button"
            aria-label={useReference ? "生成时带参考图，点击关闭" : "生成时不带参考图，点击开启"}
            aria-pressed={useReference}
            onClick={() => setUseReference((v) => !v)}
            className={`mt-2 flex w-full items-center gap-2 rounded-2xl px-2.5 py-2 text-left text-[13px] font-medium ${useReference ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
          >
            <img src={props.referenceNode.thumbUrl ?? props.referenceNode.imageUrl} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" loading="lazy" decoding="async" />
            <span className="min-w-0 flex-1 truncate">
              带参考图生成 · {props.referenceNode.title || "主体定稿图"}
            </span>
            <span className="shrink-0 text-xs">{useReference ? "已开" : "已关"}</span>
          </button>
        ) : (
          <p className="mt-2 rounded-2xl bg-[var(--surface-2)] px-3 py-2 text-xs leading-relaxed text-[var(--dim)]">
            还没有参考图：给主体卡放一张定稿图并连上，生成时会自动带上，保持同一主体。
          </p>
        )}
        <AdvancedFold hint="多版本 · 换到本卡">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            aria-label="多版本生成九宫格挑选"
            onClick={() => {
              if (missingVars.length > 0) {
                props.showNotice(`先填模板变量：${missingVars.join("、")}`);
                return;
              }
              void props
                .flushBefore()
                .then(() => props.onOpenVariants(effectiveInstruction.trim()));
            }}
            className="flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)]"
          >
            <LayoutGrid size={13} /> 多版本 4 / 9
          </button>
          {(node.kind === "character" || node.kind === "image") && (
            <button
              type="button"
              aria-label="AI 生成并换到这张卡上"
              title="生成一张直接换到这张卡上，旧图留在生成历史里"
              disabled={generate.isPending || !referencePrompt() || locked}
              onClick={() => { rememberInstruction(); generate.mutate(); }}
              className="flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)] disabled:opacity-50"
            >
              {generate.isPending ? (
                <Spinner size={13} />
              ) : (
                <RefreshCw size={13} />
              )}
              {generate.isPending ? "生成中…" : "换到本卡"}
            </button>
          )}
          {node.kind === "character" && (
            <button
              type="button"
              aria-label="AI 扩写英文提示词"
              disabled={expand.isPending || locked}
              onClick={() => expand.mutate()}
              className="flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)] disabled:opacity-50"
            >
              {expand.isPending ? (
                <Spinner size={13} />
              ) : (
                <Wand2 size={13} />
              )}
              {expand.isPending ? "扩写中…" : "扩写提示词"}
            </button>
          )}
        </div>
        </AdvancedFold>
        <SuffixPresetFolds instruction={genInstruction} onInstruction={setGenInstruction} />
        <StrengthSliders strength={strength} useReference={useReference} hasReference={!!props.referenceNode?.imageUrl} onChange={setStrength} />
        <AdvancedFold hint={`负向词库${negativeTerms.length ? ` · 已选 ${negativeTerms.length}` : ""}`}>
          <div className="space-y-2">
            {NEGATIVE_GROUPS.map((group) => (
              <div key={group.label} className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`负向词：${group.label}`}>
                <span className="text-[11px] font-medium text-[var(--dim)]">{group.label}</span>
                {group.terms.map((term) => (
                  <Chip
                    key={term}
                    label={term}
                    ariaLabel={`${negativeTerms.includes(term) ? "移除" : "添加"}负向词：${term}`}
                    pressed={negativeTerms.includes(term)}
                    onClick={() => void toggleNegative(term)}
                  />
                ))}
              </div>
            ))}
            <p className="text-xs leading-relaxed text-[var(--dim)]">
              点选写入这张卡的负面提示词，提示词包、ComfyUI 工作流和视频提示词导出都会带上。
            </p>
          </div>
        </AdvancedFold>
        <AdvancedFold hint={`种子与参数预设${normalizeSeed(seed) ? ` · 种子 ${normalizeSeed(seed)}` : ""}`}>
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <input
                aria-label="生成种子 seed，留空为随机"
                inputMode="numeric"
                value={seed}
                onChange={(e) => setSeed(e.target.value.replace(/\D/g, "").slice(0, 10))}
                placeholder="种子 seed（留空随机）"
                className="min-w-0 flex-1 rounded-full border border-transparent bg-[var(--surface-2)] px-3 py-1.5 text-[13px] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
              />
              <Chip label="随机" ariaLabel="随机生成一个种子" pressed={false} onClick={() => setSeed(randomSeed())} />
              {lastSeed && lastSeed !== normalizeSeed(seed) && (
                <Chip label={`复用上次 ${lastSeed}`} ariaLabel={`复用上次的种子 ${lastSeed}`} pressed={false} onClick={() => setSeed(lastSeed)} />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-label="把当前要求、方向、种子和参考图设置保存为参数预设"
                onClick={savePreset}
                className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--accent)]"
              >
                保存为预设
              </button>
              {presets.map((preset) => (
                <span key={preset.name} className="flex items-center gap-0.5">
                  <Chip
                    label={preset.name}
                    ariaLabel={`套用参数预设：${preset.name}`}
                    pressed={false}
                    onClick={() => applyPreset(preset)}
                  />
                  <button
                    type="button"
                    aria-label={`删除参数预设：${preset.name}`}
                    onClick={() => setPresets(deleteGenPreset(preset.name))}
                    className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)]"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <PresetCompare presets={presets} />
            <p className="text-xs leading-relaxed text-[var(--dim)]">
              种子会写入提示词并记在这张卡上：同种子 + 同要求 + 同参考图就是可复用的配方，提示词包和 ComfyUI 导出也会带上。
            </p>
          </div>
        </AdvancedFold>
        {generations.length > 0 && (
          <div className="mt-3 border-t border-[var(--border)] pt-3">
            <p className="text-xs font-medium text-[var(--dim)]">
              生成历史 · {generations.length} 张
            </p>
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {generations.map((g) => (
                <div key={g.id} className="flex shrink-0 flex-col items-center gap-1">
                <button
                  type="button"
                  aria-label={`查看生成图 ${g.instruction || g.id}`}
                  aria-pressed={selectedGen?.id === g.id}
                  onClick={() =>
                    setSelectedGenId(selectedGen?.id === g.id ? null : g.id)
                  }
                  className={`overflow-hidden rounded-xl ${
                    selectedGen?.id === g.id
                      ? "ring-2 ring-[var(--accent)]"
                      : "ring-1 ring-[var(--border)]"
                  }`}
                >
                  {g.imageUrl ? (
                    <img
                      src={g.imageUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-12 w-12 object-cover"
                    />
                  ) : (
                    <span className="flex h-12 w-12 items-center justify-center bg-[var(--surface-2)] text-[var(--dim)]">
                      <ImageIcon size={18} />
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  aria-label={`${compareGenIds.includes(g.id) ? "取消对比" : "加入对比"}生成图 ${g.instruction || g.id}`}
                  aria-pressed={compareGenIds.includes(g.id)}
                  onClick={() => setCompareGenIds((prev) =>
                    prev.includes(g.id) ? prev.filter((x) => x !== g.id) : [...prev.slice(-1), g.id],
                  )}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${compareGenIds.includes(g.id) ? "bg-[var(--selection)] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
                  style={{ minHeight: 0 }}
                >
                  对比
                </button>
                </div>
              ))}
            </div>
            {compareGenIds.length === 2 && (
              <div aria-label="两张生成图并排对比" className="mt-2 rounded-2xl bg-[var(--surface-2)] p-2">
                <p className="pb-1.5 text-xs font-medium text-[var(--dim)]">并排对比选优</p>
                <div className="grid grid-cols-2 gap-2">
                  {compareGenIds.map((gid) => {
                    const g = generations.find((x) => x.id === gid);
                    if (!g) return null;
                    return (
                      <figure key={gid} className="min-w-0">
                        {g.imageUrl
                          ? <img src={g.imageUrl} alt={`对比生成图 ${g.instruction || g.id}`} className="h-36 w-full rounded-xl bg-[var(--surface)] object-contain" loading="lazy" decoding="async" />
                          : <div className="flex h-36 items-center justify-center rounded-xl bg-[var(--surface)] text-xs text-[var(--dim)]">图片已失效</div>}
                        <figcaption className="mt-1 truncate text-center text-[11px] text-[var(--dim)]">
                          {g.instruction || "生成图"} · {new Date(g.createdAt).toLocaleDateString("zh-CN")}
                        </figcaption>
                        <div className="mt-1 flex gap-1">
                          <button type="button" aria-label={`把对比图 ${g.instruction || g.id} 放回画布`}
                            disabled={placeGeneration.isPending}
                            onClick={() => placeGeneration.mutate(g.id)}
                            className="flex-1 rounded-full bg-[var(--surface)] px-2 py-1.5 text-xs font-medium disabled:opacity-50">
                            放回画布
                          </button>
                          {(node.kind === "character" || node.kind === "image") && (
                            <button type="button" aria-label={`把对比图 ${g.instruction || g.id} 设为本卡图`}
                              disabled={applyGeneration.isPending}
                              onClick={() => applyGeneration.mutate(g.id)}
                              className="flex-1 rounded-full bg-[var(--accent)] px-2 py-1.5 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-50">
                              选这张
                            </button>
                          )}
                        </div>
                      </figure>
                    );
                  })}
                </div>
              </div>
            )}
            {selectedGen && (
              <div className="mt-2">
                <div className="grid grid-cols-2 gap-2">
                  <figure>
                    {node.imageUrl ? (
                      <img
                        src={node.thumbUrl ?? node.imageUrl}
                        alt="当前卡片图"
                        className="h-24 w-full rounded-xl bg-[var(--surface-2)] object-contain" loading="lazy" decoding="async" />
                    ) : (
                      <div className="flex h-24 items-center justify-center rounded-xl bg-[var(--surface-2)] text-xs text-[var(--dim)]">
                        本卡暂无图
                      </div>
                    )}
                    <figcaption className="mt-1 text-center text-[11px] text-[var(--dim)]">
                      本卡当前图
                    </figcaption>
                  </figure>
                  <figure>
                    {selectedGen.imageUrl ? (
                      <img
                        src={selectedGen.imageUrl}
                        alt="选中的生成图"
                        className="h-24 w-full rounded-xl bg-[var(--surface-2)] object-contain" loading="lazy" decoding="async" />
                    ) : (
                      <div className="flex h-24 items-center justify-center rounded-xl bg-[var(--surface-2)] text-xs text-[var(--dim)]">
                        图片已失效
                      </div>
                    )}
                    <figcaption className="mt-1 truncate text-center text-[11px] text-[var(--dim)]">
                      {selectedGen.instruction || "生成图"} ·{" "}
                      {new Date(selectedGen.createdAt).toLocaleDateString(
                        "zh-CN",
                      )}
                    </figcaption>
                  </figure>
                </div>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    aria-label="把这张生成图放回画布"
                    disabled={placeGeneration.isPending}
                    onClick={() => placeGeneration.mutate(selectedGen.id)}
                    className="flex-1 rounded-full bg-[var(--surface-2)] px-2 py-2 text-xs font-medium disabled:opacity-50"
                  >
                    放回画布
                  </button>
                  {node.kind === "shot" && selectedGen.resultNodeId != null && (
                    <>
                      <button
                        type="button"
                        aria-label="把这张生成图设为首帧"
                        onClick={() =>
                          void setFrameFromGen(
                            "firstFrameId",
                            selectedGen.resultNodeId as number,
                          )
                        }
                        className="flex-1 rounded-full bg-[var(--surface-2)] px-2 py-2 text-xs font-medium"
                      >
                        设为首帧
                      </button>
                      <button
                        type="button"
                        aria-label="把这张生成图设为尾帧"
                        onClick={() =>
                          void setFrameFromGen(
                            "lastFrameId",
                            selectedGen.resultNodeId as number,
                          )
                        }
                        className="flex-1 rounded-full bg-[var(--surface-2)] px-2 py-2 text-xs font-medium"
                      >
                        设为尾帧
                      </button>
                    </>
                  )}
                  {(node.kind === "character" || node.kind === "image") && (
                    <button
                      type="button"
                      aria-label="把这张生成图设为本卡参考图"
                      disabled={applyGeneration.isPending}
                      onClick={() => applyGeneration.mutate(selectedGen.id)}
                      className="flex-1 rounded-full bg-[var(--surface-2)] px-2 py-2 text-xs font-medium disabled:opacity-50"
                    >
                      设为本卡图
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="删除这条生成记录"
                    disabled={deleteGeneration.isPending}
                    onClick={() => deleteGeneration.mutate(selectedGen.id)}
                    className="rounded-full bg-[var(--surface-2)] px-3 py-2 text-xs font-medium text-[var(--danger)] disabled:opacity-50"
                  >
                    删除记录
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
