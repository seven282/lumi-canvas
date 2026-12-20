// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { parseAnnotations } from "../../../lib/image-tools";
import { shotSeqLabel, isLocked, isPinned } from "../../../lib/node-utils";
import { videoModelOf } from "../../../lib/video";
import { LinkifiedText, Spinner } from "../../ui";
import { SafeImage } from "../SafeImage";
import { Lock, Pin, Star, Play, ImagePlus, PenLine } from "lucide-react";
import { type RefObject, type CSSProperties, type ReactNode } from "react";
import { type NodeCardProps } from "../NodeCard";
import { type FieldDef, type CanvasNode } from "../../../lib/types";

export function GenericCardBody(input: {
  animWrapRef: RefObject<HTMLDivElement | null>;
  cardAnimLabel: string | null;
  favorite: boolean;
  hasImage: boolean;
  hasMeta: boolean;
  isFrame: boolean;
  layerLocked: boolean;
  layerVis: (id: string) => CSSProperties;
  lines: string[];
  meta: { label: string; icon: ReactNode; w: number; h: number; color: string; defaultTitle: string; defaultData?: Record<string, string> | undefined; fields: FieldDef[]; };
  node: CanvasNode;
  props: NodeCardProps;
  tags: string[];
}) {
  const { animWrapRef, cardAnimLabel, favorite, hasImage, hasMeta, isFrame, layerLocked, layerVis, lines, meta, node, props, tags } = input;
  return (
    <>
          <>
        {hasMeta && (
        <div className="flex items-center gap-1.5 px-3.5 pt-3 text-[11px] font-medium text-[var(--dim)]" style={layerVis("text")}>
          {(node.kind === "character" || node.kind === "subject") && node.data.role && (
            <span className="truncate">{node.data.role}</span>
          )}
          {layerLocked && (
            <span className="flex shrink-0 items-center gap-0.5 font-semibold text-[var(--accent)]">
              <Lock size={11} /> 卡片锁定
            </span>
          )}
          {node.kind === "shot" && props.shotIndex != null && props.shotIndex >= 0 && (
            <span className="shrink-0 rounded-full bg-[var(--accent)] px-1.5 py-0.5 font-semibold tabular-nums text-[var(--on-accent)]">
              镜 {shotSeqLabel(node, props.shotIndex)}
            </span>
          )}
          {node.kind === "shot" && node.data.shotSize && (
            <span className="shrink-0">{node.data.shotSize}</span>
          )}
          {node.kind === "shot" && node.data.duration && (
            <span className="ml-auto shrink-0 tabular-nums">{node.data.duration}</span>
          )}
          {isLocked(node) && (
            <span className="ml-auto flex shrink-0 items-center gap-0.5 font-semibold text-[var(--accent)]">
              <Lock size={11} /> 已锁定
            </span>
          )}
          {node.kind === "character" && props.slotCount != null && (
            <span className="shrink-0 tabular-nums" title="多角度资产槽完成度">
              角度 {props.slotCount}/4
            </span>
          )}
          {isPinned(node) && (
            <Pin size={12} className="shrink-0 text-[var(--accent)]" aria-label="已置顶" />
          )}
          {node.kind === "ipadapter" && (
            <span className="ml-auto tabular-nums">权重 {node.data.weight || "0.8"}</span>
          )}
          {node.kind === "instantid" && (
            <span className="ml-auto tabular-nums">
              强度 {node.data.ipWeight || "0.8"} / {node.data.cnStrength || "0.8"}
            </span>
          )}
          {isFrame && (
            <span className="tabular-nums">{props.memberCount} 张卡</span>
          )}
          {node.kind === "comment" && (
            <span
              className={`ml-auto shrink-0 rounded-full px-2 py-0.5 font-semibold ${
                node.data.status === "done"
                  ? "bg-[var(--success-soft)] text-[var(--success)]"
                  : "bg-[var(--danger-soft)] text-[var(--danger)]"
              }`}
            >
              {node.data.status === "done" ? "已解决" : "待处理"}
            </span>
          )}
          {favorite && (
            <Star
              size={13}
              fill="#f59e0b"
              color="#f59e0b"
              aria-label="已收藏"
              className="ml-auto shrink-0"
            />
          )}
          {props.connectSource && (
            <span className="ml-auto font-medium text-[var(--accent)]">连线中…</span>
          )}
        </div>
        )}
        {(hasImage || props.coverUrl) &&
          (props.coverUrl || node.imageUrl ? (
            <div className={`relative min-h-0 flex-1 overflow-hidden bg-[var(--surface-2)] ${hasMeta ? "mt-2.5" : ""}`} style={layerVis("image")}>
              <div ref={animWrapRef} className="absolute inset-0">
                <SafeImage
                  src={props.coverUrl ?? (node.imageUrl && node.thumbUrl && node.w * props.viewportK > 520
                    ? node.imageUrl
                    : node.thumbUrl ?? node.imageUrl ?? "")}
                  placeholderSrc={node.thumbUrl ?? undefined}
                  alt={`${node.title || meta.label}参考图`}
                  className="absolute inset-0 h-full w-full object-contain"
                />
              </div>
              {cardAnimLabel && (
                <span className="absolute bottom-2 left-2 z-10 flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white">
                  <Play size={10} /> {cardAnimLabel}
                </span>
              )}
            </div>
          ) : (
            <div className={`mx-3.5 flex min-h-[88px] flex-1 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] px-3 text-center text-xs text-[var(--dim)] ${hasMeta ? "mt-2.5" : "mt-3.5"}`} style={layerVis("image")}>
              <ImagePlus size={20} strokeWidth={1.6} />
              {node.kind === "subject"
                ? "选中后点顶栏上传主体图，或生成图标出图；参考图在属性里挂"
                : node.kind === "character"
                ? "选中后点顶栏上传图标，或生成图标出定妆图"
                : node.kind === "ipadapter"
                  ? "选中后点顶栏上传图标放参考图"
                  : node.kind === "instantid"
                    ? "选中后点顶栏上传图标放正脸参考图"
                    : "选中后点顶栏上传图标，或生成图标出图"}
            </div>
          ))}

        {node.kind === "subject" && props.subjectRefUrls.length > 0 && (
          <div aria-label={`主体参考图 ${props.subjectRefUrls.length} 张`} className="mt-2 flex gap-1.5 px-3.5" style={layerVis("image")}>
            {props.subjectRefUrls.slice(0, 6).map((url, i) => (
              <img key={i} src={url} alt="" loading="lazy" decoding="async" className="h-11 w-11 shrink-0 rounded-lg bg-[var(--surface-2)] object-cover" />
            ))}
            <span className="self-center text-[11px] font-medium text-[var(--dim)]">参考 {props.subjectRefUrls.length}</span>
          </div>
        )}
        {props.generating && (
          <div className="mx-3.5 mt-2.5 flex items-center gap-2 rounded-xl bg-[var(--accent-soft)] px-3 py-2 text-xs font-medium text-[var(--accent)]">
            <Spinner size={14} />
            AI 生成中，结果会自动落成新卡…
          </div>
        )}
        {/* Image cards carry no note text: with nothing to show, the
            footer disappears and the picture fills the card. */}
        {!(node.kind === "image" && lines.length === 0 && tags.length === 0 && parseAnnotations(node.data).length === 0) && (
        <div className={`min-h-0 px-3.5 pb-3 ${hasImage || hasMeta ? "pt-2.5" : "pt-3.5"}`} style={layerVis("text")}>
          {lines.length > 0 ? (
            lines.slice(0, hasImage ? 2 : 5).map((line, i) => (
              <p
                key={i}
                className={
                  node.kind === "prompt"
                    ? "line-clamp-5 font-mono text-[11px] leading-relaxed text-[var(--dim)]"
                    : node.kind === "note" || node.kind === "comment"
                      ? "line-clamp-5 whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--dim)]"
                      : `line-clamp-2 text-[13px] leading-relaxed ${i === 0 && node.kind === "shot" ? "font-medium text-[var(--text)]" : "text-[var(--dim)]"}`
                }
              >
                <LinkifiedText text={line} onBlocked={props.onNotice} />
              </p>
            ))
          ) : (
            <p className="text-[13px] leading-relaxed text-[var(--dim)]">
              {node.kind === "subject"
                ? "点顶栏属性图标填写外观、一致性提示词与参考图…"
                : node.kind === "character"
                ? "点顶栏属性图标填写外貌、服装与气质…"
                : node.kind === "shot"
                  ? "点顶栏属性图标填写场景、动作与运镜…"
                  : node.kind === "ipadapter"
                    ? "点顶栏属性调整 ComfyUI 权重…"
                    : node.kind === "instantid"
                      ? "点顶栏属性调整 ComfyUI 身份强度…"
                      : node.kind === "comment"
                        ? "点顶栏属性图标写修改意见…"
                        : "点顶栏属性图标编辑内容…"}
            </p>
          )}
          {node.kind === "shot" &&
            (node.data.firstFrameId ||
              node.data.lastFrameId ||
              node.data.model ||
              (node.data.qcVerdict && node.data.qcVerdict !== "未检")) && (
              <div className="mt-2 flex flex-wrap gap-1">
                {node.data.firstFrameId && (
                  <span className="rounded-full bg-[var(--success-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--success)]">
                    首帧已挂
                  </span>
                )}
                {node.data.lastFrameId && (
                  <span className="rounded-full bg-[var(--info-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--info)]">
                    尾帧已挂
                  </span>
                )}
                {node.data.transition && (
                  <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--dim)]">
                    转场：{node.data.transition}
                  </span>
                )}
                {node.data.model && (
                  <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]">
                    {videoModelOf(node.data.model).label}
                  </span>
                )}
                {node.data.qcVerdict && node.data.qcVerdict !== "未检" && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      node.data.qcVerdict === "通过"
                        ? "bg-[var(--success-soft)] text-[var(--success)]"
                        : node.data.qcVerdict === "需修复"
                          ? "bg-[var(--warning-soft)] text-[var(--warning)]"
                          : "bg-[var(--danger-soft)] text-[var(--danger)]"
                    }`}
                  >
                    质检{node.data.qcVerdict}
                  </span>
                )}
              </div>
            )}
          {parseAnnotations(node.data).length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              <span className="flex items-center gap-1 rounded-full bg-[var(--warning-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--warning)]">
                <PenLine size={11} /> 标注 {parseAnnotations(node.data).length} 处
              </span>
            </div>
          )}
          {tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {tags.slice(0, 4).map((t) => (
                <span
                  key={t}
                  className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent)]"
                >
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>
        )}

          </>
    </>
  );
}
