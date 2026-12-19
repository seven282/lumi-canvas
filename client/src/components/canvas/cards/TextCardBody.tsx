// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { TEXT_PAD_Y, TEXT_PAD_X, TEXT_LINE_HEIGHT, textStrokeShadow, type TextStyle } from "../../../lib/text-style";
import { type CSSProperties, type Dispatch, type SetStateAction } from "react";
import { type NodeCardProps } from "../NodeCard";
import { type CanvasNode } from "../../../lib/types";
import { LinkifiedText } from "../../ui";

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
              onBlur={() => props.onCommitText(textDraft)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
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
                <LinkifiedText
                  text={node.data.text ?? ""}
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
