// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { TEXT_PAD_Y, TEXT_PAD_X, TEXT_LINE_HEIGHT, textStrokeShadow, type TextStyle } from "../../../lib/text-style";
import { useRef, type CSSProperties, type Dispatch, type SetStateAction } from "react";
import { type NodeCardProps } from "../NodeCard";
import { type CanvasNode } from "../../../lib/types";
import { LinkifiedText } from "../../ui";
import { parseTaskLine, taskStats, toggleTaskLine } from "../../../lib/task-list";
import { isLayerLocked } from "../../../lib/node-utils";
import { Check } from "lucide-react";

export function TextCardBody(input: {
  layerVis: (id: string) => CSSProperties;
  node: CanvasNode;
  props: NodeCardProps;
  setTextDraft: Dispatch<SetStateAction<string>>;
  textDraft: string;
  textStyle: TextStyle;
  zOf: (id: string) => number;
}) {
  const { layerVis, node, props, setTextDraft, textDraft, textStyle, zOf } = input;
  // Esc = cancel (v1.5.5): blur after Esc must not commit the draft.
  const cancelledRef = useRef(false);
  return (
    <>
          {props.editingText ? (
            <textarea
              aria-label="编辑文字"
              autoFocus
              value={textDraft}
              placeholder="输入文字"
              onChange={(e) => setTextDraft(e.target.value)}
              onFocus={(e) => {
                const len = e.currentTarget.value.length;
                e.currentTarget.setSelectionRange(len, len);
              }}
              onBlur={() => {
                if (cancelledRef.current) {
                  cancelledRef.current = false;
                  return;
                }
                props.onCommitText(textDraft);
              }}
              onKeyDown={(e) => {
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
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              className="h-full w-full resize-none bg-transparent outline-none placeholder:text-[var(--dim)]"
              style={{
                position: "relative",
                zIndex: zOf("text"),
                padding: `${TEXT_PAD_Y}px ${TEXT_PAD_X}px`,
                fontSize: textStyle.fontSize,
                fontWeight: textStyle.bold ? 700 : 400,
                lineHeight: TEXT_LINE_HEIGHT,
                textAlign: textStyle.align,
                color: textStyle.color || "var(--text)",
                textShadow: textStyle.stroke
                  ? textStrokeShadow(
                      textStyle.color || "#ffffff",
                      textStyle.fontSize,
                    )
                  : undefined,
                caretColor: "var(--accent)",
              }}
            />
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
                    ? textStrokeShadow(
                        textStyle.color || "#ffffff",
                        textStyle.fontSize,
                      )
                    : undefined,
              }}
            >
              {(node.data.text ?? "").trim() ? (
                <TaskListText
                  text={node.data.text ?? ""}
                  disabled={props.readOnly || isLayerLocked(node)}
                  onToggle={(lineIndex) =>
                    props.onCommitText(
                      toggleTaskLine(node.data.text ?? "", lineIndex),
                    )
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

/** Card text with task-list lines (v1.5.0): "- [ ] 事项" renders
 *  as a checkbox + label, done items struck through and dimmed;
 *  tapping the box rewrites that line's marker through the same
 *  commit path as inline editing (undo/sync unchanged). Plain
 *  lines keep the exact LinkifiedText rendering, links inside a
 *  task label stay tappable without toggling, and a small
 *  done/total count sits under lists of 2+ items. */
function TaskListText(props: {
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
            <div key={i} style={{ minHeight: `${TEXT_LINE_HEIGHT}em` }}>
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
            <button
              type="button"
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
              className={`mt-[0.18em] flex h-[1.05em] min-h-0 w-[1.05em] shrink-0 items-center justify-center rounded-[0.3em] border disabled:opacity-50 ${
                task.done
                  ? "border-transparent bg-[var(--accent)] text-[var(--on-accent)]"
                  : "border-[var(--edge)] bg-[var(--surface)] text-transparent"
              }`}
              style={{ fontSize: "inherit" }}
            >
              <Check size="0.85em" strokeWidth={3} aria-hidden="true" />
            </button>
            <span
              className={`min-w-0 flex-1 ${task.done ? "line-through opacity-55" : ""}`}
            >
              <LinkifiedText text={task.label} onBlocked={props.onBlocked} />
            </span>
          </div>
        );
      })}
      {stats.total >= 2 && (
        <div
          aria-label={`清单进度 ${stats.done}/${stats.total}`}
          className="mt-[0.3em] text-[0.78em] tabular-nums text-[var(--dim)]"
        >
          {stats.done}/{stats.total} 已完成
        </div>
      )}
    </>
  );
}
