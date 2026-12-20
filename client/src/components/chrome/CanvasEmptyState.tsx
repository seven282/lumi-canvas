// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { Spinner } from "../ui";
import { PersonStanding, ImagePlus, Clapperboard, Upload, Files, Bot, MousePointerClick } from "lucide-react";
import { type RefObject, type Dispatch, type SetStateAction } from "react";
import { type CanvasNode } from "../../lib/types";

export function CanvasEmptyState(props: {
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
                    <ImagePlus size={15} className="text-[#a78bfa]" /> 参考图
                  </span>
                  <span className="empty-link w-7 border-t border-dashed border-[var(--edge)]" style={{ animationDelay: "240ms" }} />
                  <span className="glass-panel stagger-in flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium" style={{ animationDelay: "300ms" }}>
                    <Clapperboard size={15} className="text-[#84cc16]" /> 镜头卡
                  </span>
                </div>
                <h2 className="stagger-in mt-6 text-[22px] font-semibold tracking-tight" style={{ animationDelay: "60ms" }}>
                  把人物资产摊在画布上
                </h2>
                <p className="stagger-in mt-2 max-w-sm text-sm leading-relaxed text-[var(--dim)]" style={{ animationDelay: "140ms" }}>
                  建人物卡写清外貌、服装和气质，配上定妆参考图，再连到镜头卡——
                  复制时会自动拼好带人物一致性提示词的视频提示词。也可以加 IP-Adapter /
                  InstantID 节点，导出 ComfyUI 工作流。
                </p>
                <div className="stagger-in mt-6 flex flex-wrap justify-center gap-2" style={{ animationDelay: "220ms" }}>
                  <button
                    type="button"
                    onClick={() => addNode("character")}
                    className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--on-accent)] shadow-lg"
                  >
                    <PersonStanding size={16} /> 新建人物卡
                  </button>
                  <button
                    type="button"
                    onClick={() => pickImageFor(null)}
                    className="glass-panel flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-medium"
                  >
                    <Upload size={15} /> 上传参考图
                  </button>
                  <button
                    type="button"
                    aria-label="批量导入资产"
                    onClick={() => batchInputRef.current?.click()}
                    className="glass-panel flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-medium"
                  >
                    <Files size={15} /> 批量导入
                  </button>
                  <button
                    type="button"
                    aria-label="一句话 AI 建项目"
                    onClick={() => setShowStory(true)}
                    className="glass-panel flex items-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-medium text-[var(--accent)]"
                  >
                    <Bot size={15} /> 一句话 AI 建项目
                  </button>
                </div>
                <p className="stagger-in mt-5 text-xs text-[var(--dim)]" style={{ animationDelay: "300ms" }}>
                  拖动框选多张卡 · 把图片或整个文件夹拖进来批量导入 · 双击空白处新建 · Ctrl+K 命令面板
                </p>
                <button
                  type="button"
                  aria-label="看三步新手引导"
                  onClick={() => {
                    setGuideStep(0);
                    setShowGuide(true);
                  }}
                  className="stagger-in mt-3 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                  style={{ animationDelay: "360ms" }}
                >
                  <MousePointerClick size={14} /> 三步上手引导
                </button>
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
                  <button
                    type="button"
                    onClick={retryOpen}
                    className="glass-panel rounded-full px-4 py-2 text-sm font-medium"
                  >
                    重新加载
                  </button>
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
              <button
                type="button"
                onClick={retryOpen}
                className="rounded-full bg-[var(--accent)] px-5 py-2.5 text-sm font-medium text-[var(--on-accent)]"
              >
                重新加载
              </button>
            </div>
          )}
    </>
  );
}
