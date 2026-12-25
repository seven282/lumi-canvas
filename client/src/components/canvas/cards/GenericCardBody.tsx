import type { LayerVisFn } from "../../../lib/app-shared";
import { parseAnnotations } from "../../../lib/image-hash-annotations";
import { flipClassName } from "../../../lib/card-flip";
import { ICON_SIZE } from "../../../lib/tokens";
import { shotSeqLabel, isLocked, isPinned } from "../../../lib/node-utils";
import { videoModelOf } from "../../../lib/video";
import { resolveShotMedia, shotRoleOf, SHOT_ROLE_LABEL } from "../../../lib/shot-media";
import { Badge, FavoriteStar, Spinner } from "../../ui/Feedback";
import { IconButton } from "../../ui/Button";
import { LinkifiedText } from "../../ui/LinkifiedText";
import { SafeImage } from "../SafeImage";
import { Lock, Pin, Play, ImagePlus, PenLine, Download } from "lucide-react";
import { downloadShotVideo } from "../../../lib/video-download";
import { useRef, type RefObject, type ReactNode } from "react";
import type { NodeCardProps } from "./NodeCardProps";
import type { FieldDef, CanvasNode, StringMap } from "../../../lib/types";

export function GenericCardBody(input: {
  animWrapRef: RefObject<HTMLDivElement | null>;
  cardAnimLabel: string | null;
  favorite: boolean;
  hasImage: boolean;
  hasMeta: boolean;
  isFrame: boolean;
  layerLocked: boolean;
  layerVis: LayerVisFn;
  lines: string[];
  meta: { label: string; icon: ReactNode; w: number; h: number; color: string; defaultTitle: string; defaultData?: StringMap | undefined; fields: FieldDef[]; };
  node: CanvasNode;
  props: NodeCardProps;
  tags: string[];
}) {
  const { animWrapRef, cardAnimLabel, favorite, hasImage, hasMeta, isFrame, layerLocked, layerVis, lines, meta, node, props, tags } = input;
  // Thumb/full hysteresis: crossing one threshold used to flip src back and forth during pinch zoom, re-decoding
  // the original each time. Upgrade above 560px on screen, downgrade only below 480px.
  const fullResRef = useRef(false);
  const screenW = node.w * props.viewportK;
  if (screenW > 560) fullResRef.current = true;
  else if (screenW < 480) fullResRef.current = false;
  const useFullRes = fullResRef.current;
  const shotMedia = node.kind === "shot"
    ? resolveShotMedia(node, props.coverUrl ?? node.imageUrl) : null;
  return (
    <>
          <>
        {hasMeta && (
        <div className="u-row15 px-3.5 pt-3 text-xs font-medium text-dim" style={layerVis("text")}>
          {(node.kind === "character" || node.kind === "subject") && node.data.role && (
            <span className="truncate" title={node.data.role} data-tooltip-text={node.data.role}>{node.data.role}</span>
          )}
          {layerLocked && (
            <span className="flex shrink-0 items-center gap-0.5 font-semibold text-accent">
              <Lock size={ICON_SIZE.badge} /> 卡片锁定
            </span>
          )}
          {node.kind === "shot" && props.shotIndex != null && props.shotIndex >= 0 && (
            <span className="shrink-0 rounded-full bg-accent px-1.5 py-0.5 font-semibold tabular-nums text-on-accent">
              镜 {shotSeqLabel(node, props.shotIndex)}
            </span>
          )}
          {node.kind === "shot" && shotRoleOf(node) !== "timeline" && (
            <span className="shrink-0 rounded-full bg-surface-2 px-1.5 py-0.5 font-semibold text-dim">
              {SHOT_ROLE_LABEL[shotRoleOf(node)]}
            </span>
          )}
          {node.kind === "shot" && node.data.shotSize && (
            <span className="shrink-0">{node.data.shotSize}</span>
          )}
          {node.kind === "shot" && node.data.duration && (
            <span className="ml-auto shrink-0 tabular-nums">{node.data.duration}</span>
          )}
          {isLocked(node) && (
            <span className="ml-auto flex shrink-0 items-center gap-0.5 font-semibold text-accent">
              <Lock size={ICON_SIZE.badge} /> 已锁定
            </span>
          )}
          {node.kind === "character" && props.slotCount != null && (
            <span className="shrink-0 tabular-nums" title="多角度资产槽完成度">
              角度 {props.slotCount}/4
            </span>
          )}
          {isPinned(node) && (<Pin size={ICON_SIZE.xs} className="u-ic-ac" aria-label="已置顶" />)}
          {node.kind === "ipadapter" && (
            <span className="ml-auto tabular-nums">权重 {node.data.weight || "0.8"}</span>
          )}
          {node.kind === "instantid" && (
            <span className="ml-auto tabular-nums">
              强度 {node.data.ipWeight || "0.8"} / {node.data.cnStrength || "0.8"}
            </span>
          )}
          {isFrame && (<span className="tabular-nums">{props.memberCount} 张卡</span>)}
          {node.kind === "comment" && (
            <span
              className={`ml-auto shrink-0 rounded-full px-2 py-0.5 font-semibold ${
                node.data.status === "done"
                  ? "bg-success-soft text-success"
                  : "bg-danger-soft text-danger"
              }`}
            >
              {node.data.status === "done" ? "已解决" : "待处理"}
            </span>
          )}
          {favorite && (<FavoriteStar size={ICON_SIZE.xs} label="已收藏" className="ml-auto shrink-0" />)}
          {props.connectSource && (<span className="ml-auto font-medium text-accent">连线中…</span>)}
        </div>
        )}
        {shotMedia?.hasVideo && shotMedia.url && (
          <div className={`relative min-h-0 flex-1 overflow-hidden bg-overlay ${hasMeta ? "mt-2.5" : ""}`} style={layerVis("image")}>
            <video
              className="absolute inset-0 h-full w-full object-contain"
              src={shotMedia.url}
              poster={shotMedia.poster ?? undefined}
              controls
              playsInline
              preload="none"
              aria-label={node.data.finalFilm === "1" ? "播放成片" : "播放镜头成片"}
              onPointerDown={(e) => e.stopPropagation()}
            />
            <span className="pointer-events-none absolute left-2 top-2 z-raised rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">
              {shotMedia.label === "真视频" ? "真视频" : `${shotMedia.label} · 真视频`}
            </span>
            <IconButton
              type="button"
              variant="toolbar" size={32}
              aria-label={node.data.finalFilm === "1" || node.data.shotRole === "final" ? "下载成片" : "下载这一镜的视频"}
              data-tooltip-text={node.data.finalFilm === "1" || node.data.shotRole === "final" ? "下载成片" : "下载视频"}
              className="absolute right-2 top-2 z-raised justify-center bg-surface shadow"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => void downloadShotVideo(node, shotMedia.url!, props.onNotice)}
            >
              <Download size={ICON_SIZE.sm} />
            </IconButton>
          </div>
        )}
        {(hasImage || props.coverUrl) && !shotMedia?.hasVideo &&
          (props.coverUrl || node.imageUrl ? (
            <div className={`relative min-h-0 flex-1 overflow-hidden bg-surface-2 ${hasMeta ? "mt-2.5" : ""}`} style={layerVis("image")}>
              <div ref={animWrapRef} className="absolute inset-0">
                {/* Flip mirrors the picture only; card text stays readable. */}
                <div className={`absolute inset-0 ${flipClassName(node.data)}`}>
                <SafeImage
                  src={props.coverUrl ?? (node.imageUrl && node.thumbUrl && useFullRes
                    ? node.imageUrl
                    : node.thumbUrl ?? node.imageUrl ?? "")}
                  placeholderSrc={node.thumbUrl ?? undefined}
                  alt={`${node.title || meta.label}参考图`}
                  className="absolute inset-0 h-full w-full object-contain"
                />
                </div>
              </div>
              {shotMedia && !shotMedia.hasVideo && (
                <span className="pointer-events-none absolute left-2 top-2 z-raised rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-dim">
                  {shotMedia.label}
                </span>
              )}
              {cardAnimLabel && (
                <Badge data-i18n-force tone="overlay" className="absolute bottom-2 left-2 z-raised">
                  <Play size={ICON_SIZE.badge} /> {cardAnimLabel}
                </Badge>
              )}
            </div>
          ) : (
            <div data-i18n-force className={`mx-3.5 flex min-h-22 flex-1 flex-col u-cc gap-1.5 rounded-xl border border-dashed border-border bg-surface-2 px-3 text-center u-xs-dim ${hasMeta ? "mt-2.5" : "mt-3.5"}`} style={layerVis("image")}>
              <ImagePlus size={ICON_SIZE.lg} strokeWidth={1.6} />
              {node.kind === "subject"
                ? "点顶栏上传主体图或生成"
                : node.kind === "character"
                ? "点顶栏上传或生成定妆图"
                : node.kind === "ipadapter"
                  ? "点顶栏上传参考图"
                  : node.kind === "instantid"
                    ? "点顶栏上传正脸图"
                    : "点顶栏上传或生成图片"}
            </div>
          ))}

        {node.kind === "subject" && props.subjectRefUrls.length > 0 && (
          <div aria-label={`主体参考图 ${props.subjectRefUrls.length} 张`} className="mt-2 flex gap-1.5 px-3.5" style={layerVis("image")}>
            {props.subjectRefUrls.slice(0, 6).map((url, i) => (
              <img key={i} src={url} alt="" loading="lazy" decoding="async" className="h-11 w-11 shrink-0 rounded-lg bg-surface-2 object-cover" />
            ))}
            <span className="self-center text-xs font-medium text-dim">参考 {props.subjectRefUrls.length}</span>
          </div>
        )}
        {props.generating && (
          <div data-i18n-force className="mx-3.5 mt-2.5 u-row2 rounded-xl bg-accent-soft px-3 py-2 text-xs font-medium text-accent">
            <Spinner size={ICON_SIZE.sm} />
            AI 生成中…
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
                    ? "line-clamp-5 font-mono text-label leading-relaxed text-dim"
                    : node.kind === "note" || node.kind === "comment"
                      ? "line-clamp-5 whitespace-pre-wrap text-label leading-relaxed text-dim"
                      : `line-clamp-2 text-label leading-relaxed ${i === 0 && node.kind === "shot" ? "font-medium text-text" : "text-dim"}`
                }
              >
                <LinkifiedText text={line} onBlocked={props.onNotice} />
              </p>
            ))
          ) : (
            <p className="text-label leading-relaxed text-dim" data-i18n-force>
              {node.kind === "subject"
                ? "点顶栏属性填写外观与参考图…"
                : node.kind === "character"
                ? "点顶栏属性填写外貌服装…"
                : node.kind === "shot"
                  ? "点顶栏属性填写场景运镜…"
                  : node.kind === "ipadapter"
                    ? "点顶栏属性调整 ComfyUI 权重…"
                    : node.kind === "instantid"
                      ? "点顶栏属性调整 ComfyUI 身份强度…"
                      : node.kind === "comment"
                        ? "点顶栏属性写意见…"
                        : "点顶栏属性编辑内容…"}
            </p>
          )}
          {node.kind === "shot" &&
            (node.data.firstFrameId || node.data.lastFrameId || node.data.model || node.data.genStatus ||
              (node.data.qcVerdict && node.data.qcVerdict !== "未检")) && (
              <div className="mt-2 flex flex-wrap gap-1">
                {node.data.genStatus && (
                  <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">
                    {node.data.genStatus}
                  </span>
                )}
                {node.data.firstFrameId && (
                  <Badge tone="success">
                    首帧已挂
                  </Badge>
                )}
                {node.data.lastFrameId && (
                  <Badge tone="info">
                    尾帧已挂
                  </Badge>
                )}
                {node.data.transition && (
                  <Badge tone="neutral">
                    转场：{node.data.transition}
                  </Badge>
                )}
                {node.data.model && (
                  <Badge tone="accent">
                    {videoModelOf(node.data.model).label}
                  </Badge>
                )}
                {node.data.qcVerdict && node.data.qcVerdict !== "未检" && (
<Badge tone={node.data.qcVerdict === "通过" ? "success" : node.data.qcVerdict === "需修复" ? "warning" : "danger"}>质检{node.data.qcVerdict}</Badge>
                )}
              </div>
            )}
          {parseAnnotations(node.data).length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              <Badge tone="warning">
                <PenLine size={ICON_SIZE.badge} /> 标注 {parseAnnotations(node.data).length} 处
              </Badge>
            </div>
          )}
          {tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {tags.slice(0, 4).map((t) => (
<Badge key={t} tone="accent">{t}</Badge>
              ))}
            </div>
          )}
        </div>
        )}

          </>
    </>
  );
}
