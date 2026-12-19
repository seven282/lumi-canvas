// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { ANIMATABLE_KINDS } from "../../lib/anim-export";
import { animCssTransform, animLabel, animProgressAt, animSettingsOf, animTransform } from "../../lib/animation";
import { type OverlayLayer, SHAPE_TYPES, type ShapeStyle, blendCss, builtinStateOf, cardLayersOf, clamp, fontPresetOf, hasCardImage, shapeStyleOf } from "../../lib/core";
import { parseAnnotations } from "../../lib/image-tools";
import { KIND_META } from "../../lib/kind-meta";
import { lottieSettingsOf, lottieSummaryOf } from "../../lib/lottie";
import { audioDurationOf, colorOf, formatDuration, isFavorite, isLayerLocked, isLocked, isPinned, rotationOf, shotSeqLabel, summaryLines, tagsOf, waveformPeaks } from "../../lib/node-utils";

import { TEXT_COLORS, TEXT_LINE_HEIGHT, TEXT_PAD_X, TEXT_PAD_Y, TEXT_PRESETS, type TextStyle, hexToRgba, measureTextHeight, strokeColorFor, textBgAlpha, textStrokeShadow, textStyleOf } from "../../lib/text-style";
import { tintOf } from "../../lib/tokens";
import { type CanvasNode } from "../../lib/types";
import { videoModelOf } from "../../lib/video";
import { LottiePlayer } from "../panels/AnimSections";
import { UiDesignPreview, parseDesign } from "../panels/UiDesign";
import { DarkBarButton, DarkBarDivider, MenuDivider, MenuGroup, MenuItem, Spinner } from "../ui";
import { CurvedTextSvg, OverlayShapeSvg, ShapeSvg } from "./OverlaySvg";
import { SafeImage } from "./SafeImage";
import { AlignCenter, AlignLeft, AlignRight, ArrowDown, ArrowUp, AudioLines, Bold, BookmarkPlus, ChevronDown, ChevronsDown, ChevronsUp, Circle, CirclePlay, Copy, CopyCheck, Diamond, Download, Expand, FileText, Film, Image as ImageIcon, ImagePlus, LayoutDashboard, Link2, Lock, LockOpen, Minus, MoreHorizontal, MoveUpRight, Pause, PenLine, Pin, Play, Plus, Rotate3d, RotateCcw, RotateCw, Scaling, ScissorsLineDashed, Shapes, SlidersHorizontal, Sparkles, Square, SquarePen, Star, Trash2, Triangle, Upload } from "lucide-react";
import { type CSSProperties, type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";

export function NodeCard(props: {
  node: CanvasNode;
  selected: boolean;
  primary: boolean;
  selectionCount: number;
  highlighted: boolean;
  memberCount: number;
  coverUrl: string | null;
  slotCount: number | null;
  shotIndex: number | null;
  connectSource: boolean;
  connectTarget: boolean;
  viewportK: number;
  viewportX: number;
  viewportY: number;
  canvasW: number;
  canvasH: number;
  dragging: boolean;
  layoutAnimating: boolean;
  enterDelay: number | null;
  onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onResizePointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onCopy: () => void;
  onDuplicate: () => void;
  onConnect: () => void;
  onDelete: () => void;
  onToggleFavorite: () => void;
  onPreview: () => void;
  onEditImage: (tab: "crop" | "upscale" | "text") => void;
  onExportPng: (mode: "transparent" | "original") => void;
  onMultiAngle: () => void;
  onToggleLock: () => void;
  onOpenFrames: () => void;
  onOpenAnim: () => void;
  onOpenUiDesign: () => void;
  onOpenPrototype: () => void;
  inspectorOpen: boolean;
  onToggleInspector: () => void;
  onExportGroup: () => void;
  onExportGroupPng: () => void;
  onExportGroupMarkdown: () => void;
  onDeleteGroupContents: () => void;
  onPickImage: () => void;
  onRemoveImage: () => void;
  onSaveTemplate: () => void;
  onTogglePin: () => void;
  onLayerAction: (mode: "top" | "up" | "down" | "bottom") => void;
  onToggleLayerLock: () => void;
  onShapeStyle: (patch: Partial<ShapeStyle>) => void;
  activeLayerId: string | null;
  onSelectLayer: (layerId: string, openPanel: boolean) => void;
  onMoveOverlay: (layerId: string, x: number, y: number, w: number, h: number) => void;
  onPickAudio: () => void;
  onPickLottie: () => void;
  onExportLottie: () => void;
  subjectRefUrls: string[];
  onExportWorkflow: () => void;
  readOnly: boolean;
  generating: boolean;
  onGenerate: () => void;
  editingText: boolean;
  onCommitText: (text: string) => void;
  onTextStyle: (patch: Partial<TextStyle>) => void;
  onDoubleClick: (e: React.MouseEvent<HTMLDivElement>) => void;
  onContextMenu: (e: React.MouseEvent<HTMLDivElement>) => void;
}) {
  const { node } = props;
  const meta = KIND_META[node.kind];
  const lines = summaryLines(node);
  const hasImage =
    node.kind === "character" ||
    node.kind === "subject" ||
    node.kind === "image" ||
    node.kind === "ipadapter" ||
    node.kind === "instantid";
  const isShape = node.kind === "shape";
  const isAudio = node.kind === "audio";
  const isLottie = node.kind === "lottie";
  const shapeStyle = shapeStyleOf(node.data);
  const tags = tagsOf(node);
  const favorite = isFavorite(node);
  const isFrame = node.kind === "frame";
  const isUi = node.kind === "ui";
  const isText = node.kind === "text";
  const textStyle = textStyleOf(node.data);
  const [textDraft, setTextDraft] = useState(node.data.text ?? "");
  const [textMenu, setTextMenu] = useState<"preset" | "color" | "bg" | null>(
    null,
  );
  const [shapeMenu, setShapeMenu] = useState<"type" | "fill" | "stroke" | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioTime, setAudioTime] = useState(0);
  const [audioDur, setAudioDur] = useState(0);
  useEffect(() => {
    setAudioPlaying(false);
    setAudioTime(0);
    setAudioDur(0);
  }, [node.imageUrl]);
  // Lottie cards autoplay on the canvas (that is the point of the
  // card), unless the system asks for reduced motion.
  const [lottiePlaying, setLottiePlaying] = useState(
    () =>
      typeof window === "undefined" ||
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    if (props.editingText) setTextDraft(node.data.text ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.editingText]);
  const canGenerate =
    node.kind === "character" ||
    node.kind === "subject" ||
    node.kind === "shot" ||
    node.kind === "image" ||
    node.kind === "prompt";
  const tint =
    node.kind === "note" ||
    node.kind === "comment" ||
    node.kind === "prompt" ||
    node.kind === "ipadapter" ||
    node.kind === "instantid"
      ? `linear-gradient(${tintOf(node.color, node.kind === "comment" ? 0.14 : 0.09)}, ${tintOf(node.color, node.kind === "comment" ? 0.14 : 0.09)}), var(--surface)`
      : "var(--surface)";
  // Top-bar geometry: measured width drives edge avoidance (shift
  // sideways / flip below the card) so the bar never leaves the
  // canvas or hides under the docked panels.
  const barRef = useRef<HTMLDivElement>(null);
  const [barW, setBarW] = useState(560);
  const lockedCard =
    (node.kind === "character" || node.kind === "subject") && node.data.locked === "1";
  const layerLocked = isLayerLocked(node);
  // Card-internal layers （背景 / 图片 / 文字 / 图形 / 描边 + added
  // text/shape overlays): order, visibility and opacity drive the
  // rendering below; the panel edits the same model.
  const cardLayers = cardLayersOf(node);
  const layerMap = new Map(cardLayers.map((l) => [l.id, l]));
  const zOf = (id: string) => {
    const idx = cardLayers.findIndex((l) => l.id === id);
    return idx >= 0 ? idx + 1 : 1;
  };
  const layerVis = (id: string): CSSProperties => {
    const l = layerMap.get(id);
    return {
      position: "relative",
      zIndex: zOf(id),
      opacity: l?.opacity ?? 1,
      visibility: l?.hidden ? "hidden" : "visible",
      mixBlendMode: blendCss(l?.blend) as CSSProperties["mixBlendMode"],
      filter: l && l.shadow > 0 ? `drop-shadow(0 ${Math.round(l.shadow / 3)}px ${l.shadow}px rgba(0,0,0,0.35))` : undefined,
    };
  };
  const bgLayer = layerMap.get("background");
  const strokeLayer = layerMap.get("stroke");
  const strokeState = builtinStateOf(node, "stroke");
  const [overlayDrag, setOverlayDrag] = useState<{
    id: string; x: number; y: number; w: number; h: number;
  } | null>(null);
  const overlayDragRef = useRef<{
    id: string; mode: "move" | "resize";
    startX: number; startY: number; orig: OverlayLayer;
  } | null>(null);
  const isAdapterKind =
    node.kind === "ipadapter" || node.kind === "instantid";
  const [moreOpen, setMoreOpen] = useState(false);
  // Ports reveal on hover (desktop) / selection (touch): the
  // clickable port only exists while revealed, so an invisible
  // control never sits on the canvas edge.
  const [hovered, setHovered] = useState(false);
  // Picture animation on the card itself: plays while the card is
  // selected or hovered (Jimeng pattern — a still board stays still),
  // driven by direct DOM writes so the card never re-renders per frame.
  const animWrapRef = useRef<HTMLDivElement | null>(null);
  const cardAnim = animSettingsOf(node.data);
  const cardAnimLabel = animLabel(cardAnim);
  const animActive =
    cardAnim.preset !== "none" && (props.primary || hovered);
  const animKey = `${cardAnim.preset}|${cardAnim.durationSec}|${cardAnim.speed}|${cardAnim.loop}|${cardAnim.intensity}|${cardAnim.easing}`;
  useEffect(() => {
    const el = animWrapRef.current;
    if (!el) return;
    if (
      !animActive ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      el.style.transform = "";
      el.style.opacity = "";
      return;
    }
    const settings = animSettingsOf(node.data);
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const elapsed = (now - start) / 1000;
      const tr = animTransform(
        settings.preset,
        animProgressAt(elapsed, settings),
        settings.intensity,
        settings.easing,
      );
      el.style.transform = animCssTransform(tr);
      el.style.opacity = String(tr.opacity);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
      el.style.transform = "";
      el.style.opacity = "";
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animActive, animKey]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: PointerEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
        setConfirmDelete(false);
        setConfirmDeleteGroup(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [moreOpen]);

  // Jimeng-style top bar geometry. The bar counter-scales against
  // the canvas zoom so it stays finger-sized; near a canvas edge it
  // shifts sideways to stay fully visible, and when the card hugs
  // the top it flips below the card instead of sliding off-screen.
  const showBar =
    !props.readOnly &&
    props.primary &&
    props.selectionCount <= 1 &&
    !props.editingText;
  const barCounter = clamp(1 / props.viewportK, 0.4, 3.5);
  useEffect(() => {
    if (!showBar) return;
    const w = barRef.current?.offsetWidth;
    if (w && Math.abs(w - barW) > 2) setBarW(w);
  }, [showBar, node.kind, node.imageUrl, lockedCard, props.canvasW, barW]);
  const barScreenCx =
    (node.x + node.w / 2) * props.viewportK + props.viewportX;
  const barHalf = Math.min(
    (barW * props.viewportK * barCounter) / 2,
    Math.max(0, (props.canvasW - 80) / 2),
  );
  const barShift =
    clamp(
      barScreenCx,
      barHalf + 72,
      Math.max(barHalf + 72, props.canvasW - barHalf - 8),
    ) - barScreenCx;
  const barFlipped =
    node.y * props.viewportK + props.viewportY < 88 &&
    (node.y + node.h) * props.viewportK + props.viewportY <
      props.canvasH - 64;
  const hasMeta =
    ((node.kind === "character" || node.kind === "subject") && !!node.data.role) ||
    isAudio ||
    layerLocked ||
    (node.kind === "shot" &&
      ((props.shotIndex != null && props.shotIndex >= 0) ||
        !!node.data.shotSize ||
        !!node.data.duration)) ||
    isLocked(node) ||
    (node.kind === "character" && props.slotCount != null) ||
    isPinned(node) ||
    node.kind === "ipadapter" ||
    node.kind === "instantid" ||
    isFrame ||
    node.kind === "comment" ||
    favorite ||
    props.connectSource;
  const copyInBar =
    node.kind === "shot" ||
    node.kind === "prompt" ||
    node.kind === "note" ||
    node.kind === "comment";
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`node-wrap absolute ${props.layoutAnimating ? "node-layout-anim" : ""} ${props.enterDelay != null ? "node-enter" : ""}`}
      style={{
        left: node.x,
        top: node.y,
        width: node.w,
        height:
          isText && props.editingText
            ? Math.max(
                node.h,
                measureTextHeight(textDraft, node.w, textStyle),
              )
            : node.h,
        // The primary (selected) card floats above all others —
        // pinned included — so its top bar and menus are never
        // covered by a neighbouring card. DB z is untouched;
        // deselecting restores the stored stacking. Frames are
        // exempt: boosting one would trap its members under it.
        zIndex:
          node.z +
          (isPinned(node) ? 100000 : 0) +
          (props.dragging ? 1000 : 0) +
          (props.primary && !isFrame ? 200000 : 0),
        animationDelay:
          props.enterDelay != null ? `${props.enterDelay}ms` : undefined,
      }}
    >
      {/* The card's only title: name label above its top-left corner
          (Jimeng/Figma), always shown — the card body carries content
          alone, no repeated title inside. Text/shape cards are their
          own content and get no label; UI boards keep their in-design
          headings untouched. */}
      {!isText && !isShape && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-full left-0 flex max-w-full items-center truncate ${
            props.primary
              ? "font-semibold text-[var(--text)]"
              : "font-medium text-[var(--dim)]"
          }`}
          style={{
            fontSize: Math.min(30, 12 / props.viewportK),
            marginBottom: 6 / clamp(props.viewportK, 0.35, 2.5),
            gap: 5 / clamp(props.viewportK, 0.35, 2.5),
          }}
        >
          <span
            className="flex shrink-0 items-center"
            style={{
              transform: `scale(${Math.min(30, 12 / props.viewportK) / 12})`,
            }}
          >
            {meta.icon}
          </span>
          <span className="truncate">{node.title || meta.label}</span>
        </div>
      )}
      {/* Card top bar: dark translucent capsule above the selected
          card, icons only (name on hover / aria-label). Selecting
          shows just this bar; each icon opens its own panel/dialog
          on demand — 生成 panel, 属性 panel, 抠图/超清/编辑/导出
          dialogs. 人物卡加锁定，镜头卡加首尾帧；低频动作收进
          「更多」。 */}
      {showBar && (
        <div
          className={`absolute left-1/2 z-20 ${
            barFlipped ? "top-full" : "bottom-full"
          }`}
          style={{
            transform: `translateX(calc(-50% + ${barShift / props.viewportK}px)) scale(${barCounter})`,
            transformOrigin: barFlipped ? "50% 0" : "50% 100%",
            marginBottom: barFlipped
              ? undefined
              : (isText ? 10 : 30) / clamp(props.viewportK, 0.35, 2.5),
            marginTop: barFlipped
              ? 10 / clamp(props.viewportK, 0.35, 2.5)
              : undefined,
          }}
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
        >
          <div
            ref={barRef}
            role="toolbar"
            aria-label="卡片操作"
            className="dark-bar node-toolbar-in relative flex items-center gap-0.5 whitespace-nowrap rounded-2xl p-1"
            style={{
              maxWidth:
                (props.canvasW - 80) / (props.viewportK * barCounter),
            }}
          >
            <div className="no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto">
              {isText && (
                <>
                  <DarkBarButton
                    type="button"
                    aria-label="文字预设：标题、正文、字幕、标注"
                    aria-expanded={textMenu === "preset"}
                    title="预设样式"
                    
                    onClick={() =>
                      setTextMenu((m) => (m === "preset" ? null : "preset"))
                    }
                  >
                    预设
                    <ChevronDown size={13} />
                  </DarkBarButton>
                  <DarkBarDivider />
                  <DarkBarButton
                    type="button"
                    aria-label="减小字号"
                    title="减小字号"
                    iconOnly
                    onClick={() =>
                      props.onTextStyle({
                        fontSize: clamp(textStyle.fontSize - 2, 12, 96),
                        preset: "",
                      })
                    }
                  >
                    <Minus size={15} />
                  </DarkBarButton>
                  <span
                    aria-label={`当前字号 ${Math.round(textStyle.fontSize)}`}
                    className="min-w-[30px] text-center text-[13px] font-medium tabular-nums"
                  >
                    {Math.round(textStyle.fontSize)}
                  </span>
                  <DarkBarButton
                    type="button"
                    aria-label="加大字号"
                    title="加大字号"
                    iconOnly
                    onClick={() =>
                      props.onTextStyle({
                        fontSize: clamp(textStyle.fontSize + 2, 12, 96),
                        preset: "",
                      })
                    }
                  >
                    <Plus size={15} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label={textStyle.bold ? "取消加粗" : "加粗"}
                    aria-pressed={textStyle.bold}
                    title="加粗"
                    iconOnly
                    onClick={() =>
                      props.onTextStyle({ bold: !textStyle.bold, preset: "" })
                    }
                  >
                    <Bold size={16} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label={`对齐方式：${
                      textStyle.align === "left"
                        ? "左对齐"
                        : textStyle.align === "center"
                          ? "居中"
                          : "右对齐"
                    }，点击切换`}
                    title="对齐（左 / 中 / 右）"
                    iconOnly
                    onClick={() =>
                      props.onTextStyle({
                        align:
                          textStyle.align === "left"
                            ? "center"
                            : textStyle.align === "center"
                              ? "right"
                              : "left",
                        preset: "",
                      })
                    }
                  >
                    {textStyle.align === "left" ? (
                      <AlignLeft size={16} />
                    ) : textStyle.align === "center" ? (
                      <AlignCenter size={16} />
                    ) : (
                      <AlignRight size={16} />
                    )}
                  </DarkBarButton>
                  <DarkBarDivider />
                  <DarkBarButton
                    type="button"
                    aria-label="文字颜色"
                    aria-expanded={textMenu === "color"}
                    title="文字颜色"
                    iconOnly
                    onClick={() =>
                      setTextMenu((m) => (m === "color" ? null : "color"))
                    }
                  >
                    <span
                      aria-hidden="true"
                      className="h-[18px] w-[18px] rounded-full border border-white/40"
                      style={{
                        background: textStyle.color || "var(--text)",
                      }}
                    />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label="文字背景色"
                    aria-expanded={textMenu === "bg"}
                    title="背景色"
                    iconOnly
                    onClick={() =>
                      setTextMenu((m) => (m === "bg" ? null : "bg"))
                    }
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border border-white/40 text-[10px] font-bold"
                      style={{
                        background: textStyle.bg || "transparent",
                        color: textStyle.bg ? "#fff" : "rgba(255,255,255,0.7)",
                      }}
                    >
                      A
                    </span>
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label={textStyle.stroke ? "关闭描边" : "开启描边"}
                    aria-pressed={textStyle.stroke}
                    title="描边（压图更清楚）"
                    
                    onClick={() =>
                      props.onTextStyle({
                        stroke: !textStyle.stroke,
                        preset: "",
                      })
                    }
                  >
                    描边
                  </DarkBarButton>
                  <DarkBarDivider />
                </>
              )}
              {isShape && (
                <>
                  <DarkBarButton
                    type="button"
                    aria-label="图形类型：矩形、圆形、三角、菱形、线条、箭头"
                    aria-expanded={shapeMenu === "type"}
                    title="图形类型"
                    iconOnly
                    onClick={() => setShapeMenu((m) => (m === "type" ? null : "type"))}
                  >
                    <Shapes size={16} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label="图形填充色"
                    aria-expanded={shapeMenu === "fill"}
                    title="填充色"
                    iconOnly
                    onClick={() => setShapeMenu((m) => (m === "fill" ? null : "fill"))}
                  >
                    <span aria-hidden="true" className="h-[18px] w-[18px] rounded-[5px] border border-white/40" style={{ background: shapeStyle.fill || "transparent" }} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label="图形描边色"
                    aria-expanded={shapeMenu === "stroke"}
                    title="描边色"
                    iconOnly
                    onClick={() => setShapeMenu((m) => (m === "stroke" ? null : "stroke"))}
                  >
                    <span aria-hidden="true" className="flex h-[18px] w-[18px] items-center justify-center rounded-full border-2" style={{ borderColor: shapeStyle.stroke || "rgba(255,255,255,0.5)" }} />
                  </DarkBarButton>
                  <DarkBarDivider />
                  <DarkBarButton
                    type="button"
                    aria-label="逆时针旋转 15 度"
                    title="旋转 -15°"
                    iconOnly
                    onClick={() => props.onShapeStyle({ rotation: ((shapeStyle.rotation - 15 + 540) % 360) - 180 })}
                  >
                    <RotateCcw size={15} />
                  </DarkBarButton>
                  <span aria-label={`当前旋转 ${Math.round(shapeStyle.rotation)} 度`} className="min-w-[34px] text-center text-[12px] font-medium tabular-nums">
                    {Math.round(shapeStyle.rotation)}°
                  </span>
                  <DarkBarButton
                    type="button"
                    aria-label="顺时针旋转 15 度"
                    title="旋转 +15°"
                    iconOnly
                    onClick={() => props.onShapeStyle({ rotation: ((shapeStyle.rotation + 15 + 540) % 360) - 180 })}
                  >
                    <RotateCw size={15} />
                  </DarkBarButton>
                  <DarkBarDivider />
                </>
              )}
              {isAudio && (
                <DarkBarButton
                  type="button"
                  aria-label={node.imageUrl ? "替换音频文件" : "上传音频文件"}
                  title={node.imageUrl ? "替换音频" : "上传音频（MP3/WAV/M4A）"}
                  iconOnly
                  onClick={props.onPickAudio}
                >
                  <Upload size={16} />
                </DarkBarButton>
              )}
              {isLottie && (
                <DarkBarButton
                  type="button"
                  aria-label={node.imageUrl ? "替换 Lottie 动画文件" : "上传 Lottie JSON 动画文件"}
                  title={node.imageUrl ? "替换动画" : "上传 Lottie JSON（AE / LottieFiles 导出）"}
                  iconOnly
                  onClick={props.onPickLottie}
                >
                  <Upload size={16} />
                </DarkBarButton>
              )}
              {isLottie && node.imageUrl && (
                <DarkBarButton
                  type="button"
                  aria-label="导出这张卡的 Lottie JSON"
                  title="导出 Lottie JSON"
                  iconOnly
                  onClick={props.onExportLottie}
                >
                  <Download size={16} />
                </DarkBarButton>
              )}
              {isUi && (
                <DarkBarButton
                  type="button"
                  aria-label="打开 UI 设计编辑器"
                  title="UI 设计（组件库 / 图层 / 令牌 / AI 改稿品评 / 导出）"
                  
                  onClick={props.onOpenUiDesign}
                >
                  <LayoutDashboard size={16} className="text-[#ff8a3d]" />
                  UI 设计
                </DarkBarButton>
              )}
              {isUi && (
                <DarkBarButton
                  type="button"
                  aria-label="原型预览：点元素跳转多画板流程"
                  title="原型预览（点元素跳转；连线也是流程）"
                  
                  onClick={props.onOpenPrototype}
                >
                  <Play size={15} className="text-[#ff8a3d]" />
                  原型
                </DarkBarButton>
              )}
              {canGenerate && (
                <DarkBarButton
                  type="button"
                  aria-label={
                    props.generating
                      ? "生成中"
                      : node.kind === "shot"
                        ? "生成分镜图"
                        : "AI 生成新图"
                  }
                  title={
                    props.generating
                      ? "生成中…"
                      : node.kind === "shot"
                        ? "生成分镜图（点开写补充要求）"
                        : "生成新图（点开写补充要求）"
                  }
                  disabled={props.generating}
                  iconOnly
                  onClick={props.onGenerate}
                >
                  {props.generating ? (
                    <Spinner size={16} />
                  ) : (
                    <Sparkles size={16} className="text-[#ff8a3d]" />
                  )}
                </DarkBarButton>
              )}
              {node.kind === "character" && (
                <DarkBarButton
                  type="button"
                  aria-label="多角度资产槽：正面、侧面、背面、表情集"
                  title="多角度资产槽（正面 / 侧面 / 背面 / 表情集）"
                  iconOnly
                  onClick={props.onMultiAngle}
                >
                  <Rotate3d size={16} />
                </DarkBarButton>
              )}
              {(node.kind === "image" || node.kind === "subject") && node.imageUrl && (
                <DarkBarButton
                  type="button"
                  aria-label="多角度生成：同一主体换不同视角"
                  title="多角度生成（同一主体，换视角出多版挑选）"
                  iconOnly
                  onClick={props.onMultiAngle}
                >
                  <Rotate3d size={16} />
                </DarkBarButton>
              )}
              {node.kind === "shot" && (
                <DarkBarButton
                  type="button"
                  aria-label="首尾帧：挂首帧图和尾帧图"
                  title="首尾帧（在属性面板挂首帧 / 尾帧图）"
                  iconOnly
                  onClick={props.onOpenFrames}
                >
                  <Film size={16} />
                </DarkBarButton>
              )}
              {hasImage && !node.imageUrl && (
                <DarkBarButton
                  type="button"
                  aria-label="上传图片到这张卡"
                  title={lockedCard ? "已锁定，先解锁" : "上传图片"}
                  disabled={lockedCard}
                  iconOnly
                  onClick={props.onPickImage}
                >
                  <Upload size={16} />
                </DarkBarButton>
              )}
              {hasImage && node.imageUrl && (
                <>
                  <DarkBarButton
                    type="button"
                    aria-label="抠图：精细去除背景，导出透明 PNG"
                    title="抠图（精细去背景，透明 PNG）"
                    iconOnly
                    onClick={() => props.onExportPng("transparent")}
                  >
                    <ScissorsLineDashed size={16} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label="超清：2 倍放大锐化这张图"
                    title="超清（2 倍放大锐化）"
                    iconOnly
                    onClick={() => props.onEditImage("upscale")}
                  >
                    <Scaling size={16} />
                  </DarkBarButton>
                  <DarkBarButton
                    type="button"
                    aria-label="编辑图片：裁剪、文字、圈注"
                    title="编辑图片（裁剪 / 文字 / 圈注）"
                    iconOnly
                    onClick={() => props.onEditImage("crop")}
                  >
                    <SquarePen size={16} />
                  </DarkBarButton>
                </>
              )}
              {ANIMATABLE_KINDS.includes(node.kind) && node.imageUrl && (
                <DarkBarButton
                  type="button"
                  aria-label={
                    animSettingsOf(node.data).preset === "none"
                      ? "图片动画：加推拉摇移、弹跳等动效，导出 GIF"
                      : `图片动画：${animLabel(animSettingsOf(node.data)) ?? ""}，点开调整或导出`
                  }
                  title="图片动画（预设 / 预览 / 导出 GIF·WebP·MP4）"
                  iconOnly
                  onClick={props.onOpenAnim}
                >
                  <Play size={16} className="text-[#ff8a3d]" />
                </DarkBarButton>
              )}
              {isFrame ? (
                <DarkBarButton
                  type="button"
                  aria-label="导出这一组为 ZIP"
                  title="导出这一组（ZIP）"
                  iconOnly
                  onClick={props.onExportGroup}
                >
                  <Download size={16} />
                </DarkBarButton>
              ) : isAdapterKind ? (
                <DarkBarButton
                  type="button"
                  aria-label="导出 ComfyUI 工作流 JSON"
                  title="导出 ComfyUI 工作流 JSON"
                  iconOnly
                  onClick={props.onExportWorkflow}
                >
                  <Download size={16} />
                </DarkBarButton>
              ) : hasImage && node.imageUrl ? (
                <DarkBarButton
                  type="button"
                  aria-label="导出这张卡的图片为原图 PNG"
                  title="导出原图 PNG（抠图版点「抠图」）"
                  iconOnly
                  onClick={() => props.onExportPng("original")}
                >
                  <Download size={16} />
                </DarkBarButton>
              ) : copyInBar ? (
                <DarkBarButton
                  type="button"
                  aria-label={
                    node.kind === "shot"
                      ? "复制拼好的视频提示词"
                      : "复制提示词"
                  }
                  title="复制提示词"
                  iconOnly
                  onClick={props.onCopy}
                >
                  <Copy size={16} />
                </DarkBarButton>
              ) : null}
              {(node.kind === "character" || node.kind === "subject") && (
                <>
                  <DarkBarDivider />
                  <DarkBarButton
                    type="button"
                    aria-label={
                      lockedCard
                        ? "解锁参考图与一致性提示词"
                        : "锁定参考图与一致性提示词"
                    }
                    aria-pressed={lockedCard}
                    title={
                      lockedCard
                        ? "已锁定，点解锁"
                        : "锁定参考图与一致性提示词"
                    }
                    iconOnly
                    onClick={props.onToggleLock}
                  >
                    {lockedCard ? <Lock size={16} /> : <LockOpen size={16} />}
                  </DarkBarButton>
                </>
              )}
            </div>
            {isText && textMenu && (
              <div
                role="menu"
                aria-label={
                  textMenu === "preset"
                    ? "文字预设"
                    : textMenu === "color"
                      ? "文字颜色"
                      : "文字背景色"
                }
                className={`dark-menu menu-panel absolute left-0 z-30 whitespace-normal ${
                  barFlipped
                    ? "menu-up-in bottom-full mb-1.5"
                    : "menu-in top-full mt-1.5"
                }`}
                style={{
                  width: 232,
                  transformOrigin: barFlipped ? "0 100%" : "0 0",
                }}
              >
                {textMenu === "preset" &&
                  TEXT_PRESETS.map((preset) => (
                    <MenuItem
                      key={preset.key}
                      type="button"
                      role="menuitem"
                      aria-label={`套用${preset.label}预设`}
                      aria-pressed={textStyle.preset === preset.key}
                      
                      onClick={() => {
                        setTextMenu(null);
                        props.onTextStyle({
                          ...preset.style,
                          preset: preset.key,
                        });
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-9 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg"
                        style={{
                          background: preset.style.bg
                            ? hexToRgba(
                                preset.style.bg,
                                preset.key === "annotation" ? 0.92 : 0.55,
                              )
                            : "rgba(255,255,255,0.08)",
                          color: preset.style.color || "#f4f4f6",
                          fontSize: Math.min(20, preset.style.fontSize),
                          fontWeight: preset.style.bold ? 700 : 400,
                          textShadow: preset.style.stroke
                            ? textStrokeShadow(
                                preset.style.color || "#ffffff",
                                16,
                              )
                            : undefined,
                        }}
                      >
                        {preset.label}
                      </span>
                      {preset.label}
                      <span className="menu-hint">
                        {preset.style.fontSize}px
                        {preset.style.bold ? " · 粗" : ""}
                      </span>
                    </MenuItem>
                  ))}
                {textMenu !== "preset" && (
                  <div className="p-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={
                          textMenu === "color" ? "跟随主题颜色" : "无背景"
                        }
                        aria-pressed={
                          textMenu === "color"
                            ? !textStyle.color
                            : !textStyle.bg
                        }
                        title={textMenu === "color" ? "跟随主题" : "无背景"}
                        onClick={() => {
                          setTextMenu(null);
                          props.onTextStyle(
                            textMenu === "color"
                              ? { color: "", preset: "" }
                              : { bg: "", preset: "" },
                          );
                        }}
                        className="flex h-8 w-8 min-h-0 items-center justify-center rounded-full border border-white/30 text-[11px] text-white/80"
                        style={{
                          background:
                            "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)",
                        }}
                      >
                        {textMenu === "color" ? "自" : ""}
                      </button>
                      {TEXT_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`${
                            textMenu === "color" ? "文字颜色" : "背景色"
                          } ${hex}`}
                          aria-pressed={
                            (textMenu === "color"
                              ? textStyle.color
                              : textStyle.bg) === hex
                          }
                          onClick={() => {
                            setTextMenu(null);
                            props.onTextStyle(
                              textMenu === "color"
                                ? { color: hex, preset: "" }
                                : { bg: hex, preset: "" },
                            );
                          }}
                          className="color-swatch box-border h-8 w-8 min-h-0 shrink-0 rounded-full border-2 p-0"
                          style={{
                            background: hex,
                            borderColor:
                              (textMenu === "color"
                                ? textStyle.color
                                : textStyle.bg) === hex
                                ? "#fff"
                                : "rgba(255,255,255,0.25)",
                          }}
                        />
                      ))}
                      <label
                        className="relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/30 text-[11px] text-white/85"
                        title="自定义颜色"
                        style={{
                          background:
                            "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)",
                        }}
                      >
                        <span aria-hidden="true" className="drop-shadow">
                          +
                        </span>
                        <input
                          type="color"
                          aria-label={
                            textMenu === "color"
                              ? "自定义文字颜色"
                              : "自定义背景色"
                          }
                          className="absolute inset-0 cursor-pointer opacity-0"
                          value={
                            (textMenu === "color"
                              ? textStyle.color
                              : textStyle.bg) || "#f96302"
                          }
                          onChange={(e) =>
                            props.onTextStyle(
                              textMenu === "color"
                                ? { color: e.target.value, preset: "" }
                                : { bg: e.target.value, preset: "" },
                            )
                          }
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            )}
            {isShape && shapeMenu && (
              <div
                role="menu"
                aria-label={shapeMenu === "type" ? "图形类型" : shapeMenu === "fill" ? "填充色" : "描边色"}
                className={`dark-menu menu-panel absolute left-0 z-30 whitespace-normal ${barFlipped ? "menu-up-in bottom-full mb-1.5" : "menu-in top-full mt-1.5"}`}
                style={{ width: 232, transformOrigin: barFlipped ? "0 100%" : "0 0" }}
              >
                {shapeMenu === "type" &&
                  SHAPE_TYPES.map((t) => (
                    <MenuItem
                      key={t.key}
                      type="button"
                      role="menuitem"
                      aria-label={`改为${t.label}`}
                      aria-pressed={shapeStyle.shapeType === t.key}
                      
                      onClick={() => { setShapeMenu(null); props.onShapeStyle({ shapeType: t.key }); }}
                    >
                      {t.key === "ellipse" ? <Circle size={15} /> : t.key === "triangle" ? <Triangle size={15} /> : t.key === "diamond" ? <Diamond size={15} /> : t.key === "arrow" ? <MoveUpRight size={15} /> : t.key === "line" ? <Minus size={15} /> : <Square size={15} />}
                      {t.label}
                    </MenuItem>
                  ))}
                {shapeMenu !== "type" && (
                  <div className="p-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={shapeMenu === "fill" ? "无填充" : "无描边"}
                        aria-pressed={(shapeMenu === "fill" ? shapeStyle.fill : shapeStyle.stroke) === ""}
                        title={shapeMenu === "fill" ? "无填充" : "无描边"}
                        onClick={() => { setShapeMenu(null); props.onShapeStyle(shapeMenu === "fill" ? { fill: "" } : { stroke: "" }); }}
                        className="h-8 w-8 min-h-0 rounded-full border border-white/30"
                        style={{ background: "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)" }}
                      />
                      {TEXT_COLORS.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`${shapeMenu === "fill" ? "填充色" : "描边色"} ${hex}`}
                          aria-pressed={(shapeMenu === "fill" ? shapeStyle.fill : shapeStyle.stroke) === hex}
                          onClick={() => { setShapeMenu(null); props.onShapeStyle(shapeMenu === "fill" ? { fill: hex } : { stroke: hex }); }}
                          className="color-swatch box-border h-8 w-8 min-h-0 shrink-0 rounded-full border-2 p-0"
                          style={{ background: hex, borderColor: (shapeMenu === "fill" ? shapeStyle.fill : shapeStyle.stroke) === hex ? "#fff" : "rgba(255,255,255,0.25)" }}
                        />
                      ))}
                      <label className="relative flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-white/30 text-[11px] text-white/85" title="自定义颜色" style={{ background: "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)" }}>
                        <span aria-hidden="true" className="drop-shadow">+</span>
                        <input
                          type="color"
                          aria-label={shapeMenu === "fill" ? "自定义填充色" : "自定义描边色"}
                          className="absolute inset-0 cursor-pointer opacity-0"
                          value={(shapeMenu === "fill" ? shapeStyle.fill : shapeStyle.stroke) || "#2f8fc4"}
                          onChange={(e) => props.onShapeStyle(shapeMenu === "fill" ? { fill: e.target.value } : { stroke: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2 px-1">
                      <span className="w-12 shrink-0 text-xs text-white/60">{shapeMenu === "fill" ? "透明度" : "描边宽"}</span>
                      {shapeMenu === "fill" ? (
                        <input type="range" aria-label="图形透明度" min={5} max={100} step={1} value={Math.round(shapeStyle.opacity * 100)} onChange={(e) => props.onShapeStyle({ opacity: Number(e.target.value) / 100 })} className="min-w-0 flex-1" />
                      ) : (
                        <input type="range" aria-label="描边宽度" min={0} max={16} step={1} value={shapeStyle.strokeWidth} onChange={(e) => props.onShapeStyle({ strokeWidth: Number(e.target.value) })} className="min-w-0 flex-1" />
                      )}
                      <span className="w-10 shrink-0 text-right text-xs tabular-nums text-white/70">
                        {shapeMenu === "fill" ? `${Math.round(shapeStyle.opacity * 100)}%` : `${shapeStyle.strokeWidth}px`}
                      </span>
                    </div>
                    {shapeStyle.shapeType === "rect" && (
                      <div className="mt-2 flex items-center gap-2 px-1">
                        <span className="w-12 shrink-0 text-xs text-white/60">圆角</span>
                        <input type="range" aria-label="矩形圆角" min={0} max={80} step={1} value={shapeStyle.radius} onChange={(e) => props.onShapeStyle({ radius: Number(e.target.value) })} className="min-w-0 flex-1" />
                        <span className="w-10 shrink-0 text-right text-xs tabular-nums text-white/70">{shapeStyle.radius}px</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            <DarkBarDivider />
            <DarkBarButton
              type="button"
              aria-label={layerLocked ? "解锁卡片" : "锁定卡片，防误拖"}
              aria-pressed={layerLocked}
              title={layerLocked ? "卡片已锁定，点解锁" : "锁定卡片（防误拖/缩放）"}
              iconOnly className="shrink-0"
              onClick={props.onToggleLayerLock}
            >
              {layerLocked ? <Lock size={16} /> : <LockOpen size={16} />}
            </DarkBarButton>
            <DarkBarButton
              type="button"
              aria-label={props.inspectorOpen ? "收起属性面板" : "编辑属性"}
              aria-pressed={props.inspectorOpen}
              title="属性（名称、字段、分类、标签）"
              iconOnly className="shrink-0"
              onClick={props.onToggleInspector}
            >
              <SlidersHorizontal size={16} />
            </DarkBarButton>
            <div ref={moreRef} className="relative shrink-0">
              <DarkBarButton
                type="button"
                aria-label="更多操作"
                aria-expanded={moreOpen}
                title="更多：复制、连线、收藏、存模板、置顶、删除"
                iconOnly
                onClick={() => {
                  setMoreOpen((o) => !o);
                  setConfirmDelete(false);
                  setConfirmDeleteGroup(false);
                }}
              >
                <MoreHorizontal size={16} />
              </DarkBarButton>
              {moreOpen && (
                <div
                  role="menu"
                  aria-label="卡片更多操作"
                  className={`dark-menu menu-panel absolute right-0 z-30 whitespace-normal ${
                    barFlipped
                      ? "menu-up-in bottom-full mb-1.5"
                      : "menu-in top-full mt-1.5"
                  }`}
                  style={{
                    width: 224,
                    transformOrigin: barFlipped ? "100% 100%" : "100% 0",
                  }}
                >
                  {hasCardImage(node) && (
                    <MenuItem type="button" role="menuitem" aria-label="放大预览图片"  onClick={() => { setMoreOpen(false); props.onPreview(); }}>
                      <Expand size={15} className="shrink-0" /> 放大预览
                      
                    </MenuItem>
                  )}
                  {ANIMATABLE_KINDS.includes(node.kind) && hasCardImage(node) && (
                    <MenuItem type="button" role="menuitem" aria-label="图片动画：预设、预览、导出 GIF 动图"  onClick={() => { setMoreOpen(false); props.onOpenAnim(); }}>
                      <Play size={15} className="shrink-0" /> 图片动画
                      <span className="menu-hint">{animLabel(animSettingsOf(node.data)) ?? "GIF / MP4"}</span>
                    </MenuItem>
                  )}
                  <MenuItem type="button" role="menuitem" aria-label="复制这张卡"  onClick={() => { setMoreOpen(false); props.onDuplicate(); }}>
                    <Copy size={15} className="shrink-0" /> 复制这张卡
                    <span className="menu-hint">Ctrl+D</span>
                  </MenuItem>
                  {!isFrame && (
                    <MenuItem type="button" role="menuitem" aria-label="连线到另一张卡"  onClick={() => { setMoreOpen(false); props.onConnect(); }}>
                      <Link2 size={15} className="shrink-0" /> 连线
                    </MenuItem>
                  )}
                  <MenuItem
                    type="button"
                    role="menuitem"
                    aria-label={favorite ? "取消收藏" : "收藏这张卡"}
                    aria-pressed={favorite}
                    
                    onClick={() => { setMoreOpen(false); props.onToggleFavorite(); }}
                  >
                    <Star
                      size={15}
                      className="shrink-0"
                      fill={favorite ? "#f59e0b" : "none"}
                      color={favorite ? "#f59e0b" : undefined}
                    />{" "}
                    {favorite ? "取消收藏" : "收藏"}
                  </MenuItem>
                  {!isFrame && !copyInBar && (
                    <MenuItem type="button" role="menuitem" aria-label="复制提示词"  onClick={() => { setMoreOpen(false); props.onCopy(); }}>
                      <CopyCheck size={15} className="shrink-0" /> 复制提示词
                    </MenuItem>
                  )}
                  {isFrame && (
                    <>
                      <MenuItem type="button" role="menuitem" aria-label="导出这一组为 PNG"  onClick={() => { setMoreOpen(false); props.onExportGroupPng(); }}>
                        <ImageIcon size={15} className="shrink-0" /> 导出这一组
                        <span className="menu-hint">PNG</span>
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="导出这一组为 Markdown"  onClick={() => { setMoreOpen(false); props.onExportGroupMarkdown(); }}>
                        <FileText size={15} className="shrink-0" /> 导出这一组
                        <span className="menu-hint">Markdown</span>
                      </MenuItem>
                    </>
                  )}
                  {isAdapterKind && node.imageUrl && (
                    <MenuItem type="button" role="menuitem" aria-label="导出这张卡的图片为 PNG，原图或透明抠图"  onClick={() => { setMoreOpen(false); props.onExportPng("transparent"); }}>
                      <ScissorsLineDashed size={15} className="shrink-0" /> 导出 PNG
                    </MenuItem>
                  )}
                  {hasImage && node.imageUrl && (
                    <>
                      <MenuItem type="button" role="menuitem" aria-label="上传图片替换这张图" disabled={lockedCard}  onClick={() => { setMoreOpen(false); props.onPickImage(); }}>
                        <Upload size={15} className="shrink-0" /> 替换图片
                        {lockedCard && <span className="menu-hint">已锁定</span>}
                      </MenuItem>
                      <MenuItem type="button" role="menuitem" aria-label="移除这张卡的图片" disabled={lockedCard}  onClick={() => { setMoreOpen(false); props.onRemoveImage(); }}>
                        <Trash2 size={15} className="shrink-0" /> 移除图片
                        {lockedCard && <span className="menu-hint">已锁定</span>}
                      </MenuItem>
                    </>
                  )}
                  <MenuItem type="button" role="menuitem" aria-label="把这张卡存为模板"  onClick={() => { setMoreOpen(false); props.onSaveTemplate(); }}>
                    <BookmarkPlus size={15} className="shrink-0" /> 存为模板
                    
                  </MenuItem>
                  <MenuDivider />
                  <MenuGroup>卡片层级</MenuGroup>
                  <MenuItem type="button" role="menuitem" aria-label="卡片移到最上层"  onClick={() => { setMoreOpen(false); props.onLayerAction("top"); }}>
                    <ChevronsUp size={15} className="shrink-0" /> 移到最上层
                  </MenuItem>
                  <MenuItem type="button" role="menuitem" aria-label="卡片上移一层"  onClick={() => { setMoreOpen(false); props.onLayerAction("up"); }}>
                    <ArrowUp size={15} className="shrink-0" /> 上移一层
                  </MenuItem>
                  <MenuItem type="button" role="menuitem" aria-label="卡片下移一层"  onClick={() => { setMoreOpen(false); props.onLayerAction("down"); }}>
                    <ArrowDown size={15} className="shrink-0" /> 下移一层
                  </MenuItem>
                  <MenuItem type="button" role="menuitem" aria-label="卡片移到最下层"  onClick={() => { setMoreOpen(false); props.onLayerAction("bottom"); }}>
                    <ChevronsDown size={15} className="shrink-0" /> 移到最下层
                  </MenuItem>
                  {isAudio && node.imageUrl && (
                    <MenuItem type="button" role="menuitem" aria-label="移除这张卡的音频"  onClick={() => { setMoreOpen(false); props.onRemoveImage(); }}>
                      <Trash2 size={15} className="shrink-0" /> 移除音频
                    </MenuItem>
                  )}
                  {isLottie && node.imageUrl && (
                    <MenuItem type="button" role="menuitem" aria-label="移除这张卡的 Lottie 动画"  onClick={() => { setMoreOpen(false); props.onRemoveImage(); }}>
                      <Trash2 size={15} className="shrink-0" /> 移除动画
                    </MenuItem>
                  )}
                  {!isFrame && (
                    <MenuItem
                      type="button"
                      role="menuitem"
                      aria-label={isPinned(node) ? "取消置顶" : "置顶这张卡"}
                      aria-pressed={isPinned(node)}
                      
                      onClick={() => { setMoreOpen(false); props.onTogglePin(); }}
                    >
                      <Pin size={15} className="shrink-0" /> {isPinned(node) ? "取消置顶" : "置顶"}
                    </MenuItem>
                  )}
                  <MenuDivider />
                  {confirmDelete ? (
                    <MenuItem
                      type="button"
                      role="menuitem"
                      aria-label={isFrame ? "确认删除分组框，保留组内卡片" : "确认删除这张卡"}
                      tone="confirm" className="bg-[var(--danger)] font-medium"
                      onClick={() => {
                        setMoreOpen(false);
                        props.onDelete();
                      }}
                    >
                      <Trash2 size={15} className="shrink-0" /> {isFrame ? "确认删框（留卡）？" : "确认删除？"}
                      
                    </MenuItem>
                  ) : (
                    <MenuItem
                      type="button"
                      role="menuitem"
                      aria-label={isFrame ? "删除分组框，保留组内卡片" : "删除这张卡"}
                      tone="danger"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Trash2 size={15} className="shrink-0" /> {isFrame ? "删除分组框（留卡）" : "删除这张卡"}
                    </MenuItem>
                  )}
                  {isFrame &&
                    (confirmDeleteGroup ? (
                      <MenuItem
                        type="button"
                        role="menuitem"
                        aria-label="确认删除分组和组内全部卡片"
                        tone="confirm" className="bg-[var(--danger)] font-medium"
                        onClick={() => {
                          setMoreOpen(false);
                          props.onDeleteGroupContents();
                        }}
                      >
                        <Trash2 size={15} className="shrink-0" /> 确认删组 + {props.memberCount} 张卡？
                        
                      </MenuItem>
                    ) : (
                      <MenuItem
                        type="button"
                        role="menuitem"
                        aria-label="删除分组和组内全部卡片"
                        tone="danger"
                        onClick={() => setConfirmDeleteGroup(true)}
                      >
                        <Trash2 size={15} className="shrink-0" /> 删除分组和组内卡片
                      </MenuItem>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div
        role="button"
        aria-label={`${meta.label}卡片：${node.title || "未命名"}`}
        tabIndex={0}
        onPointerDown={props.onPointerDown}
        onDoubleClick={props.onDoubleClick}
        onContextMenu={props.onContextMenu}
        className={`node-card ${props.dragging ? "node-card--dragging" : ""} ${props.highlighted ? "node-highlight" : ""} absolute inset-0 flex cursor-grab flex-col text-left active:cursor-grabbing ${isShape ? "overflow-visible" : "overflow-hidden"} ${isFrame ? "rounded-[20px]" : isText || isShape ? "rounded-xl" : "rounded-2xl border"}`}
        style={{
          transform: rotationOf(node) ? `rotate(${rotationOf(node)}deg)` : undefined,
          // Background colour and border are their own layers
          // (rendered as absolute divs below), not container paint.
          background: "transparent",
          borderColor: "transparent",
          boxShadow: isShape
            ? props.selected
              ? "0 0 0 1.5px var(--selection)"
              : props.connectTarget
                ? "0 0 0 1.5px var(--edge)"
                : "none"
            : isText
            ? props.selected || props.editingText
              ? "0 0 0 1.5px var(--selection)"
              : props.connectTarget
                ? "0 0 0 1.5px var(--edge)"
                : "none"
            : isFrame
              ? props.selected
                ? "0 0 0 1.5px var(--selection)"
                : "none"
              : props.dragging
                ? "0 0 0 1.5px var(--selection), 0 24px 48px rgba(15,15,25,0.24), 0 4px 12px rgba(15,15,25,0.14)"
                : props.selected
                  ? "0 0 0 1.5px var(--selection), var(--shadow-node)"
                  : props.connectTarget
                    ? "0 0 0 1.5px var(--edge), var(--shadow-node)"
                    : "var(--shadow-node)",
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            borderRadius: "inherit",
            zIndex: zOf("background"),
            opacity: bgLayer?.opacity ?? 1,
            visibility: bgLayer?.hidden ? "hidden" : "visible",
            background: node.data.cardBg
              ? node.data.cardBg
              : isShape
                ? "transparent"
                : isText
                  ? textStyle.bg
                    ? hexToRgba(textStyle.bg, textBgAlpha(textStyle))
                    : "transparent"
                  : isFrame
                    ? tintOf(node.color, 0.06)
                    : tint,
          }}
        />
        {isShape ? (
          <div className="relative h-full w-full">
            {!layerMap.get("shape")?.hidden && (
              <div aria-hidden="true" className="absolute inset-0" style={{ zIndex: zOf("shape") }}>
                <ShapeSvg node={node} mode="fill" opacity={(layerMap.get("shape")?.opacity ?? 1) * shapeStyle.opacity} />
              </div>
            )}
            {(node.data.label ?? "").trim() && shapeStyle.shapeType !== "line" && shapeStyle.shapeType !== "arrow" && (
              <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center px-4 text-center text-[15px] font-semibold" style={{ color: "var(--text)", zIndex: zOf("text"), opacity: layerMap.get("text")?.opacity ?? 1, visibility: layerMap.get("text")?.hidden ? "hidden" : "visible" }}>
                {node.data.label}
              </div>
            )}
            {!strokeLayer?.hidden && (
              <div aria-hidden="true" className="absolute inset-0" style={{ zIndex: zOf("stroke") }}>
                <ShapeSvg node={node} mode="stroke" opacity={(strokeLayer?.opacity ?? 1) * shapeStyle.opacity} />
              </div>
            )}
          </div>
        ) : isAudio ? (
          <div className="flex h-full flex-col px-3.5 pb-3 pt-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--dim)]" style={layerVis("text")}>
              <AudioLines size={13} className="shrink-0 text-[var(--accent)]" />
              <span>{node.data.category || "音频"}</span>
              {layerLocked && <span className="ml-auto flex items-center gap-0.5 font-semibold text-[var(--accent)]"><Lock size={11} /> 卡片锁定</span>}
              {favorite && <Star size={13} fill="#f59e0b" color="#f59e0b" aria-label="已收藏" className="ml-auto shrink-0" />}
            </div>
            <div aria-hidden="true" className="mt-2.5 flex min-h-12 flex-1 items-center gap-[2px] overflow-hidden rounded-xl bg-[var(--surface-2)] px-2.5" style={layerVis("waveform")}>
              {waveformPeaks(node).map((peak, i, arr) => {
                const progress = (audioDur || audioDurationOf(node)) > 0 ? audioTime / (audioDur || audioDurationOf(node)) : 0;
                const played = i / arr.length <= progress;
                return (
                  <span
                    key={i}
                    className="min-w-0 max-w-[4px] flex-1 rounded-full"
                    style={{
                      height: `${Math.max(12, peak)}%`,
                      background: played && node.imageUrl ? "var(--accent)" : node.imageUrl ? "var(--edge)" : "var(--border)",
                    }}
                  />
                );
              })}
            </div>
            <div className="mt-2.5 flex items-center gap-2" style={layerVis("text")}>
              <button
                type="button"
                aria-label={audioPlaying ? `暂停「${node.title || "音频"}」` : `播放「${node.title || "音频"}」`}
                disabled={!node.imageUrl}
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  const el = audioRef.current;
                  if (!el) return;
                  if (audioPlaying) el.pause();
                  else void el.play().catch(() => undefined);
                }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-40"
              >
                {audioPlaying ? <Pause size={16} /> : <Play size={16} />}
              </button>
              <span className="shrink-0 text-xs tabular-nums text-[var(--dim)]">
                {formatDuration(audioTime)} / {formatDuration(audioDur || audioDurationOf(node))}
              </span>
              <span className="min-w-0 flex-1 truncate text-xs text-[var(--dim)]">
                {node.imageUrl ? (node.data.note || node.data.fileName || "") : "点顶栏上传图标放音频"}
              </span>
            </div>
            {(node.data.transcript ?? "").trim() && (
              <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-[var(--dim)]" style={layerVis("text")}>「{node.data.transcript}」</p>
            )}
            {node.imageUrl && (
              <audio
                ref={audioRef}
                src={node.imageUrl}
                preload="metadata"
                onLoadedMetadata={(e) => setAudioDur(e.currentTarget.duration || 0)}
                onTimeUpdate={(e) => setAudioTime(e.currentTarget.currentTime)}
                onPlay={() => setAudioPlaying(true)}
                onPause={() => setAudioPlaying(false)}
                onEnded={() => { setAudioPlaying(false); setAudioTime(0); }}
              />
            )}
          </div>
        ) : isLottie ? (
          <div className="flex h-full flex-col px-3.5 pb-3 pt-3">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--dim)]" style={layerVis("text")}>
              <CirclePlay size={13} className="shrink-0 text-[var(--accent)]" />
              <span className="truncate">{node.data.category || "Lottie 动画"}</span>
              {layerLocked && <span className="ml-auto flex items-center gap-0.5 font-semibold text-[var(--accent)]"><Lock size={11} /> 卡片锁定</span>}
              {favorite && <Star size={13} fill="#f59e0b" color="#f59e0b" aria-label="已收藏" className="ml-auto shrink-0" />}
            </div>
            <div className="relative mt-2.5 min-h-12 flex-1 overflow-hidden rounded-xl bg-[var(--surface-2)]" style={layerVis("lottie")}>
              {node.imageUrl ? (
                <LottiePlayer
                  url={node.imageUrl}
                  settings={lottieSettingsOf(node.data)}
                  playing={lottiePlaying}
                  className="absolute inset-0 [&>svg]:h-full [&>svg]:w-full"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-1.5 px-3 text-center text-xs text-[var(--dim)]">
                  <CirclePlay size={20} strokeWidth={1.6} />
                  选中后点顶栏上传图标，放 Lottie JSON
                </div>
              )}
            </div>
            <div className="mt-2.5 flex items-center gap-2" style={layerVis("text")}>
              <button
                type="button"
                aria-label={lottiePlaying ? `暂停「${node.title || "Lottie 动画"}」` : `播放「${node.title || "Lottie 动画"}」`}
                disabled={!node.imageUrl}
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setLottiePlaying((v) => !v);
                }}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-40"
              >
                {lottiePlaying ? <Pause size={16} /> : <Play size={16} />}
              </button>
              <span className="min-w-0 flex-1 truncate text-xs text-[var(--dim)]">
                {node.imageUrl ? lottieSummaryOf(node.data) : "AE / LottieFiles 导出的 .json"}
              </span>
            </div>
            {(node.data.note ?? "").trim() && (
              <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-[var(--dim)]" style={layerVis("text")}>{node.data.note}</p>
            )}
          </div>
        ) : isText ? (
          props.editingText ? (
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
              aria-hidden="true"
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
              {(node.data.text ?? "").trim()
                ? node.data.text
                : "双击输入文字"}
            </div>
          )
        ) : isUi ? (
          <div className="relative min-h-0 flex-1" style={layerVis("image")}>
            <UiDesignPreview design={parseDesign(node.data.uiDesign)} width={node.w} height={node.h} />
          </div>
        ) : (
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
                {line}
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
                    ? "点顶栏属性图标调整权重与参考图…"
                    : node.kind === "instantid"
                      ? "点顶栏属性图标调整身份强度与人脸图…"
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
        )}

        {/* Added text/shape layers: independent overlays, drag to
            move on the card, double-click opens the layer panel. */}
        {cardLayers
          .filter((l) => l.overlay && !l.hidden)
          .map((layer) => {
            const ov = layer.overlay as OverlayLayer;
            const drag = overlayDrag?.id === ov.id ? overlayDrag : null;
            const x = drag ? drag.x : ov.x;
            const y = drag ? drag.y : ov.y;
            const w = drag ? drag.w : ov.w;
            const h = drag ? drag.h : ov.h;
            const active = props.primary && props.activeLayerId === ov.id;
            const fontPx = Math.max(10, ov.size * node.w);
            const startDrag = (
              e: ReactPointerEvent<HTMLDivElement | HTMLSpanElement>,
              mode: "move" | "resize",
            ) => {
              if (props.readOnly || ov.locked || !props.primary) return;
              e.stopPropagation();
              props.onSelectLayer(ov.id, false);
              overlayDragRef.current = {
                id: ov.id, mode, startX: e.clientX, startY: e.clientY, orig: ov,
              };
              setOverlayDrag({ id: ov.id, x: ov.x, y: ov.y, w: ov.w, h: ov.h });
              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            };
            return (
              <div
                key={ov.id}
                role="button"
                aria-label={`图层「${ov.name}」${ov.locked ? "，已锁定" : "，拖动移动，双击打开图层面板"}`}
                tabIndex={props.primary && !ov.locked ? 0 : -1}
                className="absolute select-none"
                style={{
                  left: `${x * 100}%`,
                  top: `${y * 100}%`,
                  transform: "translate(-50%, -50%)",
                  zIndex: zOf(ov.id),
                  opacity: ov.opacity,
                  pointerEvents:
                    props.primary && !props.readOnly && !ov.locked ? "auto" : "none",
                  cursor: "move",
                  touchAction: "none",
                  mixBlendMode: blendCss(ov.blend) as CSSProperties["mixBlendMode"],
                  filter: ov.shadow > 0 ? `drop-shadow(0 ${Math.round(ov.shadow / 3)}px ${ov.shadow}px ${hexToRgba(ov.shadowColor || "#000000", 0.45)})` : undefined,
                  boxShadow: active ? "0 0 0 1.5px var(--selection)" : undefined,
                  borderRadius: ov.type === "text" ? fontPx * 0.32 : 4,
                  ...(ov.type === "text"
                    ? {
                        maxWidth: `${ov.w * 100}%`,
                        padding: ov.bg
                          ? `${fontPx * 0.28}px ${fontPx * 0.45}px`
                          : "2px 4px",
                        background: ov.bg
                          ? hexToRgba(ov.bg, ov.bg === "#f96302" ? 0.92 : 0.55)
                          : "transparent",
                        color: ov.color,
                        fontSize: fontPx,
                        fontFamily: fontPresetOf(ov.font).family,
                        WebkitTextStroke: ov.strokeTextWidth > 0 ? `${ov.strokeTextWidth}px ${ov.strokeTextColor || strokeColorFor(ov.color)}` : undefined,
                        fontWeight: ov.bold ? 700 : 400,
                        lineHeight: TEXT_LINE_HEIGHT,
                        textAlign: ov.align,
                        whiteSpace: "pre-wrap" as const,
                        wordBreak: "break-word" as const,
                        textShadow: ov.textStroke
                          ? textStrokeShadow(ov.color, fontPx)
                          : undefined,
                      }
                    : { width: `${w * 100}%`, height: `${h * 100}%` }),
                }}
                onPointerDown={(e) => startDrag(e, "move")}
                onPointerMove={(e) => {
                  const d = overlayDragRef.current;
                  if (!d || d.id !== ov.id) return;
                  const dx = (e.clientX - d.startX) / props.viewportK / node.w;
                  const dy = (e.clientY - d.startY) / props.viewportK / node.h;
                  setOverlayDrag(
                    d.mode === "move"
                      ? {
                          id: ov.id,
                          x: clamp(d.orig.x + dx, -0.1, 1.1),
                          y: clamp(d.orig.y + dy, -0.1, 1.1),
                          w: d.orig.w, h: d.orig.h,
                        }
                      : {
                          id: ov.id, x: d.orig.x, y: d.orig.y,
                          w: clamp(d.orig.w + dx * 2, 0.05, 1.2),
                          h: clamp(d.orig.h + dy * 2, 0.03, 1.2),
                        },
                  );
                }}
                onPointerUp={() => {
                  const d = overlayDragRef.current;
                  overlayDragRef.current = null;
                  if (d && d.id === ov.id && overlayDrag) {
                    props.onMoveOverlay(
                      ov.id, overlayDrag.x, overlayDrag.y,
                      overlayDrag.w, overlayDrag.h,
                    );
                  }
                  setOverlayDrag(null);
                }}
                onPointerCancel={() => {
                  overlayDragRef.current = null;
                  setOverlayDrag(null);
                }}
                onDoubleClick={(e) => {
                  if (!props.primary) return;
                  e.stopPropagation();
                  props.onSelectLayer(ov.id, true);
                }}
                onKeyDown={(e) => {
                  const step = e.shiftKey ? 0.05 : 0.01;
                  const moves: Record<string, [number, number]> = {
                    ArrowLeft: [-step, 0], ArrowRight: [step, 0],
                    ArrowUp: [0, -step], ArrowDown: [0, step],
                  };
                  const move = moves[e.key];
                  if (!move || ov.locked) return;
                  e.preventDefault();
                  e.stopPropagation();
                  props.onMoveOverlay(
                    ov.id,
                    clamp(ov.x + move[0], -0.1, 1.1),
                    clamp(ov.y + move[1], -0.1, 1.1),
                    ov.w, ov.h,
                  );
                }}
              >
                {ov.type === "shape" ? (
                  <OverlayShapeSvg layer={ov} wPx={w * node.w} hPx={h * node.h} />
                ) : ov.curve ? (
                  <CurvedTextSvg layer={ov} fontPx={fontPx} widthPx={Math.max(90, ov.w * node.w)} />
                ) : (
                  ov.text || "输入文字"
                )}
                {active && ov.type === "shape" && !ov.locked && (
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-1.5 -right-1.5 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-white bg-[var(--selection)]"
                    style={{ touchAction: "none" }}
                    onPointerDown={(e) => startDrag(e, "resize")}
                  />
                )}
              </div>
            );
          })}
        {/* Stroke layer: card border as its own layer (shape cards
            draw theirs in the SVG above, text cards have none). */}
        {!isShape && strokeLayer && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              borderRadius: "inherit",
              zIndex: zOf("stroke"),
              opacity: strokeLayer.opacity,
              visibility: strokeLayer.hidden ? "hidden" : "visible",
              border: `${strokeState.width ?? (isFrame ? 1.6 : 1)}px ${isFrame ? "dashed" : "solid"} ${
                strokeState.color || (isFrame ? colorOf(node) : "var(--border)")
              }`,
            }}
          />
        )}

        {!props.readOnly && props.primary && props.selectionCount <= 1 && !layerLocked && (
          <div
            role="button"
            aria-label="拖动调整卡片大小"
            onPointerDown={props.onResizePointerDown}
            className="absolute bottom-0 right-0 z-10 flex h-7 w-7 cursor-nwse-resize items-end justify-end p-1.5 text-[var(--dim)]"
          >
            <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M11 1 L1 11 M11 6 L6 11" stroke="currentColor" strokeWidth="1.6" fill="none" />
            </svg>
          </div>
        )}
      </div>

      {/* Connection ports: hidden until hover / selection / connecting */}
      {!props.readOnly && !isFrame && !isText && !isShape && (
      <>
      <span
        aria-hidden="true"
        className={`port ${props.connectTarget ? "port-target port-visible" : ""} ${props.selected ? "port-visible" : ""} absolute top-1/2 z-10 h-3 w-3 rounded-full border-2 bg-[var(--surface)]`}
        style={{
          left: 0,
          borderColor: props.connectTarget ? "var(--accent)" : colorOf(node),
          transform: `translate(-50%, -50%) scale(${props.connectTarget ? 1.5 : 1})`,
        }}
      />
      {hovered || props.selected || props.connectSource ? (
        <button
          type="button"
          aria-label={`从「${node.title || meta.label}」拉出连线`}
          title="拉出连线"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={props.onConnect}
          className={`port no-press port-visible ${props.connectSource ? "port-source" : ""} absolute top-1/2 z-10 h-3.5 w-3.5 rounded-full border-2 bg-[var(--surface)]`}
          style={{
            right: 0,
            borderColor: props.connectSource ? "var(--accent)" : colorOf(node),
            transform: `translate(50%, -50%) scale(${props.connectSource ? 1.4 : 1})`,
            minHeight: 0,
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          className="port absolute top-1/2 z-10 h-3.5 w-3.5 rounded-full border-2 bg-[var(--surface)]"
          style={{
            right: 0,
            borderColor: colorOf(node),
            transform: "translate(50%, -50%)",
          }}
        />
      )}
      </>
      )}
    </div>
  );
}
