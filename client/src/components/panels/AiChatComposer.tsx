// AI chat composer （AI助手）, split from AiPanels.tsx.
import { api } from "../../api";
import { ICON_SIZE } from "../../lib/tokens";
import { hasCardImage } from "../../lib/card-layers";
import { KIND_META } from "../../lib/kind-meta";
import type { CanvasEdge, CanvasNode, StringMap } from "../../lib/types";
import { type PatchBoard, patchOrRefetch } from "../../lib/board-patch";
import { ScrollRow } from "../ui/ScrollRow";
import { Textarea } from "../ui/Input";
import { IconButton, ToggleChip } from "../ui/Button";
import { useMutation } from "@tanstack/react-query";
import { ArrowUp, Bot, Plus, Settings2, Sparkles, Wand2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FIELDS } from "../../lib/fields";
import { AiChatResult, type AiChatResultData } from "./AiChatResult";
import { SkillPanel } from "./SkillPanel";
import { ASSISTANT_MODES, type AssistantMode } from "../../lib/studio-skills";
import { safeGet, writeJson } from "../../lib/prefs";
import { useAtMention } from "../../hooks/useAtMention";
import { MentionChips, MentionPicker } from "./MentionPicker";
import { AiModelPicker, AiModelSettings } from "./AiModelSettings";
import { fellBackNotice } from "../../lib/ai-models";
import { saveAiResultAsNote } from "../../lib/ai-chat-note";
import type { ShowNotice } from "../../lib/app-shared";

/** Composer: selected pictures as reference chips, @引用 picks any card, templates above input. Send hands words +
 *  originals to main chat; results return as new cards. */
