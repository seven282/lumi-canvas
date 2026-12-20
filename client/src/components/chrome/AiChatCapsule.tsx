// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { memo } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { Sparkles } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";
import { type CanvasNode } from "../../lib/types";
import { Pressable } from "../ui";

export const AiChatCapsule = memo(function AiChatCapsule(props: {
  openPanel: { kind: "generate" | "inspector"; nodeId: number; } | null;
  selectedImageRefs: CanvasNode[];
  setShowAiChat: Dispatch<SetStateAction<boolean>>;
  showAiChat: boolean;
}) {
  const { openPanel, selectedImageRefs, setShowAiChat, showAiChat } = props;
  return (
    <>
        {/* 与 AI 对话 capsule (Jimeng bottom-right): opens the
            composer. Selecting picture(s) is sensed right here —
            the capsule carries the first thumbnail + count, and
            the composer opens with them as reference chips. */}
        {!showAiChat && (
          <Pressable
            aria-label={
              selectedImageRefs.length > 0
                ? `与 AI 对话，已选中 ${selectedImageRefs.length} 张图，打开即带上引用`
                : "与 AI 对话"
            }
            title={
              selectedImageRefs.length > 0
                ? `与 AI 对话：已选中 ${selectedImageRefs.length} 张图，打开就能带图说话`
                : "与 AI 对话：选中图片会自动带上引用"
            }
            onClick={() => setShowAiChat(true)}
            className={`glass-panel absolute bottom-safe-offset-3 right-3 text-[var(--text)] z-rail h-9 min-h-0 items-center gap-1.5 rounded-full py-0 pl-2 pr-3.5 text-label font-medium sm:bottom-4 sm:right-4 sm:h-8 ${openPanel ? "hidden sm:flex" : "flex"}`}
          >
            {selectedImageRefs.length > 0 ? (
              <img
                src={
                  selectedImageRefs[0]?.thumbUrl ??
                  selectedImageRefs[0]?.imageUrl ??
                  ""
                }
                alt=""
                className="h-6 w-6 shrink-0 rounded-full bg-[var(--surface-2)] object-cover" loading="lazy" decoding="async" />
            ) : (
              <Sparkles size={15} className="ml-1.5 text-[var(--info)]" />
            )}
            与 AI 对话
            {selectedImageRefs.length > 1 && (
              <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-caption font-semibold leading-none text-[var(--on-accent)]">
                {selectedImageRefs.length} 张图
              </span>
            )}
          </Pressable>
        )}
    </>
  );
}, chromePropsEqual);
