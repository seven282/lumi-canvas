import { memo } from "react";
import { ICON_SIZE } from "../../lib/tokens";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { Sparkles } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";
import { type CanvasNode } from "../../lib/types";
import { Pressable } from "../ui/Button";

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
            className={`chrome-bottom-right glass-panel absolute text-text z-rail h-9 min-h-0 items-center gap-1.5 rounded-full py-0 pl-2 pr-3.5 text-label font-medium sm:h-8 ${openPanel ? "hidden sm:flex" : "flex"}`}
          >
            {selectedImageRefs.length > 0 ? (
              <img
                src={
                  selectedImageRefs[0]?.thumbUrl ??
                  selectedImageRefs[0]?.imageUrl ??
                  ""
                }
                alt=""
                className="h-6 w-6 shrink-0 rounded-full bg-surface-2 object-cover" loading="lazy" decoding="async" />
            ) : (
              <Sparkles size={ICON_SIZE.sm} className="ml-1.5 text-info" />
            )}
            <span className="hidden sm:inline">与 AI 对话</span>
            {selectedImageRefs.length > 1 && (
              <span className="rounded-full bg-accent px-1.5 py-0.5 text-caption font-semibold leading-none text-on-accent">
                {selectedImageRefs.length} 张图
              </span>
            )}
          </Pressable>
        )}
    </>
  );
}, chromePropsEqual);
