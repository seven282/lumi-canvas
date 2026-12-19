// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../../api";
import { copyText } from "../../lib/app-shared";
import { hasCardImage } from "../../lib/core";
import { referencePayloadFor } from "../../lib/image-tools";
import { NEGATIVE_GROUPS, negativeTermsOf, toggleNegativeTerm } from "../../lib/prompt-history";
import { readPromptHistory, recordPromptUse } from "../../lib/prefs";
import { KIND_META } from "../../lib/kind-meta";
import { type CanvasNode } from "../../lib/types";
import { AdvancedFold, Chip, Spinner } from "../ui";
import { SIDE_PANEL_CLS, SidePanelHeader } from "./SidePanelHeader";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowUp, Bot, Clapperboard, Image as ImageIcon, LayoutGrid, RefreshCw, Sparkles, Wand2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  ) => void;
  onOpenVariants: (instruction: string) => void;
  onSelectNode: (id: number) => void;
}) {
  const { node } = props;
  const meta = KIND_META[node.kind];
  const locked = node.kind === "character" && node.data.locked === "1";
  const [orientation, setOrientation] = useState<
    "portrait" | "square" | "landscape"
  >(node.kind === "shot" ? "landscape" : "portrait");
  const [genInstruction, setGenInstruction] = useState("");
  const [promptHistory, setPromptHistory] = useState<string[]>(() =>
    readPromptHistory(),
  );
  const rememberInstruction = () => {
    if (genInstruction.trim()) {
      setPromptHistory(recordPromptUse(genInstruction));
    }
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
  const [useReference, setUseReference] = useState(true);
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
      genInstruction.trim(),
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
        {promptHistory.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="提示词历史">
            <span className="text-[11px] font-medium text-[var(--dim)]">历史</span>
            {promptHistory.slice(0, 6).map((entry) => (
              <Chip
                key={entry}
                label={entry.length > 14 ? `${entry.slice(0, 14)}…` : entry}
                ariaLabel={`用历史提示词：${entry}`}
                pressed={genInstruction.trim() === entry}
                onClick={() => setGenInstruction(entry)}
              />
            ))}
          </div>
        )}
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
              rememberInstruction();
              void props
                .flushBefore()
                .then(() =>
                  props.onGenerateFromCard(genInstruction.trim(), orientation, useReference),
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
            onClick={() =>
              void props
                .flushBefore()
                .then(() => props.onOpenVariants(genInstruction.trim()))
            }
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

/** 与 AI 对话 (Jimeng-style composer): a floating input box at the
 *  bottom-right. Whatever picture(s) are selected on the canvas ride
 *  along as reference chips above the input — click a picture and it
 *  is already sensed here, no separate send step or confirm dialog.
 *  Typing + send hands the words and the referenced originals to the
 *  main chat together; Muse edits there and puts the result back as
 *  a new card. Chips come off with their ×, changing the selection
 *  updates them live, multi-select carries several, and with nothing
 *  selected it is a plain message to the main chat. The AI-assistant
 *  quick tags （改提示词 / 想台词 / 拆镜头） live here too when one
 *  card is selected; their results write back on tap. */
export function AiChatComposer(props: {
  leaving: boolean;
  boardId: number | null;
  /** Selected picture cards, live from the canvas selection. */
  refs: CanvasNode[];
  /** The one selected card (any kind), or null on multi / none. */
  singleNode: CanvasNode | null;
  readOnly: boolean;
  onClose: () => void;
  flushBefore: () => Promise<boolean>;
  invalidate: () => void;
  showNotice: (t: string) => void;
  onSelectNode: (id: number) => void;
}) {
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [dismissedIds, setDismissedIds] = useState<number[]>([]);
  const [sentLog, setSentLog] = useState<{ text: string; note: string }[]>(
    [],
  );
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const single = props.singleNode;

  // A removed chip stays removed while its card stays selected;
  // deselecting forgets the removal, so re-selecting re-attaches it.
  useEffect(() => {
    const live = new Set([
      ...props.refs.map((n) => n.id),
      ...(single ? [single.id] : []),
    ]);
    setDismissedIds((prev) => {
      const next = prev.filter((id) => live.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [props.refs, single]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  // Capsule input: one line tall as a pill, grows with the text
  // (up to a cap, then scrolls) so the capsule shape adapts.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input]);
  const activeRefs = props.refs.filter((n) => !dismissedIds.includes(n.id));
  // One selected card drives the quick tags; removing its chip (or
  // its picture reference) drops that context too.
  const aiNode =
    single && !dismissedIds.includes(single.id) ? single : null;
  const nodeChip = aiNode && !hasCardImage(aiNode) ? aiNode : null;

  const [aiResult, setAiResult] = useState<{
    nodeId: number;
    mode: "rewrite-prompt" | "dialogue" | "split-shots" | "ask";
    text: string;
    shots: {
      title: string;
      scene: string;
      action: string;
      camera: string;
      dialogue: string;
      duration: string;
      shotSize: string;
      angle: string;
      lighting: string;
      beats: string;
    }[];
  } | null>(null);
  const [aiCreatingShots, setAiCreatingShots] = useState(false);
  const singleId = single?.id ?? null;
  useEffect(() => {
    setAiResult(null);
  }, [singleId]);

  const send = useMutation({
    mutationFn: () =>
      api.sendToChat({
        boardId: props.boardId ?? 0,
        nodeIds: activeRefs.slice(0, 12).map((n) => n.id),
        contextNodeId: nodeChip?.id ?? null,
        instruction: input.trim(),
      }),
    onSuccess: ({ count }) => {
      const note =
        count > 0
          ? `已发到主对话 · 带 ${count} 张图引用，改好放回画布新卡`
          : nodeChip
            ? `已发到主对话 · 引用「${nodeChip.title || KIND_META[nodeChip.kind].label}」`
            : "已发到主对话，去对话里看回复";
      setSentLog((prev) => [...prev, { text: input.trim(), note }].slice(-3));
      setInput("");
      setError("");
      inputRef.current?.focus();
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "发送失败，请再试一次"),
  });
  const canSend =
    input.trim().length > 0 && !send.isPending && props.boardId != null;

  const aiAssist = useMutation({
    mutationFn: async (
      mode: "rewrite-prompt" | "dialogue" | "split-shots" | "ask",
    ) => {
      if (!aiNode) throw new Error("先选中一张卡");
      // The assistant reads the card server-side; save first so it
      // sees what is on screen.
      await props.flushBefore();
      return api.aiAssist({
        nodeId: aiNode.id,
        mode,
        instruction: input.trim(),
      });
    },
    onSuccess: (r, mode) => {
      if (aiNode)
        setAiResult({ nodeId: aiNode.id, mode, text: r.text, shots: r.shots });
      props.showNotice("AI 写好了，检查后写回卡片");
    },
    onError: (e) =>
      props.showNotice(
        e instanceof Error ? e.message : "AI 助手失败，请再试一次",
      ),
  });

  const saveData = async (
    node: CanvasNode,
    patch: Record<string, string>,
    notice: string,
  ) => {
    try {
      await props.flushBefore();
      await api.updateNode({ id: node.id, data: { ...node.data, ...patch } });
      props.invalidate();
      props.showNotice(notice);
    } catch {
      props.showNotice("写回失败，请再试一次");
    }
  };

  const writeBackAi = () => {
    if (!aiResult || !aiNode || aiResult.nodeId !== aiNode.id) return;
    const node = aiNode;
    const locked = node.kind === "character" && node.data.locked === "1";
    const text = aiResult.text.trim();
    if (!text) return;
    if (aiResult.mode === "rewrite-prompt") {
      if (node.kind === "note" || node.kind === "comment") {
        void saveData(node, { text }, "已写入正文");
      } else if (locked) {
        props.showNotice("这张人物卡已锁定，先解锁再写回提示词");
      } else {
        void saveData(
          node,
          { prompt: text },
          node.kind === "image"
            ? "已存为这张图的生成提示词，点生成时自动带上"
            : "已写入提示词",
        );
      }
    } else if (aiResult.mode === "dialogue") {
      if (node.kind === "shot") {
        void saveData(node, { dialogue: text }, "已写入台词");
      } else if (node.kind === "character") {
        void saveData(node, { lines: text }, "已写入标志台词");
      } else if (node.kind === "note" || node.kind === "comment") {
        void saveData(
          node,
          { text: node.data.text ? `${node.data.text}\n${text}` : text },
          "已追加到正文",
        );
      } else {
        props.showNotice("这张卡没有台词字段，点「存为便签」留住它");
      }
    }
  };

  const createAiShots = async () => {
    if (!aiResult || !aiNode || aiResult.shots.length === 0 || aiCreatingShots)
      return;
    const node = aiNode;
    setAiCreatingShots(true);
    try {
      let firstId: number | null = null;
      for (let i = 0; i < aiResult.shots.length; i++) {
        const shot = aiResult.shots[i];
        if (!shot) continue;
        const { node: created } = await api.createNode({
          boardId: node.boardId,
          kind: "shot",
          title: shot.title.slice(0, 80) || `镜头 ${i + 1}`,
          x: Math.round(node.x + node.w + 64),
          y: Math.round(node.y + i * 348),
          w: 288,
          h: 300,
          color: "lime",
          data: {
            seq: String(i + 1),
            shotSize: shot.shotSize,
            scene: shot.scene,
            action: shot.action,
            camera: shot.camera,
            dialogue: shot.dialogue,
            duration: shot.duration,
            angle: shot.angle,
            lighting: shot.lighting,
            beats: shot.beats,
          },
        });
        if (firstId == null) firstId = created.id;
        await api
          .createEdge({
            boardId: node.boardId,
            fromId: node.id,
            toId: created.id,
            label:
              node.kind === "character"
                ? "出场"
                : node.kind === "shot"
                  ? "拆分镜头"
                  : "参考",
          })
          .catch(() => undefined);
      }
      props.invalidate();
      props.showNotice(
        `已拆出 ${aiResult.shots.length} 个镜头卡，排在这张卡右边并连好线`,
      );
      if (firstId != null) props.onSelectNode(firstId);
    } catch {
      props.showNotice("创建镜头卡失败，请再试一次");
    } finally {
      setAiCreatingShots(false);
    }
  };

  const saveAiAsNote = async () => {
    const aiText = aiResult?.text.trim() ?? "";
    if (!aiNode || aiText.length === 0) {
      props.showNotice("AI 还没有结果，先点上面的按钮生成");
      return;
    }
    const node = aiNode;
    try {
      const { node: created } = await api.createNode({
        boardId: node.boardId,
        kind: "note",
        title: `AI 助手：${node.title || KIND_META[node.kind].label}`.slice(0, 80),
        x: Math.round(node.x + node.w + 48),
        y: Math.round(node.y),
        w: 272,
        h: 220,
        color: "sand",
        data: { text: aiText },
      });
      await api
        .createEdge({
          boardId: node.boardId,
          fromId: node.id,
          toId: created.id,
          label: "AI 助手",
        })
        .catch(() => undefined);
      props.invalidate();
      props.showNotice("已存为便签卡，连在这张卡旁边");
    } catch {
      props.showNotice("存便签失败，请再试一次");
    }
  };

  const fillInput = (text: string) => {
    setInput(text);
    setError("");
    inputRef.current?.focus();
  };
  const placeholder =
    activeRefs.length === 1
      ? `说说想怎么改「${activeRefs[0]?.title || "这张图"}」…`
      : activeRefs.length > 1
        ? `说说想怎么改这 ${activeRefs.length} 张图…`
        : aiNode
          ? `说说想对「${aiNode.title || KIND_META[aiNode.kind].label}」做什么…`
          : "和 Muse 说点什么…";
  const chipBtn =
    "flex min-h-0 shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--border)] disabled:opacity-50";

  return (
    <aside
      aria-label="与 AI 对话"
      className={`glass-panel absolute inset-x-3 bottom-safe-offset-3 z-40 rounded-[24px] p-3 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-[420px] text-[var(--text)] ${
        props.leaving ? "menu-up-out leaving" : "menu-up-in"
      }`}
      style={{ transformOrigin: "100% 100%" }}
    >
      <div className="flex items-center gap-1.5 px-1">
        <Sparkles size={15} className="shrink-0 text-[var(--info)]" />
        <p className="min-w-0 flex-1 truncate text-[13px] font-medium">
          与 AI 对话
          <span className="ml-2 text-xs font-normal text-[var(--dim)]">
            {activeRefs.length > 0
              ? `已引用 ${activeRefs.length} 张图`
              : nodeChip
                ? `已引用「${nodeChip.title || KIND_META[nodeChip.kind].label}」`
                : "选中图片会自动带上引用"}
          </span>
        </p>
        <button
          type="button"
          aria-label="关闭与 AI 对话"
          onClick={props.onClose}
          className="flex h-8 min-h-0 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
        >
          <X size={16} />
        </button>
      </div>

      {(sentLog.length > 0 || aiResult || aiAssist.isPending) && (
        <div className="mt-2 max-h-64 space-y-2 overflow-y-auto px-1">
          {sentLog.map((m, i) => (
            <div key={i}>
              <p className="ml-auto w-fit max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-[var(--accent)] px-3 py-2 text-[13px] leading-relaxed text-[var(--on-accent)]">
                {m.text}
              </p>
              <p className="mt-1 text-right text-[11px] text-[var(--dim)]">
                {m.note}
              </p>
            </div>
          ))}
          {aiAssist.isPending && (
            <p className="flex items-center gap-1.5 text-xs text-[var(--dim)]">
              <Spinner size={13} /> AI 正在看这张卡…
            </p>
          )}
          {aiResult && aiNode && aiResult.nodeId === aiNode.id && (
            <div className="rounded-2xl bg-[var(--surface-2)] p-2.5">
              {aiResult.text && (
                <p className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[var(--text)]">
                  {aiResult.text}
                </p>
              )}
              {aiResult.shots.length > 0 && (
                <ul className="mt-1.5 max-h-48 space-y-1 overflow-y-auto text-[13px] leading-relaxed text-[var(--text)]">
                  {aiResult.shots.map((shot, i) => (
                    <li key={i}>
                      <span className="font-medium">{shot.title}</span>
                      <span className="text-[var(--dim)]">
                        {shot.shotSize ? ` · ${shot.shotSize}` : ""}
                        {shot.scene ? ` · ${shot.scene}` : ""}
                        {shot.action ? ` · ${shot.action}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {((aiResult.mode === "rewrite-prompt" &&
                  aiNode.kind !== "ipadapter" &&
                  aiNode.kind !== "instantid" &&
                  aiNode.kind !== "frame") ||
                  (aiResult.mode === "dialogue" &&
                    (aiNode.kind === "shot" ||
                      aiNode.kind === "character" ||
                      aiNode.kind === "note" ||
                      aiNode.kind === "comment"))) &&
                  aiResult.text.trim() && (
                    <button
                      type="button"
                      aria-label="把 AI 结果写回这张卡"
                      onClick={writeBackAi}
                      className="min-h-0 rounded-full bg-[var(--accent)] px-3 py-1.5 text-[13px] font-medium text-[var(--on-accent)]"
                    >
                      写回卡片
                    </button>
                  )}
                {aiResult.mode === "split-shots" &&
                  aiResult.shots.length > 0 && (
                    <button
                      type="button"
                      aria-label="创建 AI 拆出的镜头卡"
                      disabled={aiCreatingShots}
                      onClick={() => void createAiShots()}
                      className="flex min-h-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-[13px] font-medium text-[var(--on-accent)] disabled:opacity-50"
                    >
                      {aiCreatingShots ? (
                        <Spinner size={13} />
                      ) : (
                        <Clapperboard size={13} />
                      )}
                      创建 {aiResult.shots.length} 张镜头卡
                    </button>
                  )}
                {aiResult.text.trim() && (
                  <>
                    <button
                      type="button"
                      aria-label="把 AI 结果存为便签卡"
                      onClick={() => void saveAiAsNote()}
                      className="min-h-0 rounded-full bg-[var(--surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--text)]"
                    >
                      存为便签
                    </button>
                    <button
                      type="button"
                      aria-label="复制 AI 结果"
                      onClick={() =>
                        void copyText(aiResult.text).then((ok) =>
                          props.showNotice(
                            ok ? "已复制" : "复制失败，请手动选中",
                          ),
                        )
                      }
                      className="min-h-0 rounded-full bg-[var(--surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--text)]"
                    >
                      复制
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {(activeRefs.length > 0 || nodeChip) && (
        <div className="mt-2 flex flex-wrap gap-1.5 px-1">
          {activeRefs.map((n) => (
            <span
              key={n.id}
              className="flex min-w-0 items-center gap-1.5 rounded-full bg-[var(--surface-2)] py-1 pl-1 pr-1"
            >
              <img
                src={n.thumbUrl ?? n.imageUrl ?? ""}
                alt={n.title || "引用的图"}
                className="h-9 w-9 shrink-0 rounded-full object-cover"
                style={{ background: "var(--surface)" }} loading="lazy" decoding="async" />
              <span className="max-w-[128px] truncate text-[13px] text-[var(--text)]">
                {n.title || "未命名"}
              </span>
              <button
                type="button"
                aria-label={`去掉引用「${n.title || "未命名"}」`}
                title="去掉这张引用"
                onClick={() =>
                  setDismissedIds((prev) => [...prev, n.id])
                }
                className="flex h-6 min-h-0 w-6 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--border)] hover:text-[var(--text)]"
              >
                <X size={13} />
              </button>
            </span>
          ))}
          {nodeChip && (
            <span className="flex min-w-0 items-center gap-1.5 rounded-full bg-[var(--surface-2)] py-1.5 pl-3 pr-1">
              <span className="shrink-0 text-[var(--dim)]">
                {KIND_META[nodeChip.kind].icon}
              </span>
              <span className="max-w-[160px] truncate text-[13px] text-[var(--text)]">
                {nodeChip.title || KIND_META[nodeChip.kind].label}
              </span>
              <button
                type="button"
                aria-label={`去掉引用「${nodeChip.title || KIND_META[nodeChip.kind].label}」`}
                title="去掉这张引用"
                onClick={() =>
                  setDismissedIds((prev) => [...prev, nodeChip.id])
                }
                className="flex h-6 min-h-0 w-6 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--border)] hover:text-[var(--text)]"
              >
                <X size={13} />
              </button>
            </span>
          )}
          {activeRefs.length > 12 && (
            <span className="self-center text-[11px] text-[var(--dim)]">
              一次最多带 12 张
            </span>
          )}
        </div>
      )}

      {/* Capsule input (theme-adapted): pill shell in the panel's
          own surface tones, send button nested in its right end,
          focus ring follows the capsule instead of a rectangle. */}
      <div className="ai-capsule mt-2 flex items-end gap-1.5 rounded-[28px] border border-[var(--border)] bg-[var(--surface-2)] py-1.5 pl-4 pr-1.5">
        <textarea
          ref={inputRef}
          aria-label="给 Muse 的话，选中图片会自动带上引用"
          {...FIELDS.sendToChat.instruction}
          rows={1}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing &&
              canSend
            ) {
              e.preventDefault();
              send.mutate();
            }
          }}
          placeholder={placeholder}
          className="capsule-input max-h-[128px] min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-2 text-sm leading-relaxed text-[var(--text)] outline-none placeholder:text-[var(--dim)]"
        />
        <button
          type="button"
          aria-label={
            activeRefs.length > 0
              ? `发送到对话，带上 ${Math.min(activeRefs.length, 12)} 张引用图`
              : "发送到对话"
          }
          title="发送到主对话（Enter）"
          disabled={!canSend}
          onClick={() => send.mutate()}
          className={`flex h-9 min-h-0 w-9 shrink-0 items-center justify-center rounded-full ${
            canSend
              ? "bg-[var(--accent)] text-[var(--on-accent)]"
              : "bg-[var(--border)] text-[var(--dim)]"
          }`}
        >
          {send.isPending ? (
            <Spinner size={17} />
          ) : (
            <ArrowUp size={18} />
          )}
        </button>
      </div>
      {error && (
        <p className="mt-1.5 px-3 text-[13px] text-[var(--danger)]">{error}</p>
      )}

      {(activeRefs.length > 0 || (aiNode && !props.readOnly)) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1">
          {activeRefs.length > 0 &&
            (
              [
                ["换表情", "换一个表情，其他不变"],
                ["加字幕", "加字幕："],
                ["换背景", "换个背景"],
                ["抠干净", "去掉白边，抠干净"],
              ] as const
            ).map(([label, q]) => (
              <button
                key={q}
                type="button"
                aria-label={`填入要求：${q}`}
                onClick={() => fillInput(q)}
                className={chipBtn}
              >
                {label}
              </button>
            ))}
          {aiNode &&
            !props.readOnly &&
            (
              [
                [
                  "rewrite-prompt",
                  aiNode.kind === "note" || aiNode.kind === "comment"
                    ? "改写文字"
                    : "改提示词",
                ],
                ["dialogue", "想台词"],
                ["split-shots", "拆镜头"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-label={`AI ${label}`}
                title="在本画布里直接生成，结果可写回卡片"
                disabled={aiAssist.isPending}
                onClick={() => aiAssist.mutate(mode)}
                className={chipBtn}
              >
                <Bot size={13} className="text-[var(--info)]" />
                {label}
              </button>
            ))}
        </div>
      )}
    </aside>
  );
}

/** Project popup, Jimeng-style: just the project list + 新建画布.
 *  Rename is inline (pencil beside the name, or double-click it);
 *  creating expands in place (blank / one-sentence AI / project
 *  templates). Card templates live in 更多工具 → 卡片模板 and
 *  trash / activity / backup in the top-right 更多 menu — one
 *  function, one entry. */
