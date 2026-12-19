// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.

import { animCssTransform, animLabel, animProgressAt, animSettingsOf, animTransform } from "../../lib/animation";
import { type OverlayLayer, type ShapeStyle, blendCss, builtinStateOf, cardLayersOf, clamp, shapeStyleOf } from "../../lib/core";

import { KIND_META } from "../../lib/kind-meta";

import { colorOf, isFavorite, isLayerLocked, isLocked, isPinned, rotationOf, summaryLines, tagsOf } from "../../lib/node-utils";

import { type TextStyle, hexToRgba, measureTextHeight, textBgAlpha, textStyleOf } from "../../lib/text-style";
import { tintOf } from "../../lib/tokens";
import { type CanvasNode } from "../../lib/types";

import { type CSSProperties, type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import { CardTopBar } from "./cards/CardTopBar";
import { CardBody } from "./cards/CardBody";
import { CardOverlays } from "./cards/CardOverlays";

export interface NodeCardProps {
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
}

export function NodeCard(props: NodeCardProps) {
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
      <CardTopBar barCounter={barCounter} barFlipped={barFlipped} barRef={barRef} barShift={barShift} canGenerate={canGenerate} confirmDelete={confirmDelete} confirmDeleteGroup={confirmDeleteGroup} copyInBar={copyInBar} favorite={favorite} hasImage={hasImage} isAdapterKind={isAdapterKind} isAudio={isAudio} isFrame={isFrame} isLottie={isLottie} isShape={isShape} isText={isText} isUi={isUi} layerLocked={layerLocked} lockedCard={lockedCard} moreOpen={moreOpen} moreRef={moreRef} node={node} props={props} setConfirmDelete={setConfirmDelete} setConfirmDeleteGroup={setConfirmDeleteGroup} setMoreOpen={setMoreOpen} setShapeMenu={setShapeMenu} setTextMenu={setTextMenu} shapeMenu={shapeMenu} shapeStyle={shapeStyle} showBar={showBar} textMenu={textMenu} textStyle={textStyle} />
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
        <CardBody animWrapRef={animWrapRef} audioDur={audioDur} audioPlaying={audioPlaying} audioRef={audioRef} audioTime={audioTime} cardAnimLabel={cardAnimLabel} favorite={favorite} hasImage={hasImage} hasMeta={hasMeta} isAudio={isAudio} isFrame={isFrame} isLottie={isLottie} isShape={isShape} isText={isText} isUi={isUi} layerLocked={layerLocked} layerMap={layerMap} layerVis={layerVis} lines={lines} lottiePlaying={lottiePlaying} meta={meta} node={node} props={props} setAudioDur={setAudioDur} setAudioPlaying={setAudioPlaying} setAudioTime={setAudioTime} setLottiePlaying={setLottiePlaying} setTextDraft={setTextDraft} shapeStyle={shapeStyle} strokeLayer={strokeLayer} tags={tags} textDraft={textDraft} textStyle={textStyle} zOf={zOf} />
        <CardOverlays cardLayers={cardLayers} isFrame={isFrame} isShape={isShape} layerLocked={layerLocked} node={node} overlayDrag={overlayDrag} overlayDragRef={overlayDragRef} props={props} setOverlayDrag={setOverlayDrag} strokeLayer={strokeLayer} strokeState={strokeState} zOf={zOf} />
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
