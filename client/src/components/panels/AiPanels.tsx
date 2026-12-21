import { api } from "../../api";
import { ICON_SIZE } from "../../lib/tokens";
import { referencePayloadFor } from "../../lib/image-tools";
import { NEGATIVE_GROUPS, negativeTermsOf, toggleNegativeTerm } from "../../lib/prompt-history";
import {
deleteGenPreset,
togglePromptFavoriteStored,
} from "../../lib/prefs";
import {
normalizeSeed,
randomSeed,
} from "../../lib/generation-presets";
import { KIND_META } from "../../lib/kind-meta";
import { fillTemplate, missingTemplateVars, templateVarsOf } from "../../lib/prompt-template";
import { SuffixPresetFolds, TemplateVarsField } from "./GenerateExtras";
import { StrengthSliders } from "./GenerateStrength";
import { PresetCompare, PromptHistoryFavorites } from "./GenerateFavorites";
import { PromptScore } from "./PromptScore";
import { PromptAbTest } from "./PromptAbTest"; // v1.3.0
import { GenerationHistory } from "./GenerationHistory";
import { PromptVersionCompare } from "./PromptVersionCompare";
import { PromptTranslate } from "./PromptTranslate";
import { PromptStructured } from "./PromptStructured";
import { GenerateReference } from "./GenerateReference";
import { genOrientationOf } from "../../lib/gen-size";
import { recipeOfGeneration, recipeSummary } from "../../lib/gen-reuse";
import { applyGenStrength, type GenStrength } from "../../lib/gen-strength";
import { readGenStrength, writeGenStrength } from "../../lib/prefs";
import { type CanvasNode } from "../../lib/types";
import { type PatchBoard, patchOrRefetch } from "../../lib/board-patch";
import { attachGeneratedThumbnail } from "../../lib/generated-thumbnail";
import { Button, IconButton } from "../ui/Button";
import { AdvancedFold } from "../ui/Controls";
import { Chip } from "../ui/Form";
import { EmptyState, Spinner } from "../ui/Feedback";
import { Select, Input } from "../ui/Input";
import { SIDE_PANEL_CLS, SidePanelHeader } from "./SidePanelHeader";
import { useMutation, useQuery } from "@tanstack/react-query";
import { LayoutGrid, RefreshCw, Sparkles, Wand2 } from "lucide-react";
import { useState } from "react";
import { FIELDS } from "../../lib/fields";
import { useGenPresets } from "../../hooks/useGenPresets";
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
  invalidate: (reason: string) => void;
  patchBoard: PatchBoard;
  showNotice: (t: string) => void;
  referenceNode: CanvasNode | null;
  styleCandidates: CanvasNode[];
  onGenerateFromCard: (
    instruction: string,
    orientation: "portrait" | "square" | "landscape",
    useReference: boolean,
    seed: string,
    styleRefNode: CanvasNode | null,
    styleRefWeight: number,
  ) => void;
  onOpenVariants: (instruction: string) => void;
  onRunAbTest: (a: string, b: string, o: "portrait" | "square" | "landscape") => void;
  onSelectNode: (id: number) => void;
}) {
  const { node } = props;
  const meta = KIND_META[node.kind];
  const locked = node.kind === "character" && node.data.locked === "1";
  const [orientation, setOrientation] = useState<"portrait" | "square" | "landscape">(genOrientationOf(node.data) ?? (node.kind === "shot" ? "landscape" : "portrait"));
  const [genInstruction, setGenInstruction] = useState("");
  // Template variables （提示词模板变量）: {{变量}} / {{变量:默认值}}
  // in the instruction render one input each; generation fills them.
  const [varValues, setVarValues] = useState<Record<string, string>>({});
  const templateVars = templateVarsOf(genInstruction);
  const [strength, setStrengthState] = useState<GenStrength>(readGenStrength);
  const setStrength = (next: GenStrength) => { setStrengthState(next); writeGenStrength(next); };
  const [useReference, setUseReference] = useState(true);
  const [styleRefId, setStyleRefId] = useState<number | null>(null);
  const styleRefNode = props.styleCandidates.find((n) => n.id === styleRefId) ?? null;
  const effectiveInstruction = applyGenStrength(fillTemplate(genInstruction, varValues), strength, useReference);
  const missingVars = missingTemplateVars(genInstruction, varValues);
  const {
    promptHistory, promptFavorites,
    setPromptFavorites, rememberInstruction, seed, setSeed,
    presets, setPresets, lastSeed, applyPreset, savePreset,
  } = useGenPresets({
    node, genInstruction, orientation, useReference, strength,
    setGenInstruction, setOrientation, setUseReference,
    setStrength, showNotice: props.showNotice,
  });
  const negativeTerms = negativeTermsOf(node.data.negative);
  const toggleNegative = async (term: string) => {
    if (locked) {
      props.showNotice("卡已锁定，先解锁");
      return;
    }
    try {
      await props.flushBefore();
      const data = { ...node.data, negative: toggleNegativeTerm(node.data.negative, term) };
      const { updatedAt } = await api.updateNode({ id: node.id, data });
      patchOrRefetch(props.patchBoard, props.invalidate, {
          nodePatches: new Map([[node.id, { data, updatedAt }]]),
        });
    } catch {
      props.showNotice("负向词保存失败，请再试一次");
    }
  };
  const [selectedGenId, setSelectedGenId] = useState<number | null>(null);
  const [compareGenIds, setCompareGenIds] = useState<number[]>([]);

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
      const data = { ...node.data, prompt: r.prompt, negative: r.negative };
      const { updatedAt } = await api.updateNode({ id: node.id, data });
      return { data, updatedAt };
    },
    onSuccess: ({ data, updatedAt }) => {
      patchOrRefetch(props.patchBoard, props.invalidate, {
          nodePatches: new Map([[node.id, { data, updatedAt }]]),
        });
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
      props.showNotice(r.referenceUsed ? "参考图生成好了（参考已转描述）" : "参考图生成好了");
      patchOrRefetch(props.patchBoard, props.invalidate, {
          nodePatches: new Map([[node.id, {
            imageUrl: r.imageUrl, thumbUrl: null,
            imageBlobKey: r.imageBlobKey, thumbBlobKey: null,
            updatedAt: r.updatedAt,
            ...(r.data ? { data: r.data } : {}),
          }]]),
        });
      attachGeneratedThumbnail(node.id, r.imageBlobKey, r.imageUrl,
        (patch) => patchOrRefetch(props.patchBoard, props.invalidate,
          { nodePatches: new Map([[node.id, patch]]) }));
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
    onSuccess: ({ node: placed, edge }) => {
      props.showNotice("已放回画布");
      patchOrRefetch(props.patchBoard, props.invalidate, {
          nodes: [placed], edges: edge ? [edge] : [],
        });
      attachGeneratedThumbnail(placed.id, placed.imageBlobKey, placed.imageUrl,
        (patch) => patchOrRefetch(props.patchBoard, props.invalidate,
          { nodePatches: new Map([[placed.id, patch]]) }));
      props.onSelectNode(placed.id);
    },
    onError: () => props.showNotice("放回画布失败，请再试一次"),
  });
  const applyGeneration = useMutation({
    mutationFn: (generationId: number) =>
      api.applyGeneration({ generationId, nodeId: node.id }),
    onSuccess: (applied) => {
      props.showNotice("已设为这张卡的参考图");
      patchOrRefetch(props.patchBoard, props.invalidate, {
          nodePatches: new Map([[node.id, {
            imageUrl: applied.imageUrl, thumbUrl: null,
            imageBlobKey: applied.imageBlobKey, thumbBlobKey: null,
            updatedAt: applied.updatedAt,
          }]]),
        });
      attachGeneratedThumbnail(node.id, applied.imageBlobKey, applied.imageUrl,
        (patch) => patchOrRefetch(props.patchBoard, props.invalidate,
          { nodePatches: new Map([[node.id, patch]]) }));
    },
    onError: () => props.showNotice("设置失败，请再试一次"),
  });
  const deleteGeneration = useMutation({
    mutationFn: (id: number) => api.deleteGeneration({ id }),
    onSuccess: () => {
      setSelectedGenId(null);
      props.showNotice("记录已删除");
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
      const data = { ...node.data, [key]: String(resultNodeId) };
      const { updatedAt } = await api.updateNode({ id: node.id, data });
      patchOrRefetch(props.patchBoard, props.invalidate, {
          nodePatches: new Map([[node.id, { data, updatedAt }]]),
        });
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
        icon={<Sparkles size={ICON_SIZE.md} />}
        title="生成"
        subtitle={node.title || meta.label}
        onClose={props.onClose}
        closeLabel="关闭生成面板"
      />
      <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto px-3.5 pb-safe-offset-4 pt-3 sm:pb-4">
        <Input variant="compact" id="gen-instruction" aria-label={
            node.kind === "character" ? "想要的表情或动作" : "生成补充要求"
          } {...FIELDS.generateFromCard.instruction} value={genInstruction} onChange={(e) => setGenInstruction(e.target.value)} placeholder={
            node.kind === "character"
              ? "想要的表情 / 动作，如：挥手打招呼"
              : node.kind === "shot"
                ? "补充要求（可选），如：夜景，暖色灯光"
                : node.kind === "image"
                  ? "想生成什么，如：同一只小鹿挥手，浅色背景"
                  : "补充要求（可选），如：换个角度，浅色背景"
          } />
        <PromptScore text={genInstruction} />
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
        <PromptTranslate instruction={genInstruction} onReplace={setGenInstruction} showNotice={props.showNotice} />
        <PromptVersionCompare
          instruction={genInstruction} history={promptHistory}
          favorites={promptFavorites} onRestore={setGenInstruction}
        />
        <TemplateVarsField vars={templateVars} values={varValues} missing={missingVars}
          onChange={(name, value) => setVarValues((cur) => ({ ...cur, [name]: value }))}
          onInsertExample={() => setGenInstruction((cur) => `${cur ? `${cur}，` : ""}{{表情:挥手打招呼}}，{{背景:浅色纯背景}}`)} />
        <PromptStructured instruction={genInstruction} onReplace={setGenInstruction} />
        <div className="mt-2 flex gap-1.5">
          <Select
            aria-label="生成图片方向"
            className="w-19 shrink-0 rounded-full border border-transparent bg-surface-2 px-2.5 py-2 text-label outline-none focus:border-accent"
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
          </Select>
          <Button variant="primary" className="min-w-0 flex-1"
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
                  props.onGenerateFromCard(effectiveInstruction.trim(), orientation, useReference, normalizeSeed(seed), styleRefNode, strength.styleRefWeight),
                );
            }}
          >
            {props.generating ? (
              <>
                <Spinner size={ICON_SIZE.sm} /> 生成中…
              </>
            ) : (
              <>
                <Sparkles size={ICON_SIZE.sm} />
                {node.kind === "shot"
                  ? "生成分镜图"
                  : node.kind === "character"
                    ? "生成新表情"
                    : "生成新图"}
              </>
            )}
          </Button>
        </div>
        <GenerateReference
          referenceNode={props.referenceNode}
          useReference={useReference}
          onToggle={() => setUseReference((v) => !v)}
        />
        <AdvancedFold label="多版本/换到本卡" hint="选">
        <div className="flex flex-wrap gap-1.5">
          <Button variant="ghost" size="sm" className="gap-1 text-accent"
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
          >
            <LayoutGrid size={ICON_SIZE.xs} /> 多版本 4 / 9
          </Button>
          {(node.kind === "character" || node.kind === "image") && (
            <Button variant="ghost" size="sm" className="gap-1 text-accent"
              aria-label="AI 生成并换到这张卡上"
              title="生成并换图"
              disabled={generate.isPending || !referencePrompt() || locked}
              onClick={() => { rememberInstruction(); generate.mutate(); }}
            >
              {generate.isPending ? (
                <Spinner size={ICON_SIZE.xs} />
              ) : (
                <RefreshCw size={ICON_SIZE.xs} />
              )}
              {generate.isPending ? "生成中…" : "换到本卡"}
            </Button>
          )}
          {node.kind === "character" && (
            <Button variant="ghost" size="sm" className="gap-1 text-accent"
              aria-label="AI 扩写英文提示词"
              disabled={expand.isPending || locked}
              onClick={() => expand.mutate()}
            >
              {expand.isPending ? (
                <Spinner size={ICON_SIZE.xs} />
              ) : (
                <Wand2 size={ICON_SIZE.xs} />
              )}
              {expand.isPending ? "扩写中…" : "扩写提示词"}
            </Button>
          )}
        </div>
        </AdvancedFold>
        <PromptAbTest
          instructionA={genInstruction}
          busy={props.generating}
          onRun={(instructionB) =>
            props.onRunAbTest(genInstruction.trim(), instructionB, orientation)
          }
        />
        <SuffixPresetFolds instruction={genInstruction} onInstruction={setGenInstruction} />
        <StrengthSliders strength={strength} useReference={useReference} hasReference={!!props.referenceNode?.imageUrl} onChange={setStrength} styleCandidates={props.styleCandidates} styleRefId={styleRefId} onStyleRefChange={setStyleRefId} />
        <AdvancedFold label="负向词库" hint={negativeTerms.length ? `已选 ${negativeTerms.length}` : "防崩坏"}>
          <div className="space-y-2">
            {NEGATIVE_GROUPS.map((group) => (
              <div key={group.label} className="wrap-row" role="group" aria-label={`负向词：${group.label}`}>
                <span className="ui-label">{group.label}</span>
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
            <p className="ui-hint">
              点选写入这张卡的负面提示词，提示词包、ComfyUI 工作流和视频提示词导出都会带上。
            </p>
          </div>
        </AdvancedFold>
        <AdvancedFold label="种子与参数预设" hint={normalizeSeed(seed) ? `种子 ${normalizeSeed(seed)}` : "随机"}>
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <Input variant="pill" aria-label="生成种子 seed，留空为随机" inputMode="numeric" value={seed} onChange={(e) => setSeed(e.target.value.replace(/\D/g, "").slice(0, 10))} placeholder="种子 seed（留空随机）" className="min-w-0 flex-1 pl-3" />
              <Chip label="随机" ariaLabel="随机生成一个种子" pressed={false} onClick={() => setSeed(randomSeed())} />
              {lastSeed && lastSeed !== normalizeSeed(seed) && (
                <Chip label={`复用上次 ${lastSeed}`} ariaLabel={`复用上次的种子 ${lastSeed}`} pressed={false} onClick={() => setSeed(lastSeed)} />
              )}
            </div>
            <div className="wrap-row">
              <Button variant="ghost" size="sm" className="text-accent"
                aria-label="把当前要求、方向、种子和参考描述设置保存为参数预设"
                onClick={savePreset}
              >
                保存为预设
              </Button>
              {presets.map((preset) => (
                <span key={preset.name} className="flex items-center gap-0.5">
                  <Chip
                    label={preset.name}
                    ariaLabel={`套用参数预设：${preset.name}`}
                    pressed={false}
                    onClick={() => applyPreset(preset)}
                  />
                  <IconButton
                    aria-label={`删除参数预设：${preset.name}`}
                    onClick={() => setPresets(deleteGenPreset(preset.name))}
                    size={24} className="justify-center"
                  >
                    ×
                  </IconButton>
                </span>
              ))}
            </div>
            <PresetCompare presets={presets} />
            <p className="ui-hint">
              种子只写入提示词文字（出图模型不收种子参数），同种子不保证同图；提示词包与 ComfyUI 导出会带上。
            </p>
          </div>
        </AdvancedFold>
        {generationsQuery.isError && (
          <EmptyState compact title="生成历史没读出来" hint="记录还在，可能是网络问题。" actionLabel="重新读取" actionAriaLabel="重新读取生成历史" onAction={() => void generationsQuery.refetch()} />
        )}
        <GenerationHistory
          generations={generations} node={node} selectedGen={selectedGen}
          compareGenIds={compareGenIds} placePending={placeGeneration.isPending}
          applyPending={applyGeneration.isPending} deletePending={deleteGeneration.isPending}
          onSelectGen={setSelectedGenId} onToggleCompare={setCompareGenIds}
          onPlace={(id) => placeGeneration.mutate(id)}
          onApply={(id) => applyGeneration.mutate(id)}
          onDelete={(id) => deleteGeneration.mutate(id)}
          onSetFrame={(key, resultNodeId) => void setFrameFromGen(key, resultNodeId)}
          onReuse={(gen) => {
            const recipe = recipeOfGeneration(gen);
            setGenInstruction(recipe.instruction);
            setOrientation(recipe.orientation);
            setSeed(recipe.seed);
            props.showNotice(`已复用这条生成记录（${recipeSummary(recipe)}），改一改就能再生成`);
          }}
        />
      </div>
    </aside>
  );
}