export function AiChatComposer(props: {
  leaving: boolean;
  boardId: number | null;
  /** Selected picture cards, live from the canvas selection. */
  refs: CanvasNode[];
  /** The one selected card (any kind), or null on multi / none. */
  singleNode: CanvasNode | null;
  /** All cards on this board, for @引用 picking. */
  nodes: CanvasNode[];
  readOnly: boolean;
  onClose: () => void;
  flushBefore: () => Promise<boolean>;
  invalidate: (reason: string) => void;
  patchBoard: PatchBoard;
  showNotice: ShowNotice;
  onSelectNode: (id: number) => void;
}) {
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [dismissedIds, setDismissedIds] = useState<number[]>([]);
  const [sentLog, setSentLog] = useState<{ text: string; note: string; reply?: string }[]>([]);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const single = props.singleNode;

  // Removed chip stays removed while selected.
  useEffect(() => {
    const live = new Set([...props.refs.map((n) => n.id), ...(single ? [single.id] : []),]);
    setDismissedIds((prev) => {
      const next = prev.filter((id) => live.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [props.refs, single]);

  useEffect(() => { inputRef.current?.focus({ preventScroll: true }); }, []);
  // Capsule input: one line tall as a pill, grows with the text
  // (up to a cap, then scrolls) so the capsule shape adapts.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input]);
  const activeRefs = props.refs.filter((n) => !dismissedIds.includes(n.id));
  const aiNode = single && !dismissedIds.includes(single.id) ? single : null;
  const nodeChip = aiNode && !hasCardImage(aiNode) ? aiNode : null;

  const at = useAtMention({ nodes: props.nodes, input, setInput, inputRef });

  const [aiResult, setAiResult] = useState<AiChatResultData | null>(null);
  const [activeModelId, setActiveModelId] = useState<number | null>(null);
  const [showModelSettings, setShowModelSettings] = useState(false);
  const [aiCreatingShots, setAiCreatingShots] = useState(false);
  const [mode, setMode] = useState<AssistantMode>(() => {
    const saved = safeGet("canvas-assistant-mode");
    return ASSISTANT_MODES.some(([k]) => k === saved) ? (saved as AssistantMode) : "create";
  });
  const [showSkills, setShowSkills] = useState(false);
  const switchMode = (next: AssistantMode) => { setMode(next); writeJson("canvas-assistant-mode", next); };
  const singleId = single?.id ?? null;
  useEffect(() => { setAiResult(null); }, [singleId]);

  const send = useMutation({
    mutationFn: () =>
      api.sendToChat({
        boardId: props.boardId ?? 0,
        nodeIds: [...new Set([...activeRefs.map((n) => n.id), ...at.imageIds])].slice(0, 12),
        contextNodeId: nodeChip?.id ?? at.context?.id ?? null,
        instruction: input.trim(),
        modelId: activeModelId,
      }),
    onSuccess: ({ count, reply, engine, fellBack, fellBackReason }) => {
      const note = reply ? `${engine} 已回复`
        : fellBack ? fellBackNotice(fellBackReason, "发到主对话")
        : count > 0 ? `已发到主对话 · 带 ${count} 张图引用，改好放回画布新卡`
        : nodeChip ? `已发到主对话 · 引用「${nodeChip.title || KIND_META[nodeChip.kind].label}」`
        : "已发到主对话，去对话里看回复";
      setSentLog((prev) => [...prev, { text: input.trim(), note, reply: reply || undefined }].slice(-3));
      setInput("");
      at.clear();
      setError("");
      inputRef.current?.focus({ preventScroll: true });
    },
    onError: (e) => setError(e instanceof Error ? e.message : "发送失败，请再试一次"),
  });
  const canSend = input.trim().length > 0 && !send.isPending && props.boardId != null;

  const aiAssist = useMutation({
    mutationFn: async (mode: "rewrite-prompt" | "dialogue" | "split-shots" | "ask") => {
      if (!aiNode) throw new Error("先选中一张卡");
      // The assistant reads the card server-side; save first so it sees what is on screen.
      await props.flushBefore();
      return api.aiAssist({ nodeId: aiNode.id, mode, instruction: input.trim(), modelId: activeModelId, });
    },
    onSuccess: (r, mode) => {
      if (aiNode)
        setAiResult({ nodeId: aiNode.id, mode, text: r.text, shots: r.shots });
      props.showNotice(r.fellBack
        ? fellBackNotice(r.fellBackReason, "模型写好，检查后写回卡片")
        : `AI 写好了（${r.engine}），检查后写回卡片`);
    },
    onError: (e) => props.showNotice(
      e instanceof Error ? e.message : "AI 助手失败，请再试一次"),
  });

  const saveData = async (node: CanvasNode, patch: StringMap, notice: string) => {
    try {
      await props.flushBefore();
      const data = { ...node.data, ...patch };
      const { updatedAt } = await api.updateNode({ id: node.id, data });
      patchOrRefetch(props.patchBoard, props.invalidate, { nodePatches: new Map([[node.id, { data, updatedAt }]]), });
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
        props.showNotice("卡已锁定，先解锁");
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
        props.showNotice("无台词字段，可存为便签");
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
      let linkFailed = 0;
      const createdNodes: CanvasNode[] = [];
      const createdEdges: CanvasEdge[] = [];
      let revDelta = 0;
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
        createdNodes.push(created);
        revDelta += 1;
        // Failed link = partial success, reported.
        const linked = await api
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
          .catch(() => null);
        if (linked) {
          createdEdges.push(linked.edge);
          if (linked.created) revDelta += 1;
        } else {
          linkFailed += 1;
        }
      }
      patchOrRefetch(props.patchBoard, props.invalidate, { nodes: createdNodes, edges: createdEdges }, revDelta);
      props.showNotice(
        linkFailed > 0
          ? `已拆出 ${aiResult.shots.length} 个镜头卡，排在这张卡右边，${linkFailed} 条连线没连上，可手动连`
          : `已拆出 ${aiResult.shots.length} 个镜头卡，排在这张卡右边并连好线`,
      );
      if (firstId != null) props.onSelectNode(firstId);
    } catch {
      props.showNotice("创建镜头卡失败，请再试一次");
    } finally {
      setAiCreatingShots(false);
    }
  };

  const saveAiAsNote = () => saveAiResultAsNote({
    aiNode, aiText: aiResult?.text ?? "",
    patchBoard: props.patchBoard, invalidate: props.invalidate,
    showNotice: props.showNotice,
  });

  const fillInput = (text: string) => {
    setInput(text);
    setError("");
    inputRef.current?.focus({ preventScroll: true });
  };
  const placeholder =
    activeRefs.length === 1
      ? `说说想怎么改「${activeRefs[0]?.title || "这张图"}」…`
      : activeRefs.length > 1
        ? `说说想怎么改这 ${activeRefs.length} 张图…`
        : aiNode
          ? `说说想对「${aiNode.title || KIND_META[aiNode.kind].label}」做什么…`
          : "和 Muse 说点什么…";
  return (
    <aside
      aria-label="AI助手"
      className={`chrome-bottom-right glass-panel absolute inset-x-3 z-panel r-xl p-3 sm:inset-x-auto sm:w-105 text-text ${
        props.leaving ? "menu-up-out leaving" : "menu-up-in"
      } origin-bottom-right`}
    >
      <div className="flex items-center gap-1.5 px-1">
        <Sparkles size={ICON_SIZE.sm} className="shrink-0 text-info" />
        <p className="min-w-0 flex-1 truncate text-label font-medium" title="AI助手">
          AI助手
          {(activeRefs.length > 0 || nodeChip) && (
            <span className="ui-hint-inline">
              {activeRefs.length > 0
                ? `已引用 ${activeRefs.length} 张图`
                : `已引用「${nodeChip?.title || (nodeChip ? KIND_META[nodeChip.kind].label : "")}」`}
            </span>
          )}
        </p>
        <IconButton aria-label="新对话" size={36} className="shrink-0 justify-center"
            onClick={() => { setSentLog([]); setInput(""); setAiResult(null); setError(""); }}>
            <Plus size={ICON_SIZE.sm} /></IconButton>
        <IconButton aria-label="技能与工具" size={36} className="shrink-0 justify-center"
            onClick={() => setShowSkills(!showSkills)}>
            <Wand2 size={ICON_SIZE.sm} /></IconButton>
        {!props.readOnly && (
          <IconButton aria-label="AI 模型设置" title="AI 模型设置" size={36}
            className="shrink-0 justify-center" onClick={() => setShowModelSettings(true)}>
            <Settings2 size={ICON_SIZE.sm} /></IconButton>
        )}
        <IconButton
          aria-label="关闭AI助手"
          onClick={props.onClose}
          size={32} className="shrink-0 justify-center min-h-0"
        >
          <X size={ICON_SIZE.md} />
        </IconButton>
      </div>

      <ScrollRow label="工作模式" className="mt-1.5 px-1">
        {ASSISTANT_MODES.map(([key, label]) => (
          <ToggleChip key={key} size="sm" active={mode === key} className="shrink-0"
            aria-label={`模式${label}`} onClick={() => switchMode(key)}>{label}</ToggleChip>
        ))}
      </ScrollRow>
      {!props.readOnly && <AiModelPicker onModelChange={setActiveModelId}
        onOpenSettings={() => setShowModelSettings(true)} />}

      <AiChatResult
        sentLog={sentLog}
        aiPending={aiAssist.isPending}
        aiResult={aiResult}
        aiNode={aiNode}
        aiCreatingShots={aiCreatingShots}
        writeBackAi={writeBackAi}
        createAiShots={createAiShots}
        saveAiAsNote={saveAiAsNote}
        showNotice={props.showNotice}
      />

      {(activeRefs.length > 0 || nodeChip || at.mentioned.length > 0) && (
        <div className="mt-2 flex flex-wrap gap-1.5 px-1">
          {activeRefs.map((n) => (
            <span
              key={n.id}
              className="flex min-w-0 items-center gap-1.5 rounded-full bg-surface-2 py-1 pl-1 pr-1"
            >
              <img
                src={n.thumbUrl ?? n.imageUrl ?? ""}
                alt={n.title || "引用的图"}
                className="h-9 w-9 shrink-0 rounded-full bg-surface object-cover" loading="lazy" decoding="async" />
              <span className="max-w-32 truncate text-label text-text" title={n.title || "未命名"} data-i18n-ignore={n.title ? true : undefined}>
                {n.title || "未命名"}
              </span>
              <IconButton
                aria-label={`去掉引用「${n.title || "未命名"}」`}
                title="去掉这张引用"
                onClick={() =>
                  setDismissedIds((prev) => [...prev, n.id])
                }
                size={24} className="shrink-0 justify-center min-h-0 text-dim hover:bg-border"
              >
                <X size={ICON_SIZE.xs} />
              </IconButton>
            </span>
          ))}
          {nodeChip && (
            <span className="flex min-w-0 items-center gap-1.5 rounded-full bg-surface-2 py-1.5 pl-3 pr-1">
              <span className="shrink-0 text-dim">
                {KIND_META[nodeChip.kind].icon}
              </span>
              <span className="max-w-40 truncate text-label text-text" title={nodeChip.title || KIND_META[nodeChip.kind].label} data-i18n-ignore={nodeChip.title ? true : undefined}>
                {nodeChip.title || KIND_META[nodeChip.kind].label}
              </span>
              <IconButton
                aria-label={`去掉引用「${nodeChip.title || KIND_META[nodeChip.kind].label}」`}
                title="去掉这张引用"
                onClick={() =>
                  setDismissedIds((prev) => [...prev, nodeChip.id])
                }
                size={24} className="shrink-0 justify-center min-h-0 text-dim hover:bg-border"
              >
                <X size={ICON_SIZE.xs} />
              </IconButton>
            </span>
          )}
          <MentionChips
            mentioned={at.mentioned}
            excludeIds={[...activeRefs.map((r) => r.id), ...(nodeChip ? [nodeChip.id] : [])]}
            onRemove={at.remove}
          />
          {activeRefs.length > 12 && (<span className="self-center text-xs text-dim"> 一次最多带 12 张 </span>)}
        </div>
      )}

      {at.pickerOpen && (<MentionPicker candidates={at.candidates} nodesById={at.nodesById} onPick={at.pick} />)}

      {/* Prompt chips above the input (v1.4.9, Jimeng/ChatGPT
          pattern): template library (v1.4.1, grouped by the
          referenced card's kind) + AI quick actions, one
          horizontally scrolling row each; picking a template
          fills the input below for editing before send. */}
      {showSkills && <SkillPanel mode={mode} onPick={fillInput} />}

      {aiNode && !props.readOnly && (
        <ScrollRow label="AI 快捷标签" className="mt-2 px-1">
          {(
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
              <ToggleChip
                key={mode}
                aria-label={`AI ${label}`}
                title="画布内生成"
                disabled={aiAssist.isPending}
                onClick={() => aiAssist.mutate(mode)}
                size="sm" className="shrink-0 min-h-0"
              >
                <Bot size={ICON_SIZE.xs} className="text-info" />
                {label}
              </ToggleChip>
            ))}
        </ScrollRow>
      )}

      {/* Capsule input (theme-adapted): pill shell in the panel's
          own surface tones, send button nested in its right end,
          focus ring follows the capsule instead of a rectangle. */}
      <div className="ai-capsule mt-2 flex items-end gap-1.5 r-xl border border-border bg-surface-2 py-1.5 pl-4 pr-1.5">
        <Textarea variant="bare" ref={inputRef} aria-label="给 Muse 的话，选中图片会自动带上引用" {...FIELDS.sendToChat.instruction} rows={1} value={input} onChange={(e) => {
            setInput(e.target.value);
            setError("");
            at.onInputChange(e.target.value, e.target.selectionStart ?? e.target.value.length);
          }} onKeyDown={(e) => {
            if (at.pickerOpen && e.key === "Escape") {
              e.stopPropagation();
              at.closePicker();
              return;
            }
            if (at.pickerOpen && e.key === "Enter" && !e.nativeEvent.isComposing) {
              const first = at.candidates[0];
              if (first) {
                e.preventDefault();
                at.pick(first);
                return;
              }
            }
            if (
              e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && canSend
            ) {
              e.preventDefault();
              send.mutate();
            }
          }} placeholder={placeholder} className="capsule-input max-h-32 min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-2 text-sm leading-relaxed text-text outline-none placeholder:text-dim" />
        <IconButton
          aria-label={
            activeRefs.length > 0
              ? `发送到对话，带上 ${Math.min(activeRefs.length, 12)} 张引用图`
              : "发送到对话"
          }
          title="发送 Enter"
          disabled={!canSend} loading={send.isPending}
          onClick={() => send.mutate()}
          variant="toggle" size={40} active={canSend} className="shrink-0 justify-center min-h-0"
        >
          <ArrowUp size={ICON_SIZE.md} />
        </IconButton>
      </div>
      {error && (<p className="mt-1.5 px-3 text-label text-danger">{error}</p>)}
      {showModelSettings && (
        <AiModelSettings onClose={() => setShowModelSettings(false)}
          showNotice={props.showNotice} />
      )}
    </aside>
  );
}

