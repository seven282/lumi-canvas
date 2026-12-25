// AI chat composer （AI助手）, split from AiPanels.tsx.
import { api } from "../../api"; import { ICON_SIZE } from "../../lib/tokens";
import { hasCardImage } from "../../lib/card-layers"; import { KIND_META } from "../../lib/kind-meta";
import type { CanvasEdge, CanvasNode, StringMap } from "../../lib/types"; import { type PatchBoard, patchOrRefetch, patchOneNode } from "../../lib/board-patch";
import { ScrollRow } from "../ui/ScrollRow"; import { Textarea } from "../ui/Input";
import { Button, IconButton, Pressable, ToggleChip } from "../ui/Button"; import { classifyImportFile, imageUploadProblem } from "../../lib/import-files"; import { processImageFile } from "../../lib/image-tools";
import { useMutation } from "@tanstack/react-query"; import { Bot, ChevronRight, History, Plus, Settings2, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react"; import { FIELDS } from "../../lib/fields";
import { AiChatResult, type AiChatResultData } from "./AiChatResult"; import { SkillPickerDialog } from "./SkillPanel";
import { ASSISTANT_MODES, SKILLS, type AssistantMode, type Skill } from "../../lib/studio-skills";
import { safeGet, writeJson } from "../../lib/prefs";
import { copyTextCompat, readClipboardText } from "../../lib/compat"; import { PUBLIC_BUILD } from "../../lib/flavor";
import { sheetLabel } from "../../lib/ai-sheet";
import { useAiSheet } from "../../hooks/useAiSheet";
import { useAtMention } from "../../hooks/useAtMention";
import { MentionPicker } from "./MentionPicker";
import { AiModelSettings } from "./AiModelSettings";
import { ComposerBar, ComposerChips, RefChips } from "./AiComposerBar";
import { fellBackNotice } from "../../lib/ai-models";
import { saveAiResultAsNote } from "../../lib/ai-chat-note";
import type { ShowNotice, InvalidateBoard, IdFn } from "../../lib/app-shared";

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
  invalidate: InvalidateBoard;
  patchBoard: PatchBoard;
  showNotice: ShowNotice;
  onSelectNode: IdFn;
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
    el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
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
  const { sheetFrac, sheetRef, onHandleDown, onHandleKey } =
    useAiSheet(props.onClose);
  const [skill, setSkill] = useState<Skill | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [uploads, setUploads] = useState<{ name: string; thumb: string | null; nodeId: number | null }[]>([]);
  const pickSkill = (sk: Skill) => {
    setSkill(sk); setShowSkills(false); fillInput(sk.prompt);
  };
  const onUpload = async (file: File) => {
    // Classify first: empty-MIME .png must not slip past read-only.
    const isImage = classifyImportFile(file.name, file.type) === "image";
    if (props.readOnly && isImage) { props.showNotice("只读模式不能上传落卡，先退出只读"); return; }
    if (!isImage || props.boardId == null) {
      setUploads((u) => [...u, { name: file.name, thumb: null, nodeId: null }]);
      return;
    }
    try {
      // Same compress + pre-card guard as canvas upload (v1.7.5).
      const processed = await processImageFile(file);
      const problem = imageUploadProblem(processed.dataBase64, processed.mimeType);
      if (problem) { setError(problem); return; }
      const { dataBase64, mimeType } = processed;
      const { node } = await api.createNode({ boardId: props.boardId, kind: "image",
        title: file.name.slice(0, 80), x: 0, y: 0, w: 288, h: 300, color: "lime", data: {} });
      const up = await api.uploadImage({ nodeId: node.id, dataBase64, mimeType,
        thumbBase64: processed.thumbBase64, thumbMimeType: processed.thumbMimeType });
      props.invalidate("ai-upload");
      setUploads((u) => [...u, { name: file.name, thumb: up.thumbUrl ?? up.imageUrl, nodeId: node.id }]);
      props.showNotice("图片已落到画布并引用到输入框");
    } catch {
      setError("上传失败，请再试一次");
    }
  };
  const switchMode = (next: AssistantMode) => { setMode(next); writeJson("canvas-assistant-mode", next); };
  const singleId = single?.id ?? null;
  useEffect(() => { setAiResult(null); }, [singleId]);

  const send = useMutation({
    mutationFn: async () => {
      // Public edition: copy prompt text instead of sendToChat.
      if (PUBLIC_BUILD) {
        const text = [skill ? `【技能：${skill.name}】` : "", input.trim()].filter(Boolean).join("\n");
        if (!await copyTextCompat(text)) throw new Error("复制失败，手动选中文字复制");
        return { count: 0, reply: "", engine: "", fellBack: false, fellBackReason: "" };
      }
      return api.sendToChat({
        boardId: props.boardId ?? 0,
        nodeIds: [...new Set([...activeRefs.map((n) => n.id), ...at.imageIds, ...uploads.flatMap((u) => u.nodeId ? [u.nodeId] : [])])].slice(0, 12),
        contextNodeId: nodeChip?.id ?? at.context?.id ?? null,
        instruction: [skill ? `【技能：${skill.name}】` : "", input.trim(), ...uploads.filter((u) => !u.nodeId).map((u) => `（附件：${u.name}）`)].filter(Boolean).join("\n"),
        modelId: activeModelId,
      });
    },
    onSuccess: ({ count, reply, engine, fellBack, fellBackReason }) => {
      const note = PUBLIC_BUILD ? "提示词已复制，粘贴到你的 AI 工具里用"
        : reply ? `${engine} 已回复`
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
      return api.aiAssist({ nodeId: aiNode.id, mode, instruction: [skill ? `【技能：${skill.name}】` : "", input.trim(), ...uploads.filter((u) => !u.nodeId).map((u) => `（附件：${u.name}）`)].filter(Boolean).join("\n"), modelId: activeModelId, });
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
      patchOneNode(props.patchBoard, props.invalidate, node.id, { data, updatedAt });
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
      ref={sheetRef}
      aria-label="AI助手"
      style={{ "--ai-sheet-h": `${sheetFrac * 100}%` } as React.CSSProperties}
      className={`ai-sheet chrome-side-panel glass-panel absolute z-panel flex flex-col px-3 pb-3 pt-0 text-text ${
        props.leaving ? "menu-up-out leaving" : "menu-up-in"
      } origin-bottom`}
    >
      <div role="slider" tabIndex={0}
        aria-label={`拖动调整AI助手高度，当前${sheetLabel(sheetFrac)}`}
        aria-valuemin={36} aria-valuemax={92}
        aria-valuenow={Math.round(sheetFrac * 100)}
        className="mx-auto h-3 w-24 shrink-0 cursor-grab touch-none"
        onPointerDown={onHandleDown}
        onKeyDown={(e) => onHandleKey(e.key)} />
      <div className="u-row15 px-1">
        <Sparkles size={ICON_SIZE.sm} className="shrink-0 text-info" />
        <p className="u-mf truncate text-label font-medium" title="AI助手" data-tooltip-text="AI助手">
          AI助手
      {(activeRefs.length > 0 || nodeChip) && (
            <span className="ui-hint-inline">
              {activeRefs.length > 0
                ? `已引用 ${activeRefs.length} 张图`
                : `已引用「${nodeChip?.title || (nodeChip ? KIND_META[nodeChip.kind].label : "")}」`}
            </span>
          )}
        </p>
        <IconButton aria-label="新对话" size={36} className="ai-cb"
            onClick={() => { setSentLog([]); setInput(""); setAiResult(null); setError(""); setSkill(null); setUploads([]); }}>
            <Plus size={ICON_SIZE.sm} /></IconButton>
        <IconButton aria-label="历史对话" size={36} className="ai-cb"
            onClick={() => setShowHistory(!showHistory)}>
            <History size={ICON_SIZE.sm} /></IconButton>
        {!props.readOnly && !PUBLIC_BUILD && (
          <IconButton aria-label="AI 模型设置" size={36}
            className="ai-cb" onClick={() => setShowModelSettings(true)}>
            <Settings2 size={ICON_SIZE.sm} /></IconButton>
        )}
        <IconButton aria-label="收起AI助手" onClick={props.onClose}
          size={36} className="ai-cb">
          <X size={ICON_SIZE.md} />
        </IconButton>
      </div>

      <ScrollRow label="工作模式">
        {ASSISTANT_MODES.map(([key, label]) => (
          <ToggleChip key={key} size="sm" active={mode === key} className="ai-mc shrink-0"
            aria-label={`模式${label}`} onClick={() => switchMode(key)}>{label}</ToggleChip>
        ))}
      </ScrollRow>

      {showHistory && (
        <div className="mt-2 px-1" aria-label="历史对话列表">
          {sentLog.length === 0
            ? <p className="u-xs-dim">还没有发送记录</p>
            : sentLog.map((log, i) => (
              <p key={i} className="truncate py-1 u-xs-dim" title={`${log.text} · ${log.note}`}>{log.text} · {log.note}</p>
            ))}
        </div>
      )}
      <div className="scroll-fade-y mt-1 min-h-0 flex-1 overflow-y-auto px-1" aria-label="当前模式工作流">
        <div className="flex flex-col gap-1.5">
          {SKILLS.filter((sk) => sk.mode === mode).slice(0, 4).map((sk) => (
            <Pressable key={sk.id} type="button"
              aria-label={`工作流「${sk.name}」：${sk.desc}，点击填入输入框不发送`}
              onClick={() => pickSkill(sk)}
              className="flex min-h-11 items-center gap-2 rounded-xl bg-surface-2 px-3 py-1.5 text-left">
              <span className="u-mf">
                <span className="block truncate text-sm font-medium" title={sk.name}>{sk.name}</span>
                <span className="block truncate u-xs-dim" title={sk.desc}>{sk.desc}</span>
              </span>
              <ChevronRight size={ICON_SIZE.sm} className="u-ic-dim" />
            </Pressable>
          ))}
        </div>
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
        readOnly={props.readOnly}
      />
      </div>

      <RefChips activeRefs={activeRefs} nodeChip={nodeChip}
        mentioned={at.mentioned} onRemoveMention={at.remove}
        onDismiss={(id) => setDismissedIds((prev) => [...prev, id])} />
      {at.pickerOpen && (<MentionPicker candidates={at.candidates} nodesById={at.nodesById} onPick={at.pick} />)}

      {/* Prompt chips above the input (v1.4.9, Jimeng/ChatGPT
          pattern): template library (v1.4.1, grouped by the
          referenced card's kind) + AI quick actions, one
          horizontally scrolling row each; picking a template
          fills the input below for editing before send. */}

      {aiNode && !props.readOnly && (
        <ScrollRow label="AI 快捷标签">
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
                size="sm" className="ai-mc shrink-0"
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
      <div className="ai-capsule mt-2 flex min-w-0 w-full flex-col gap-1 r-xl border border-border bg-surface-2 p-1.5">
        <ComposerChips skill={skill} uploads={uploads}
          onRemoveSkill={() => setSkill(null)}
          onRemoveUpload={(i) => setUploads((prev) => prev.filter((_, j) => j !== i))} />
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
          }} placeholder={placeholder} className="capsule-input max-h-24 min-w-0 w-full resize-none overflow-y-auto bg-transparent px-2.5 py-1.5 text-sm text-text outline-none placeholder:text-dim" />
        <ComposerBar readOnly={props.readOnly} canSend={canSend}
          sending={send.isPending} showSkills={showSkills}
          sendLabel={PUBLIC_BUILD ? "复制提示词"
            : activeRefs.length > 0
              ? `发送到对话，带上 ${Math.min(activeRefs.length, 12)} 张引用图`
              : "发送到对话"}
          onToggleSkills={() => setShowSkills(!showSkills)}
          onModelChange={setActiveModelId}
          onOpenModelSettings={() => setShowModelSettings(true)}
          onUpload={(f) => void onUpload(f)}
          onOpenAssets={() => { fillInput(`${input}@`); at.onInputChange(`${input}@`, input.length + 1); }}
          onPasteText={() => {
            void readClipboardText().then((t) => {
              if (t) fillInput(input ? `${input}\n${t}` : t);
              else if (t === null) setError("读不到剪贴板，请长按输入框粘贴");
            });
          }}
          onRefSelected={() => {
            if (single) setDismissedIds((prev) => prev.filter((id) => id !== single.id));
            else setError("先在画布选中一张卡");
          }}
          onSend={() => send.mutate()} />
      </div>
      {error && (
        <p className="mt-1.5 u-row2 px-3 text-label text-danger">
          {error}
          {canSend && <Button size="sm" variant="ghost" aria-label="重试发送"
            onClick={() => send.mutate()}>重试</Button>}
        </p>
      )}
      {showSkills && (
        <SkillPickerDialog mode={mode} onPick={pickSkill} onClose={() => setShowSkills(false)} />
      )}
      {showModelSettings && !PUBLIC_BUILD && (
        <AiModelSettings onClose={() => setShowModelSettings(false)}
          showNotice={props.showNotice} />
      )}
    </aside>
  );
}

