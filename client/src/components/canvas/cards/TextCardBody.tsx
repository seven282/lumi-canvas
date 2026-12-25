import type { LayerVisFn, SetStringState } from "../../../lib/app-shared";
import { TEXT_PAD_Y, TEXT_PAD_X, TEXT_LINE_HEIGHT, textStrokeShadow, type TextStyle } from "../../../lib/text-style";
import { useRef } from "react";
import type { NodeCardProps } from "./NodeCardProps";
import type { CanvasNode } from "../../../lib/types";
import { LinkifiedText } from "../../ui/LinkifiedText";
import { Textarea } from "../../ui/Input";
import { Pressable } from "../../ui/Button";
import { parseTaskLine, taskStats, toggleTaskLine } from "../../../lib/task-list";
import { isComposingKey } from "../../../lib/keyboard-yield";
import { isLayerLocked } from "../../../lib/node-utils";
import { Check } from "lucide-react";
import { CONTENT_PAPER } from "../../../lib/tokens";

export function TextCardBody(input: {
  layerVis: LayerVisFn;
  node: CanvasNode;
  props: NodeCardProps;
  setTextDraft: SetStringState;
  textDraft: string;
  textStyle: TextStyle;
  zOf: (id: string) => number;
}) {
  const { layerVis, node, props, setTextDraft, textDraft, textStyle, zOf } = input;
  // Esc = cancel: blur after Esc must not commit the draft.
  const cancelledRef = useRef(false);
  return (
    <>
          {props.editingText ? (
            <Textarea variant="bare" aria-label="编辑文字" autoFocus value={textDraft} placeholder="输入文字" onChange={(e) => setTextDraft(e.target.value)} onFocus={(e) => {
                const len = e.currentTarget.value.length;
                e.currentTarget.setSelectionRange(len, len);
              }} onBlur={() => {
                if (cancelledRef.current) {
                  cancelledRef.current = false;
                  return;
                }
                props.onCommitText(textDraft);
              }} onKeyDown={(e) => {
                // Composing Escape cancels the IME, not the edit.
                if (isComposingKey(e.nativeEvent)) { e.stopPropagation(); return; }
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  cancelledRef.current = true;
                  setTextDraft(node.data.text ?? "");
                  props.onCancelText();
                  e.currentTarget.blur();
                } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
                e.stopPropagation();
              }} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} className="h-full w-full resize-none bg-transparent outline-none placeholder:text-dim" style={{
                position: "relative",
                zIndex: zOf("text"),
                padding: `${TEXT_PAD_Y}px ${TEXT_PAD_X}px`,
                fontSize: textStyle.fontSize,
                fontWeight: textStyle.bold ? 700 : 400,
                lineHeight: TEXT_LINE_HEIGHT,
                textAlign: textStyle.align,
                color: textStyle.color || "var(--text)",
                textShadow: textStyle.stroke
                  ? textStrokeShadow(textStyle.color || CONTENT_PAPER, textStyle.fontSize,)
                  : undefined,
                caretColor: "var(--accent)",
              }} />
          ) : (
            <div
              className="h-full w-full whitespace-pre-wrap break-words"
              style={{
                ...layerVis("text"),
                padding: `${TEXT_PAD_Y}px ${TEXT_PAD_X}px`,
                fontSize: textStyle.fontSize,
                fontWeight: textStyle.bold ? 700 : 400,
                lineHeight: TEXT_LINE_HEIGHT,
                textAlign: textStyle.align,
                color: (node.data.text ?? "").trim()
                  ? textStyle.color || "var(--text)"
                  : "var(--dim)",
                textShadow:
                  textStyle.stroke && (node.data.text ?? "").trim()
                    ? textStrokeShadow(textStyle.color || CONTENT_PAPER, textStyle.fontSize,)
                    : undefined,
              }}
            >
              {(node.data.text ?? "").trim() ? (
                <TaskListText
                  viewportK={props.viewportK}
                  text={node.data.text ?? ""}
                  disabled={props.readOnly || isLayerLocked(node)}
                  onToggle={(lineIndex) =>
                    props.onCommitText(toggleTaskLine(node.data.text ?? "", lineIndex),)
                  }
                  onBlocked={props.onNotice}
                />
              ) : (
                "双击输入文字"
              )}
            </div>
          )}
    </>
  );
}

/** Card text with task-list lines: "- [ ] 事项" renders as a checkbox + label, done items struck through and dimmed;
 *  tapping the box rewrites that line's marker through the same commit path as inline editing (undo/sync
 *  unchanged). Plain lines keep the exact LinkifiedText rendering, links inside a task label stay tappable without
 *  toggling, and a small done/total count sits under lists of 2+ items. */
function TaskListText(props: {
  viewportK: number;
  text: string;
  disabled: boolean;
  onToggle: (lineIndex: number) => void;
  onBlocked: (message: string) => void;
}) {
  const stats = taskStats(props.text);
  if (stats.total === 0) {
    return <LinkifiedText text={props.text} onBlocked={props.onBlocked} />;
  }
  const lines = props.text.split("\n");
  return (
    <>
      {lines.map((line, i) => {
        const task = parseTaskLine(line);
        if (!task) {
          return (
            <div key={i} className="min-h-[1.3em]">
              <LinkifiedText text={line} onBlocked={props.onBlocked} />
            </div>
          );
        }
        return (
          <div
            key={i}
            className="flex items-start gap-[0.45em]"
            style={{ paddingLeft: `${task.indent.length * 0.5}em` }}
          >
            <Pressable
              role="checkbox"
              aria-checked={task.done}
              aria-label={`${task.done ? "取消完成" : "标记完成"}：${task.label || "事项"}`}
              disabled={props.disabled}
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                props.onToggle(i);
              }}
              // #499 counter-scale: hit area stays >=44px on screen
              // at any zoom; the visual box stays 1.05em.
              style={{ width: Math.max(18, 44 / Math.max(props.viewportK, 0.1)), height: Math.max(18, 44 / Math.max(props.viewportK, 0.1)), margin: `${-Math.max(0, (44 / Math.max(props.viewportK, 0.1) - 18) / 2)}px 0` }}
              className={`flex [font-size:inherit] shrink-0 items-start justify-center disabled:opacity-50 ${
                task.done
                  ? "border-transparent bg-accent text-on-accent"
                  : ""
              }`}
            >
              <span className={`mt-[0.18em] flex h-[1.05em] w-[1.05em] u-cc rounded-[0.3em] border ${task.done ? "border-transparent bg-accent text-on-accent" : "border-edge bg-surface text-transparent"}`}>
                <Check size="0.85em" strokeWidth={3} aria-hidden="true" />
              </span>
            </Pressable>
            <span
              className={`u-mf ${task.done ? "line-through opacity-55" : ""}`}
            >
              <LinkifiedText text={task.label} onBlocked={props.onBlocked} />
            </span>
          </div>
        );
      })}
      {stats.total >= 2 && (
        <div
          aria-label={`清单进度 ${stats.done}/${stats.total}`}
          className="mt-[0.3em] text-[0.78em] tabular-nums text-dim"
        >
          {stats.done}/{stats.total} 已完成
        </div>
      )}
    </>
  );
}
