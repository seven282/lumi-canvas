// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { memo } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { Button, Spinner, TextButton } from "../ui";
import { PersonStanding, ImagePlus, Clapperboard, Upload, Bot } from "lucide-react";
import { type RefObject, type Dispatch, type SetStateAction } from "react";
import { type CanvasNode } from "../../lib/types";

export const CanvasEmptyState = memo(function CanvasEmptyState(props: {
  addNode: (kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie", at?: { x: number; y: number; } | undefined, opts?: { data?: Record<string, string> | undefined; w?: number | undefined; h?: number | undefined; title?: string | undefined; } | undefined) => void;
  batchInputRef: RefObject<HTMLInputElement | null>;
  nodes: CanvasNode[];
  openError: boolean;
  opening: boolean;
  pickImageFor: (nodeId: number | null) => void;
  retryOpen: () => void;
  setGuideStep: Dispatch<SetStateAction<number>>;
  setShowGuide: Dispatch<SetStateAction<boolean>>;
  setShowStory: Dispatch<SetStateAction<boolean>>;
  slowOpen: boolean;
}) {
  const { addNode, batchInputRef, nodes, openError, opening, pickImageFor, retryOpen, setGuideStep, setShowGuide, setShowStory, slowOpen } = props;
  return (
    <>
          {/* Empty state */}
          {!opening && !openError && nodes.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-5 pb-28 pt-16 sm:pb-0">
              <div className="pointer-events-auto flex w-full max-w-md flex-col items-center text-center">
                <div className="flex items-center" aria-hidden="true">
                  <span className="glass-panel stagger-in flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium">
                    <PersonStanding size={15} className="text-[var(--accent)]" /> 人物卡
                  </span>
                  <span className="empty-link w-7 border-t border-dashed border-[var(--edge)]" style={{ animationDelay: "90ms" }} />
                  <span className="glass-panel stagger-in flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium" style={{ animationDelay: "150ms" }}>
                    <ImagePlus size={15} className="text-[var(--cat-violet)]" /> 参考图
                  </span>
                  <span className="empty-link w-7 border-t border-dashed border-[var(--edge)]" style={{ animationDelay: "240ms" }} />
                  <span className="glass-panel stagger-in flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium" style={{ animationDelay: "300ms" }}>
                    <Clapperboard size={15} className="text-[var(--cat-green)]" /> 镜头卡
                  </span>
                </div>
                <h2 className="stagger-in mt-6 text-title font-semibold tracking-tight" style={{ animationDelay: "60ms" }}>
                  把人物资产摊在画布上
                </h2>
                <p className="stagger-in mt-2 max-w-sm text-sm leading-relaxed text-[var(--dim)]" style={{ animationDelay: "140ms" }}>
                  建人物卡配参考图，再连到镜头卡，复制时自动拼好带一致性提示词的视频提示词。
                </p>
                <div className="stagger-in mt-6 flex flex-wrap justify-center gap-2" style={{ animationDelay: "220ms" }}>
                  <Button variant="primary" className="shadow-lg"
                    onClick={() => addNode("character")}
                  >
                    <PersonStanding size={16} /> 新建人物卡
                  </Button>
                  <Button
                    onClick={() => pickImageFor(null)}
                    variant="glass" size="sm" className="gap-1.5 px-5 py-2.5 text-sm"
                  >
                    <Upload size={15} /> 上传参考图
                  </Button>
                  <Button
                    aria-label="一句话 AI 建项目"
                    onClick={() => setShowStory(true)}
                    variant="glass" size="sm" className="gap-1.5 px-5 py-2.5 text-sm text-[var(--accent)]"
                  >
                    <Bot size={15} /> 一句话 AI 建项目
                  </Button>
                </div>
                <p className="stagger-in mt-5 flex items-center gap-2 text-xs text-[var(--dim)]" style={{ animationDelay: "300ms" }}>
                  <TextButton
                    tone="dim" size="sm"
                    aria-label="批量导入资产"
                    onClick={() => batchInputRef.current?.click()}
                  >
                    批量导入
                  </TextButton>
                  <span aria-hidden="true">·</span>
                  <TextButton
                    tone="dim" size="sm"
                    aria-label="看三步新手引导"
                    onClick={() => {
                      setGuideStep(0);
                      setShowGuide(true);
                    }}
                  >
                    三步上手引导
                  </TextButton>
                </p>
              </div>
            </div>
          )}

          {opening && !openError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center">
              <div
                className="flex items-end gap-3"
                aria-hidden="true"
              >
                <div className="skeleton h-36 w-24 sm:h-44 sm:w-32" />
                <div
                  className="skeleton h-44 w-28 sm:h-56 sm:w-40"
                  style={{ animationDelay: "150ms" }}
                />
                <div
                  className="skeleton hidden h-32 w-24 sm:block sm:h-40 sm:w-32"
                  style={{ animationDelay: "300ms" }}
                />
              </div>
              <p className="flex items-center text-sm text-[var(--dim)]">
                <Spinner size={16} className="mr-2" /> 打开画布中…
              </p>
              {slowOpen && (
                <>
                  <p className="max-w-xs text-xs leading-relaxed text-[var(--dim)]">
                    打开得有点慢，可能是网络不稳。可以再等一下，或点下面重新加载。
                  </p>
                  <Button
                    onClick={retryOpen}
                    variant="glass" size="sm" className="px-4 py-2 text-sm"
                  >
                    重新加载
                  </Button>
                </>
              )}
            </div>
          )}
          {openError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
              <p className="text-base font-medium">画布没打开</p>
              <p className="max-w-xs text-sm leading-relaxed text-[var(--dim)]">
                可能是网络问题，你的卡片都还在。点重新加载再试一次。
              </p>
              <Button variant="primary"
                onClick={retryOpen}
              >
                重新加载
              </Button>
            </div>
          )}
    </>
  );
}, chromePropsEqual);
