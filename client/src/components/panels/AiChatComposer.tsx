// AI chat composer （与 AI 对话， v1.2.3 split from AiPanels.tsx
// so the generate panel and the composer evolve separately).
import { api } from "../../api";
import { copyText } from "../../lib/app-shared";
import { hasCardImage } from "../../lib/core";
import { KIND_META } from "../../lib/kind-meta";
import { type CanvasNode } from "../../lib/types";
import { Spinner } from "../ui";
import { useMutation } from "@tanstack/react-query";
import { ArrowUp, Bot, Clapperboard, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FIELDS } from "../../lib/fields";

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
