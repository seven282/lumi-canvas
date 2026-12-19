import {
useCallback,
useEffect,
useMemo,
useRef,
useState,
type CSSProperties,
type Dispatch,
type PointerEvent as ReactPointerEvent,
type ReactNode,
type SetStateAction,
} from "react";
import {
useIsMutating,
useMutation,
useQuery,
useQueryClient,
} from "@tanstack/react-query";
import { fileToBase64, setFailureNoticeText } from "@hatch/space-sdk/client";
import {
Activity,
AlertTriangle,
AlignCenter,
AlignCenterHorizontal,
AlignCenterVertical,
AlignEndHorizontal,
AlignEndVertical,
AlignHorizontalDistributeCenter,
AlignVerticalDistributeCenter,
Columns3,
Gauge,
GitCompare,
Rows3,
AlignLeft,
AlignRight,
AlignStartHorizontal,
AlignStartVertical,
Bold,
Archive,
Clock,
Keyboard,
MousePointerClick,
Bot,
Crop,
Eraser,
Paintbrush,
ScissorsLineDashed,
PenLine,
Play,
RefreshCw,
RotateCcw,
ShieldCheck,
Square,
Blend,
Check,
ChevronDown,
ChevronLeft,
ChevronRight,
ChevronUp,
CirclePlay,
Clapperboard,
Copy,
Download,
FileJson,
Frame,
History,
FileText,
HelpCircle,
Image as ImageIcon,
ImagePlus,
Layers,
LayoutGrid,
LayoutTemplate,
Link2,
Eye,
EyeOff,
MousePointer2,
Moon,
Sun,
MessageSquarePlus,
BookmarkPlus,
Bookmark,
CopyCheck,
Expand,
Film,
Group,
Library,
Lock,
LockOpen,
Pin,
WifiOff,

Loader2,
Map as MapIcon,
Maximize,
Minus,
MoreHorizontal,
PersonStanding,
Redo2,
Plus,
Rotate3d,
Scaling,
ScanFace,
SlidersHorizontal,
SquarePen,
Search,
Sparkles,
Star,
StickyNote,
Table2,
Trash2,
Type,
Undo2,
Upload,
Wand2,
Workflow,
X,
Shapes,
Circle,
AudioLines,
Pause,
GripVertical,
Hand,
ChevronsUp,
ChevronsDown,
ArrowUp,
ArrowDown,
RotateCw,
Fingerprint,
Triangle,
Diamond,
MoveUpRight,
LayoutDashboard,
FolderUp,
Files,
Info,
FileCode2,
Braces,
Palette,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";
import {
blankUiDesign,
parseDesign,
serializeDesign,
PrototypePreview,
UiDesignEditor,
UiDesignPreview,
UiGenerateDialog,
} from "./components/panels/UiDesign";
import {
codeExportFiles,
designSummary,
exportHtml as exportUiHtml,
exportReact as exportUiReact,
exportTokens as exportUiTokens,
toSkillDesignJson,
} from "./lib/ui-design";
import {
alignCards,
ANGLE_DEFS,
batchRenameTitles,
batchTags,
blendCss,
BLEND_MODES,
builtinStateOf,
contrastRatio,
FONT_PRESETS,
fontPresetOf,
cardLayerOf,
cardLayersOf,
clamp,
buildImagePageHtml,
cutoutFromPixels,
resolveCodeExportTarget,
CUTOUT_DEFAULTS,
hasCardImage,
makeZipBlob,
MAX_OVERLAY_LAYERS,
newOverlayLayer,
overlayDefaults,
parseLayerState,
parseDurationSeconds,
parseOverlayLayers,
parseTags,
sanitizeFileBase,
serializeOverlayLayers,
SHAPE_TYPES,
shapeStyleData,
shapeStyleOf,
stripLeadingTitle,
type BuiltinLayerState,
type CardLayer,
type CardLayerType,
type CutoutOptions,
type CutoutResult,
type OverlayLayer,
type ShapeStyle,
type ZipEntry,
APP_VERSION,
APP_RELEASE_NOTE,
cardLockBatchTarget,
withoutCardLock,
classifyImportFile,
generationCostHint,
importGridSpot,
planImportBatch,
shouldAutoRetryGeneration,
appendOpsLog,
buildSearchIndex,
enqueueOffline,
isDraftFresh,
isRetryableFailure,
matchesAllTerms,
MAX_AUTO_RETRIES,
parseOfflineQueue,
parseOpsLog,
nextSearchHitId,
orderSearchHits,
retryDelayMs,
searchHitCountLabel,
searchIndexQuery,
SLOW_OP_MS,
summarizeOps,
diffBoardStates,
duplicateKeeperScore,
edgeScrollSpeed,
formatDurationMs,
mergeDuplicateData,
perfAssessment,
queueEtaMs,
SNAP_GAPS,
smoothVelocity,
stableDataHash,
type AlignMode,
type BoardDiffNode,
type OfflineAction,
type OfflineQueueEntry,
type OpsLogEntry,
} from "./lib/core";
import {
audioMixHint,
buildEditList,
buildQcReport,
buildSrt,
dialogueFit,
formatModelPrompt,
formatTimecode,
frameLinkHint,
imageConsistencyChecks,
parseVolumeDb,
qcSummary,
shotPartsOf,
shotQcChecks,
shotTimeRanges,
videoModelOf,
} from "./lib/video";
import {
ANIM_PRESETS,
ANIM_SIZES,
ANIM_SPEEDS,
STICKER_SETTINGS,
animCssTransform,
animFramePlan,
animLabel,
animPresetOf,
animProgressAt,
animSettingsOf,
animSettingsToData,
animTransform,
cycleSec,
encodeGif,
exportDurationSec,
extractWebpFramePayload,
muxAnimatedWebp,
type AnimBg,
type AnimEasing,
type AnimLoop,
type AnimSettings,
} from "./lib/animation";
import {
buildImageLottie,
buildLottieHtmlPage,
LOTTIE_SPEEDS,
lottieSettingsOf,
lottieSettingsToData,
lottieSummaryOf,
parseLottieJson,
type LottieLoop,
type LottieSettings,
} from "./lib/lottie";
// Component engineering (v0.8.0): UI primitives, canvas/panel
// components, hooks and tokens live in their own modules — see
// docs/COMPONENTS.md. App.tsx is composition + canvas logic only.
import {
  AdvancedFold,
  Button,
  ContextMenuItem,
  DarkBarButton,
  DarkBarDivider,
  DialogShell,
  EmptyState,
  HelpSection,
  IconButton,
  Input,
  MenuDivider,
  MenuGroup,
  MenuItem,
  Segmented,
  Spinner,
  Toast,
  type ToastNotice,
} from "./components/ui";
import { SafeImage } from "./components/canvas/SafeImage";
import { ExportMenuItem } from "./components/panels/ExportMenuItem";
import { OnboardingGuide } from "./components/panels/OnboardingGuide";
import {
  SIDE_PANEL_CLS,
  SidePanelHeader,
} from "./components/panels/SidePanelHeader";
import { usePresence } from "./hooks/usePresence";
import { easeStandard, prefersReducedMotion } from "./lib/motion";
import {
  INSPECTOR_DEFAULT_W,
  INSPECTOR_MAX_W,
  INSPECTOR_MIN_W,
  readSavedBoardId,
  readSavedInspectorWidth,
  writeSavedBoardId,
  writeSavedInspectorWidth,
} from "./lib/prefs";
import { CARD_COLORS, tintOf } from "./lib/tokens";
import type {
  Board,
  BoardData,
  CanvasEdge,
  CanvasNode,
  FieldDef,
  Kind,
  Viewport,
} from "./lib/types";
// Component engineering round 2 (v0.9.0): card registry, node/text/
// prompt/export/save logic, canvas SVG, minimap and global search live
// in their own modules — see docs/COMPONENTS.md.
import { KIND_META } from "./lib/kind-meta";
import { collectDroppedFiles } from "./lib/drop-files";
import { colorOf, tagsOf, isFavorite, isPinned, isHidden, isLocked, isLayerLocked, primaryTextFieldOf, rotationOf, formatDuration, audioDurationOf, waveformPeaks, SLOT_DEFS, slotFilledCount, sortedShots, shotSeqLabel, frameMembers, nodeW, edgeDisplayLabel, summaryLines, linkedOfKind, audioLabel, shotImageNode, shotThumbUrl } from "./lib/node-utils";
import { CurvedTextSvg, OverlayShapeSvg, ShapeSvg } from "./components/canvas/OverlaySvg";
import { fontFamily, drawOverlaysOnCanvas } from "./lib/overlay-canvas";
import { type TextStyle, TEXT_PRESETS, TEXT_COLORS, TEXT_PAD_X, TEXT_PAD_Y, TEXT_LINE_HEIGHT, textStyleOf, textStyleData, textBgAlpha, hexToRgba, strokeColorFor, textStrokeShadow, measureTextHeight } from "./lib/text-style";
import { adapterPack, characterPack, shotVideoPrompt, editShotsOf, frameTitlesOf } from "./lib/prompt-pack";
import { buildComfyWorkflow } from "./lib/comfy-workflow";
import { type SaveTarget, requestSaveTarget, saveBlob, saveTextFile, saveNoticeText, exportStamp, exportFileName } from "./lib/save-file";
import { buildMarkdownPack, buildPromptsText, buildProjectData, buildCsv, buildStoryboardCsv, buildShotPromptPack } from "./lib/export-pack";
import { imageExt, roundRectPath, truncateToWidth, wrapToLines } from "./lib/image-canvas";
import { Minimap } from "./components/panels/Minimap";
import { GlobalSearch } from "./components/panels/GlobalSearch";

const FIELDS = actionFields<typeof Actions>();

setFailureNoticeText(
() => "刚才的操作没成功，内容还在，请再试一次。",
);





async function renderCanvasPng(
  boardName: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): Promise<Blob> {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string, fallback: string) =>
    css.getPropertyValue(name).trim() || fallback;
  const bg = token("--canvas", "#ececee");
  const dot = token("--dot", "#c6c6cd");
  const surface = token("--surface", "#ffffff");
  const surface2 = token("--surface-2", "#f4f4f6");
  const text = token("--text", "#17171a");
  const dim = token("--dim", "#6f6f78");
  const border = token("--border", "rgba(20,20,25,0.09)");
  const edgeColor = token("--edge", "#a8a8b3");

  const pad = 56;
  const titleH = 52;
  const minX = Math.min(...nodes.map((n) => n.x));
  const minY = Math.min(...nodes.map((n) => n.y));
  const maxX = Math.max(...nodes.map((n) => n.x + n.w));
  const maxY = Math.max(...nodes.map((n) => n.y + n.h));
  const worldW = maxX - minX + pad * 2;
  const worldH = maxY - minY + pad * 2 + titleH;
  const scale = Math.min(2, 4096 / worldW, 4096 / worldH);

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(worldW * scale));
  canvas.height = Math.max(1, Math.round(worldH * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("当前浏览器不支持导出图片");
  ctx.scale(scale, scale);
  const ox = pad - minX;
  const oy = pad + titleH - minY;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, worldW, worldH);
  ctx.fillStyle = dot;
  for (let gx = pad % 26; gx < worldW; gx += 26) {
    for (let gy = (pad + titleH) % 26; gy < worldH; gy += 26) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Title strip, like a shared board snapshot.
  ctx.fillStyle = text;
  ctx.font = `600 22px ${fontFamily}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(
    truncateToWidth(ctx, boardName || "未命名项目", worldW - pad * 2 - 220),
    pad,
    pad - 8,
  );
  ctx.fillStyle = dim;
  ctx.font = `13px ${fontFamily}`;
  const meta = `${nodes.length} 张卡 · ${exportStamp()}`;
  ctx.fillText(meta, worldW - pad - ctx.measureText(meta).width, pad - 8);

  const byId = new Map(nodes.map((n) => [n.id, n]));
  ctx.strokeStyle = edgeColor;
  ctx.fillStyle = edgeColor;
  ctx.lineWidth = 1.6;
  for (const edge of edges) {
    const a = byId.get(edge.fromId);
    const b = byId.get(edge.toId);
    if (!a || !b) continue;
    const forward = b.x + b.w / 2 >= a.x + a.w / 2;
    const x1 = ox + (forward ? a.x + a.w : a.x);
    const y1 = oy + a.y + a.h / 2;
    const x2 = ox + (forward ? b.x : b.x + b.w);
    const y2 = oy + b.y + b.h / 2;
    const bend = Math.max(50, Math.abs(x2 - x1) / 2);
    const dir = forward ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.bezierCurveTo(x1 + bend * dir, y1, x2 - bend * dir, y2, x2, y2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 9 * dir, y2 - 4.5);
    ctx.lineTo(x2 - 9 * dir, y2 + 4.5);
    ctx.closePath();
    ctx.fill();
    const label = edgeDisplayLabel(edge, a, b);
    if (label) {
      ctx.font = `11px ${fontFamily}`;
      const tw = ctx.measureText(label).width;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      roundRectPath(ctx, mx - tw / 2 - 7, my - 10, tw + 14, 20, 10);
      ctx.fillStyle = surface;
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = dim;
      ctx.fillText(label, mx - tw / 2, my + 4);
      ctx.fillStyle = edgeColor;
    }
  }

  // Load card images as blobs first so the canvas stays untainted.
  const images = new Map<number, HTMLImageElement>();
  const objectUrls: string[] = [];
  await Promise.all(
    nodes
      .filter((n) => hasCardImage(n))
      .map(async (n) => {
        try {
          const res = await fetch(n.imageUrl ?? "");
          if (!res.ok) return;
          const url = URL.createObjectURL(await res.blob());
          objectUrls.push(url);
          const img = await new Promise<HTMLImageElement | null>((resolve) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => resolve(null);
            el.src = url;
          });
          if (img) images.set(n.id, img);
        } catch {
          /* card renders without its image */
        }
      }),
  );

  const sorted = [...nodes].sort((a, b) => a.z - b.z);
  for (const node of sorted) {
    const x = ox + node.x;
    const y = oy + node.y;
    const { w, h } = node;
    if (node.kind === "frame") {
      const bgL = cardLayerOf(node, "background");
      const strokeL = cardLayerOf(node, "stroke");
      roundRectPath(ctx, x, y, w, h, 18);
      if (!bgL?.hidden) {
        ctx.save();
        ctx.globalAlpha = bgL?.opacity ?? 1;
        ctx.fillStyle = node.data.cardBg || tintOf(node.color, 0.07);
        ctx.fill();
        ctx.restore();
      }
      if (!strokeL?.hidden) {
        ctx.save();
        ctx.globalAlpha = strokeL?.opacity ?? 1;
        ctx.strokeStyle = builtinStateOf(node, "stroke").color || colorOf(node);
        ctx.lineWidth = builtinStateOf(node, "stroke").width ?? 1.6;
        ctx.setLineDash([8, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      // Title above the frame only, like the canvas top label.
      ctx.save();
      ctx.fillStyle = dim;
      ctx.font = `500 12px ${fontFamily}`;
      ctx.fillText(
        truncateToWidth(ctx, node.title || "分组", w),
        x,
        y - 8,
      );
      ctx.restore();
      drawOverlaysOnCanvas(ctx, node, x, y, w, h);
      continue;
    }
    if (node.kind === "shape") {
      const st = shapeStyleOf(node.data);
      const shapeL = cardLayerOf(node, "shape");
      const strokeL2 = cardLayerOf(node, "stroke");
      const textL2 = cardLayerOf(node, "text");
      const bgL2 = cardLayerOf(node, "background");
      if (node.data.cardBg && !bgL2?.hidden) {
        ctx.save();
        ctx.globalAlpha = bgL2?.opacity ?? 1;
        roundRectPath(ctx, x, y, w, h, 12);
        ctx.fillStyle = node.data.cardBg;
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = st.opacity;
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate((st.rotation * Math.PI) / 180);
      ctx.translate(-w / 2, -h / 2);
      ctx.fillStyle = st.fill || "transparent";
      ctx.strokeStyle = st.stroke || "transparent";
      ctx.lineWidth = st.strokeWidth;
      ctx.lineJoin = "round";
      const pad2 = Math.max(2, st.strokeWidth);
      ctx.beginPath();
      if (st.shapeType === "ellipse") ctx.ellipse(w / 2, h / 2, Math.max(1, w / 2 - pad2), Math.max(1, h / 2 - pad2), 0, 0, Math.PI * 2);
      else if (st.shapeType === "triangle") { ctx.moveTo(w / 2, pad2); ctx.lineTo(w - pad2, h - pad2); ctx.lineTo(pad2, h - pad2); ctx.closePath(); }
      else if (st.shapeType === "diamond") { ctx.moveTo(w / 2, pad2); ctx.lineTo(w - pad2, h / 2); ctx.lineTo(w / 2, h - pad2); ctx.lineTo(pad2, h / 2); ctx.closePath(); }
      else if (st.shapeType === "line" || st.shapeType === "arrow") { ctx.moveTo(pad2, h / 2); ctx.lineTo(w - pad2, h / 2); }
      else roundRectPath(ctx, pad2 / 2, pad2 / 2, Math.max(1, w - pad2), Math.max(1, h - pad2), Math.min(st.radius, w / 2, h / 2));
      if (!shapeL?.hidden && st.shapeType !== "line" && st.shapeType !== "arrow" && st.fill) {
        ctx.save();
        ctx.globalAlpha = st.opacity * (shapeL?.opacity ?? 1);
        ctx.fill();
        ctx.restore();
      }
      if (!strokeL2?.hidden && st.strokeWidth > 0 && st.stroke) {
        ctx.save();
        ctx.globalAlpha = st.opacity * (strokeL2?.opacity ?? 1);
        ctx.stroke();
        ctx.restore();
      }
      if (st.shapeType === "arrow") {
        ctx.beginPath();
        ctx.moveTo(w - pad2, h / 2);
        ctx.lineTo(w - pad2 - 16, h / 2 - 8);
        ctx.lineTo(w - pad2 - 16, h / 2 + 8);
        ctx.closePath();
        ctx.fillStyle = st.stroke || st.fill;
        ctx.fill();
      }
      if (!textL2?.hidden && (node.data.label ?? "").trim()) {
        ctx.globalAlpha = st.opacity * (textL2?.opacity ?? 1);
        ctx.fillStyle = text;
        ctx.font = `600 15px ${fontFamily}`;
        ctx.textAlign = "center";
        ctx.fillText(truncateToWidth(ctx, node.data.label ?? "", w - 24), w / 2, h / 2 + 5);
        ctx.textAlign = "left";
      }
      ctx.restore();
      drawOverlaysOnCanvas(ctx, node, x, y, w, h);
      continue;
    }
    if (node.kind === "text") {
      const style = textStyleOf(node.data);
      const content = (node.data.text ?? "").trim();
      const bgL3 = cardLayerOf(node, "background");
      const textL3 = cardLayerOf(node, "text");
      if (!bgL3?.hidden && (node.data.cardBg || style.bg)) {
        ctx.save();
        ctx.globalAlpha = bgL3?.opacity ?? 1;
        roundRectPath(ctx, x, y, w, h, 12);
        ctx.fillStyle = node.data.cardBg || hexToRgba(style.bg, textBgAlpha(style));
        ctx.fill();
        ctx.restore();
      }
      if (content && !textL3?.hidden) {
        ctx.save();
        ctx.globalAlpha = textL3?.opacity ?? 1;
        ctx.font = `${style.bold ? 700 : 400} ${style.fontSize}px ${fontFamily}`;
        ctx.textAlign = style.align;
        ctx.textBaseline = "alphabetic";
        const maxW = w - TEXT_PAD_X * 2;
        const tx =
          style.align === "left"
            ? x + TEXT_PAD_X
            : style.align === "right"
              ? x + w - TEXT_PAD_X
              : x + w / 2;
        let ly = y + TEXT_PAD_Y + style.fontSize;
        for (const paragraph of content.split("\n")) {
          const wrapped = paragraph
            ? wrapToLines(ctx, paragraph, maxW, 40)
            : [""];
          for (const line of wrapped) {
            if (style.stroke) {
              ctx.lineWidth = Math.max(2, style.fontSize / 7);
              ctx.strokeStyle = strokeColorFor(style.color || "#ffffff");
              ctx.lineJoin = "round";
              ctx.strokeText(line, tx, ly);
            }
            ctx.fillStyle = style.color || text;
            ctx.fillText(line, tx, ly);
            ly += style.fontSize * TEXT_LINE_HEIGHT;
          }
        }
        ctx.textAlign = "left";
        ctx.restore();
      }
      drawOverlaysOnCanvas(ctx, node, x, y, w, h);
      continue;
    }
    const meta2 = KIND_META[node.kind];
    const hasImageKind =
      node.kind === "character" ||
      node.kind === "subject" ||
      node.kind === "image" ||
      node.kind === "ipadapter" ||
      node.kind === "instantid";
    const summary = summaryLines(node).join("  ");
    ctx.font =
      node.kind === "prompt"
        ? `11px ui-monospace, Menlo, monospace`
        : `13px ${fontFamily}`;
    const textLines = wrapToLines(ctx, summary, w - 28, hasImageKind ? 3 : 7);
    const lineH = node.kind === "prompt" ? 17 : 18;
    const textBlockH = textLines.length > 0 ? textLines.length * lineH + 20 : 8;

    const bgL4 = cardLayerOf(node, "background");
    const imageL4 = cardLayerOf(node, "image");
    const textL4 = cardLayerOf(node, "text");
    const strokeL4 = cardLayerOf(node, "stroke");
    ctx.save();
    ctx.shadowColor = "rgba(20,20,30,0.16)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    roundRectPath(ctx, x, y, w, h, 16);
    ctx.fillStyle = surface;
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, x, y, w, h, 16);
    ctx.clip();
    if (!bgL4?.hidden) {
      ctx.save();
      ctx.globalAlpha = bgL4?.opacity ?? 1;
      if (node.data.cardBg) {
        ctx.fillStyle = node.data.cardBg;
        ctx.fillRect(x, y, w, h);
      } else if (
        node.kind === "note" ||
        node.kind === "prompt" ||
        node.kind === "ipadapter" ||
        node.kind === "instantid"
      ) {
        ctx.fillStyle = tintOf(node.color, 0.09);
        ctx.fillRect(x, y, w, h);
      }
      ctx.restore();
    }

    // Kind pill + title (text layer)
    ctx.save();
    if (textL4?.hidden) ctx.globalAlpha = 0;
    else ctx.globalAlpha = textL4?.opacity ?? 1;
    ctx.font = `600 11px ${fontFamily}`;
    const labelW = ctx.measureText(meta2.label).width + 18;
    roundRectPath(ctx, x + 14, y + 12, labelW, 20, 10);
    ctx.fillStyle = tintOf(node.color, 0.15);
    ctx.fill();
    ctx.fillStyle = colorOf(node);
    ctx.fillText(meta2.label, x + 23, y + 26);
    const side =
      node.kind === "character"
        ? (node.data.role ?? "")
        : node.kind === "shot"
          ? (node.data.duration ?? "")
          : node.kind === "ipadapter"
            ? `权重 ${node.data.weight || "0.8"}`
            : node.kind === "instantid"
              ? `强度 ${node.data.ipWeight || "0.8"} / ${node.data.cnStrength || "0.8"}`
              : "";
    if (side) {
      ctx.fillStyle = dim;
      ctx.font = `11px ${fontFamily}`;
      const sideText = truncateToWidth(ctx, side, w - labelW - 44);
      ctx.fillText(
        sideText,
        x + w - 14 - ctx.measureText(sideText).width,
        y + 26,
      );
    }
    ctx.restore();

    // Image area
    const imgTop = y + 42;
    const imgH = Math.max(0, h - 42 - textBlockH);
    if (hasImageKind && imgH > 24 && !imageL4?.hidden) {
      ctx.save();
      ctx.globalAlpha = imageL4?.opacity ?? 1;
      const img = images.get(node.id);
      if (img) {
        ctx.fillStyle = surface2;
        ctx.fillRect(x, imgTop, w, imgH);
        const fit = Math.min(w / img.naturalWidth, imgH / img.naturalHeight);
        const dw = img.naturalWidth * fit;
        const dh = img.naturalHeight * fit;
        ctx.drawImage(img, x + (w - dw) / 2, imgTop + (imgH - dh) / 2, dw, dh);
      } else {
        roundRectPath(ctx, x + 14, imgTop, w - 28, imgH, 12);
        ctx.fillStyle = surface2;
        ctx.fill();
        ctx.strokeStyle = border;
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = dim;
        ctx.font = `12px ${fontFamily}`;
        const hint = "暂无参考图";
        ctx.fillText(
          hint,
          x + (w - ctx.measureText(hint).width) / 2,
          imgTop + imgH / 2 + 4,
        );
      }
      ctx.restore();
    }

    // Summary lines (text layer)
    ctx.save();
    if (textL4?.hidden) ctx.globalAlpha = 0;
    else ctx.globalAlpha = textL4?.opacity ?? 1;
    ctx.fillStyle = dim;
    ctx.font =
      node.kind === "prompt"
        ? `11px ui-monospace, Menlo, monospace`
        : `13px ${fontFamily}`;
    textLines.forEach((line, i) => {
      const ly = hasImageKind
        ? y + h - textBlockH + 22 + i * lineH
        : y + 54 + i * lineH;
      if (ly < y + h - 10) ctx.fillText(line, x + 14, ly);
    });
    ctx.restore();
    ctx.restore();

    // Title above the card only, like the canvas top label — the
    // card body starts straight with its content.
    ctx.save();
    ctx.fillStyle = dim;
    ctx.font = `500 12px ${fontFamily}`;
    ctx.fillText(
      truncateToWidth(ctx, node.title || meta2.label, w),
      x,
      y - 8,
    );
    ctx.restore();

    drawOverlaysOnCanvas(ctx, node, x, y, w, h);
    if (!strokeL4?.hidden) {
      ctx.save();
      ctx.globalAlpha = strokeL4?.opacity ?? 1;
      roundRectPath(ctx, x, y, w, h, 16);
      ctx.strokeStyle = builtinStateOf(node, "stroke").color || border;
      ctx.lineWidth = builtinStateOf(node, "stroke").width ?? 1;
      ctx.stroke();
      ctx.restore();
    }
  }

  for (const url of objectUrls) URL.revokeObjectURL(url);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("生成图片失败，请再试一次");
  return blob;
}

// ---- Image upload processing (performance) ----
// Large photos are downscaled/compressed in the browser before upload
// and a small thumbnail is generated alongside, so cards render the
// thumbnail and only previews load the full image. Transparent PNGs
// stay PNG; GIFs keep their animation (thumbnail from first frame).
interface ProcessedImage {
  dataBase64: string;
  mimeType: string;
  thumbBase64?: string;
  thumbMimeType?: string;
  note: string;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.includes(",") ? result.slice(result.indexOf(",") + 1) : result);
    };
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
}

/** Reference picture for generation: the card's own finalized image,
 *  else a linked character/subject/image, else its angle slot front.
 *  Generation carries this picture (vision-described server-side)
 *  so the subject design stays identical instead of text-only. */
function referenceNodeFor(
  source: CanvasNode,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): CanvasNode | null {
  if (hasCardImage(source)) return source;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const slotId = Number(source.data.slotFront);
  if (Number.isFinite(slotId) && slotId > 0) {
    const slot = byId.get(slotId);
    if (slot && hasCardImage(slot)) return slot;
  }
  const linkedIds: number[] = [];
  for (const e of edges) {
    if (e.fromId === source.id) linkedIds.push(e.toId);
    if (e.toId === source.id) linkedIds.push(e.fromId);
  }
  const linked = linkedIds.map((id) => byId.get(id)).filter((n): n is CanvasNode => !!n && hasCardImage(n));
  return (
    linked.find((n) => n.kind === "subject" || n.kind === "character") ??
    linked.find((n) => n.kind === "image") ??
    linked[0] ??
    null
  );
}

const referencePayloadCache = new Map<string, { dataBase64: string; mimeType: "image/jpeg"; title: string }>();
async function referencePayloadFor(
  ref: CanvasNode | null,
): Promise<{ dataBase64: string; mimeType: "image/jpeg"; title: string } | undefined> {
  if (!ref?.imageUrl) return undefined;
  const key = `${ref.id}:${ref.updatedAt}`;
  const cached = referencePayloadCache.get(key);
  if (cached) return cached;
  try {
    const res = await fetch(ref.imageUrl);
    if (!res.ok) return undefined;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    try {
      const img = await loadImageElement(url);
      const scale = Math.min(1, 768 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return undefined;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
      if (!out) return undefined;
      const payload = { dataBase64: await blobToBase64(out), mimeType: "image/jpeg" as const, title: ref.title || "" };
      if (referencePayloadCache.size > 24) referencePayloadCache.clear();
      referencePayloadCache.set(key, payload);
      return payload;
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return undefined;
  }
}

async function processImageFile(file: File): Promise<ProcessedImage> {
  const original = await fileToBase64(file);
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(url);
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    if (!iw || !ih) return { ...original, note: "" };
    const render = async (
      maxDim: number,
      mime: string,
      quality: number,
    ): Promise<Blob | null> => {
      const scale = Math.min(1, maxDim / Math.max(iw, ih));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(iw * scale));
      canvas.height = Math.max(1, Math.round(ih * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return new Promise((resolve) =>
        canvas.toBlob(resolve, mime, quality),
      );
    };
    // Detect transparency on a tiny sample so cut-out PNGs stay PNG.
    let hasAlpha = false;
    if (file.type === "image/png" || file.type === "image/webp") {
      const sample = document.createElement("canvas");
      sample.width = 48;
      sample.height = 48;
      const sctx = sample.getContext("2d", { willReadFrequently: true });
      if (sctx) {
        sctx.drawImage(img, 0, 0, 48, 48);
        try {
          const pixels = sctx.getImageData(0, 0, 48, 48).data;
          for (let i = 3; i < pixels.length; i += 16) {
            if ((pixels[i] ?? 255) < 250) {
              hasAlpha = true;
              break;
            }
          }
        } catch {
          hasAlpha = file.type === "image/png";
        }
      }
    }
    const thumbMime = hasAlpha ? "image/png" : "image/webp";
    const thumbBlob = await render(480, thumbMime, 0.82);
    const thumb =
      thumbBlob && thumbBlob.size < file.size
        ? {
            thumbBase64: await blobToBase64(thumbBlob),
            thumbMimeType: thumbBlob.type || thumbMime,
          }
        : {};
    if (file.type === "image/gif") {
      return { ...original, ...thumb, note: "" };
    }
    const needsResize = Math.max(iw, ih) > 1920 || file.size > 2_500_000;
    if (!needsResize) return { ...original, ...thumb, note: "" };
    const mainMime = hasAlpha ? "image/png" : "image/webp";
    const mainBlob = await render(1920, mainMime, 0.88);
    if (!mainBlob || mainBlob.size >= file.size) {
      return { ...original, ...thumb, note: "" };
    }
    const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)}MB`;
    return {
      dataBase64: await blobToBase64(mainBlob),
      mimeType: mainBlob.type || mainMime,
      ...thumb,
      note: `图片已压缩 ${mb(file.size)} → ${mb(mainBlob.size)}，`,
    };
  } catch {
    return { ...original, note: "" };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Perceptual average-hash for duplicate-image detection: same picture
// uploaded twice (or lightly recompressed) hashes nearly identically.
async function imageAverageHash(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await loadImageElement(objectUrl);
      const canvas = document.createElement("canvas");
      canvas.width = 8;
      canvas.height = 8;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, 8, 8);
      const pixels = ctx.getImageData(0, 0, 8, 8).data;
      const grays: number[] = [];
      for (let i = 0; i < pixels.length; i += 4) {
        grays.push(
          0.299 * (pixels[i] ?? 0) +
            0.587 * (pixels[i + 1] ?? 0) +
            0.114 * (pixels[i + 2] ?? 0),
        );
      }
      const avg = grays.reduce((a, b) => a + b, 0) / grays.length;
      return grays.map((g) => (g >= avg ? "1" : "0")).join("");
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

function hashDistance(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) d++;
  }
  return d;
}


// ---- Image editing helpers (crop / annotate / upscale) ----

interface Annotation {
  x: number;
  y: number;
  w: number;
  h: number;
  note: string;
}

/** A text layer edited on the image （表情包字幕 / 封面标题）, saved
 *  back as an independent card layer — never burned into the image;
 *  export merges it. x/y are centre fractions; size is font px as a
 *  fraction of width so it scales with the picture. */
interface ImageTextLayer {
  id: number;
  overlayId?: string;
  name?: string;
  opacity?: number;
  hidden?: boolean;
  locked?: boolean;
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
  bold: boolean;
  align: "left" | "center" | "right";
  bg: string;
  stroke: boolean;
  font?: string;
  curve?: number;
  blend?: string;
  shadow?: number;
  strokeTextColor?: string;
  strokeTextWidth?: number;
}

const IMAGE_TEXT_PRESETS: {
  key: string;
  label: string;
  style: Omit<ImageTextLayer, "id" | "text" | "x" | "y">;
}[] = [
  {
    key: "title",
    label: "标题",
    style: { size: 0.1, color: "#ffffff", bold: true, align: "center", bg: "", stroke: true },
  },
  {
    key: "subtitle",
    label: "字幕",
    style: { size: 0.07, color: "#ffffff", bold: true, align: "center", bg: "#000000", stroke: true },
  },
  {
    key: "annotation",
    label: "标注",
    style: { size: 0.045, color: "#ffffff", bold: true, align: "left", bg: "#f96302", stroke: false },
  },
];

function parseAnnotations(data: Record<string, string>): Annotation[] {
  try {
    const parsed: unknown = JSON.parse(data.annotations ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((a) => {
      if (!a || typeof a !== "object") return [];
      const r = a as Record<string, unknown>;
      const num = (v: unknown) =>
        typeof v === "number" && Number.isFinite(v) ? v : 0;
      return [
        {
          x: num(r.x),
          y: num(r.y),
          w: num(r.w),
          h: num(r.h),
          note: typeof r.note === "string" ? r.note : "",
        },
      ];
    });
  } catch {
    return [];
  }
}

async function canvasToUpload(canvas: HTMLCanvasElement): Promise<{
  dataBase64: string;
  mimeType: string;
  thumbBase64?: string;
  thumbMimeType?: string;
}> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("图片处理失败");
  const out: {
    dataBase64: string;
    mimeType: string;
    thumbBase64?: string;
    thumbMimeType?: string;
  } = { dataBase64: await blobToBase64(blob), mimeType: "image/png" };
  const scale = Math.min(1, 480 / Math.max(canvas.width, canvas.height));
  if (scale < 1) {
    const thumb = document.createElement("canvas");
    thumb.width = Math.max(1, Math.round(canvas.width * scale));
    thumb.height = Math.max(1, Math.round(canvas.height * scale));
    const tctx = thumb.getContext("2d");
    if (tctx) {
      tctx.drawImage(canvas, 0, 0, thumb.width, thumb.height);
      const thumbBlob = await new Promise<Blob | null>((resolve) =>
        thumb.toBlob(resolve, "image/png"),
      );
      if (thumbBlob) {
        out.thumbBase64 = await blobToBase64(thumbBlob);
        out.thumbMimeType = "image/png";
      }
    }
  }
  return out;
}

/**
 * Fine cutout （精细抠图） for 定稿图-style images: a subject on a
 * plain / white backdrop, exported as a transparent PNG whose edge
 * stays clean on any background. Three problems with a plain flood
 * fill are handled explicitly:
 *
 * 1. 毛边 (ragged fur edge): pixels in the uncertain band between
 *    backdrop and subject get a real alpha from colour matting —
 *    nearest solid-subject colour F and nearest backdrop colour B
 *    are propagated into the band, then C = a·F + (1-a)·B is solved
 *    for a per pixel, so semi-transparent fur strands survive.
 * 2. 白边 (white halo): sticker-style art carries a thick white
 *    outline plus a grey shadow ring that a plain flood fill
 *    cannot cross (the shadow stops it, the outline survives
 *    inside). Peel （去贴纸描边） floods in from the transparent /
 *    backdrop side through bright low-saturation pixels only, so
 *    outline + shadow ring go with the background while saturated
 *    fur stops the flood. Edge shrink （收边， default 2px) then
 *    erodes the alpha, feather （羽化） softens it back, and colour
 *    decontamination un-blends the backdrop colour out of
 *    semi-transparent pixels (F = (C - (1-a)·B) / a), so no pale
 *    ring shows on dark backgrounds. Already-transparent inputs
 *    get the same peel — that is where the leftover white ring
 *    used to survive untouched.
 * 3. 内部透底 (see-through interior): only pixels connected to the
 *    image border can become background, so enclosed whites — eye
 *    whites, highlights, cream bellies — stay fully opaque.
 *
 * Works best on plain / light backgrounds; complex scenes keep
 * whatever differs from the border colour. The export dialog adds
 * brush repair （擦除 / 补回） on top of this alpha.
 */
/** DOM wrapper: rasterise the image, then run the pure pixel
 *  engine (lib/core.ts, unit-tested) over the result. */
function computeCutout(
  img: HTMLImageElement,
  opts: CutoutOptions,
  maxDim = 1800,
): CutoutResult {
  const scale = Math.min(
    1,
    maxDim / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return {
      width: w,
      height: h,
      rgba: new Uint8ClampedArray(w * h * 4),
      alpha: new Float32Array(w * h).fill(1),
      bg: [255, 255, 255],
      alreadyTransparent: false,
      coverage: 1,
      suggestedTolerance: 36,
      toleranceUsed: 36,
    };
  }
  ctx.drawImage(img, 0, 0, w, h);
  return cutoutFromPixels(ctx.getImageData(0, 0, w, h).data, w, h, opts);
}

/** Write cutout pixels (with optional brush overrides, -1 = untouched)
 *  into an ImageData buffer region. */
function writeCutoutPixels(
  out: Uint8ClampedArray,
  result: CutoutResult,
  override: Float32Array | null,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): void {
  const { width: w, rgba, alpha } = result;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      const o = override ? (override[idx] ?? -1) : -1;
      const a = o >= 0 ? o : (alpha[idx] ?? 0);
      out[p] = rgba[p] ?? 0;
      out[p + 1] = rgba[p + 1] ?? 0;
      out[p + 2] = rgba[p + 2] ?? 0;
      out[p + 3] = Math.round(clamp(a, 0, 1) * 255);
    }
  }
}

function cutoutToCanvas(
  result: CutoutResult,
  override: Float32Array | null = null,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = result.width;
  canvas.height = result.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const imageData = ctx.createImageData(result.width, result.height);
  writeCutoutPixels(
    imageData.data,
    result,
    override,
    0,
    0,
    result.width,
    result.height,
  );
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

/** Bounding box of the visible subject (for trimming transparent
 *  margins), or null when nothing is visible. */
function cutoutBBox(
  result: CutoutResult,
  override: Float32Array | null = null,
): { x: number; y: number; w: number; h: number } | null {
  const { width: w, height: h, alpha } = result;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const o = override ? (override[idx] ?? -1) : -1;
      const a = o >= 0 ? o : (alpha[idx] ?? 0);
      if (a > 0.02) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function cropCanvas(
  canvas: HTMLCanvasElement,
  rect: { x: number; y: number; w: number; h: number },
  pad: number,
): HTMLCanvasElement {
  const x = Math.max(0, rect.x - pad);
  const y = Math.max(0, rect.y - pad);
  const w = Math.min(canvas.width - x, rect.w + pad * 2);
  const h = Math.min(canvas.height - y, rect.h + pad * 2);
  const out = document.createElement("canvas");
  out.width = Math.max(1, w);
  out.height = Math.max(1, h);
  const ctx = out.getContext("2d");
  if (ctx) ctx.drawImage(canvas, x, y, w, h, 0, 0, w, h);
  return out;
}

/** Downscale to a long-edge cap with step-halving so alpha edges
 *  stay clean (canvas premultiplies, so no colour fringe). */
function resizeCanvasToLongEdge(
  canvas: HTMLCanvasElement,
  longEdge: number | null,
): HTMLCanvasElement {
  if (!longEdge) return canvas;
  let current = canvas;
  while (Math.max(current.width, current.height) > longEdge * 2) {
    const next = document.createElement("canvas");
    next.width = Math.max(1, Math.round(current.width / 2));
    next.height = Math.max(1, Math.round(current.height / 2));
    const ctx = next.getContext("2d");
    if (!ctx) break;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(current, 0, 0, next.width, next.height);
    current = next;
  }
  const longest = Math.max(current.width, current.height);
  if (longest <= longEdge) return current;
  const scale = longEdge / longest;
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(current.width * scale));
  out.height = Math.max(1, Math.round(current.height * scale));
  const ctx = out.getContext("2d");
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(current, 0, 0, out.width, out.height);
  }
  return out;
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}

// ---- Picture animation （图片动画） rendering -------------------------
// Preset math + GIF/WebP encoders live in lib/animation.ts (pure,
// tested); here is the DOM side: draw each frame on a canvas, then
// encode GIF / animated WebP / MP4-or-WebM entirely on-device.

const ANIMATABLE_KINDS: Kind[] = ["image", "character", "subject", "shot"];

function animOutputSize(img: HTMLImageElement, settings: AnimSettings): { w: number; h: number } {
  const iw = Math.max(1, img.naturalWidth);
  const ih = Math.max(1, img.naturalHeight);
  const scale = settings.size / Math.max(iw, ih);
  const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
  return { w: even(iw * scale), h: even(ih * scale) };
}

function drawAnimFrame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  settings: AnimSettings,
  progress: number,
  w: number,
  h: number,
): void {
  ctx.clearRect(0, 0, w, h);
  if (settings.bg !== "transparent") {
    ctx.fillStyle = settings.bg === "white" ? "#ffffff" : "#000000";
    ctx.fillRect(0, 0, w, h);
  }
  const preset = animPresetOf(settings.preset);
  const tr = animTransform(settings.preset, progress, settings.intensity, settings.easing);
  const iw = Math.max(1, img.naturalWidth);
  const ih = Math.max(1, img.naturalHeight);
  // Camera moves cover the frame with overscan so pan/zoom never
  // reveals an edge; sticker moves contain with a margin so bounce /
  // rotate is not clipped.
  const scale =
    preset.fit === "camera"
      ? Math.max(w / iw, h / ih) * 1.12
      : Math.min(w / iw, h / ih) * (settings.preset === "spin" ? 0.82 : 0.94);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.save();
  ctx.globalAlpha = tr.opacity;
  ctx.translate(w / 2 + tr.tx * w, h / 2 + tr.ty * h);
  ctx.rotate((tr.rotateDeg * Math.PI) / 180);
  ctx.scale(tr.scaleX, tr.scaleY);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

export type AnimExportFormat = "gif" | "webp" | "video";

/** Render one card picture into an animated file. Progress is
 *  0..100. Video uses MediaRecorder: MP4 where the browser supports
 *  it, WebM otherwise — the returned ext always tells the truth. */
async function renderAnimatedBlob(
  imageUrl: string,
  settings: AnimSettings,
  format: AnimExportFormat,
  onProgress?: (pct: number) => void,
): Promise<{ blob: Blob; ext: string }> {
  const res = await fetch(imageUrl);
  if (!res.ok) throw new Error("图片读取失败，确认这张卡的图片能打开");
  const objectUrl = URL.createObjectURL(await res.blob());
  try {
    const img = await loadImageElement(objectUrl);
    const { w, h } = animOutputSize(img, settings);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: format === "gif" });
    if (!ctx) throw new Error("这个浏览器不支持画布导出");
    const yieldUi = () => new Promise((r) => window.setTimeout(r, 0));

    if (format === "video") {
      const streamFn = (canvas as HTMLCanvasElement & {
        captureStream?: (fps: number) => MediaStream;
      }).captureStream;
      if (!streamFn || typeof MediaRecorder === "undefined") {
        throw new Error("这个浏览器不支持录制短片，改导出 GIF 或 WebP 动图");
      }
      const mime =
        ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find(
          (m) => MediaRecorder.isTypeSupported(m),
        ) ?? "";
      if (!mime) throw new Error("这个浏览器不支持录制短片，改导出 GIF 或 WebP 动图");
      const durationSec = exportDurationSec(settings, "video");
      const recorder = new MediaRecorder(streamFn.call(canvas, 30), {
        mimeType: mime,
        videoBitsPerSecond: 5_000_000,
      });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });
      drawAnimFrame(ctx, img, settings, animProgressAt(0, settings), w, h);
      recorder.start(200);
      const start = performance.now();
      await new Promise<void>((resolve) => {
        const tick = () => {
          const elapsed = (performance.now() - start) / 1000;
          drawAnimFrame(ctx, img, settings, animProgressAt(elapsed, settings), w, h);
          onProgress?.(Math.min(100, Math.round((elapsed / durationSec) * 100)));
          if (elapsed >= durationSec) resolve();
          else window.requestAnimationFrame(tick);
        };
        window.requestAnimationFrame(tick);
      });
      recorder.stop();
      await stopped;
      return {
        blob: new Blob(chunks, { type: mime.split(";")[0] }),
        ext: mime.includes("mp4") ? "mp4" : "webm",
      };
    }

    const plan = animFramePlan(settings, format);
    if (format === "gif") {
      const frames = [];
      for (let i = 0; i < plan.count; i++) {
        const elapsed = (i / plan.count) * plan.durationSec;
        drawAnimFrame(ctx, img, settings, animProgressAt(elapsed, settings), w, h);
        const data = ctx.getImageData(0, 0, w, h);
        frames.push({ rgba: data.data, width: w, height: h, delayMs: plan.delayMs });
        onProgress?.(Math.round(((i + 1) / plan.count) * 85));
        if (i % 6 === 5) await yieldUi();
      }
      await yieldUi();
      const gif = encodeGif(frames, { loop: settings.loop !== "once" });
      onProgress?.(100);
      return { blob: new Blob([gif.buffer as ArrayBuffer], { type: "image/gif" }), ext: "gif" };
    }

    // Animated WebP: encode stills, mux the bitstreams by hand.
    const payloads: { payload: Uint8Array; durationMs: number }[] = [];
    for (let i = 0; i < plan.count; i++) {
      const elapsed = (i / plan.count) * plan.durationSec;
      drawAnimFrame(ctx, img, settings, animProgressAt(elapsed, settings), w, h);
      const still = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/webp", 0.92),
      );
      if (!still || still.type !== "image/webp") {
        throw new Error("这个浏览器不能编码 WebP，改导出 GIF 动图");
      }
      const payload = extractWebpFramePayload(new Uint8Array(await still.arrayBuffer()));
      if (!payload) throw new Error("WebP 编码失败，改导出 GIF 动图");
      payloads.push({ payload, durationMs: plan.delayMs });
      onProgress?.(Math.round(((i + 1) / plan.count) * 95));
      if (i % 6 === 5) await yieldUi();
    }
    const webp = muxAnimatedWebp(payloads, {
      width: w,
      height: h,
      loop: settings.loop !== "once",
      hasAlpha: settings.bg === "transparent",
    });
    onProgress?.(100);
    return { blob: new Blob([webp.buffer as ArrayBuffer], { type: "image/webp" }), ext: "webp" };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function animFileName(title: string, settings: AnimSettings, ext: string): string {
  const label = animPresetOf(settings.preset).label;
  return `${sanitizeFileBase(title || "图片", "图片")}-${label}动画.${ext}`;
}

function upscaleCanvas(img: HTMLImageElement, factor: number): HTMLCanvasElement {
  const cap = 4096;
  const scale = Math.min(
    factor,
    cap / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  // Gentle unsharp convolution so the enlarged image keeps its edges.
  try {
    const src = ctx.getImageData(0, 0, w, h);
    const out = ctx.createImageData(w, h);
    const sp = src.data;
    const op = out.data;
    const amount = 0.55;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const up = (Math.max(0, y - 1) * w + x) * 4;
        const down = (Math.min(h - 1, y + 1) * w + x) * 4;
        const left = (y * w + Math.max(0, x - 1)) * 4;
        const right = (y * w + Math.min(w - 1, x + 1)) * 4;
        for (let c = 0; c < 3; c++) {
          const blur =
            ((sp[up + c] ?? 0) +
              (sp[down + c] ?? 0) +
              (sp[left + c] ?? 0) +
              (sp[right + c] ?? 0)) /
            4;
          const v = (sp[i + c] ?? 0) + amount * ((sp[i + c] ?? 0) - blur);
          op[i + c] = clamp(Math.round(v), 0, 255);
        }
        op[i + 3] = sp[i + 3] ?? 255;
      }
    }
    ctx.putImageData(out, 0, 0);
  } catch {
    /* sharpening is best-effort */
  }
  return canvas;
}

const GENERATABLE_KINDS: Kind[] = ["subject", "character", "shot", "image", "prompt"];

async function copyText(text: string): Promise<boolean> {
try {
await navigator.clipboard.writeText(text);
return true;
} catch {
const ta = document.createElement("textarea");
ta.value = text;
ta.style.position = "fixed";
ta.style.opacity = "0";
document.body.appendChild(ta);
ta.select();
let ok = false;
try {
ok = document.execCommand("copy");
} catch {
ok = false;
}
ta.remove();
return ok;
}
}


interface BoardStateSnapshot {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
}

interface ContextMenuState {
  x: number;
  y: number;
  worldX: number;
  worldY: number;
  nodeId: number | null;
  edgeId: number | null;
  createOnly: boolean;
}

interface ExportScope {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  label: string;
}

/** History comparison key: ignores z-order and timestamps so a plain
 * click (bring-to-front) doesn't become an undo step. */
function boardStateKey(state: BoardStateSnapshot): string {
  return JSON.stringify({
    nodes: [...state.nodes]
      .sort((a, b) => a.id - b.id)
      .map((n) => [
        n.id, n.kind, n.title, n.x, n.y, n.w, n.h, n.color, n.data,
        n.imageBlobKey,
      ]),
    edges: [...state.edges]
      .sort((a, b) => a.id - b.id)
      .map((e) => [e.id, e.fromId, e.toId, e.label ?? ""]),
  });
}

function nodeToFull(n: CanvasNode) {
  return {
    id: n.id,
    kind: n.kind,
    title: n.title,
    x: n.x,
    y: n.y,
    w: n.w,
    h: n.h,
    z: n.z,
    color: n.color,
    data: n.data,
    imageBlobKey: n.imageBlobKey,
    thumbBlobKey: n.thumbBlobKey,
  };
}

export function App() {
  const queryClient = useQueryClient();
  const mutating = useIsMutating();
  const [boardId, setBoardId] = useState<number | null>(readSavedBoardId);
  const [viewport, setViewport] = useState<Viewport>({ x: 40, y: 30, k: 1 });
  const [selectedId, setSelectedIdState] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const setSelectedId = useCallback((id: number | null) => {
    setSelectedIdState(id);
    setSelectedIds(id != null ? [id] : []);
  }, []);
  const setSelection = useCallback((ids: number[], primary?: number | null) => {
    const unique = [...new Set(ids)];
    setSelectedIds(unique);
    setSelectedIdState(
      primary !== undefined ? primary : (unique[unique.length - 1] ?? null),
    );
  }, []);
  const [selectedEdgeId, setSelectedEdgeId] = useState<number | null>(null);
  // On-demand panels: selecting a card shows only its outline + top
  // bar — no popup. A panel appears only when the user picks that
  // function （属性 in the top bar / 生成 / the AI capsule), one at a
  // time; clicking blank canvas (deselect) closes it.
  const [openPanel, setOpenPanel] = useState<{
    kind: "inspector" | "generate";
    nodeId: number;
  } | null>(null);
  const [inspectorWidth, setInspectorWidthState] = useState(
    readSavedInspectorWidth,
  );
  const setInspectorWidth = useCallback((w: number) => {
    const next = clamp(w, INSPECTOR_MIN_W, INSPECTOR_MAX_W);
    setInspectorWidthState(next);
    writeSavedInspectorWidth(next);
  }, []);
  // The inspector registers its auto-save flush here so card-toolbar
  // actions (generate / export / duplicate / template) can save any
  // just-typed property edits before reading the card server-side.
  const inspectorFlushRef = useRef<(() => Promise<boolean>) | null>(null);
  const registerInspectorFlush = useCallback(
    (fn: (() => Promise<boolean>) | null) => {
      inspectorFlushRef.current = fn;
    },
    [],
  );
  const flushInspector = useCallback(
    (): Promise<boolean> =>
      inspectorFlushRef.current?.() ?? Promise.resolve(true),
    [],
  );
  const [highlightId, setHighlightId] = useState<number | null>(null);
  const [spaceDown, setSpaceDown] = useState(false);
  const spaceDownRef = useRef(false);
  // Hand tool (Figma/Jimeng): persistent pan mode from the left rail
  // (H toggles, V back to select). While on, pressing anywhere on the
  // canvas — blank, card, edge, resize handle — drags the canvas
  // instead of selecting/moving; a plain click changes nothing.
  // Space-hold and middle-button stay as temporary hand in select mode.
  const [handTool, setHandToolState] = useState(false);
  const handToolRef = useRef(false);
  const setHandTool = useCallback((v: boolean) => {
    handToolRef.current = v;
    setHandToolState(v);
  }, []);
  // True while a pan drag is in flight: cursor turns to a closed fist.
  const [panning, setPanning] = useState(false);
  const [marquee, setMarquee] = useState<{
    x1: number; y1: number; x2: number; y2: number;
  } | null>(null);
  const [snapGuides, setSnapGuides] = useState<{
    x: number | null; y: number | null;
    labelX: string | null; labelY: string | null;
    atX: number; atY: number;
    measures: { x1: number; y1: number; x2: number; y2: number; label: string; vertical: boolean }[];
  }>({ x: null, y: null, labelX: null, labelY: null, atX: 0, atY: 0, measures: [] });
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [edgeLabelDraft, setEdgeLabelDraft] = useState("");
  const [historyBusy, setHistoryBusy] = useState(false);
  const [, setHistoryVersion] = useState(0);
  const clipboardRef = useRef<BoardStateSnapshot | null>(null);
  const pasteCountRef = useRef(0);
  const [connectFromId, setConnectFromId] = useState<number | null>(null);
  // Text tool: armed from the rail, next canvas tap places the text
  // there and opens inline editing. editingTextId is the text card
  // currently being typed in (double-click reopens it).
  const [textToolArmed, setTextToolArmed] = useState(false);
  const [editingTextId, setEditingTextId] = useState<number | null>(null);
  // Typed toast (round 5): success / error / info, with an optional
  // action button — 撤销 after a delete, 重试 after a failure.
  const [notice, setNotice] = useState<ToastNotice | null>(null);
  const [noticeLeaving, setNoticeLeaving] = useState(false);
  // Motion state: which card just landed (entrance pop), which is
  // being dragged (lift), whether tidy-up is gliding cards, and
  // which board is still in its first-open stagger window.
  const [freshNodeId, setFreshNodeId] = useState<number | null>(null);
  const [freshEdgeId, setFreshEdgeId] = useState<number | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [layoutAnimating, setLayoutAnimating] = useState(false);
  const [staggerBoardId, setStaggerBoardId] = useState<number | null>(null);
  // Jimeng 资产管理 drawer: 画布资产 / 全部资产 tabs, closed by
  // default so the canvas is full-screen.
  const [showAssets, setShowAssets] = useState(false);
  const [assetsTab, setAssetsTab] = useState<"list" | "library" | "subjects">("list");
  // Card-search result navigation （资产列表「搜索卡片」): ordered hit
  // ids + current hit, owned here so the floating prev/next capsule
  // survives the asset panel closing on phones after a jump.
  const [cardSearchNav, setCardSearchNav] = useState<CardSearchNav | null>(null);
  const [showLayers, setShowLayers] = useState(false);
  // Active card-internal layer （图层面板 / 卡上点选覆盖层共用）.
  const [activeLayerId, setActiveLayerId] = useState<string | null>(null);
  const [showTimeline, setShowTimeline] = useState(false);
  const [timelinePreview, setTimelinePreview] = useState(false);
  const [showMinimap, setShowMinimap] = useState(() => {
    try {
      return window.localStorage.getItem("canvas-minimap") !== "off";
    } catch {
      return true;
    }
  });
  const toggleMinimap = useCallback(() => {
    setShowMinimap((v) => {
      try {
        window.localStorage.setItem("canvas-minimap", v ? "off" : "on");
      } catch {
        /* best-effort */
      }
      return !v;
    });
  }, []);
  // Jimeng layout: immersive full-screen canvas, dark by default,
  // light switchable (remembered per device). The class goes on
  // <html> so every token (incl. canvas PNG export) follows.
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    try {
      return window.localStorage.getItem("canvas-theme") === "light"
        ? "light"
        : "dark";
    } catch {
      return "dark";
    }
  });
  useEffect(() => {
    document.documentElement.classList.toggle("theme-dark", theme === "dark");
    document.documentElement.classList.toggle("theme-light", theme === "light");
    try {
      window.localStorage.setItem("canvas-theme", theme);
    } catch {
      /* best-effort */
    }
  }, [theme]);
  const [edgeInsertId, setEdgeInsertId] = useState<number | null>(null);
  const [showTopMore, setShowTopMore] = useState(false);
  const [showMoreTools, setShowMoreTools] = useState(false);
  const [showShapeMenu, setShowShapeMenu] = useState(false);
  const [showBatchMore, setShowBatchMore] = useState(false);
  const [showBatchAlign, setShowBatchAlign] = useState(false);
  const batchBarRef = useRef<HTMLDivElement>(null);
  const [showHelp, setShowHelp] = useState(false);
  // Round 5: three-step onboarding (once, skippable, reopenable from
  // help), global search palette (Ctrl/Cmd+K), recent cards.
  const [showGuide, setShowGuide] = useState(false);
  const [guideStep, setGuideStep] = useState(0);
  const [showSearch, setShowSearch] = useState(false);
  const [recentCards, setRecentCards] = useState<
    { boardId: number; nodeId: number; title: string; kind: Kind; ts: number }[]
  >(() => {
    try {
      const raw = window.localStorage.getItem("canvas-recent-cards");
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
    } catch {
      return [];
    }
  });
  const pendingFocusRef = useRef<{ boardId: number; nodeId: number } | null>(
    null,
  );
  const finishGuide = useCallback(() => {
    setShowGuide(false);
    setGuideStep(0);
    try {
      window.localStorage.setItem("canvas-guide-v1", "done");
    } catch {
      /* best-effort */
    }
  }, []);
  const [showBoards, setShowBoards] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  // Export menu: low-frequency formats fold under 更多格式 so the
  // common exports fit one screen (Figma/Jimeng export spec).
  const [showExportMore, setShowExportMore] = useState(false);
  // Which export is running ("zip" | "png" | "import"), for the
  // button spinner and to stop double-taps starting a second pack.
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [showTidyMenu, setShowTidyMenu] = useState(false); // 整理 section inside 更多
  // Read-only presentation mode: pan/zoom/preview/export only.
  // Effective readOnly (below) also turns on offline / on cache.
  const [readOnlyManual, setReadOnly] = useState(false);
  const [showBookmarks, setShowBookmarks] = useState(false);
  // One dismissal spec for every transient menu （项目 / 导出 / 更多 /
  // 更多工具 / 图形 / 书签 / 批量）: tap outside, press Esc, or tap
  // the trigger again to close; opening one closes the rest so menus
  // never stack. Menu roots and their triggers carry data-popup so
  // the outside-tap handler can tell inside from outside. Docked
  // panels （资产 / 图层 / 时间线） keep their X + toggle + Esc.
  const closeMenus = useCallback((except?: string) => {
    if (except !== "boards") setShowBoards(false);
    if (except !== "export") setShowExportMenu(false);
    if (except !== "topMore") setShowTopMore(false);
    if (except !== "moreTools") setShowMoreTools(false);
    if (except !== "shape") setShowShapeMenu(false);
    if (except !== "bookmarks") setShowBookmarks(false);
    if (except !== "batch") {
      setShowBatchMore(false);
      setShowBatchAlign(false);
    }
  }, []);
  // Docked panels （资产 / 图层 / 时间线） never stack with a menu:
  // opening any menu folds them away, opening a panel closes menus.
  const closePanels = useCallback(() => {
    setShowAssets(false);
    setShowLayers(false);
    setShowTimeline(false);
  }, []);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (t && typeof t.closest === "function" && t.closest("[data-popup]"))
        return;
      closeMenus();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [closeMenus]);
  const [isOnline, setIsOnline] = useState(
    () => typeof navigator === "undefined" || navigator.onLine,
  );
  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  const [generatingId, setGeneratingId] = useState<number | null>(null);
  // Round 4: AI story project, variant picker, image editor,
  // trash/activity/backup panel, batch generation queue.
  const [showStory, setShowStory] = useState(false);
  const [variantNodeId, setVariantNodeId] = useState<number | null>(null);
  const [angleNodeId, setAngleNodeId] = useState<number | null>(null);
  const [batchDialog, setBatchDialog] = useState<"rename" | "tags" | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [variantInstruction, setVariantInstruction] = useState("");
  const [imageEditId, setImageEditId] = useState<number | null>(null);
  // Edit dialog holds only 裁剪 / 圈注; 超清 is its own top-bar entry
  // (same dialog, no tab row), 抠图 lives in the PNG export dialog.
  const [imageEditTab, setImageEditTab] = useState<
    "crop" | "upscale" | "annotate" | "text"
  >("crop");
  const [pngExportId, setPngExportId] = useState<number | null>(null);
  const [pngExportMode, setPngExportMode] = useState<
    "transparent" | "original"
  >("transparent");
  // 与 AI 对话 composer (Jimeng-style): selected pictures ride along
  // as reference chips automatically — no confirm dialog in between.
  const [showAiChat, setShowAiChat] = useState(false);
  // Card top bar 「首尾帧」 asks the inspector to open + scroll to its
  // first/last-frame group.
  const [inspectorFocus, setInspectorFocus] = useState<{
    nodeId: number;
    section: "frames" | "anim";
    nonce: number;
  } | null>(null);
  const openImageEditor = useCallback(
    (id: number, tab: "crop" | "upscale" | "annotate" | "text" = "crop") => {
      setImageEditTab(tab);
      setImageEditId(id);
    },
    [],
  );
  const openPngExport = useCallback(
    (id: number, mode: "transparent" | "original" = "transparent") => {
      setPngExportMode(mode);
      setPngExportId(id);
    },
    [],
  );
  const [dataPanel, setDataPanel] = useState<
    null | "trash" | "activity" | "backup" | "ops"
  >(null);
  // Saved card templates live in 更多工具 → 卡片模板 (not the
  // project popup, which is just switch + 新建画布).
  const [showTemplates, setShowTemplates] = useState(false);
  // UI design mode: editor dialog for one ui card + AI generate dialog.
  const [uiEditorId, setUiEditorId] = useState<number | null>(null);
  const [prototypeStartId, setPrototypeStartId] = useState<number | null>(null);
  const [showUiGenerate, setShowUiGenerate] = useState(false);
  const [batchGen, setBatchGen] = useState<{
    label: string;
    total: number;
    done: number;
    current: string;
    failed: { id: number; title: string }[];
    finished: boolean;
    cancelled: boolean;
    startedAt: number;
    items: {
      key: string;
      nodeId: number;
      title: string;
      status: "waiting" | "running" | "done" | "failed" | "cancelled";
      instruction: string;
      orientation?: "square" | "landscape" | "portrait";
      titleOverride?: string;
      attempts: number;
    }[];
  } | null>(null);
  const batchCancelRef = useRef(false);
  const batchSkipRef = useRef<Set<string>>(new Set());
  const [queueExpanded, setQueueExpanded] = useState(true);
  const [queueNow, setQueueNow] = useState(() => Date.now());
  useEffect(() => {
    if (!batchGen || batchGen.finished) return;
    const t = window.setInterval(() => setQueueNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [batchGen?.finished, batchGen == null]);
  // Automatic backup to an export ZIP on the user's device.
  const [autoBackup, setAutoBackup] = useState<{
    enabled: boolean;
    intervalMin: number;
    lastAt: number;
    lastKey: string;
  }>(() => {
    try {
      const raw = window.localStorage.getItem("canvas-auto-backup");
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<{
          enabled: boolean;
          intervalMin: number;
          lastAt: number;
          lastKey: string;
        }>;
        return {
          enabled: parsed.enabled ?? true,
          intervalMin: parsed.intervalMin ?? 30,
          lastAt: parsed.lastAt ?? Date.now(),
          lastKey: parsed.lastKey ?? "",
        };
      }
    } catch {
      /* fall through */
    }
    return { enabled: true, intervalMin: 30, lastAt: Date.now(), lastKey: "" };
  });
  const saveAutoBackup = useCallback(
    (next: {
      enabled: boolean;
      intervalMin: number;
      lastAt: number;
      lastKey: string;
    }) => {
      setAutoBackup(next);
      try {
        window.localStorage.setItem("canvas-auto-backup", JSON.stringify(next));
      } catch {
        /* best-effort */
      }
    },
    [],
  );
  const [duplicateGroups, setDuplicateGroups] = useState<
    CanvasNode[][] | null
  >(null);
  const [duplicateBusy, setDuplicateBusy] = useState(false);
  const [duplicateKeeper, setDuplicateKeeper] = useState<Record<number, number>>({});
  const [duplicateMerging, setDuplicateMerging] = useState(false);
  // 流畅模式: earlier viewport culling + thumbnail-first images for
  // big boards / low-memory phones. Remembered per device.
  const [smoothMode, setSmoothMode] = useState<boolean>(() => {
    try { return window.localStorage.getItem("canvas-smooth-mode") === "1"; }
    catch { return false; }
  });
  const toggleSmoothMode = useCallback((on: boolean) => {
    setSmoothMode(on);
    try { window.localStorage.setItem("canvas-smooth-mode", on ? "1" : "0"); } catch { /* best-effort */ }
  }, []);
  const [boardOpenMs, setBoardOpenMs] = useState<number | null>(null);
  const boardOpenStartRef = useRef<{ boardId: number | null; at: number }>({ boardId: null, at: performance.now() });
  const perfHintBoardRef = useRef<number | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: 1200, h: 800 });
  const [overrides, setOverrides] = useState<
    Record<number, { x: number; y: number; w: number; h: number }>
  >({});
  const [pointerWorld, setPointerWorld] = useState<{ x: number; y: number } | null>(
    null,
  );
  useEffect(() => {
    if (connectFromId == null) setPointerWorld(null);
  }, [connectFromId]);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () =>
      setCanvasSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const lottieInputRef = useRef<HTMLInputElement | null>(null);
  const lottieTargetRef = useRef<number | null>(null);
  const audioTargetRef = useRef<number | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const importingRef = useRef(false);
  const uploadTargetRef = useRef<number | null>(null);
  const uploadSpotRef = useRef<{ x: number; y: number } | null>(null);
  const fittedBoardsRef = useRef<Set<number>>(new Set());
  const noticeTimer = useRef<number | undefined>(undefined);

  const dismissNotice = useCallback(() => {
    window.clearTimeout(noticeTimer.current);
    if (prefersReducedMotion()) {
      setNotice(null);
      setNoticeLeaving(false);
      return;
    }
    setNoticeLeaving(true);
    noticeTimer.current = window.setTimeout(() => {
      setNotice(null);
      setNoticeLeaving(false);
    }, 190);
  }, []);
  const showNotice = useCallback(
    (
      text: string,
      opts?: {
        kind?: "success" | "error" | "info";
        actionLabel?: string;
        onAction?: () => void;
      },
    ) => {
      setNotice({
        text,
        kind: opts?.kind ?? "success",
        actionLabel: opts?.actionLabel,
        onAction: opts?.onAction,
      });
      setNoticeLeaving(false);
      window.clearTimeout(noticeTimer.current);
      // Action toasts stay long enough to reach the button; errors
      // linger a little longer than confirmations.
      const stay = opts?.onAction ? 6500 : opts?.kind === "error" ? 4600 : 2600;
      noticeTimer.current = window.setTimeout(dismissNotice, stay);
    },
    [dismissNotice],
  );
  // Shorthand for failure toasts with a working retry.
  const showError = useCallback(
    (text: string, retry?: () => void) =>
      showNotice(text, {
        kind: "error",
        actionLabel: retry ? "重试" : undefined,
        onAction: retry,
      }),
    [showNotice],
  );

  // ---- Animated viewport ----
  // Fit / tidy / focus / zoom buttons / minimap glide instead of
  // teleporting, so the eye can track where cards went. Duration
  // scales with travel distance (skill: 100px base, longer = slower,
  // capped). Any direct manipulation cancels the glide instantly.
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  // Interval-driven, not rAF: progress is computed from timestamps,
  // so if the WebView throttles timers/rAF the next tick still lands
  // the glide instead of leaving the viewport stranded mid-move.
  const viewportAnimRef = useRef<number | null>(null);
  const cancelViewportAnim = useCallback(() => {
    if (viewportAnimRef.current != null) {
      window.clearInterval(viewportAnimRef.current);
      viewportAnimRef.current = null;
    }
  }, []);
  const animateViewport = useCallback(
    (target: Viewport, baseMs = 420) => {
      cancelViewportAnim();
      const from = viewportRef.current;
      const dist = Math.hypot(target.x - from.x, target.y - from.y);
      const zoomDist = Math.abs(Math.log(target.k / from.k)) * 320;
      if (prefersReducedMotion() || (dist < 2 && zoomDist < 2)) {
        setViewport(target);
        return;
      }
      const duration = clamp(baseMs * (0.65 + Math.max(dist, zoomDist) / 900), 240, 640);
      const start = performance.now();
      const step = () => {
        const t = clamp((performance.now() - start) / duration, 0, 1);
        const e = easeStandard(t);
        // Interpolate zoom in log space so it feels even.
        const k = Math.exp(Math.log(from.k) + (Math.log(target.k) - Math.log(from.k)) * e);
        setViewport({
          k,
          x: from.x + (target.x - from.x) * e,
          y: from.y + (target.y - from.y) * e,
        });
        if (t >= 1) cancelViewportAnim();
      };
      step();
      viewportAnimRef.current = window.setInterval(step, 16);
    },
    [cancelViewportAnim],
  );
  useEffect(() => cancelViewportAnim, [cancelViewportAnim]);

  // Offline edit queue (persisted): edits made without network are
  // replayed on reconnect; queued deletes hide their cards locally.
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueEntry[]>(() => {
    try {
      return parseOfflineQueue(
        window.localStorage.getItem("canvas-offline-queue-v1"),
      );
    } catch {
      return [];
    }
  });
  const offlineQueueRef = useRef(offlineQueue);
  offlineQueueRef.current = offlineQueue;
  const persistQueue = useCallback((next: OfflineQueueEntry[]) => {
    offlineQueueRef.current = next;
    setOfflineQueue(next);
    try {
      window.localStorage.setItem(
        "canvas-offline-queue-v1",
        JSON.stringify(next),
      );
    } catch {
      /* quota: queue stays in memory for this session */
    }
  }, []);
  const pendingDeleteIds = useMemo(() => {
    const ids = new Set<number>();
    for (const e of offlineQueue) {
      if (e.action === "deleteNode" && typeof e.args.id === "number")
        ids.add(e.args.id);
      if (e.action === "deleteNodes" && Array.isArray(e.args.ids))
        for (const id of e.args.ids)
          if (typeof id === "number") ids.add(id);
    }
    return ids;
  }, [offlineQueue]);
  const pendingDeleteEdgeIds = useMemo(() => {
    const ids = new Set<number>();
    for (const e of offlineQueue) {
      if (e.action === "deleteEdge" && typeof e.args.id === "number")
        ids.add(e.args.id);
    }
    return ids;
  }, [offlineQueue]);

  const workspace = useQuery({
    queryKey: ["workspace"],
    queryFn: () => api.getWorkspace({}),
    // Fail into the retry UI quickly instead of spinning through long
    // backoff retries, which reads as "打不开".
    retry: 1,
  });
  // Offline cache: the last successfully loaded workspace + board are
  // kept in localStorage, so a network drop still shows the canvas
  // (read-only) instead of an error screen.
  const [offlineCache] = useState<{
    boards: Board[];
    boardId: number;
    boardData: BoardData;
    savedAt: number;
  } | null>(() => {
    try {
      const raw = window.localStorage.getItem("canvas-offline-cache");
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        boards?: Board[];
        boardId?: number;
        boardData?: BoardData;
        savedAt?: number;
      };
      if (!parsed.boards || !parsed.boardData || parsed.boardId == null) {
        return null;
      }
      return {
        boards: parsed.boards,
        boardId: parsed.boardId,
        boardData: parsed.boardData,
        savedAt: parsed.savedAt ?? 0,
      };
    } catch {
      return null;
    }
  });
  const cacheUsable =
    offlineCache != null && (workspace.isError || !isOnline);
  const boards: Board[] =
    workspace.data?.boards ?? (cacheUsable ? offlineCache.boards : []);
  const activeBoard =
    boards.find((b) => b.id === boardId) ?? boards[0] ?? null;
  const activeBoardId = activeBoard?.id ?? null;

  useEffect(() => {
    if (activeBoardId != null) {
      writeSavedBoardId(activeBoardId);
      if (boardId !== activeBoardId) setBoardId(activeBoardId);
    }
  }, [activeBoardId, boardId]);

  const boardQuery = useQuery({
    queryKey: ["board", activeBoardId],
    queryFn: () => api.getBoard({ boardId: activeBoardId ?? 0 }),
    enabled: activeBoardId != null,
    retry: 1,
  });
  // Board open timing (real measured ms, shown in 运行状态）.
  useEffect(() => {
    if (boardOpenStartRef.current.boardId !== activeBoardId) {
      boardOpenStartRef.current = { boardId: activeBoardId, at: performance.now() };
      setBoardOpenMs(null);
    }
  }, [activeBoardId]);
  useEffect(() => {
    if (activeBoardId != null && boardQuery.data && boardOpenMs == null) {
      setBoardOpenMs(Math.round(performance.now() - boardOpenStartRef.current.at));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId, boardQuery.data]);
  // Opening covers both requests: if the workspace list fails, the board
  // query never runs, so its own flags alone would spin forever with no
  // way out. Surface either failure (and a slow-open hint) instead.
  const syncQuery = useQuery({
    queryKey: ["sync", activeBoardId],
    queryFn: () => api.getSyncStatus({ boardId: activeBoardId ?? 0 }),
    enabled: activeBoardId != null && isOnline,
    refetchInterval: 20000,
    retry: 0,
  });
  const [syncDismissedAt, setSyncDismissedAt] = useState("");
  const localNewestMs = (boardQuery.data?.nodes ?? []).reduce(
    (m, n) => Math.max(m, Date.parse(n.updatedAt) || 0),
    0,
  );
  const serverNewestMs = syncQuery.data ? Date.parse(syncQuery.data.updatedAt) || 0 : 0;
  const syncConflict =
    !!syncQuery.data &&
    mutating === 0 &&
    !!boardQuery.data &&
    serverNewestMs > localNewestMs + 3000 &&
    syncQuery.data.updatedAt !== syncDismissedAt;
  const rawOpenError = workspace.isError || boardQuery.isError;
  const usingCache =
    offlineCache != null &&
    !boardQuery.data &&
    offlineCache.boardId === activeBoardId &&
    (rawOpenError || !isOnline);
  const opening =
    !usingCache &&
    (workspace.isPending || (activeBoardId != null && boardQuery.isPending));
  const openError = rawOpenError && !usingCache;
  const readOnly = readOnlyManual || usingCache;
  const [slowOpen, setSlowOpen] = useState(false);
  useEffect(() => {
    if (!opening) {
      setSlowOpen(false);
      return;
    }
    const t = window.setTimeout(() => setSlowOpen(true), 6000);
    return () => window.clearTimeout(t);
  }, [opening]);
  // First open ever: three-step guide. Skipping or finishing marks
  // it done forever; help can reopen it any time.
  const guideCheckedRef = useRef(false);
  useEffect(() => {
    if (opening || openError || guideCheckedRef.current) return;
    guideCheckedRef.current = true;
    try {
      if (window.localStorage.getItem("canvas-guide-v1") !== "done") {
        setShowGuide(true);
      }
    } catch {
      /* storage unavailable: no guide, no nagging */
    }
  }, [opening, openError]);
  const retryOpen = useCallback(() => {
    void workspace.refetch();
    if (activeBoardId != null) void boardQuery.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId]);
  const effectiveBoardData =
    boardQuery.data ?? (usingCache ? offlineCache.boardData : undefined);
  const serverNodes = useMemo(
    () => effectiveBoardData?.nodes ?? [],
    [effectiveBoardData],
  );
  const edges: CanvasEdge[] = (effectiveBoardData?.edges ?? []).filter(
    (e) =>
      !pendingDeleteEdgeIds.has(e.id) &&
      !pendingDeleteIds.has(e.fromId) &&
      !pendingDeleteIds.has(e.toId),
  );

  // Keep the offline cache fresh whenever real data lands.
  useEffect(() => {
    if (!workspace.data || !boardQuery.data || activeBoardId == null) return;
    try {
      window.localStorage.setItem(
        "canvas-offline-cache",
        JSON.stringify({
          boards: workspace.data.boards,
          boardId: activeBoardId,
          boardData: boardQuery.data,
          savedAt: Date.now(),
        }),
      );
    } catch {
      /* quota: cache is best-effort */
    }
  }, [workspace.data, boardQuery.data, activeBoardId]);

  // Back online: refresh everything so cache mode lifts itself.
  const wasOnlineRef = useRef(isOnline);
  useEffect(() => {
    if (isOnline && !wasOnlineRef.current) {
      void workspace.refetch();
      if (activeBoardId != null) void boardQuery.refetch();
      showNotice("网络恢复了，画布已同步，可以继续编辑");
    }
    wasOnlineRef.current = isOnline;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline]);

  const nodes = useMemo(
    () =>
      serverNodes
        .filter((n) => !pendingDeleteIds.has(n.id))
        .map((n) => {
          const o = overrides[n.id];
          return o ? { ...n, ...o } : n;
        }),
    [serverNodes, overrides, pendingDeleteIds],
  );
  const nodeById = useMemo(() => {
    const m = new Map<number, CanvasNode>();
    for (const n of nodes) m.set(n.id, n);
    return m;
  }, [nodes]);
  const selected = selectedId != null ? (nodeById.get(selectedId) ?? null) : null;

  // Panels stay mounted ~190ms after closing so they can exit toward
  // where they came from instead of vanishing. The inspector and
  // connect banner keep their last content during that window.
  const boardsPresence = usePresence(showBoards);
  const exportPresence = usePresence(showExportMenu);
  const topMorePresence = usePresence(showTopMore);
  const moreToolsPresence = usePresence(showMoreTools);
  const bookmarksPresence = usePresence(showBookmarks);
  const assetsPresence = usePresence(showAssets, 200);
  const helpPresence = usePresence(showHelp, 210);
  const inspectorPresence = usePresence(
    openPanel?.kind === "inspector" &&
      selected != null &&
      selectedIds.length <= 1 &&
      !readOnly,
    200,
  );
  const generatePresence = usePresence(
    openPanel?.kind === "generate" && selected != null && !readOnly,
    200,
  );
  const aiPresence = usePresence(showAiChat, 200);
  // Panel lifetime follows the selection: deselect / multi-select
  // closes it; the property panel retargets to the newly clicked
  // card (it was opened by choice), generate/AI close (task panels
  // for one card — a landed result selects the new card).
  useEffect(() => {
    setOpenPanel((panel) => {
      if (!panel) return panel;
      if (selectedId == null || selectedIds.length > 1) return null;
      if (panel.nodeId === selectedId) return panel;
      return panel.kind === "inspector"
        ? { kind: "inspector", nodeId: selectedId }
        : null;
    });
  }, [selectedId, selectedIds.length]);
  const bannerPresence = usePresence(connectFromId != null);
  const lastSelectedRef = useRef<CanvasNode | null>(null);
  if (selected) lastSelectedRef.current = selected;
  const inspectorNode = selected ?? lastSelectedRef.current;
  const connectFromNode =
    connectFromId != null ? (nodeById.get(connectFromId) ?? null) : null;
  const lastConnectRef = useRef<CanvasNode | null>(null);
  if (connectFromNode) lastConnectRef.current = connectFromNode;
  const bannerNode = connectFromNode ?? lastConnectRef.current;

  // Prune drag overrides once the server copy matches them.
  useEffect(() => {
    setOverrides((prev) => {
      const ids = Object.keys(prev);
      if (ids.length === 0) return prev;
      let changed = false;
      const next = { ...prev };
      for (const idStr of ids) {
        const id = Number(idStr);
        const o = prev[id];
        const s = serverNodes.find((n) => n.id === id);
        if (!o || !s || (s.x === o.x && s.y === o.y && s.w === o.w && s.h === o.h)) {
          delete next[id];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [serverNodes]);

  const invalidateBoard = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["board", activeBoardId] });
    void queryClient.invalidateQueries({ queryKey: ["workspace"] });
  }, [queryClient, activeBoardId]);

  /* ---- Reliability: offline queue + auto-retry + ops log ----
     Editing existing cards/edges never loses work to a network drop:
     transient failures retry with backoff; if still unreachable the
     edit is persisted to a local queue and replayed on reconnect.
     Creates/generation/uploads need a live round-trip (new ids /
     megabytes) and keep their explicit retry toast instead. */
  const recordOpsLocal = useCallback(
    (
      kind: OpsLogEntry["kind"],
      action: string,
      message: string,
      durationMs = 0,
    ) => {
      try {
        const log = parseOpsLog(window.localStorage.getItem("canvas-ops-log-v1"));
        window.localStorage.setItem(
          "canvas-ops-log-v1",
          JSON.stringify(
            appendOpsLog(log, {
              kind,
              action,
              message,
              durationMs,
              at: Date.now(),
            }),
          ),
        );
      } catch {
        /* best-effort */
      }
      if ((kind === "error" || kind === "slow") && navigator.onLine) {
        void api
          .reportOps({
            kind,
            action,
            message: message.slice(0, 200),
            durationMs: Math.round(durationMs),
            boardId: activeBoardId,
          })
          .catch(() => undefined);
      }
    },
    [activeBoardId],
  );
  const queueEdit = useCallback(
    (action: OfflineAction, args: Record<string, unknown>, label: string) => {
      const entry: OfflineQueueEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        action,
        args,
        queuedAt: Date.now(),
        label,
      };
      persistQueue(enqueueOffline(offlineQueueRef.current, entry));
      recordOpsLocal("offline", action, `${label}已排队待同步`);
    },
    [persistQueue, recordOpsLocal],
  );
  /** Run an edit with backoff retry; on unreachable network, queue it
   *  and resolve with `queuedResult` (marked queued) instead of
   *  throwing the user's work away. */
  const runEdit = useCallback(
    async <T,>(
      action: OfflineAction,
      args: Record<string, unknown>,
      label: string,
      fn: () => Promise<T>,
      queuedResult: T,
    ): Promise<T> => {
      const started = performance.now();
      let lastError: unknown = null;
      for (let attempt = 0; attempt <= MAX_AUTO_RETRIES; attempt++) {
        try {
          const result = await fn();
          const duration = performance.now() - started;
          if (duration > SLOW_OP_MS) {
            recordOpsLocal("slow", action, `${label}耗时较长`, duration);
          }
          return result;
        } catch (e) {
          lastError = e;
          const message = e instanceof Error ? e.message : "";
          if (
            attempt < MAX_AUTO_RETRIES &&
            isRetryableFailure(message, navigator.onLine)
          ) {
            await new Promise((r) =>
              window.setTimeout(r, retryDelayMs(attempt)),
            );
            continue;
          }
          break;
        }
      }
      const message =
        lastError instanceof Error ? lastError.message : "操作失败";
      const unreachable =
        !navigator.onLine || isRetryableFailure(message, true);
      if (unreachable && !/已在其他|锁定|太频繁/.test(message)) {
        queueEdit(action, args, label);
        showNotice(`网络不稳，「${label}」已保存在本机，联网后自动同步`, {
          kind: "info",
        });
        return queuedResult;
      }
      if (/已在其他/.test(message)) {
        recordOpsLocal("conflict", action, message);
      } else {
        recordOpsLocal(
          "error",
          action,
          message,
          performance.now() - started,
        );
      }
      throw lastError instanceof Error ? lastError : new Error(message);
    },
    [queueEdit, recordOpsLocal, showNotice],
  );
  const replayingRef = useRef(false);
  const replayQueue = useCallback(async () => {
    if (replayingRef.current || !navigator.onLine) return;
    if (offlineQueueRef.current.length === 0) return;
    replayingRef.current = true;
    let synced = 0;
    try {
      while (offlineQueueRef.current.length > 0 && navigator.onLine) {
        const entry = offlineQueueRef.current[0];
        if (!entry) break;
        try {
          const a = entry.args;
          if (entry.action === "updateNode")
            await api.updateNode(a as Parameters<typeof api.updateNode>[0]);
          else if (entry.action === "batchUpdateNodes")
            await api.batchUpdateNodes(
              a as Parameters<typeof api.batchUpdateNodes>[0],
            );
          else if (entry.action === "deleteNode")
            await api.deleteNode(a as Parameters<typeof api.deleteNode>[0]);
          else if (entry.action === "deleteNodes")
            await api.deleteNodes(a as Parameters<typeof api.deleteNodes>[0]);
          else if (entry.action === "createEdge")
            await api.createEdge(a as Parameters<typeof api.createEdge>[0]);
          else if (entry.action === "deleteEdge")
            await api.deleteEdge(a as Parameters<typeof api.deleteEdge>[0]);
          else if (entry.action === "updateEdgeLabel")
            await api.updateEdgeLabel(
              a as Parameters<typeof api.updateEdgeLabel>[0],
            );
          persistQueue(
            offlineQueueRef.current.filter((e) => e.id !== entry.id),
          );
          synced += 1;
        } catch (e) {
          const message = e instanceof Error ? e.message : "";
          if (!navigator.onLine || isRetryableFailure(message, true)) {
            break; // still unreachable: keep the rest queued
          }
          // Permanent failure (conflict / card gone / validation):
          // drop it, tell the user, keep syncing the rest.
          persistQueue(
            offlineQueueRef.current.filter((x) => x.id !== entry.id),
          );
          recordOpsLocal(
            /已在其他/.test(message) ? "conflict" : "error",
            entry.action,
            `离线「${entry.label}」同步失败：${message}`,
          );
          showNotice(`离线「${entry.label}」没同步上：${message}`, {
            kind: "error",
          });
        }
      }
    } finally {
      replayingRef.current = false;
    }
    if (synced > 0) {
      invalidateBoard();
      showNotice(`已同步 ${synced} 项离线编辑`);
    }
  }, [invalidateBoard, persistQueue, recordOpsLocal, showNotice]);
  // Replay on reconnect and once on open (crash/close with a queue).
  useEffect(() => {
    if (isOnline) void replayQueue();
  }, [isOnline, replayQueue]);

  // Newest updatedAt we know per card (own saves included), so the
  // optimistic-lock token never goes stale between autosave bursts.
  const lastSavedUpdatedAtRef = useRef(new Map<number, string>());
  const markFreshNode = useCallback((id: number) => {
    setFreshNodeId(id);
    window.setTimeout(
      () => setFreshNodeId((cur) => (cur === id ? null : cur)),
      460,
    );
  }, []);

  // ---- Undo / redo -------------------------------------------------
  // Every observed board change pushes the previous state (bursts
  // within ~900ms coalesce into one step, so tidy-up / batch moves
  // undo as one). Undo restores the exact state server-side, ids and
  // images included.
  const pastRef = useRef<BoardStateSnapshot[]>([]);
  const futureRef = useRef<BoardStateSnapshot[]>([]);
  const lastStateRef = useRef<{
    boardId: number;
    key: string;
    state: BoardStateSnapshot;
  } | null>(null);
  const coalesceUntilRef = useRef(0);
  const applyingRef = useRef<{ key: string; until: number } | null>(null);
  const bumpHistory = useCallback(
    () => setHistoryVersion((v) => v + 1),
    [],
  );

  useEffect(() => {
    if (activeBoardId == null || boardQuery.isPending || boardQuery.isError) {
      return;
    }
    const state: BoardStateSnapshot = { nodes: serverNodes, edges };
    const key = boardStateKey(state);
    const last = lastStateRef.current;
    if (!last || last.boardId !== activeBoardId) {
      pastRef.current = [];
      futureRef.current = [];
      applyingRef.current = null;
      lastStateRef.current = { boardId: activeBoardId, key, state };
      bumpHistory();
      return;
    }
    if (applyingRef.current) {
      if (key === applyingRef.current.key || Date.now() > applyingRef.current.until) {
        applyingRef.current = null;
        lastStateRef.current = { boardId: activeBoardId, key, state };
      }
      return;
    }
    if (key === last.key) {
      lastStateRef.current = { boardId: activeBoardId, key, state };
      return;
    }
    const now = Date.now();
    if (now >= coalesceUntilRef.current) {
      pastRef.current = [...pastRef.current.slice(-59), last.state];
      futureRef.current = [];
      bumpHistory();
    }
    coalesceUntilRef.current = now + 900;
    lastStateRef.current = { boardId: activeBoardId, key, state };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId, boardQuery.isPending, boardQuery.isError, serverNodes, edges]);

  const applyHistoryState = useCallback(
    async (target: BoardStateSnapshot, direction: "undo" | "redo") => {
      if (activeBoardId == null || historyBusy) return;
      const last = lastStateRef.current;
      if (!last) return;
      setHistoryBusy(true);
      applyingRef.current = {
        key: boardStateKey(target),
        until: Date.now() + 8000,
      };
      try {
        await api.replaceBoardState({
          boardId: activeBoardId,
          nodes: target.nodes.map(nodeToFull),
          edges: target.edges.map((e) => ({
            id: e.id,
            fromId: e.fromId,
            toId: e.toId,
            label: e.label ?? "",
          })),
        });
        const targetIds = new Set(target.nodes.map((n) => n.id));
        setSelection(selectedIds.filter((id) => targetIds.has(id)));
        if (selectedEdgeId != null && !target.edges.some((e) => e.id === selectedEdgeId)) {
          setSelectedEdgeId(null);
        }
        invalidateBoard();
        showNotice(direction === "undo" ? "已撤销" : "已重做");
      } catch {
        applyingRef.current = null;
        // Put the stacks back the way they were.
        if (direction === "undo") {
          futureRef.current = futureRef.current.slice(0, -1);
          pastRef.current = [...pastRef.current, target];
        } else {
          pastRef.current = pastRef.current.slice(0, -1);
          futureRef.current = [...futureRef.current, target];
        }
        bumpHistory();
        showNotice("撤销失败，请再试一次", { kind: "error" });
      } finally {
        setHistoryBusy(false);
      }
    },
    [activeBoardId, historyBusy, invalidateBoard, selectedIds, selectedEdgeId, setSelection, showNotice, bumpHistory],
  );

  const undo = useCallback(() => {
    const target = pastRef.current[pastRef.current.length - 1];
    const last = lastStateRef.current;
    if (!target || !last || historyBusy) return;
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [...futureRef.current, last.state];
    bumpHistory();
    void applyHistoryState(target, "undo");
  }, [applyHistoryState, bumpHistory, historyBusy]);

  const redo = useCallback(() => {
    const target = futureRef.current[futureRef.current.length - 1];
    const last = lastStateRef.current;
    if (!target || !last || historyBusy) return;
    futureRef.current = futureRef.current.slice(0, -1);
    pastRef.current = [...pastRef.current, last.state];
    bumpHistory();
    void applyHistoryState(target, "redo");
  }, [applyHistoryState, bumpHistory, historyBusy]);

  // Toast 撤销 after a delete: the history stack only learns about
  // the deletion once the refetched board lands, so wait until the
  // observed state no longer contains the deleted ids, then undo.
  const undoDelete = useCallback(
    (ids: number[]) => {
      const started = Date.now();
      const tick = () => {
        const last = lastStateRef.current;
        const gone =
          last != null && !last.state.nodes.some((n) => ids.includes(n.id));
        if (gone || Date.now() - started > 3500) {
          undo();
          return;
        }
        window.setTimeout(tick, 150);
      };
      tick();
    },
    [undo],
  );

  // ---- Automatic version snapshots --------------------------------
  // On open (throttled to hourly server-side) and every 5 minutes
  // while the board keeps changing. Manual versions live in the
  // history panel.
  const autoSnapBoardRef = useRef<number | null>(null);
  const autoSnapKeyRef = useRef("");
  useEffect(() => {
    if (activeBoardId == null || boardQuery.isPending || boardQuery.isError) return;
    if (autoSnapBoardRef.current !== activeBoardId) {
      autoSnapBoardRef.current = activeBoardId;
      autoSnapKeyRef.current = boardStateKey({ nodes: serverNodes, edges });
      void api
        .createSnapshot({
          boardId: activeBoardId,
          name: "自动快照",
          kind: "auto",
          minIntervalMinutes: 60,
        })
        .catch(() => undefined);
    }
    const timer = window.setInterval(() => {
      const last = lastStateRef.current;
      if (!last || last.boardId !== activeBoardId) return;
      if (last.key === autoSnapKeyRef.current) return;
      autoSnapKeyRef.current = last.key;
      void api
        .createSnapshot({
          boardId: activeBoardId,
          name: "自动快照",
          kind: "auto",
          minIntervalMinutes: 5,
        })
        .then(() =>
          queryClient.invalidateQueries({
            queryKey: ["snapshots", activeBoardId],
          }),
        )
        .catch(() => undefined);
    }, 5 * 60_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId, boardQuery.isPending]);

  const snapshotsQuery = useQuery({
    queryKey: ["snapshots", activeBoardId],
    queryFn: () => api.listSnapshots({ boardId: activeBoardId ?? 0 }),
    enabled: showHistory && activeBoardId != null,
    retry: 1,
  });

  const createNode = useMutation({
    mutationFn: (args: Parameters<typeof api.createNode>[0]) => api.createNode(args),
    onSuccess: ({ node }) => {
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      markFreshNode(node.id);
      if (node.kind === "text") setEditingTextId(node.id);
      invalidateBoard();
    },
    onError: (_e, args) =>
      showError("新建卡片失败，内容没丢", () => createNode.mutate(args)),
  });
  const updateNode = useMutation({
    mutationFn: (args: Parameters<typeof api.updateNode>[0]) =>
      runEdit(
        "updateNode",
        args as Record<string, unknown>,
        "保存卡片",
        () => api.updateNode(args),
        { ok: true as const, updatedAt: args.expectedUpdatedAt ?? "" },
      ),
    onSuccess: (result, args) => {
      if (result.updatedAt) {
        lastSavedUpdatedAtRef.current.set(args.id, result.updatedAt);
      }
      invalidateBoard();
    },
    onError: (e, args) => {
      const message = e instanceof Error ? e.message : "";
      if (/已在其他/.test(message)) {
        showNotice(message, {
          kind: "error",
          actionLabel: "刷新看最新版",
          onAction: () => {
            void boardQuery.refetch();
            void syncQuery.refetch();
          },
        });
        return;
      }
      showError(message || "保存失败，内容还在", () =>
        updateNode.mutate(args),
      );
    },
  });
  const deleteNode = useMutation({
    mutationFn: (id: number) =>
      runEdit("deleteNode", { id }, "删除卡片", () => api.deleteNode({ id }), {
        ok: true as const,
      }),
    onSuccess: (_d, id) => {
      if (selectedId === id) setSelectedId(null);
      if (connectFromId === id) setConnectFromId(null);
      showNotice("已移入回收站", {
        actionLabel: "撤销",
        onAction: () => undoDelete([id]),
      });
      invalidateBoard();
    },
    onError: (_e, id) => showError("删除失败", () => deleteNode.mutate(id)),
  });
  const duplicateNode = useMutation({
    mutationFn: (id: number) => api.duplicateNode({ id }),
    onSuccess: ({ node }) => {
      setSelectedId(node.id);
      markFreshNode(node.id);
      showNotice("已复制一张");
      invalidateBoard();
    },
    onError: (_e, id) => showError("复制失败", () => duplicateNode.mutate(id)),
  });
  const removeNodeImage = useMutation({
    mutationFn: (id: number) => api.clearImage({ nodeId: id }),
    onSuccess: () => {
      showNotice("图片已移除");
      invalidateBoard();
    },
    onError: () => showNotice("移除失败，请再试一次"),
  });
  const saveNodeTemplate = useCallback(
    async (node: CanvasNode) => {
      await flushInspector();
      try {
        await api.saveTemplate({ nodeId: node.id, name: node.title.trim() });
        showNotice("已存为模板，在左侧「更多工具 → 卡片模板」里可跨项目复用");
      } catch {
        showNotice("存为模板失败，请再试一次");
      }
    },
    [flushInspector, showNotice],
  );
  const createEdge = useMutation({
    mutationFn: (args: Parameters<typeof api.createEdge>[0]) =>
      runEdit(
        "createEdge",
        args as Record<string, unknown>,
        "连线",
        () => api.createEdge(args),
        { id: -1 },
      ),
    onSuccess: ({ id }) => {
      // The new edge draws itself from source to target, then the
      // draw class comes off so selection dashes work normally.
      setFreshEdgeId(id);
      window.setTimeout(
        () => setFreshEdgeId((cur) => (cur === id ? null : cur)),
        520,
      );
      if (id > 0) showNotice("连上了");
      invalidateBoard();
    },
    onError: (_e, args) => showError("连线失败", () => createEdge.mutate(args)),
  });
  const deleteEdge = useMutation({
    mutationFn: (id: number) =>
      runEdit("deleteEdge", { id }, "删除连线", () => api.deleteEdge({ id }), {
        ok: true as const,
      }),
    onSuccess: () => {
      setSelectedEdgeId(null);
      showNotice("连线已删除", {
        actionLabel: "撤销",
        onAction: () => undo(),
      });
      invalidateBoard();
    },
    onError: (_e, id) => showError("删除连线失败", () => deleteEdge.mutate(id)),
  });
  const uploadImage = useMutation({
    mutationFn: (args: Parameters<typeof api.uploadImage>[0]) => api.uploadImage(args),
    onSuccess: () => {
      showNotice("参考图已放上卡片");
      invalidateBoard();
    },
    onError: (e, args) =>
      showError(e instanceof Error ? e.message : "上传失败", () =>
        uploadImage.mutate(args),
      ),
  });

  const generateFromCard = useMutation({
    mutationFn: (args: Parameters<typeof api.generateFromCard>[0]) =>
      api.generateFromCard(args),
    onMutate: (args) => setGeneratingId(args.sourceNodeId),
    onSuccess: ({ node, referenceUsed }) => {
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      markFreshNode(node.id);
      showNotice(`生成好了，新卡「${node.title}」已落到画布上${referenceUsed ? "（已带参考图）" : ""}`);
      invalidateBoard();
      window.setTimeout(
        () => revealSpot(node.x, node.y, node.w, node.h),
        60,
      );
    },
    onError: (e, args) =>
      showError(
        e instanceof Error ? e.message : "生成失败，请换个描述再试",
        () => generateFromCard.mutate(args),
      ),
    onSettled: () => setGeneratingId(null),
  });

  const batchUpdateNodes = useMutation({
    mutationFn: (args: Parameters<typeof api.batchUpdateNodes>[0]) =>
      runEdit(
        "batchUpdateNodes",
        args as Record<string, unknown>,
        "批量保存",
        () => api.batchUpdateNodes(args),
        { ok: true as const },
      ),
    onSuccess: invalidateBoard,
    onError: (e, args) => {
      const message = e instanceof Error ? e.message : "";
      if (/已在其他/.test(message)) {
        showNotice(message, {
          kind: "error",
          actionLabel: "刷新看最新版",
          onAction: () => void boardQuery.refetch(),
        });
        return;
      }
      showError("批量移动保存失败", () => batchUpdateNodes.mutate(args));
    },
  });
  const deleteNodes = useMutation({
    mutationFn: (ids: number[]) =>
      runEdit(
        "deleteNodes",
        { ids },
        "批量删除",
        () => api.deleteNodes({ ids }),
        { deleted: ids.length },
      ),
    onSuccess: (_d, ids) => {
      setSelection(selectedIds.filter((id) => !ids.includes(id)));
      if (connectFromId != null && ids.includes(connectFromId)) {
        setConnectFromId(null);
      }
      showNotice(`已把 ${ids.length} 张卡移入回收站`, {
        actionLabel: "撤销",
        onAction: () => undoDelete(ids),
      });
      invalidateBoard();
    },
    onError: (_e, ids) =>
      showError("批量删除失败", () => deleteNodes.mutate(ids)),
  });
  const cloneNodes = useMutation({
    mutationFn: (args: Parameters<typeof api.cloneNodes>[0]) =>
      api.cloneNodes(args),
    onSuccess: ({ nodes: created }) => {
      setSelection(created.map((n) => n.id));
      setSelectedEdgeId(null);
      showNotice(`已复制 ${created.length} 张卡`);
      invalidateBoard();
    },
    onError: (_e, args) => showError("复制失败", () => cloneNodes.mutate(args)),
  });
  const updateEdgeLabel = useMutation({
    mutationFn: (args: Parameters<typeof api.updateEdgeLabel>[0]) =>
      runEdit(
        "updateEdgeLabel",
        args as Record<string, unknown>,
        "连线标签",
        () => api.updateEdgeLabel(args),
        { ok: true as const },
      ),
    onSuccess: () => {
      showNotice("连线标签已保存");
      invalidateBoard();
    },
    onError: (_e, args) =>
      showError("标签保存失败", () => updateEdgeLabel.mutate(args)),
  });
  const createSnapshot = useMutation({
    mutationFn: (name: string) =>
      api.createSnapshot({
        boardId: activeBoardId ?? 0,
        name,
        kind: "manual",
        minIntervalMinutes: 0,
      }),
    onSuccess: () => {
      showNotice("版本已保存");
      void queryClient.invalidateQueries({
        queryKey: ["snapshots", activeBoardId],
      });
    },
    onError: (_e, name) =>
      showError("保存版本失败", () => createSnapshot.mutate(name)),
  });
  const restoreSnapshot = useMutation({
    mutationFn: (id: number) => api.restoreSnapshot({ id }),
    onSuccess: ({ nodeCount }) => {
      setSelectedId(null);
      setSelectedEdgeId(null);
      setConnectFromId(null);
      showNotice(`已恢复到这个版本（${nodeCount} 张卡），恢复前的状态也自动备份了`);
      invalidateBoard();
      void queryClient.invalidateQueries({
        queryKey: ["snapshots", activeBoardId],
      });
    },
    onError: (e, id) =>
      showError(e instanceof Error ? e.message : "恢复失败", () =>
        restoreSnapshot.mutate(id),
      ),
  });
  const deleteSnapshot = useMutation({
    mutationFn: (id: number) => api.deleteSnapshot({ id }),
    onSuccess: () => {
      showNotice("版本已删除");
      void queryClient.invalidateQueries({
        queryKey: ["snapshots", activeBoardId],
      });
    },
    onError: (_e, id) =>
      showError("删除版本失败", () => deleteSnapshot.mutate(id)),
  });

  const centerWorld = useCallback((): { x: number; y: number } => {
    const el = canvasRef.current;
    const rect = el?.getBoundingClientRect();
    const cx = (rect?.width ?? 800) / 2;
    const cy = (rect?.height ?? 600) / 2;
    return {
      x: (cx - viewport.x) / viewport.k,
      y: (cy - viewport.y) / viewport.k,
    };
  }, [viewport]);

  // New cards used to land within 30px of each other at the viewport
  // centre, so a few taps on the dock buried every card under the next.
  // Find the nearest spot to the centre that overlaps nothing.
  const findFreeSpot = useCallback(
    (w: number, h: number, center: { x: number; y: number }) => {
      const gap = 28;
      const overlaps = (x: number, y: number) =>
        nodes.some(
          (n) =>
            n.kind !== "frame" &&
            x < n.x + n.w + gap &&
            x + w + gap > n.x &&
            y < n.y + n.h + gap &&
            y + h + gap > n.y,
        );
      const baseX = center.x - w / 2;
      const baseY = center.y - h / 2;
      if (!overlaps(baseX, baseY)) return { x: baseX, y: baseY };
      const step = 64;
      for (let ring = 1; ring <= 28; ring++) {
        const offsets: { dx: number; dy: number }[] = [];
        for (let i = -ring; i <= ring; i++) {
          for (let j = -ring; j <= ring; j++) {
            if (Math.max(Math.abs(i), Math.abs(j)) === ring) {
              offsets.push({ dx: i * step, dy: j * step });
            }
          }
        }
        offsets.sort(
          (a, b) => a.dx * a.dx + a.dy * a.dy - (b.dx * b.dx + b.dy * b.dy),
        );
        for (const o of offsets) {
          if (!overlaps(baseX + o.dx, baseY + o.dy)) {
            return { x: baseX + o.dx, y: baseY + o.dy };
          }
        }
      }
      return { x: baseX, y: baseY };
    },
    [nodes],
  );

  // If the free spot fell outside the visible area (behind the header
  // or the bottom dock counts as outside), pan so the new card is seen.
  const revealSpot = useCallback(
    (x: number, y: number, w: number, h: number) => {
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const sx = x * viewport.k + viewport.x;
      const sy = y * viewport.k + viewport.y;
      const bottomInset = rect.width < 640 ? 150 : 24;
      if (
        sx < 16 ||
        sy < 84 ||
        sx + w * viewport.k > rect.width - 16 ||
        sy + h * viewport.k > rect.height - bottomInset
      ) {
        // Glide to the new card so the user sees where it landed.
        animateViewport({
          k: viewport.k,
          x: rect.width / 2 - (x + w / 2) * viewport.k,
          y: rect.height / 2 - (y + h / 2) * viewport.k,
        });
      }
    },
    [viewport, animateViewport],
  );

  const addNode = useCallback(
    (
      kind: Kind,
      at?: { x: number; y: number },
      opts?: { data?: Record<string, string>; w?: number; h?: number; title?: string },
    ) => {
      if (activeBoardId == null) return;
      const meta = KIND_META[kind];
      const w = opts?.w ?? meta.w;
      const h = opts?.h ?? meta.h;
      const spot = at
        ? kind === "text"
          ? { x: at.x, y: at.y }
          : { x: at.x - w / 2, y: at.y - h / 2 }
        : findFreeSpot(w, h, centerWorld());
      if (!at) revealSpot(spot.x, spot.y, w, h);
      const shotCount = nodes.filter((n) => n.kind === "shot").length;
      const frameCount = nodes.filter((n) => n.kind === "frame").length;
      const title =
        opts?.title ??
        (kind === "shot"
          ? `镜头 ${String(shotCount + 1).padStart(2, "0")}`
          : kind === "frame"
            ? `分组 ${frameCount + 1}`
            : meta.defaultTitle);
      createNode.mutate({
        boardId: activeBoardId,
        kind,
        title,
        x: Math.round(spot.x),
        y: Math.round(spot.y),
        w,
        h,
        color: meta.color,
        data: {
          ...(meta.defaultData ?? {}),
          ...(kind === "ui" && !opts?.data?.uiDesign
            ? { uiDesign: serializeDesign(blankUiDesign()) }
            : {}),
          ...(opts?.data ?? {}),
        },
        ...(kind === "frame" ? { z: 0 } : {}),
      });
    },
    [activeBoardId, centerWorld, createNode, findFreeSpot, nodes, revealSpot],
  );

  // Inline text editing commit: empty new text removes itself
  // (Figma behaviour); title follows the first line so asset list /
  // search stay meaningful; height re-derives from content.
  const commitTextEdit = useCallback(
    (node: CanvasNode, raw: string) => {
      setEditingTextId((cur) => (cur === node.id ? null : cur));
      const text = raw.replace(/\s+$/, "");
      const hadText = (node.data.text ?? "").trim().length > 0;
      if (text.trim().length === 0 && !hadText) {
        deleteNode.mutate(node.id);
        showNotice("文字为空，已移除");
      } else if (text.trim().length === 0) {
        showNotice("文字不能为空，已保留原文");
      } else if (text !== (node.data.text ?? "")) {
        const style = textStyleOf(node.data);
        updateNode.mutate({
          id: node.id,
          title: (text.split("\n")[0] ?? "文字").slice(0, 80) || "文字",
          data: { ...node.data, text },
          h: measureTextHeight(text, node.w, style),
        });
      }
    },
    [deleteNode, updateNode, showNotice],
  );

  const updateTextStyle = useCallback(
    (node: CanvasNode, patch: Partial<TextStyle>) => {
      const style = { ...textStyleOf(node.data), ...patch };
      updateNode.mutate({
        id: node.id,
        data: { ...node.data, ...textStyleData(style) },
        h: measureTextHeight(node.data.text ?? "", node.w, style),
      });
    },
    [updateNode],
  );

  const fitAll = useCallback(
    (animate = true) => {
    const el = canvasRef.current;
    if (!el || nodes.length === 0) {
      if (animate) animateViewport({ x: 40, y: 30, k: 1 });
      else setViewport({ x: 40, y: 30, k: 1 });
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 80 || rect.height < 80) return;
    const minX = Math.min(...nodes.map((n) => n.x));
    const minY = Math.min(...nodes.map((n) => n.y));
    const maxX = Math.max(...nodes.map((n) => n.x + n.w));
    const maxY = Math.max(...nodes.map((n) => n.y + n.h));
    // Frame inside the chrome: header pills on top, dock + zoom below.
    const narrow = rect.width < 640;
    const sideInset = narrow ? 76 : 88;
    const topInset = 84;
    const bottomInset = narrow ? 96 : 72;
    const k = clamp(
      Math.min(
        (rect.width - sideInset * 2) / (maxX - minX),
        (rect.height - topInset - bottomInset) / (maxY - minY),
      ),
      0.12,
      1.4,
    );
    const target = {
      k,
      x: rect.width / 2 - ((minX + maxX) / 2) * k,
      y:
        topInset +
        (rect.height - topInset - bottomInset) / 2 -
        ((minY + maxY) / 2) * k,
    };
    if (animate) animateViewport(target);
    else setViewport(target);
    },
    [nodes, animateViewport],
  );

  const tidyLayout = useCallback(
    (mode: "type" | "grid" | "rows" = "type") => {
    const framedIds = new Set<number>();
    for (const f of nodes.filter((n) => n.kind === "frame")) {
      for (const m of frameMembers(f, nodes)) framedIds.add(m.id);
    }
    const lockedCount = nodes.filter(
      (n) => n.kind !== "frame" && isLayerLocked(n),
    ).length;
    const tidyNodes = nodes.filter(
      (n) =>
        n.kind !== "frame" &&
        n.kind !== "shape" &&
        !framedIds.has(n.id) &&
        !isLayerLocked(n),
    );
    if (tidyNodes.length === 0) {
      showNotice(
        nodes.length === 0
          ? "画布还是空的，先建一张卡"
          : lockedCount > 0
            ? "卡片都锁定了，先解锁再排齐"
            : "卡片都在分组框里，分组内不参与排齐",
      );
      return;
    }
    if (nodes.length === 0) {
      showNotice("画布还是空的，先建一张卡");
      return;
    }
    const order: Kind[] = [
      "text",
      "ui",
      "subject",
      "character",
      "audio",
      "lottie",
      "image",
      "ipadapter",
      "instantid",
      "prompt",
      "shot",
      "comment",
      "note",
    ];
    const byKindThenTitle = [...tidyNodes].sort(
      (a, b) =>
        order.indexOf(a.kind) - order.indexOf(b.kind) ||
        a.title.localeCompare(b.title, "zh-CN", { numeric: true }),
    );
    const planned = new Map<number, { x: number; y: number }>();
    if (mode === "grid") {
      // Even grid, reading order by type then title (镜头 01, 02, 03…).
      const cols = Math.max(1, Math.ceil(Math.sqrt(byKindThenTitle.length)));
      const cellW = Math.max(...byKindThenTitle.map((n) => n.w)) + 48;
      const cellH = Math.max(...byKindThenTitle.map((n) => n.h)) + 48;
      byKindThenTitle.forEach((n, i) => {
        planned.set(n.id, {
          x: (i % cols) * cellW,
          y: Math.floor(i / cols) * cellH,
        });
      });
    } else if (mode === "rows") {
      // One row per type: 人物一排、表情/参考图一排、镜头一排…
      let y = 0;
      for (const kind of order) {
        const group = byKindThenTitle.filter((n) => n.kind === kind);
        if (group.length === 0) continue;
        let x = 0;
        const rowH = Math.max(...group.map((n) => n.h));
        for (const n of group) {
          planned.set(n.id, { x, y });
          x += n.w + 48;
        }
        y += rowH + 72;
      }
    } else {
      let x = 0;
      for (const kind of order) {
        const group = byKindThenTitle.filter((n) => n.kind === kind);
        if (group.length === 0) continue;
        let y = 0;
        const colW = Math.max(...group.map((n) => n.w));
        for (const n of group) {
          planned.set(n.id, { x, y });
          y += n.h + 44;
        }
        x += colW + 84;
      }
    }
    // Cards glide to their slots (overrides + left/top transition)
    // while the server saves the same positions; the eye can follow
    // each card instead of the whole board teleporting.
    const moved = tidyNodes.filter((n) => {
      const pos = planned.get(n.id);
      return pos && (pos.x !== n.x || pos.y !== n.y);
    });
    const applyTidy = () => {
      setOverrides((prev) => {
        const next = { ...prev };
        for (const n of moved) {
          const pos = planned.get(n.id);
          if (pos) next[n.id] = { x: pos.x, y: pos.y, w: n.w, h: n.h };
        }
        return next;
      });
      batchUpdateNodes.mutate({
        updates: moved.flatMap((n) => {
          const pos = planned.get(n.id);
          return pos ? [{ id: n.id, x: pos.x, y: pos.y }] : [];
        }),
      });
    };
    if (moved.length > 0 && !prefersReducedMotion()) {
      setLayoutAnimating(true);
      window.setTimeout(() => setLayoutAnimating(false), 560);
      // One beat with the transition class on, then move: changing
      // left/top in the same frame as adding the transition would
      // teleport instead of glide.
      window.setTimeout(applyTidy, 40);
    } else {
      applyTidy();
    }
    const el = canvasRef.current;
    if (el) {
      const maxX = Math.max(...tidyNodes.map((n) => (planned.get(n.id)?.x ?? n.x) + n.w));
      const maxY = Math.max(...tidyNodes.map((n) => (planned.get(n.id)?.y ?? n.y) + n.h));
      const narrow = el.clientWidth < 640;
      const sideInset = narrow ? 76 : 88;
      const topInset = 84;
      const bottomInset = narrow ? 96 : 72;
      const k = clamp(
        Math.min(
          (el.clientWidth - sideInset * 2) / maxX,
          (el.clientHeight - topInset - bottomInset) / maxY,
        ),
        0.12,
        1.2,
      );
      animateViewport({
        k,
        x: el.clientWidth / 2 - (maxX / 2) * k,
        y:
          topInset +
          (el.clientHeight - topInset - bottomInset) / 2 -
          (maxY / 2) * k,
      });
    }
    showNotice(
      (mode === "grid"
        ? "已网格排版：按类型和名称顺序"
        : mode === "rows"
          ? "已按类型横排：人物一排、镜头一排"
          : "已按类型排齐：人物在左，镜头在右") +
        (lockedCount > 0 ? `；${lockedCount} 张锁定卡没动` : ""),
    );
    },
    [nodes, batchUpdateNodes, showNotice, animateViewport],
  );

  // Duplicate-image detection: exact shared blobs first, then a
  // perceptual hash so the same picture uploaded twice is caught too.
  const detectDuplicates = useCallback(async () => {
    const imageNodes = nodes.filter((n) => hasCardImage(n));
    if (imageNodes.length < 2) {
      showNotice("图片卡还不到两张，没有可检测的重复");
      return;
    }
    setDuplicateBusy(true);
    setShowTopMore(false);
    try {
      const parent = new Map<number, number>();
      const find = (id: number): number => {
        const p = parent.get(id) ?? id;
        if (p === id) return id;
        const root = find(p);
        parent.set(id, root);
        return root;
      };
      const union = (a: number, b: number) =>
        parent.set(find(a), find(b));
      for (const n of imageNodes) parent.set(n.id, n.id);
      const byBlob = new Map<string, CanvasNode[]>();
      for (const n of imageNodes) {
        if (!n.imageBlobKey) continue;
        byBlob.set(n.imageBlobKey, [
          ...(byBlob.get(n.imageBlobKey) ?? []),
          n,
        ]);
      }
      for (const group of byBlob.values()) {
        for (let i = 1; i < group.length; i++) {
          const first = group[0];
          const cur = group[i];
          if (first && cur) union(first.id, cur.id);
        }
      }
      const hashes = new Map<number, string>();
      for (let i = 0; i < imageNodes.length; i++) {
        const n = imageNodes[i];
        if (!n) continue;
        showNotice(`正在检测重复图片 ${i + 1}/${imageNodes.length}…`);
        const hash = await imageAverageHash(n.thumbUrl ?? n.imageUrl ?? "");
        if (hash) hashes.set(n.id, hash);
      }
      const hashed = imageNodes.filter((n) => hashes.has(n.id));
      for (let i = 0; i < hashed.length; i++) {
        for (let j = i + 1; j < hashed.length; j++) {
          const a = hashed[i];
          const b = hashed[j];
          if (!a || !b) continue;
          const ha = hashes.get(a.id) ?? "";
          const hb = hashes.get(b.id) ?? "";
          if (hashDistance(ha, hb) <= 4) union(a.id, b.id);
        }
      }
      const groups = new Map<number, CanvasNode[]>();
      for (const n of imageNodes) {
        const root = find(n.id);
        groups.set(root, [...(groups.get(root) ?? []), n]);
      }
      const dupes = [...groups.values()].filter((g) => g.length > 1);
      setDuplicateGroups(dupes);
      showNotice(
        dupes.length > 0
          ? `发现 ${dupes.length} 组重复图片，面板里可清理`
          : "没有发现重复图片",
      );
    } finally {
      setDuplicateBusy(false);
    }
  }, [nodes, showNotice]);

  const logClient = useCallback(
    (action: string, detail: string) => {
      void api
        .logClientActivity({ boardId: activeBoardId, action, detail })
        .catch(() => undefined);
    },
    [activeBoardId],
  );

  // Merge a duplicate group into the keeper card: tags/fields merged,
  // edges from the extras rewired onto the keeper (deduped, no
  // self-loops), then the extra cards go to the trash. Nothing the
  // extras carried is silently lost.
  const mergeDuplicateGroup = useCallback(
    async (group: CanvasNode[], keeperId: number) => {
      const keeper = group.find((n) => n.id === keeperId) ?? group[0];
      if (!keeper || activeBoardId == null || duplicateMerging) return;
      const extras = group.filter((n) => n.id !== keeper.id);
      if (extras.length === 0) return;
      setDuplicateMerging(true);
      try {
        const merged = mergeDuplicateData(keeper.data, extras.map((n) => n.data));
        await api.updateNode({ id: keeper.id, data: merged });
        const extraIds = new Set(extras.map((n) => n.id));
        const existing = new Set(
          edges
            .filter((e) => !extraIds.has(e.fromId) && !extraIds.has(e.toId))
            .map((e) => `${e.fromId}->${e.toId}`),
        );
        for (const e of edges) {
          if (!extraIds.has(e.fromId) && !extraIds.has(e.toId)) continue;
          const fromId = extraIds.has(e.fromId) ? keeper.id : e.fromId;
          const toId = extraIds.has(e.toId) ? keeper.id : e.toId;
          if (fromId !== toId && !existing.has(`${fromId}->${toId}`)) {
            existing.add(`${fromId}->${toId}`);
            await api.createEdge({ boardId: activeBoardId, fromId, toId, label: e.label ?? "" });
          }
          await api.deleteEdge({ id: e.id });
        }
        await api.deleteNodes({ ids: extras.map((n) => n.id) });
        setDuplicateGroups((prev) =>
          prev ? prev.filter((g) => g !== group) : prev,
        );
        invalidateBoard();
        logClient("合并重复图片", `保留「${keeper.title || "未命名"}」，合并 ${extras.length} 张`);
        showNotice(`已合并到「${keeper.title || "未命名"}」：标签、字段和连线都保留，多余 ${extras.length} 张进了回收站`);
      } catch {
        showNotice("合并失败，卡片还在，请再试一次", { kind: "error" });
        invalidateBoard();
      } finally {
        setDuplicateMerging(false);
      }
    },
    [activeBoardId, duplicateMerging, edges, invalidateBoard, logClient, showNotice],
  );

  const focusNode = useCallback(
    (node: CanvasNode) => {
      if (isHidden(node)) {
        updateNode.mutate({
          id: node.id,
          data: { ...node.data, hidden: "" },
        });
      }
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const k = clamp(viewport.k, 0.7, 1.1);
      animateViewport({
        k,
        x: rect.width / 2 - (node.x + node.w / 2) * k,
        // On phones the property sheet covers the bottom ~62%, so
        // centre the card (and its top bar) in the visible strip.
        y:
          (window.innerWidth < 640 ? rect.height * 0.2 : rect.height / 2) -
          (node.y + node.h / 2) * k,
      });
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      setHighlightId(node.id);
      window.setTimeout(
        () => setHighlightId((cur) => (cur === node.id ? null : cur)),
        1900,
      );
    },
    [viewport.k, animateViewport, setSelectedId, updateNode],
  );

  // 最近使用: every card the user lands on is remembered (newest
  // first, deduped) for the search palette's empty-query view.
  useEffect(() => {
    if (selectedId == null || activeBoardId == null) return;
    const node = nodeById.get(selectedId);
    if (!node) return;
    setRecentCards((prev) => {
      const next = [
        {
          boardId: activeBoardId,
          nodeId: node.id,
          title: node.title || KIND_META[node.kind].label,
          kind: node.kind,
          ts: Date.now(),
        },
        ...prev.filter(
          (r) => !(r.boardId === activeBoardId && r.nodeId === node.id),
        ),
      ].slice(0, 12);
      try {
        window.localStorage.setItem(
          "canvas-recent-cards",
          JSON.stringify(next),
        );
      } catch {
        /* best-effort */
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, activeBoardId]);

  // Cross-board jump from global search: switch board, then focus
  // the card once its board data has landed.
  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending || pending.boardId !== activeBoardId) return;
    const node = nodeById.get(pending.nodeId);
    if (!node) return;
    pendingFocusRef.current = null;
    const t = window.setTimeout(() => focusNode(node), 80);
    return () => window.clearTimeout(t);
  }, [activeBoardId, nodeById, focusNode]);

  const jumpToCard = useCallback(
    (boardId: number, nodeId: number) => {
      setShowSearch(false);
      if (boardId === activeBoardId) {
        const node = nodeById.get(nodeId);
        if (node) focusNode(node);
        return;
      }
      pendingFocusRef.current = { boardId, nodeId };
      setBoardId(boardId);
      setSelectedId(null);
      setSelectedEdgeId(null);
      setConnectFromId(null);
    },
    [activeBoardId, nodeById, focusNode, setSelectedId],
  );

  // Step to the previous / next card-search hit: smooth-focus it
  // (focusNode animates the viewport and highlights the card). On
  // phones the asset panel covers the canvas, so close it first and
  // let the floating capsule carry on the navigation.
  const stepCardSearch = (delta: number) => {
    if (!cardSearchNav || cardSearchNav.boardId !== activeBoardId) return;
    const liveIds = cardSearchNav.hitIds.filter((id) => nodeById.has(id));
    const nextId = nextSearchHitId(liveIds, cardSearchNav.currentId, delta);
    setCardSearchNav({ ...cardSearchNav, hitIds: liveIds, currentId: nextId });
    if (nextId == null) return;
    const node = nodeById.get(nextId);
    if (!node) return;
    if (window.innerWidth < 640) {
      setShowAssets(false);
      window.setTimeout(() => focusNode(node), 230);
    } else {
      focusNode(node);
    }
  };

  // First open of a board with cards: frame them all (instantly —
  // the cards themselves stagger in, 35ms apart, capped so the
  // whole cascade stays inside the 500ms stagger budget).
  useEffect(() => {
    if (activeBoardId == null || boardQuery.isPending) return;
    if (fittedBoardsRef.current.has(activeBoardId)) return;
    fittedBoardsRef.current.add(activeBoardId);
    if (nodes.length > 0) {
      setStaggerBoardId(activeBoardId);
      const t = window.setTimeout(() => setStaggerBoardId(null), 900);
      const raf = requestAnimationFrame(() => fitAll(false));
      return () => {
        window.clearTimeout(t);
        cancelAnimationFrame(raf);
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId, boardQuery.isPending]);

  // ---- pointer interaction: pan / drag node / resize / pinch ----
  const dragRef = useRef<{
    type: "pan" | "node" | "resize" | "marquee";
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startViewport: Viewport;
    nodeId?: number;
    startNode?: { x: number; y: number; w: number; h: number };
    /** Every card moving with this drag (multi-select / frame group). */
    dragIds: number[];
    startPositions: Record<number, { x: number; y: number; w: number; h: number }>;
    baseSelection: number[];
    additive: boolean;
    moved: boolean;
    lastClientX: number;
    lastClientY: number;
    lastMoveAt: number;
    velX: number;
    velY: number;
    /** World offset accumulated by edge auto-scroll while dragging. */
    autoDx: number;
    autoDy: number;
    /** Pan started via hand tool / space / middle button: a click
     *  without movement must not deselect (Figma hand behaviour). */
    viaHand?: boolean;
  } | null>(null);
  const longPressRef = useRef<{
    timer: number;
    x: number;
    y: number;
    fired: boolean;
  } | null>(null);
  const edgeScrollRef = useRef<number | null>(null);
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{
    dist: number;
    mid: { x: number; y: number };
    startViewport: Viewport;
  } | null>(null);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      const sx = clientX - (rect?.left ?? 0);
      const sy = clientY - (rect?.top ?? 0);
      return {
        x: (sx - viewport.x) / viewport.k,
        y: (sy - viewport.y) / viewport.k,
        sx,
        sy,
      };
    },
    [viewport],
  );

  // Instant zoom for wheel/pinch (direct manipulation, no easing —
  // the hand is the easing). Cancels any glide in flight.
  const zoomAt = useCallback(
    (sx: number, sy: number, factor: number) => {
      cancelViewportAnim();
      setViewport((v) => {
        const k = clamp(v.k * factor, 0.12, 2.5);
        const wx = (sx - v.x) / v.k;
        const wy = (sy - v.y) / v.k;
        return { k, x: sx - wx * k, y: sy - wy * k };
      });
    },
    [cancelViewportAnim],
  );

  // Button zoom glides 280ms so the scale change reads as one move.
  const zoomStep = useCallback(
    (factor: number) => {
      const el = canvasRef.current;
      if (!el) return;
      const sx = el.clientWidth / 2;
      const sy = el.clientHeight / 2;
      const v = viewportRef.current;
      const k = clamp(v.k * factor, 0.12, 2.5);
      const wx = (sx - v.x) / v.k;
      const wy = (sy - v.y) / v.k;
      animateViewport({ k, x: sx - wx * k, y: sy - wy * k }, 300);
    },
    [animateViewport],
  );

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
      zoomAt(e.clientX - rect.left, e.clientY - rect.top, factor);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const startPan = (e: ReactPointerEvent<HTMLDivElement>) => {
    setPanning(true);
    dragRef.current = {
      type: "pan",
      viaHand:
        handToolRef.current || spaceDownRef.current || e.button === 1,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewport: viewport,
      dragIds: [],
      startPositions: {},
      baseSelection: selectedIds,
      additive: false,
      moved: false,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      lastMoveAt: performance.now(),
      velX: 0,
      velY: 0,
      autoDx: 0,
      autoDy: 0,
    };
  };

  const cancelLongPress = useCallback(() => {
    if (longPressRef.current) {
      window.clearTimeout(longPressRef.current.timer);
      longPressRef.current = null;
    }
  }, []);

  // Long-press (touch) opens the same menu as right-click, on cards
  // and on blank canvas. Movement or a second finger cancels it.
  const startLongPress = (
    e: ReactPointerEvent<HTMLDivElement>,
    node: CanvasNode | null,
  ) => {
    if (e.pointerType !== "touch" || readOnly) return;
    cancelLongPress();
    const startX = e.clientX;
    const startY = e.clientY;
    const timer = window.setTimeout(() => {
      const lp = longPressRef.current;
      if (!lp) return;
      lp.fired = true;
      dragRef.current = null;
      setPanning(false);
      setDraggingId(null);
      setMarquee(null);
      try {
        navigator.vibrate?.(12);
      } catch {
        /* ignore */
      }
      const w = screenToWorld(startX, startY);
      if (node) {
        if (!selectedIds.includes(node.id)) setSelectedId(node.id);
        else setSelectedIdState(node.id);
        setSelectedEdgeId(null);
      }
      setContextMenu({
        x: startX,
        y: startY,
        worldX: w.x,
        worldY: w.y,
        nodeId: node?.id ?? null,
        edgeId: null,
        createOnly: false,
      });
    }, 550);
    longPressRef.current = { timer, x: startX, y: startY, fired: false };
  };

  const applyNodeDrag = useCallback(
    (clientX: number, clientY: number) => {
      const drag = dragRef.current;
      if (!drag || drag.type !== "node") return;
      const k = drag.startViewport.k;
      const snapped = snapDelta(
        drag,
        (clientX - drag.startClientX) / k + drag.autoDx,
        (clientY - drag.startClientY) / k + drag.autoDy,
      );
      setSnapGuides({
        x: snapped.guideX, y: snapped.guideY,
        labelX: snapped.labelX, labelY: snapped.labelY,
        atX: snapped.atX, atY: snapped.atY, measures: snapped.measures,
      });
      setOverrides((prev) => {
        const next = { ...prev };
        for (const id of drag.dragIds) {
          const start = drag.startPositions[id];
          if (!start) continue;
          next[id] = {
            x: Math.round(start.x + snapped.dx),
            y: Math.round(start.y + snapped.dy),
            w: start.w,
            h: start.h,
          };
        }
        return next;
      });
    },
    // snapDelta reads current nodes; recreated each render is fine
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nodes],
  );

  // Dragging a card against the screen edge auto-scrolls the canvas,
  // so cards can be carried further than one screen on a phone.
  // requestAnimationFrame + eased target speed + velocity smoothing:
  // entering the edge zone starts gentle, pushing deeper goes faster,
  // leaving the zone glides to a stop instead of lurching.
  const edgeVelRef = useRef({ vx: 0, vy: 0, last: 0 });
  const stopEdgeScroll = useCallback(() => {
    if (edgeScrollRef.current != null) {
      window.cancelAnimationFrame(edgeScrollRef.current);
      edgeScrollRef.current = null;
    }
    edgeVelRef.current = { vx: 0, vy: 0, last: 0 };
  }, []);
  const ensureEdgeScroll = useCallback(() => {
    if (edgeScrollRef.current != null) return;
    edgeVelRef.current = { vx: 0, vy: 0, last: performance.now() };
    const tick = (now: number) => {
      const drag = dragRef.current;
      const el = canvasRef.current;
      if (!drag || drag.type !== "node" || !el) {
        edgeScrollRef.current = null;
        edgeVelRef.current = { vx: 0, vy: 0, last: 0 };
        return;
      }
      const dt = Math.min(50, Math.max(1, now - edgeVelRef.current.last));
      edgeVelRef.current.last = now;
      const rect = el.getBoundingClientRect();
      const marginX = 56;
      const marginTop = 88;
      const marginBottom = 112;
      const cx = drag.lastClientX;
      const cy = drag.lastClientY;
      let targetX = 0;
      let targetY = 0;
      if (cx < rect.left + marginX)
        targetX = -edgeScrollSpeed(rect.left + marginX - cx, marginX, 18);
      else if (cx > rect.right - marginX)
        targetX = edgeScrollSpeed(cx - (rect.right - marginX), marginX, 18);
      if (cy < rect.top + marginTop)
        targetY = -edgeScrollSpeed(rect.top + marginTop - cy, marginTop, 18);
      else if (cy > rect.bottom - marginBottom)
        targetY = edgeScrollSpeed(cy - (rect.bottom - marginBottom), marginBottom, 18);
      const vel = edgeVelRef.current;
      vel.vx = smoothVelocity(vel.vx, targetX, dt);
      vel.vy = smoothVelocity(vel.vy, targetY, dt);
      // Speeds are px per 60fps frame; scale by real frame time.
      const stepX = (vel.vx * dt) / 16.7;
      const stepY = (vel.vy * dt) / 16.7;
      if (Math.abs(stepX) > 0.01 || Math.abs(stepY) > 0.01) {
        const k = drag.startViewport.k;
        drag.autoDx += stepX / k;
        drag.autoDy += stepY / k;
        drag.moved = true;
        setViewport((v) => ({ ...v, x: v.x - stepX, y: v.y - stepY }));
        applyNodeDrag(cx, cy);
      }
      edgeScrollRef.current = window.requestAnimationFrame(tick);
    };
    edgeScrollRef.current = window.requestAnimationFrame(tick);
  }, [applyNodeDrag]);
  useEffect(() => stopEdgeScroll, [stopEdgeScroll]);

  const onCanvasPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button === 2) return; // context menu
    if (textToolArmed && !readOnly) {
      setTextToolArmed(false);
      const w = screenToWorld(e.clientX, e.clientY);
      addNode("text", w);
      return;
    }
    setContextMenu(null);
    closeMenus();
    cancelViewportAnim();
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      cancelLongPress();
      stopEdgeScroll();
      const pts = [...pointersRef.current.values()];
      const [a, b] = pts;
      if (a && b) {
        pinchRef.current = {
          dist: Math.hypot(a.x - b.x, a.y - b.y),
          mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          startViewport: viewport,
        };
      }
      dragRef.current = null;
      setPanning(false);
      setMarquee(null);
      return;
    }
    // Figma-style: mouse drag on blank = marquee select; hand tool /
    // space / middle button / touch drag = pan. Shift adds to selection.
    const wantPan =
      readOnly ||
      handToolRef.current ||
      spaceDownRef.current ||
      e.button === 1 ||
      e.pointerType === "touch" ||
      e.pointerType === "pen";
    if (wantPan) {
      startPan(e);
      startLongPress(e, null);
      return;
    }
    const w = screenToWorld(e.clientX, e.clientY);
    dragRef.current = {
      type: "marquee",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewport: viewport,
      dragIds: [],
      startPositions: {},
      baseSelection: e.shiftKey ? selectedIds : [],
      additive: e.shiftKey,
      moved: false,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      lastMoveAt: performance.now(),
      velX: 0,
      velY: 0,
      autoDx: 0,
      autoDy: 0,
    };
    setMarquee({ x1: w.x, y1: w.y, x2: w.x, y2: w.y });
  };

  const onNodePointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    node: CanvasNode,
  ) => {
    if (e.pointerType === "mouse" && e.button === 2) return;
    e.stopPropagation();
    setContextMenu(null);
    if (textToolArmed && !readOnly) {
      setTextToolArmed(false);
      const w = screenToWorld(e.clientX, e.clientY);
      addNode("text", w);
      return;
    }
    if (readOnly) {
      setSelectedId(node.id);
      setSelectedEdgeId(null);
      const canvas = canvasRef.current;
      if (canvas) {
        try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      startPan(e);
      return;
    }
    if (handToolRef.current || spaceDownRef.current || e.button === 1) {
      const canvas = canvasRef.current;
      if (canvas) {
        try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      startPan(e);
      startLongPress(e, node);
      return;
    }
    if (connectFromId != null && connectFromId !== node.id) {
      if (activeBoardId != null) {
        createEdge.mutate({
          boardId: activeBoardId,
          fromId: connectFromId,
          toId: node.id,
        });
      }
      setConnectFromId(null);
      setSelectedId(node.id);
      return;
    }
    // Shift/Cmd-click toggles membership in the multi-selection.
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      if (selectedIds.includes(node.id)) {
        setSelection(selectedIds.filter((id) => id !== node.id));
        return;
      }
      setSelection([...selectedIds, node.id], node.id);
    } else if (!selectedIds.includes(node.id)) {
      setSelectedId(node.id);
    } else {
      setSelectedIdState(node.id);
    }
    setSelectedEdgeId(null);
    if (isLayerLocked(node)) {
      showNotice("卡片已锁定，点顶栏锁图标解锁");
      return;
    }
    cancelViewportAnim();
    setLayoutAnimating(false);
    setDraggingId(node.id);
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* pointer already released */
      }
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Drag set: the whole multi-selection, plus frame members (locked layers stay).
    const baseIds =
      selectedIds.includes(node.id) || e.shiftKey || e.metaKey || e.ctrlKey
        ? [...new Set([...selectedIds, node.id])]
        : [node.id];
    const dragIdSet = new Set(baseIds);
    for (const id of baseIds) {
      const n = nodeById.get(id);
      if (n?.kind === "frame") {
        for (const m of frameMembers(n, nodes)) dragIdSet.add(m.id);
      }
    }
    const dragIds = [...dragIdSet].filter((id) => {
      const n = nodeById.get(id);
      return n != null && !isLayerLocked(n);
    });
    const startPositions: Record<
      number,
      { x: number; y: number; w: number; h: number }
    > = {};
    for (const id of dragIds) {
      const n = nodeById.get(id);
      if (n) startPositions[id] = { x: n.x, y: n.y, w: n.w, h: n.h };
    }
    dragRef.current = {
      type: "node",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewport: viewport,
      nodeId: node.id,
      startNode: { x: node.x, y: node.y, w: node.w, h: node.h },
      dragIds,
      startPositions,
      baseSelection: selectedIds,
      additive: false,
      moved: false,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      lastMoveAt: performance.now(),
      velX: 0,
      velY: 0,
      autoDx: 0,
      autoDy: 0,
    };
    startLongPress(e, node);
    // No auto bring-to-front: layer order is explicit (top bar /
    // layer list), like Figma — clicking must not reshuffle z.
  };

  const onResizePointerDown = (
    e: ReactPointerEvent<HTMLDivElement>,
    node: CanvasNode,
  ) => {
    e.stopPropagation();
    if (handToolRef.current || spaceDownRef.current || e.button === 1) {
      const canvas = canvasRef.current;
      if (canvas) {
        try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      }
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      startPan(e);
      return;
    }
    if (isLayerLocked(node)) {
      showNotice("卡片已锁定，先解锁再调整大小");
      return;
    }
    cancelViewportAnim();
    setLayoutAnimating(false);
    setDraggingId(node.id);
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragRef.current = {
      type: "resize",
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewport: viewport,
      nodeId: node.id,
      startNode: { x: node.x, y: node.y, w: node.w, h: node.h },
      dragIds: [node.id],
      startPositions: {
        [node.id]: { x: node.x, y: node.y, w: node.w, h: node.h },
      },
      baseSelection: selectedIds,
      additive: false,
      moved: false,
      lastClientX: e.clientX,
      lastClientY: e.clientY,
      lastMoveAt: performance.now(),
      velX: 0,
      velY: 0,
      autoDx: 0,
      autoDy: 0,
    };
  };

  /** Alignment + spacing snapping: adjust a drag delta so moving
   *  edges/centres line up with other cards, or the gap to a neighbour
   *  lands on a common spacing (8/16/24/32/40/48/64). Returns guide
   *  lines with labels plus live gap measurements to nearest
   *  neighbours, Figma-style. */
  const snapDelta = (
    drag: NonNullable<typeof dragRef.current>,
    rawDx: number,
    rawDy: number,
  ): {
    dx: number; dy: number;
    guideX: number | null; guideY: number | null;
    labelX: string | null; labelY: string | null;
    atX: number; atY: number;
    measures: { x1: number; y1: number; x2: number; y2: number; label: string; vertical: boolean }[];
  } => {
    const positions = Object.values(drag.startPositions);
    const empty: {
      dx: number; dy: number; guideX: number | null; guideY: number | null;
      labelX: string | null; labelY: string | null; atX: number; atY: number;
      measures: { x1: number; y1: number; x2: number; y2: number; label: string; vertical: boolean }[];
    } = {
      dx: rawDx, dy: rawDy, guideX: null, guideY: null,
      labelX: null, labelY: null, atX: 0, atY: 0, measures: [],
    };
    if (positions.length === 0) return empty;
    const minX = Math.min(...positions.map((p) => p.x)) + rawDx;
    const maxX = Math.max(...positions.map((p) => p.x + p.w)) + rawDx;
    const minY = Math.min(...positions.map((p) => p.y)) + rawDy;
    const maxY = Math.max(...positions.map((p) => p.y + p.h)) + rawDy;
    const anchorsX = [minX, (minX + maxX) / 2, maxX];
    const anchorsY = [minY, (minY + maxY) / 2, maxY];
    const threshold = 8 / drag.startViewport.k;
    const dragSet = new Set(drag.dragIds);
    const best: {
      x: { adjust: number; guide: number; label: string } | null;
      y: { adjust: number; guide: number; label: string } | null;
    } = { x: null, y: null };
    const considerX = (adjust: number, guide: number, label: string) => {
      if (Math.abs(adjust) <= threshold && (!best.x || Math.abs(adjust) < Math.abs(best.x.adjust))) {
        best.x = { adjust, guide, label };
      }
    };
    const considerY = (adjust: number, guide: number, label: string) => {
      if (Math.abs(adjust) <= threshold && (!best.y || Math.abs(adjust) < Math.abs(best.y.adjust))) {
        best.y = { adjust, guide, label };
      }
    };
    for (const o of nodes) {
      if (dragSet.has(o.id)) continue;
      for (const cand of [o.x, o.x + o.w / 2, o.x + o.w]) {
        for (const anchor of anchorsX) considerX(cand - anchor, cand, "对齐");
      }
      for (const cand of [o.y, o.y + o.h / 2, o.y + o.h]) {
        for (const anchor of anchorsY) considerY(cand - anchor, cand, "对齐");
      }
      // Spacing snap: neighbour on the same row/column band.
      const rowOverlap = o.y < maxY && o.y + o.h > minY;
      const colOverlap = o.x < maxX && o.x + o.w > minX;
      if (rowOverlap) {
        for (const gap of SNAP_GAPS) {
          considerX(o.x + o.w + gap - minX, o.x + o.w, `间距 ${gap}`);
          considerX(o.x - gap - maxX, o.x, `间距 ${gap}`);
        }
      }
      if (colOverlap) {
        for (const gap of SNAP_GAPS) {
          considerY(o.y + o.h + gap - minY, o.y + o.h, `间距 ${gap}`);
          considerY(o.y - gap - maxY, o.y, `间距 ${gap}`);
        }
      }
    }
    const dx = rawDx + (best.x?.adjust ?? 0);
    const dy = rawDy + (best.y?.adjust ?? 0);
    const bx1 = minX + (best.x?.adjust ?? 0);
    const bx2 = maxX + (best.x?.adjust ?? 0);
    const by1 = minY + (best.y?.adjust ?? 0);
    const by2 = maxY + (best.y?.adjust ?? 0);
    // Live gap measurements to the nearest neighbour on each side.
    const measures: typeof empty.measures = [];
    const near: {
      left: { gap: number; edge: number; midY: number } | null;
      right: { gap: number; edge: number; midY: number } | null;
      top: { gap: number; edge: number; midX: number } | null;
      bottom: { gap: number; edge: number; midX: number } | null;
    } = { left: null, right: null, top: null, bottom: null };
    for (const o of nodes) {
      if (dragSet.has(o.id)) continue;
      const rowOverlap = o.y < by2 && o.y + o.h > by1;
      const colOverlap = o.x < bx2 && o.x + o.w > bx1;
      if (rowOverlap) {
        const midY = (Math.max(o.y, by1) + Math.min(o.y + o.h, by2)) / 2;
        const gapL = bx1 - (o.x + o.w);
        if (gapL >= 0 && gapL < 480 && (!near.left || gapL < near.left.gap)) near.left = { gap: gapL, edge: o.x + o.w, midY };
        const gapR = o.x - bx2;
        if (gapR >= 0 && gapR < 480 && (!near.right || gapR < near.right.gap)) near.right = { gap: gapR, edge: o.x, midY };
      }
      if (colOverlap) {
        const midX = (Math.max(o.x, bx1) + Math.min(o.x + o.w, bx2)) / 2;
        const gapT = by1 - (o.y + o.h);
        if (gapT >= 0 && gapT < 480 && (!near.top || gapT < near.top.gap)) near.top = { gap: gapT, edge: o.y + o.h, midX };
        const gapB = o.y - by2;
        if (gapB >= 0 && gapB < 480 && (!near.bottom || gapB < near.bottom.gap)) near.bottom = { gap: gapB, edge: o.y, midX };
      }
    }
    const { left, right, top, bottom } = near;
    if (left && left.gap > 0.5) measures.push({ x1: left.edge, y1: left.midY, x2: bx1, y2: left.midY, label: `${Math.round(left.gap)}`, vertical: false });
    if (right && right.gap > 0.5) measures.push({ x1: bx2, y1: right.midY, x2: right.edge, y2: right.midY, label: `${Math.round(right.gap)}`, vertical: false });
    if (top && top.gap > 0.5) measures.push({ x1: top.midX, y1: top.edge, x2: top.midX, y2: by1, label: `${Math.round(top.gap)}`, vertical: true });
    if (bottom && bottom.gap > 0.5) measures.push({ x1: bottom.midX, y1: by2, x2: bottom.midX, y2: bottom.edge, label: `${Math.round(bottom.gap)}`, vertical: true });
    return {
      dx, dy,
      guideX: best.x?.guide ?? null,
      guideY: best.y?.guide ?? null,
      labelX: best.x?.label ?? null,
      labelY: best.y?.label ?? null,
      atX: (bx1 + bx2) / 2,
      atY: (by1 + by2) / 2,
      measures,
    };
  };

  const onCanvasPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (connectFromId != null) {
      const rect = canvasRef.current?.getBoundingClientRect();
      setPointerWorld({
        x: (e.clientX - (rect?.left ?? 0) - viewport.x) / viewport.k,
        y: (e.clientY - (rect?.top ?? 0) - viewport.y) / viewport.k,
      });
    }
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pinchRef.current && pointersRef.current.size >= 2) {
      const pts = [...pointersRef.current.values()];
      const [a, b] = pts;
      if (a && b) {
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const rect = canvasRef.current?.getBoundingClientRect();
        const midX = (a.x + b.x) / 2 - (rect?.left ?? 0);
        const midY = (a.y + b.y) / 2 - (rect?.top ?? 0);
        const start = pinchRef.current.startViewport;
        const startMidX = pinchRef.current.mid.x - (rect?.left ?? 0);
        const startMidY = pinchRef.current.mid.y - (rect?.top ?? 0);
        const k = clamp(
          start.k * (dist / Math.max(1, pinchRef.current.dist)),
          0.12,
          2.5,
        );
        const wx = (startMidX - start.x) / start.k;
        const wy = (startMidY - start.y) / start.k;
        setViewport({ k, x: midX - wx * k, y: midY - wy * k });
      }
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    if (
      longPressRef.current &&
      Math.hypot(
        e.clientX - longPressRef.current.x,
        e.clientY - longPressRef.current.y,
      ) > 12
    ) {
      cancelLongPress();
    }
    const now = performance.now();
    const dt = now - drag.lastMoveAt;
    if (dt > 0) {
      const vx = (e.clientX - drag.lastClientX) / dt;
      const vy = (e.clientY - drag.lastClientY) / dt;
      drag.velX = drag.velX * 0.7 + vx * 0.3;
      drag.velY = drag.velY * 0.7 + vy * 0.3;
      drag.lastClientX = e.clientX;
      drag.lastClientY = e.clientY;
      drag.lastMoveAt = now;
    }
    if (drag.type === "pan") {
      setViewport({
        ...drag.startViewport,
        x: drag.startViewport.x + dx,
        y: drag.startViewport.y + dy,
      });
    } else if (drag.type === "marquee") {
      const rect = canvasRef.current?.getBoundingClientRect();
      const startWorld = {
        x: (drag.startClientX - (rect?.left ?? 0) - drag.startViewport.x) /
          drag.startViewport.k,
        y: (drag.startClientY - (rect?.top ?? 0) - drag.startViewport.y) /
          drag.startViewport.k,
      };
      const cur = screenToWorld(e.clientX, e.clientY);
      const box = { x1: startWorld.x, y1: startWorld.y, x2: cur.x, y2: cur.y };
      setMarquee(box);
      const minX = Math.min(box.x1, box.x2);
      const maxX = Math.max(box.x1, box.x2);
      const minY = Math.min(box.y1, box.y2);
      const maxY = Math.max(box.y1, box.y2);
      const hit = nodes
        .filter(
          (n) =>
            n.x < maxX && n.x + n.w > minX && n.y < maxY && n.y + n.h > minY,
        )
        .map((n) => n.id);
      setSelection([...drag.baseSelection, ...hit]);
    } else if (drag.type === "node") {
      applyNodeDrag(e.clientX, e.clientY);
      ensureEdgeScroll();
    } else if (drag.type === "resize" && drag.nodeId != null && drag.startNode) {
      const k = drag.startViewport.k;
      const node = nodeById.get(drag.nodeId);
      const maxW = node?.kind === "frame" ? 3000 : 900;
      const maxH = node?.kind === "frame" ? 3000 : 1100;
      const minW = node?.kind === "text" || node?.kind === "shape" ? 48 : 170;
      const minH = node?.kind === "text" || node?.kind === "shape" ? 32 : 130;
      let w = clamp(drag.startNode.w + dx / k, minW, maxW);
      let h =
        node?.kind === "text"
          ? measureTextHeight(
              node.data.text ?? "",
              w,
              textStyleOf(node.data),
            )
          : clamp(drag.startNode.h + dy / k, minH, maxH);
      // Snap the right/bottom edges to neighbouring cards.
      const threshold = 8 / k;
      let guideX: number | null = null;
      let guideY: number | null = null;
      for (const o of nodes) {
        if (o.id === drag.nodeId) continue;
        for (const cand of [o.x, o.x + o.w / 2, o.x + o.w]) {
          if (Math.abs(drag.startNode.x + w - cand) <= threshold) {
            w = cand - drag.startNode.x;
            guideX = cand;
          }
        }
        for (const cand of [o.y, o.y + o.h / 2, o.y + o.h]) {
          if (Math.abs(drag.startNode.y + h - cand) <= threshold) {
            h = cand - drag.startNode.y;
            guideY = cand;
          }
        }
      }
      setSnapGuides({
        x: guideX, y: guideY,
        labelX: guideX != null ? "对齐" : null,
        labelY: guideY != null ? "对齐" : null,
        atX: drag.startNode.x + w, atY: drag.startNode.y + h, measures: [],
      });
      setOverrides((prev) => ({
        ...prev,
        [drag.nodeId as number]: {
          x: drag.startNode!.x,
          y: drag.startNode!.y,
          w: Math.round(clamp(w, minW, maxW)),
          h: Math.round(clamp(h, minH, maxH)),
        },
      }));
    }
  };

  const endPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    stopEdgeScroll();
    if (longPressRef.current?.fired) {
      setPanning(false);
      cancelLongPress();
      pointersRef.current.delete(e.pointerId);
      if (pointersRef.current.size < 2) pinchRef.current = null;
      if (pointersRef.current.size === 0) setDraggingId(null);
      return;
    }
    cancelLongPress();
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 0) setDraggingId(null);
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setPanning(false);
    setSnapGuides({ x: null, y: null, labelX: null, labelY: null, atX: 0, atY: 0, measures: [] });
    if (drag.type === "marquee") {
      setMarquee(null);
      if (!drag.moved && !drag.additive) {
        setSelectedId(null);
        setSelectedEdgeId(null);
        setConnectFromId(null);
      }
      return;
    }
    if (drag.type === "pan" && !drag.moved && !drag.viaHand) {
      setSelectedId(null);
      setSelectedEdgeId(null);
      setConnectFromId(null);
    }
    if (
      drag.type === "pan" &&
      drag.moved &&
      !prefersReducedMotion() &&
      performance.now() - drag.lastMoveAt < 90
    ) {
      let vx = clamp(drag.velX, -2.2, 2.2);
      let vy = clamp(drag.velY, -2.2, 2.2);
      if (Math.hypot(vx, vy) > 0.25) {
        let last = performance.now();
        const step = () => {
          const now = performance.now();
          const dt = Math.min(50, now - last);
          last = now;
          const decay = Math.exp(-dt / 190);
          vx *= decay;
          vy *= decay;
          setViewport((v) => ({ ...v, x: v.x + vx * dt, y: v.y + vy * dt }));
          if (Math.hypot(vx, vy) <= 0.02) cancelViewportAnim();
        };
        viewportAnimRef.current = window.setInterval(step, 16);
      }
    }
    if ((drag.type === "node" || drag.type === "resize") && drag.moved) {
      const updates = drag.dragIds.flatMap((id) => {
        const o = overrides[id];
        return o ? [{ id, x: o.x, y: o.y, w: o.w, h: o.h }] : [];
      });
      if (updates.length === 1 && updates[0]) {
        updateNode.mutate(updates[0]);
      } else if (updates.length > 1) {
        batchUpdateNodes.mutate({ updates });
      }
    }
  };

  const pickImageFor = useCallback(
    (nodeId: number | null) => {
      uploadTargetRef.current = nodeId;
      fileInputRef.current?.click();
    },
    [],
  );

  const onFileChosen = async (
    file: File,
    opts?: { spot?: { x: number; y: number }; quiet?: boolean },
  ): Promise<boolean> => {
    if (!file.type.startsWith("image/") && classifyImportFile(file.name, file.type) !== "image") {
      if (!opts?.quiet) showNotice("请选择图片文件");
      return false;
    }
    try {
      const processed = await processImageFile(file);
      const { dataBase64, mimeType } = processed;
      if (processed.note && !opts?.quiet) showNotice(`${processed.note}正在上传…`);
      let target = uploadTargetRef.current;
      if (target == null) {
        if (activeBoardId == null) return false;
        const meta = KIND_META.image;
        const centre = opts?.spot ?? uploadSpotRef.current;
        const spot = centre
          ? { x: centre.x - meta.w / 2, y: centre.y - meta.h / 2 }
          : findFreeSpot(meta.w, meta.h, centerWorld());
        uploadSpotRef.current = null;
        if (!opts?.quiet) revealSpot(spot.x, spot.y, meta.w, meta.h);
        const { node } = await api.createNode({
          boardId: activeBoardId,
          kind: "image",
          title: file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "参考图",
          x: Math.round(spot.x),
          y: Math.round(spot.y),
          w: meta.w,
          h: meta.h,
          color: meta.color,
          data: {},
        });
        target = node.id;
        setSelectedId(node.id);
        markFreshNode(node.id);
        invalidateBoard();
      }
      uploadImage.mutate({
        nodeId: target,
        dataBase64,
        mimeType,
        thumbBase64: processed.thumbBase64,
        thumbMimeType: processed.thumbMimeType,
      });
      return true;
    } catch {
      if (!opts?.quiet) showNotice("读取图片失败，请换一张试试");
      return false;
    } finally {
      uploadTargetRef.current = null;
    }
  };

  const linkedCharactersOf = useCallback(
    (shotId: number): CanvasNode[] => {
      const ids = new Set<number>();
      for (const e of edges) {
        if (e.fromId === shotId) ids.add(e.toId);
        if (e.toId === shotId) ids.add(e.fromId);
      }
      return [...ids]
        .map((id) => nodeById.get(id))
        .filter(
          (n): n is CanvasNode =>
            n != null && (n.kind === "character" || n.kind === "subject"),
        );
    },
    [edges, nodeById],
  );

  const linkedAudioOf = useCallback(
    (shotId: number): CanvasNode[] => linkedOfKind(nodes, edges, shotId, ["audio"]),
    [nodes, edges],
  );

  const linkedPromptsOf = useCallback(
    (shotId: number): CanvasNode[] => {
      const ids = new Set<number>();
      for (const e of edges) {
        if (e.fromId === shotId) ids.add(e.toId);
        if (e.toId === shotId) ids.add(e.fromId);
      }
      return [...ids]
        .map((id) => nodeById.get(id))
        .filter((n): n is CanvasNode => n != null && n.kind === "prompt");
    },
    [edges, nodeById],
  );

  const copyNodePack = useCallback(
    async (node: CanvasNode) => {
      let text = "";
      if (node.kind === "character" || node.kind === "subject")
        text = characterPack(node.title, node.data);
      else if (node.kind === "audio")
        text = [audioLabel(node), stripLeadingTitle(node.data.note, node.title).trim(), node.data.transcript].filter(Boolean).join("\n");
      else if (node.kind === "shape") text = node.data.label || node.title;
      else if (node.kind === "shot")
        text = shotVideoPrompt(
          node,
          linkedCharactersOf(node.id),
          linkedPromptsOf(node.id),
          frameTitlesOf(node, nodes),
        );
      else if (node.kind === "frame") {
        const members = frameMembers(node, nodes);
        text = [
          `分组：${node.title || "未命名"}（${members.length} 张卡）`,
          ...members.map(
            (m) => `- ${KIND_META[m.kind].label}：${m.title || "未命名"}`,
          ),
        ].join("\n");
      }
      else if (node.kind === "prompt")
        text = [stripLeadingTitle(node.data.prompt, node.title).trim(), node.data.negative && `负面：${node.data.negative}`, node.data.params]
          .filter(Boolean)
          .join("\n");
      else if (node.kind === "ipadapter" || node.kind === "instantid")
        text = adapterPack(node);
      else text = summaryLines(node).join("\n") || node.title;
      if (!text.trim()) {
        showNotice("这张卡还是空的，先填点内容");
        return;
      }
      showNotice((await copyText(text)) ? "已复制，去粘贴到生成工具吧" : "复制失败，请手动选中文字复制");
    },
    [linkedCharactersOf, linkedPromptsOf, nodes, showNotice],
  );

  const exportMarkdown = useCallback(
    async (scope?: ExportScope) => {
      if (!activeBoard) return;
      const useNodes = scope?.nodes ?? nodes;
      const useEdges = scope?.edges ?? edges;
      if (useNodes.length === 0) {
        showNotice("画布还是空的，先建一张卡再导出");
        return;
      }
      const baseName = scope
        ? `${activeBoard.name}-${scope.label}`
        : activeBoard.name;
      const filename = exportFileName(baseName, "人物资产包", "md");
      const result = await saveTextFile(
        buildMarkdownPack(baseName, useNodes, linkedCharactersOf, undefined, useEdges),
        filename,
        "text/markdown;charset=utf-8",
      );
      showNotice(saveNoticeText(result));
    },
    [activeBoard, nodes, edges, linkedCharactersOf, showNotice],
  );

  const exportWorkflow = useCallback(async (scope?: ExportScope) => {
    if (!activeBoard) return;
    const useNodes = scope?.nodes ?? nodes;
    const useEdges = scope?.edges ?? edges;
    const baseName = scope ? `${activeBoard.name}-${scope.label}` : activeBoard.name;
    const workflow = buildComfyWorkflow(baseName, useNodes, useEdges);
    const filename = exportFileName(baseName, "ComfyUI工作流", "json");
    const result = await saveTextFile(
      JSON.stringify(workflow, null, 2),
      filename,
      "application/json;charset=utf-8",
    );
    const adapterCount = useNodes.filter(
      (n) => n.kind === "ipadapter" || n.kind === "instantid",
    ).length;
    showNotice(
      saveNoticeText(
        result,
        adapterCount > 0
          ? "拖进 ComfyUI 导入，记得改底模和参考图"
          : "基础文生图管线；加 IP-Adapter / InstantID 节点后会串进管线",
      ),
    );
  }, [activeBoard, nodes, edges, showNotice]);

  const exportCsv = useCallback(async (scope?: ExportScope) => {
    if (!activeBoard) return;
    const useNodes = scope?.nodes ?? nodes;
    const baseName = scope ? `${activeBoard.name}-${scope.label}` : activeBoard.name;
    if (useNodes.length === 0) {
      showNotice("画布还是空的，先建一张卡再导出");
      return;
    }
    const filename = exportFileName(baseName, "资产清单", "csv");
    const result = await saveTextFile(
      buildCsv(useNodes, linkedCharactersOf),
      filename,
      "text/csv;charset=utf-8",
    );
    showNotice(saveNoticeText(result, `共 ${useNodes.length} 张卡`));
  }, [activeBoard, nodes, linkedCharactersOf, showNotice]);

  const exportStoryboard = useCallback(async () => {
    if (!activeBoard) return;
    const shots = sortedShots(nodes);
    if (shots.length === 0) {
      showNotice("还没有镜头卡，先建镜头再导出分镜表");
      return;
    }
    const filename = exportFileName(activeBoard.name, "分镜表", "csv");
    const result = await saveTextFile(
      buildStoryboardCsv(nodes, linkedCharactersOf, linkedPromptsOf, edges),
      filename,
      "text/csv;charset=utf-8",
    );
    const totalSec = shots.reduce(
      (sum, s) => sum + parseDurationSeconds(s.data.duration),
      0,
    );
    showNotice(
      saveNoticeText(
        result,
        `${shots.length} 镜${totalSec > 0 ? `，总时长约 ${totalSec} 秒` : ""}`,
      ),
    );
  }, [activeBoard, nodes, linkedCharactersOf, linkedPromptsOf, showNotice]);

  const exportShotPack = useCallback(async () => {
    if (!activeBoard) return;
    const shots = sortedShots(nodes);
    if (shots.length === 0) {
      showNotice("还没有镜头卡，先建镜头再导出逐镜提示词包");
      return;
    }
    const filename = exportFileName(activeBoard.name, "逐镜提示词包", "txt");
    const result = await saveTextFile(
      buildShotPromptPack(
        activeBoard.name,
        nodes,
        linkedCharactersOf,
        linkedPromptsOf,
        edges,
      ),
      filename,
      "text/plain;charset=utf-8",
    );
    showNotice(saveNoticeText(result, "按镜号逐段粘贴到视频工具"));
  }, [activeBoard, nodes, linkedCharactersOf, linkedPromptsOf, showNotice]);

  const exportSubtitles = useCallback(async () => {
    if (!activeBoard) return;
    const shots = editShotsOf(nodes, edges, linkedCharactersOf);
    const ranges = shotTimeRanges(shots.map((x) => x.durationSec));
    const cues = shots.flatMap((x, i) => {
      const text = (x.data.dialogue ?? "").trim();
      if (!text) return [];
      const r = ranges[i]!;
      const linkedVoice = x.audios.find((a) => (a.data.speaker ?? "").trim());
      return [{ start: r.start, end: r.end, text, speaker: linkedVoice?.data.speaker?.trim() }];
    });
    if (cues.length === 0) {
      showNotice("还没有带台词的镜头，先给镜头填台词再导出字幕");
      return;
    }
    const filename = exportFileName(activeBoard.name, "字幕", "srt");
    const result = await saveTextFile(buildSrt(cues), filename, "text/plain;charset=utf-8");
    showNotice(saveNoticeText(result, `${cues.length} 条字幕，按镜头时长对齐`));
  }, [activeBoard, nodes, edges, linkedCharactersOf, showNotice]);

  const exportEditList = useCallback(async () => {
    if (!activeBoard) return;
    const shots = editShotsOf(nodes, edges, linkedCharactersOf);
    if (shots.length === 0) {
      showNotice("还没有镜头卡，先建镜头再导出剪辑清单");
      return;
    }
    const filename = exportFileName(activeBoard.name, "剪辑清单", "txt");
    const result = await saveTextFile(
      buildEditList(activeBoard.name, shots),
      filename,
      "text/plain;charset=utf-8",
    );
    showNotice(saveNoticeText(result, "视频/字幕/音频三轨，按时间码在剪映里对齐"));
  }, [activeBoard, nodes, edges, linkedCharactersOf, showNotice]);

  const exportQcReport = useCallback(async () => {
    if (!activeBoard) return;
    const shots = editShotsOf(nodes, edges, linkedCharactersOf);
    if (shots.length === 0) {
      showNotice("还没有镜头卡，先建镜头再导出质检报告");
      return;
    }
    const filename = exportFileName(activeBoard.name, "质检报告", "md");
    const result = await saveTextFile(
      buildQcReport(activeBoard.name, shots),
      filename,
      "text/markdown;charset=utf-8",
    );
    const missing = shots.reduce((sum, x) => sum + qcSummary(x.checks).missing, 0);
    showNotice(
      saveNoticeText(result, missing > 0 ? `还有 ${missing} 项缺失要补` : "核心检查都齐了"),
    );
  }, [activeBoard, nodes, edges, linkedCharactersOf, showNotice]);

  const exportProjectJson = useCallback(async (scope?: ExportScope) => {
    if (!activeBoard) return;
    const useNodes = scope?.nodes ?? nodes;
    const useEdges = scope?.edges ?? edges;
    const baseName = scope ? `${activeBoard.name}-${scope.label}` : activeBoard.name;
    if (useNodes.length === 0) {
      showNotice("画布还是空的，先建一张卡再导出");
      return;
    }
    const filename = exportFileName(baseName, "项目数据", "json");
    const result = await saveTextFile(
      JSON.stringify(buildProjectData(baseName, useNodes, useEdges), null, 2),
      filename,
      "application/json;charset=utf-8",
    );
    showNotice(
      saveNoticeText(result, "在导出菜单里选「导入项目 JSON」可恢复"),
    );
  }, [activeBoard, nodes, edges, showNotice]);

  /* UI 设计代码导出（顶层导出菜单）：选中即范围——选中 UI
     画板导出该画板（多选只导选中的画板），选中图片卡导出这张图的
     PNG / HTML 图片页，选中其它卡不偷换成别的画板；没选中才导出
     全部画板。单画板单文件，多画板打包 ZIP、每画板一个文件夹。
     代码可编辑：语义化标签、CSS 变量令牌、组件注释（见 lib/ui-design）。 */
  const uiFrameNodes = useMemo(() => nodes.filter((n) => n.kind === "ui"), [nodes]);
  const exportSelection = useMemo(
    () =>
      selectedIds
        .map((id) => nodeById.get(id))
        .filter((n): n is CanvasNode => n != null),
    [selectedIds, nodeById],
  );
  const codeTarget = useMemo(
    () => resolveCodeExportTarget(exportSelection, uiFrameNodes),
    [exportSelection, uiFrameNodes],
  );
  const selectedUiFrame =
    codeTarget.mode === "selected-ui" && codeTarget.frames.length === 1
      ? (codeTarget.frames[0] ?? null)
      : null;
  const exportSelectedImageHtml = useCallback(
    async (node: CanvasNode) => {
      if (!activeBoard || exportBusy || !node.imageUrl) return;
      const base = sanitizeFileBase(node.title || "视觉稿", "视觉稿");
      const filename = `${base}.html`;
      const target = await requestSaveTarget(filename);
      if (target.kind === "cancelled") {
        showNotice(saveNoticeText({ status: "cancelled", filename }));
        return;
      }
      setExportBusy("uicode");
      try {
        const res = await fetch(node.imageUrl);
        if (!res.ok) throw new Error("fetch failed");
        const blob = await res.blob();
        const mime = blob.type.startsWith("image/") ? blob.type : "image/png";
        const html = buildImagePageHtml({
          title: node.title || "视觉稿",
          boardName: activeBoard.name,
          imageDataUrl: `data:${mime};base64,${await blobToBase64(blob)}`,
        });
        const result = await saveTextFile(
          html,
          filename,
          "text/html;charset=utf-8",
          target,
        );
        showNotice(
          saveNoticeText(result, `已导出选中卡「${node.title || "视觉稿"}」的图片页，图片内嵌、离线可看`),
        );
      } catch {
        showNotice("导出选中卡图片页失败，请再试一次");
      } finally {
        setExportBusy(null);
      }
    },
    [activeBoard, exportBusy, showNotice],
  );
  const exportUiCode = useCallback(
    async (kind: "html" | "react" | "tokens" | "design" | "package") => {
      if (!activeBoard || exportBusy) return;
      if (codeTarget.mode === "selected-lottie") {
        showNotice(
          `已选中「${codeTarget.node.title || "Lottie 动画"}」（Lottie 卡），用菜单里的「选中卡 Lottie JSON / HTML 播放页」导出；取消选中可导出全部画板代码`,
        );
        return;
      }
      if (codeTarget.mode === "selected-image") {
        if (kind === "html") {
          await exportSelectedImageHtml(codeTarget.node);
        } else {
          showNotice(
            `已选中「${codeTarget.node.title || "视觉稿"}」（图片卡），只能导出这张图的 PNG / HTML 图片页；取消选中可导出全部画板代码`,
          );
        }
        return;
      }
      if (codeTarget.mode === "blocked") {
        showNotice(codeTarget.reason);
        return;
      }
      const targets = codeTarget.frames;
      if (targets.length === 0) {
        showNotice("还没有 UI 画板，先在左侧更多工具里建一张 UI 设计卡");
        return;
      }
      const frames = targets.map((node) => {
        const design = parseDesign(node.data.uiDesign);
        return { node, design: { ...design, name: node.title || design.name } };
      });
      const single = frames.length === 1 ? frames[0] : undefined;
      const enc = new TextEncoder();
      try {
        if (single && kind !== "package") {
          const base = sanitizeFileBase(single.design.name, "UI设计");
          const file =
            kind === "html"
              ? { name: `${base}.html`, content: exportUiHtml(single.design), mime: "text/html;charset=utf-8", hint: "双击浏览器预览，改 :root 变量换主题" }
              : kind === "react"
                ? { name: `${base}.tsx`, content: exportUiReact(single.design), mime: "text/plain;charset=utf-8", hint: "引入同菜单导出的 tokens.css 后接入项目" }
                : kind === "tokens"
                  ? { name: `${base}-tokens.css`, content: exportUiTokens(single.design), mime: "text/css;charset=utf-8", hint: ":root 变量，并入全局样式" }
                  : { name: `${base}-design.json`, content: toSkillDesignJson(single.design), mime: "application/json;charset=utf-8", hint: "ui-designer 格式，可被 Agent 读写" };
          const result = await saveTextFile(file.content, file.name, file.mime);
          showNotice(saveNoticeText(result, file.hint));
          return;
        }
        // 多画板（或代码包）：ZIP，每画板一个文件夹。
        const usedFolders = new Set<string>();
        const entries: ZipEntry[] = [];
        for (const { design } of frames) {
          let folder = sanitizeFileBase(design.name, "UI设计");
          let suffix = 2;
          while (usedFolders.has(folder)) folder = `${sanitizeFileBase(design.name, "UI设计")}-${suffix++}`;
          usedFolders.add(folder);
          const files =
            kind === "package"
              ? codeExportFiles(design, folder)
              : kind === "html"
                ? [{ name: "index.html", content: exportUiHtml(design) }]
                : kind === "react"
                  ? [
                      { name: `${folder}.tsx`, content: exportUiReact(design) },
                      { name: "tokens.css", content: exportUiTokens(design) },
                    ]
                  : kind === "tokens"
                    ? [{ name: "tokens.css", content: exportUiTokens(design) }]
                    : [{ name: "design.json", content: toSkillDesignJson(design) }];
          for (const f of files) entries.push({ name: `${folder}/${f.name}`, data: enc.encode(f.content) });
        }
        const label = kind === "package" ? "UI代码包" : kind === "html" ? "UI代码-HTML" : kind === "react" ? "UI代码-React" : kind === "tokens" ? "UI设计令牌" : "UI设计源";
        // Filename carries the frame name(s) so a wrong-card export
        // is visible before the file is even opened.
        const filename = single
          ? `${sanitizeFileBase(single.design.name, "UI设计")}-${label}-${exportStamp()}.zip`
          : exportFileName(activeBoard.name, label, "zip");
        const target = await requestSaveTarget(filename);
        if (target.kind === "cancelled") {
          showNotice(saveNoticeText({ status: "cancelled", filename }));
          return;
        }
        setExportBusy("uicode");
        const result = await saveBlob(makeZipBlob(entries), filename, target);
        showNotice(saveNoticeText(result, `${frames.length} 个画板，每画板一个文件夹，代码可直接编辑`));
      } catch {
        showNotice("导出代码失败，请再试一次");
      } finally {
        setExportBusy(null);
      }
    },
    [activeBoard, exportBusy, codeTarget, exportSelectedImageHtml, showNotice],
  );

  const exportCanvasPng = useCallback(async (scope?: ExportScope) => {
    if (!activeBoard || exportBusy) return;
    const useNodes = scope?.nodes ?? nodes;
    const useEdges = scope?.edges ?? edges;
    const baseName = scope ? `${activeBoard.name}-${scope.label}` : activeBoard.name;
    if (useNodes.length === 0) {
      showNotice("画布还是空的，先建一张卡再导出");
      return;
    }
    const filename = exportFileName(baseName, "画布", "png");
    const target = await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      showNotice(saveNoticeText({ status: "cancelled", filename }));
      return;
    }
    setExportBusy("png");
    showNotice("正在生成画布图片…");
    try {
      const blob = await renderCanvasPng(baseName, useNodes, useEdges);
      const result = await saveBlob(blob, filename, target);
      showNotice(saveNoticeText(result));
    } catch (e) {
      showNotice(e instanceof Error ? e.message : "生成图片失败，请再试一次");
    } finally {
      setExportBusy(null);
    }
  }, [activeBoard, nodes, edges, exportBusy, showNotice]);

  const exportZip = useCallback(
    async (scope?: ExportScope, opts?: { directDownload?: boolean }) => {
    if (!activeBoard || exportBusy) return;
    const useNodes = scope?.nodes ?? nodes;
    const useEdges = scope?.edges ?? edges;
    const baseName = scope ? `${activeBoard.name}-${scope.label}` : activeBoard.name;
    if (useNodes.length === 0) {
      showNotice("画布还是空的，先建一张卡再导出");
      return;
    }
    const filename = exportFileName(baseName, "资产包", "zip");
    const target: SaveTarget = opts?.directDownload
      ? { kind: "download" }
      : await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      showNotice(saveNoticeText({ status: "cancelled", filename }));
      return;
    }
    setExportBusy("zip");
    try {
      const enc = new TextEncoder();
      const imageNodes = useNodes.filter((n) => n.imageUrl);
      const imageEntries: ZipEntry[] = [];
      const imageFileByNodeId = new Map<number, string>();
      const usedNames = new Set<string>();
      let failed = 0;
      for (let i = 0; i < imageNodes.length; i++) {
        const node = imageNodes[i];
        if (!node) continue;
        showNotice(`正在打包图片 ${i + 1}/${imageNodes.length}…`);
        try {
          const res = await fetch(node.imageUrl ?? "");
          if (!res.ok) throw new Error("fetch failed");
          const bytes = new Uint8Array(await res.arrayBuffer());
          const isAudio = node.kind === "audio";
          const isLottie = node.kind === "lottie";
          const folder = isLottie ? "lottie" : isAudio ? "audio" : "images";
          const ext = isLottie
            ? "json"
            : isAudio
              ? ((node.data.fileName ?? "").split(".").pop() || "mp3").toLowerCase().replace(/[^a-z0-9]/g, "") || "mp3"
              : imageExt(res.headers.get("content-type") ?? "", node.imageUrl ?? "");
          const base = `${String(i + 1).padStart(2, "0")}-${sanitizeFileBase(node.title || KIND_META[node.kind].label, isLottie ? "Lottie动画" : isAudio ? "音频" : "图片")}`;
          let name = `${folder}/${base}.${ext}`;
          let suffix = 2;
          while (usedNames.has(name)) {
            name = `${folder}/${base}-${suffix}.${ext}`;
            suffix++;
          }
          usedNames.add(name);
          imageEntries.push({ name, data: bytes });
          imageFileByNodeId.set(node.id, name);
        } catch {
          failed++;
        }
      }
      const stamp = exportStamp();
      const readme = [
        `${baseName} · 资产包`,
        `导出日期：${stamp}`,
        "",
        "内容：",
        `- images/ + audio/ + lottie/：${imageEntries.length} 个卡片图片/音频/Lottie 动画文件（按卡片名命名）`,
        "- 人物资产包.md：人物、参考图、镜头、提示词与适配器参数汇总",
        "- 提示词.txt：可直接粘贴到生成工具的提示词",
        "- 资产清单.csv：卡片台账，可用 Excel 打开",
        "- 项目数据.json：卡片、位置与连线备份",
        "- ComfyUI工作流.json：拖进 ComfyUI 导入的工作流",
        ...(useNodes.some((n) => n.kind === "shot")
          ? [
              "- 分镜表.csv：按镜号排的镜头表（时长/景别/机位/运镜/光线/节拍/台词/音效/首尾帧/质检）",
              "- 逐镜提示词.txt：按镜号逐段粘贴到视频生成工具（按目标模型格式）",
              "- 字幕.srt：按镜头时长对齐的字幕",
              "- 剪辑清单.txt：视频/字幕/音频三轨时间码，剪映里逐轨对齐",
              "- 质检报告.md：逐镜检查与结论",
            ]
          : []),
        "",
        "恢复项目：回到无限画布工作台，点右上角「导出」→「导入项目 JSON」，选项目数据.json。",
        "图片不随 JSON 恢复，导入后按 images/ 里的文件名把图片重新上传到对应卡片。",
        ...(failed > 0
          ? ["", `注意：有 ${failed} 张图片打包失败，回到画布确认图片能打开后再导出一次。`]
          : []),
      ].join("\n");
      const textEntries: ZipEntry[] = [
        { name: "说明.txt", data: enc.encode(readme) },
        {
          name: "人物资产包.md",
          data: enc.encode(
            buildMarkdownPack(
              baseName,
              useNodes,
              linkedCharactersOf,
              imageFileByNodeId,
              useEdges,
            ),
          ),
        },
        {
          name: "提示词.txt",
          data: enc.encode(
            buildPromptsText(baseName, useNodes, linkedCharactersOf),
          ),
        },
        {
          name: "资产清单.csv",
          data: enc.encode(buildCsv(useNodes, linkedCharactersOf)),
        },
        {
          name: "项目数据.json",
          data: enc.encode(
            JSON.stringify(
              buildProjectData(baseName, useNodes, useEdges, imageFileByNodeId),
              null,
              2,
            ),
          ),
        },
        ...(useNodes.some((n) => n.kind === "shot")
          ? [
              {
                name: "分镜表.csv",
                data: enc.encode(
                  buildStoryboardCsv(useNodes, linkedCharactersOf, linkedPromptsOf, useEdges),
                ),
              },
              {
                name: "逐镜提示词.txt",
                data: enc.encode(
                  buildShotPromptPack(
                    baseName,
                    useNodes,
                    linkedCharactersOf,
                    linkedPromptsOf,
                    useEdges,
                  ),
                ),
              },
              ...(() => {
                const editShots = editShotsOf(useNodes, useEdges, linkedCharactersOf);
                const ranges = shotTimeRanges(editShots.map((x) => x.durationSec));
                const cues = editShots.flatMap((x, i) => {
                  const text = (x.data.dialogue ?? "").trim();
                  if (!text) return [];
                  const r = ranges[i]!;
                  return [{ start: r.start, end: r.end, text }];
                });
                return [
                  ...(cues.length
                    ? [{ name: "字幕.srt", data: enc.encode(buildSrt(cues)) }]
                    : []),
                  {
                    name: "剪辑清单.txt",
                    data: enc.encode(buildEditList(baseName, editShots)),
                  },
                  {
                    name: "质检报告.md",
                    data: enc.encode(buildQcReport(baseName, editShots)),
                  },
                ];
              })(),
            ]
          : []),
        {
          name: "ComfyUI工作流.json",
          data: enc.encode(
            JSON.stringify(buildComfyWorkflow(baseName, useNodes, useEdges), null, 2),
          ),
        },
      ];
      const result = await saveBlob(
        makeZipBlob([...textEntries, ...imageEntries]),
        filename,
        target,
      );
      void api
        .logClientActivity({
          boardId: activeBoard.id,
          action: "导出资产包",
          detail: result.filename,
        })
        .catch(() => undefined);
      showNotice(
        saveNoticeText(
          result,
          failed > 0
            ? `但有 ${failed} 张图片没打包成功`
            : `含 ${imageEntries.length} 张图片`,
        ),
      );
    } catch {
      showNotice("打包失败，请再试一次");
    } finally {
      setExportBusy(null);
    }
    },
    [activeBoard, nodes, edges, exportBusy, linkedCharactersOf, linkedPromptsOf, showNotice],
  );

  // Automatic backup: when the board changed since the last backup
  // and the interval has passed, download an asset ZIP to the device.
  const autoBackupRef = useRef(autoBackup);
  autoBackupRef.current = autoBackup;
  useEffect(() => {
    const check = () => {
      const cfg = autoBackupRef.current;
      if (!cfg.enabled || readOnly || exportBusy) return;
      if (activeBoardId == null || nodes.length === 0) return;
      const key = `${activeBoardId}:${boardStateKey({ nodes: serverNodes, edges })}`;
      if (key === cfg.lastKey) return;
      if (Date.now() - cfg.lastAt < cfg.intervalMin * 60_000) return;
      saveAutoBackup({ ...cfg, lastAt: Date.now(), lastKey: key });
      logClient(
        "自动备份",
        `「${activeBoard?.name ?? "项目"}」资产包 ZIP 已下载到设备`,
      );
      showNotice("自动备份：正在把资产包 ZIP 下载到你的设备（默认下载文件夹）");
      void exportZip(undefined, { directDownload: true });
    };
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId, nodes.length, exportBusy, readOnly]);

  const onImportFile = useCallback(
    async (file: File) => {
      if (exportBusy) return;
      setExportBusy("import");
      try {
        const parsed: unknown = JSON.parse(await file.text());
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("这个文件不是导出的项目 JSON");
        }
        const root = parsed as Record<string, unknown>;
        if (root.format !== "infinite-canvas-project" || !Array.isArray(root.nodes)) {
          throw new Error("这个文件不是导出的项目 JSON");
        }
        const kinds: Kind[] = [
          "text",
          "character",
          "image",
          "prompt",
          "shot",
          "note",
          "ipadapter",
          "instantid",
          "frame",
          "comment",
          "shape",
          "audio",
          "subject",
          "ui",
          "lottie",
        ];
        const str = (v: unknown, max: number) =>
          typeof v === "string" ? v.slice(0, max) : "";
        const num = (v: unknown, fallback: number) =>
          typeof v === "number" && Number.isFinite(v) ? v : fallback;
        const importNodes = (root.nodes as unknown[])
          .slice(0, 500)
          .flatMap((raw) => {
            if (!raw || typeof raw !== "object") return [];
            const n = raw as Record<string, unknown>;
            const kind = kinds.find((k) => k === n.kind);
            if (!kind || typeof n.id !== "number") return [];
            const data: Record<string, string> = {};
            if (n.data && typeof n.data === "object" && !Array.isArray(n.data)) {
              for (const [k, v] of Object.entries(
                n.data as Record<string, unknown>,
              )) {
                if (typeof v === "string") data[k] = v.slice(0, k === "uiDesign" ? 120000 : 4000);
              }
            }
            return [
              {
                id: Math.trunc(n.id),
                kind,
                title: str(n.title, 80),
                x: num(n.x, 0),
                y: num(n.y, 0),
                w: clamp(num(n.w, 272), 40, 3000),
                h: clamp(num(n.h, 320), 24, 3000),
                z: Math.trunc(num(n.z, 1)),
                color: str(n.color, 20) || "orange",
                data,
              },
            ];
          });
        if (importNodes.length === 0) {
          throw new Error("这个项目 JSON 里没有可导入的卡片");
        }
        const importEdges = (Array.isArray(root.edges) ? root.edges : [])
          .slice(0, 1000)
          .flatMap((raw) => {
            if (!raw || typeof raw !== "object") return [];
            const e = raw as Record<string, unknown>;
            if (typeof e.fromId !== "number" || typeof e.toId !== "number") {
              return [];
            }
            return [
              {
                fromId: Math.trunc(e.fromId),
                toId: Math.trunc(e.toId),
                label: str(e.label, 60),
              },
            ];
          });
        const boardName =
          root.board && typeof root.board === "object"
            ? str((root.board as Record<string, unknown>).name, 60)
            : "";
        const name = boardName || file.name.replace(/\.json$/i, "").slice(0, 60) || "导入的项目";
        const { id, nodeCount } = await api.importBoard({
          name,
          nodes: importNodes,
          edges: importEdges,
        });
        setBoardId(id);
        setSelectedId(null);
        setSelectedEdgeId(null);
        setConnectFromId(null);
        invalidateBoard();
        showNotice(
          `已导入项目「${name}」（${nodeCount} 张卡），图片请按资产包 images 文件夹重新上传`,
        );
      } catch (e) {
        showNotice(
          e instanceof Error ? e.message : "导入失败，请确认是导出的项目 JSON",
        );
      } finally {
        setExportBusy(null);
      }
    },
    [exportBusy, invalidateBoard, showNotice],
  );


  // Batch transparent PNG export: fine-cutout every selected card
  // image (auto tolerance per image) and pack one trimmed PNG per
  // card into a ZIP.
  const exportTransparentZip = useCallback(
    async (targets: CanvasNode[]) => {
      const imageNodes = targets.filter((n) => hasCardImage(n));
      if (imageNodes.length === 0) {
        showNotice("选中的卡里没有图片，先选有图的人物卡或参考图卡");
        return;
      }
      if (exportBusy) return;
      const filename = exportFileName(
        activeBoard?.name ?? "画布",
        "透明PNG",
        "zip",
      );
      const target = await requestSaveTarget(filename);
      if (target.kind === "cancelled") {
        showNotice(saveNoticeText({ status: "cancelled", filename }));
        return;
      }
      setExportBusy("cutout-zip");
      try {
        const entries: ZipEntry[] = [];
        const usedNames = new Set<string>();
        let failed = 0;
        for (let i = 0; i < imageNodes.length; i++) {
          const node = imageNodes[i];
          if (!node) continue;
          showNotice(
            `正在精细抠图 ${i + 1}/${imageNodes.length}：${node.title || "图片"}…`,
          );
          // Let the progress notice paint before the heavy pixel work.
          await new Promise((resolve) => window.setTimeout(resolve, 30));
          let objectUrl = "";
          try {
            const res = await fetch(node.imageUrl ?? "");
            if (!res.ok) throw new Error("fetch failed");
            const blob = await res.blob();
            objectUrl = URL.createObjectURL(blob);
            const imgEl = await loadImageElement(objectUrl);
            const cutout = computeCutout(imgEl, CUTOUT_DEFAULTS);
            let canvas = cutoutToCanvas(cutout);
            const bbox = cutoutBBox(cutout);
            if (bbox) canvas = cropCanvas(canvas, bbox, 8);
            const png = await canvasToPngBlob(canvas);
            if (!png) throw new Error("png failed");
            const base = `${String(i + 1).padStart(2, "0")}-${sanitizeFileBase(node.title || KIND_META[node.kind].label, "图片")}-透明`;
            let name = `${base}.png`;
            let suffix = 2;
            while (usedNames.has(name)) {
              name = `${base}-${suffix}.png`;
              suffix++;
            }
            usedNames.add(name);
            entries.push({
              name,
              data: new Uint8Array(await png.arrayBuffer()),
            });
          } catch {
            failed++;
          } finally {
            if (objectUrl) URL.revokeObjectURL(objectUrl);
          }
        }
        if (entries.length === 0) {
          showNotice("批量抠图失败，确认图片能打开后再试");
          return;
        }
        const result = await saveBlob(makeZipBlob(entries), filename, target);
        logClient(
          "批量导出透明PNG",
          `${entries.length} 张 · ${result.filename}`,
        );
        showNotice(
          saveNoticeText(
            result,
            failed > 0
              ? `${entries.length} 张透明 PNG，${failed} 张失败`
              : `共 ${entries.length} 张透明 PNG`,
          ),
        );
      } finally {
        setExportBusy(null);
      }
    },
    [activeBoard, exportBusy, logClient, showNotice],
  );


  // Batch animated-sticker export: every selected picture becomes a
  // looping GIF with its own animation settings (cards without one
  // get the sticker bounce recipe), packed into one ZIP — the
  // expression-pack workflow.
  const exportAnimatedZip = useCallback(
    async (targets: CanvasNode[]) => {
      const imageNodes = targets.filter((n) => hasCardImage(n));
      if (imageNodes.length === 0) {
        showNotice("选中的卡里没有图片，先选有图的人物卡或参考图卡");
        return;
      }
      if (exportBusy) return;
      const filename = exportFileName(activeBoard?.name ?? "画布", "动态表情包", "zip");
      const target = await requestSaveTarget(filename);
      if (target.kind === "cancelled") {
        showNotice(saveNoticeText({ status: "cancelled", filename }));
        return;
      }
      setExportBusy("anim-zip");
      try {
        const entries: ZipEntry[] = [];
        const usedNames = new Set<string>();
        let failed = 0;
        let defaulted = 0;
        for (let i = 0; i < imageNodes.length; i++) {
          const node = imageNodes[i];
          if (!node?.imageUrl) continue;
          showNotice(`正在做动图 ${i + 1}/${imageNodes.length}：${node.title || "图片"}…`);
          await new Promise((resolve) => window.setTimeout(resolve, 30));
          try {
            let settings = animSettingsOf(node.data);
            if (settings.preset === "none") {
              settings = STICKER_SETTINGS;
              defaulted++;
            }
            const { blob } = await renderAnimatedBlob(node.imageUrl, settings, "gif");
            const base = `${String(i + 1).padStart(2, "0")}-${sanitizeFileBase(node.title || KIND_META[node.kind].label, "图片")}-${animPresetOf(settings.preset).label}`;
            let name = `${base}.gif`;
            let suffix = 2;
            while (usedNames.has(name)) {
              name = `${base}-${suffix}.gif`;
              suffix++;
            }
            usedNames.add(name);
            entries.push({ name, data: new Uint8Array(await blob.arrayBuffer()) });
          } catch {
            failed++;
          }
        }
        if (entries.length === 0) {
          showNotice("批量动图失败，确认图片能打开后再试");
          return;
        }
        const result = await saveBlob(makeZipBlob(entries), filename, target);
        logClient("批量导出动态表情包", `${entries.length} 张 · ${result.filename}`);
        showNotice(
          saveNoticeText(
            result,
            [
              `共 ${entries.length} 张 GIF 动图`,
              defaulted > 0 ? `${defaulted} 张没设动画，按弹跳导出` : "",
              failed > 0 ? `${failed} 张失败` : "",
            ]
              .filter(Boolean)
              .join("，"),
          ),
        );
      } finally {
        setExportBusy(null);
      }
    },
    [activeBoard, exportBusy, logClient, showNotice],
  );

  /** One-click video pack for a shot: generate missing first/last
   *  frames (with subject reference), then ZIP the video prompt,
   *  negative prompt, frames and linked subject references. */
  const exportVideoPack = useCallback(
    async (shot: CanvasNode) => {
      if (exportBusy) { showNotice("正在导出，等一下再点"); return; }
      const byId = new Map(nodes.map((n) => [n.id, n]));
      const frameNode = (raw: string | undefined) => {
        const id = Number(raw);
        const n = Number.isFinite(id) && id > 0 ? byId.get(id) : undefined;
        return n && hasCardImage(n) ? n : null;
      };
      let first = frameNode(shot.data.firstFrameId);
      let last = frameNode(shot.data.lastFrameId);
      const dataPatch: Record<string, string> = {};
      try {
        const reference = await referencePayloadFor(referenceNodeFor(shot, nodes, edges));
        if (!first) {
          showNotice("正在生成首帧（带参考图）…");
          const r = await api.generateFromCard({
            sourceNodeId: shot.id,
            instruction: "opening frame of this shot, the exact first moment, establish the scene and character position",
            orientation: "landscape",
            reference,
            titleOverride: `${shot.title || "镜头"} · 首帧`,
          });
          first = r.node;
          dataPatch.firstFrameId = String(r.node.id);
        }
        if (!last) {
          showNotice("正在生成尾帧（带参考图）…");
          const r = await api.generateFromCard({
            sourceNodeId: shot.id,
            instruction: "closing frame of this shot, the exact final moment after the action completes",
            orientation: "landscape",
            reference,
            titleOverride: `${shot.title || "镜头"} · 尾帧`,
          });
          last = r.node;
          dataPatch.lastFrameId = String(r.node.id);
        }
        if (Object.keys(dataPatch).length > 0) {
          await api.updateNode({ id: shot.id, data: { ...shot.data, ...dataPatch } });
          invalidateBoard();
        }
      } catch (e) {
        showNotice(e instanceof Error ? `首尾帧生成失败：${e.message}` : "首尾帧生成失败，仍打包已有内容");
      }
      const linked = nodes.filter((n) => (n.kind === "subject" || n.kind === "character") && edges.some((e) => (e.fromId === shot.id && e.toId === n.id) || (e.toId === shot.id && e.fromId === n.id)));
      const promptText = shotVideoPrompt(shot, linked, [], { first: first?.title, last: last?.title });
      const enc = new TextEncoder();
      const entries: ZipEntry[] = [
        { name: "视频提示词.txt", data: enc.encode(`${promptText}\n`) },
        { name: "负面提示词.txt", data: enc.encode(`${shot.data.negative ?? ""}\n`) },
        { name: "分镜说明.md", data: enc.encode([
          `# ${shot.title || "镜头"} 视频包`, "",
          `- 景别：${shot.data.shotSize ?? ""}`, `- 机位：${shot.data.angle ?? ""}`, `- 场景：${shot.data.scene ?? ""}`,
          `- 动作：${shot.data.action ?? ""}`, `- 运镜：${shot.data.camera ?? ""}`, `- 焦段：${shot.data.lens ?? ""}`,
          `- 光线：${shot.data.lighting ?? ""}`, `- 节拍：${shot.data.beats ?? ""}`,
          `- 台词：${shot.data.dialogue ?? ""}`, `- 时长：${shot.data.duration ?? ""}`,
          `- 音效/配乐：${shot.data.sound ?? ""}`, `- 转场：${shot.data.transition ?? ""}`,
          `- 目标模型：${videoModelOf(shot.data.model).label}`, `- 质检结论：${shot.data.qcVerdict || "未检"}`,
          `- 出场主体：${linked.map((c) => c.title || "未命名").join("、") || "无"}`,
          "", "用法：图生视频工具选首帧图为起始帧、尾帧图为结束帧，粘贴《视频提示词.txt》，负面词填《负面提示词.txt》。",
        ].join("\n")) },
      ];
      const addImage = async (node: CanvasNode | null, name: string) => {
        if (!node?.imageUrl) return;
        try {
          const res = await fetch(node.imageUrl);
          if (!res.ok) return;
          const blob = await res.blob();
          const ext = blob.type.includes("jpeg") ? "jpg" : blob.type.includes("webp") ? "webp" : "png";
          entries.push({ name: `${name}.${ext}`, data: new Uint8Array(await blob.arrayBuffer()) });
        } catch { /* frame image unavailable: prompt still packs */ }
      };
      await addImage(first, "首帧");
      await addImage(last, "尾帧");
      for (const c of linked) {
        if (hasCardImage(c)) await addImage(c, `参考图-${sanitizeFileBase(c.title || "主体", "主体")}`);
      }
      const filename = `${sanitizeFileBase(shot.title || "镜头", "镜头")}-视频包.zip`;
      const result = await saveBlob(makeZipBlob(entries), filename);
      logClient("导出视频包", `${shot.title || "镜头"} · ${entries.length} 个文件`);
      showNotice(saveNoticeText(result, "提示词、首尾帧和参考图都在 ZIP 里"));
    },
    [nodes, edges, exportBusy, invalidateBoard, logClient, showNotice],
  );

  // Generation queue (batch 出图 / 多角度 / 失败重试 share one runner):
  // every job is visible with 排队/生成中/完成/失败 state, waiting jobs
  // can be cancelled individually, the whole queue can be cancelled,
  // failures retry in place, and ETA comes from finished items only.
  type GenJob = {
    key: string; nodeId: number; title: string;
    instruction: string;
    orientation?: "square" | "landscape" | "portrait";
    titleOverride?: string;
    reference?: Awaited<ReturnType<typeof referencePayloadFor>>;
  };
  const runGenerationQueue = useCallback(
    async (label: string, jobs: GenJob[]): Promise<Map<string, number>> => {
      const results = new Map<string, number>();
      if (jobs.length === 0) return results;
      batchCancelRef.current = false;
      batchSkipRef.current = new Set();
      setQueueExpanded(true);
      setQueueNow(Date.now());
      setBatchGen({
        label,
        total: jobs.length,
        done: 0,
        current: jobs[0]?.title ?? "",
        failed: [],
        finished: false,
        cancelled: false,
        startedAt: Date.now(),
        items: jobs.map((j) => ({
          key: j.key, nodeId: j.nodeId, title: j.title,
          status: "waiting" as const, instruction: j.instruction,
          orientation: j.orientation, titleOverride: j.titleOverride,
          attempts: 0,
        })),
      });
      const failed: { id: number; title: string }[] = [];
      let done = 0;
      const patchItem = (key: string, status: "waiting" | "running" | "done" | "failed" | "cancelled") =>
        setBatchGen((prev) => prev
          ? { ...prev, items: prev.items.map((it) => it.key === key ? { ...it, status } : it) }
          : prev);
      for (const job of jobs) {
        if (batchCancelRef.current || batchSkipRef.current.has(job.key)) {
          patchItem(job.key, "cancelled");
          done += 1;
          setBatchGen((prev) => prev ? { ...prev, done, failed: [...failed] } : prev);
          continue;
        }
        setGeneratingId(job.nodeId);
        patchItem(job.key, "running");
        setBatchGen((prev) => prev ? { ...prev, current: job.title } : prev);
        const attemptGenerate = async () => {
          const sourceNode = nodeById.get(job.nodeId);
          const reference = job.reference ?? (sourceNode
            ? await referencePayloadFor(referenceNodeFor(sourceNode, nodes, edges))
            : undefined);
          return api.generateFromCard({
            sourceNodeId: job.nodeId,
            instruction: job.instruction,
            orientation: job.orientation,
            reference,
            titleOverride: job.titleOverride,
          });
        };
        try {
          let r;
          try {
            r = await attemptGenerate();
          } catch (firstError) {
            const message = firstError instanceof Error ? firstError.message : "";
            if (batchCancelRef.current || !shouldAutoRetryGeneration(message, 0)) throw firstError;
            // Transient failure: one automatic retry after a short
            // backoff, visible in the queue as 第 2 次尝试.
            setBatchGen((prev) => prev
              ? { ...prev, items: prev.items.map((it) => it.key === job.key ? { ...it, attempts: 1 } : it) }
              : prev);
            await new Promise((resolve) => window.setTimeout(resolve, 1500));
            if (batchCancelRef.current) throw firstError;
            r = await attemptGenerate();
          }
          results.set(job.key, r.node.id);
          markFreshNode(r.node.id);
          patchItem(job.key, "done");
        } catch {
          failed.push({ id: job.nodeId, title: job.title });
          patchItem(job.key, "failed");
        }
        done += 1;
        setBatchGen((prev) => prev ? { ...prev, done, failed: [...failed] } : prev);
        invalidateBoard();
      }
      setGeneratingId(null);
      const cancelled = batchCancelRef.current;
      setBatchGen((prev) => prev ? { ...prev, finished: true, cancelled, current: "" } : prev);
      return results;
    },
    [invalidateBoard, nodes, edges, nodeById, markFreshNode],
  );

  const runBatchGenerate = useCallback(
    async (targets: CanvasNode[]) => {
      const queue = targets.filter((n) => GENERATABLE_KINDS.includes(n.kind));
      if (queue.length === 0) {
        showNotice("选中的卡里没有可生成的（人物/镜头/参考图/提示词）");
        return;
      }
      if (batchGen && !batchGen.finished) {
        showNotice("生成队列正在跑，等这一批跑完");
        return;
      }
      const results = await runGenerationQueue(
        "批量出图",
        queue.map((n) => ({
          key: `card-${n.id}`,
          nodeId: n.id,
          title: n.title || KIND_META[n.kind].label,
          instruction: "",
        })),
      );
      logClient("批量出图", `${queue.length} 张卡，成功 ${results.size}`);
      showNotice(
        batchCancelRef.current
          ? `批量出图已取消，完成 ${results.size}/${queue.length}`
          : results.size < queue.length
            ? `批量出图完成，${queue.length - results.size} 张失败可在队列里重试`
            : `批量出图完成，${results.size} 张新图已落到画布`,
      );
    },
    [batchGen, runGenerationQueue, logClient, showNotice],
  );

  const selectedNodes = useMemo(
    () =>
      selectedIds
        .map((id) => nodeById.get(id))
        .filter((n): n is CanvasNode => n != null),
    [selectedIds, nodeById],
  );

  // Pictures in the current selection: the AI composer's reference
  // chips and the capsule's sensed-thumbnail both read this.
  const selectedImageRefs = useMemo(
    () => selectedNodes.filter((n) => hasCardImage(n)),
    [selectedNodes],
  );

  const copySelectionToClipboard = useCallback(() => {
    if (selectedNodes.length === 0) return false;
    const ids = new Set(selectedNodes.map((n) => n.id));
    clipboardRef.current = {
      nodes: selectedNodes,
      edges: edges.filter((e) => ids.has(e.fromId) && ids.has(e.toId)),
    };
    pasteCountRef.current = 0;
    return true;
  }, [selectedNodes, edges]);

  const cloneSelection = useCallback(
    (source: BoardStateSnapshot, dx: number, dy: number) => {
      if (activeBoardId == null || source.nodes.length === 0) return;
      cloneNodes.mutate({
        boardId: activeBoardId,
        nodes: source.nodes.map((n) => ({
          ...nodeToFull(n),
          data: withoutCardLock(n.data),
          sourceId: n.id,
        })),
        edges: source.edges.map((e) => ({
          fromId: e.fromId,
          toId: e.toId,
          label: e.label ?? "",
        })),
        dx,
        dy,
      });
    },
    [activeBoardId, cloneNodes],
  );

  const pasteClipboard = useCallback(() => {
    const clip = clipboardRef.current;
    if (!clip || clip.nodes.length === 0) {
      showNotice("剪贴板是空的，先选中卡片按 Ctrl+C");
      return;
    }
    pasteCountRef.current += 1;
    const offset = 36 * pasteCountRef.current;
    cloneSelection(clip, offset, offset);
  }, [cloneSelection, showNotice]);

  const duplicateSelection = useCallback(() => {
    if (selectedNodes.length === 0) return;
    const ids = new Set(selectedNodes.map((n) => n.id));
    cloneSelection(
      {
        nodes: selectedNodes,
        edges: edges.filter((e) => ids.has(e.fromId) && ids.has(e.toId)),
      },
      36,
      36,
    );
  }, [selectedNodes, edges, cloneSelection]);

  const deleteSelection = useCallback(() => {
    if (selectedIds.length === 0) return;
    // Locked cards delete through the same trash flow as any card
    // (recoverable); the lock only guards dragging / resizing.
    if (selectedIds.length === 1 && selectedIds[0] != null) {
      deleteNode.mutate(selectedIds[0]);
    } else {
      deleteNodes.mutate(selectedIds);
    }
  }, [selectedIds, deleteNode, deleteNodes]);

  const toggleFavorite = useCallback(
    (targets: CanvasNode[]) => {
      if (targets.length === 0) return;
      const makeFav = targets.some((n) => !isFavorite(n));
      for (const n of targets) {
        updateNode.mutate({
          id: n.id,
          data: { ...n.data, favorite: makeFav ? "1" : "" },
        });
      }
      showNotice(makeFav ? "已收藏" : "已取消收藏");
    },
    [updateNode, showNotice],
  );

  const togglePin = useCallback(
    (targets: CanvasNode[]) => {
      if (targets.length === 0) return;
      const makePinned = targets.some((n) => !isPinned(n));
      for (const n of targets) {
        updateNode.mutate({
          id: n.id,
          data: { ...n.data, pinned: makePinned ? "1" : "" },
        });
      }
      showNotice(makePinned ? "已置顶，重要卡始终在最上面" : "已取消置顶");
    },
    [updateNode, showNotice],
  );

  /** Card top bar 锁定/解锁: same data.locked the inspector toggles. */
  const toggleLock = useCallback(
    (node: CanvasNode) => {
      const locking = node.data.locked !== "1";
      updateNode.mutate({
        id: node.id,
        data: { ...node.data, locked: locking ? "1" : "" },
      });
      showNotice(
        locking
          ? "已锁定参考图与一致性提示词，生成时自动带上"
          : "已解锁，可以改参考图和提示词了",
      );
    },
    [updateNode, showNotice],
  );

  // Batch top-bar dropdowns （对齐 / 更多） close on outside tap and
  // when the multi-selection ends.
  useEffect(() => {
    if (!showBatchMore && !showBatchAlign) return;
    const onDown = (e: PointerEvent) => {
      if (
        batchBarRef.current &&
        !batchBarRef.current.contains(e.target as Node)
      ) {
        setShowBatchMore(false);
        setShowBatchAlign(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [showBatchMore, showBatchAlign]);
  useEffect(() => {
    if (selectedIds.length <= 1) {
      setShowBatchMore(false);
      setShowBatchAlign(false);
    }
  }, [selectedIds.length]);

  useEffect(() => {
    setActiveLayerId(null);
  }, [selectedId]);

  /** Layers eye: hide/show a card on the canvas (persisted in data). */
  const toggleHidden = useCallback(
    (node: CanvasNode) => {
      const hidden = !isHidden(node);
      updateNode.mutate({
        id: node.id,
        data: { ...node.data, hidden: hidden ? "1" : "" },
      });
      if (hidden && selectedId === node.id) setSelectedId(null);
      showNotice(
        hidden
          ? `已隐藏「${node.title || KIND_META[node.kind].label}」，在资产管理里点眼睛恢复`
          : `已显示「${node.title || KIND_META[node.kind].label}」`,
      );
    },
    [updateNode, selectedId, setSelectedId, showNotice],
  );

  // ---- Layers （层级） -------------------------------------------------
  /** Effective stacking order, bottom first. Pinned cards float above
   *  everything; frames sit at the back. */
  const layerOrder = useCallback((): CanvasNode[] => {
    return [...nodes].sort(
      (a, b) =>
        a.z + (isPinned(a) ? 100000 : 0) - (b.z + (isPinned(b) ? 100000 : 0)) ||
        a.id - b.id,
    );
  }, [nodes]);

  const applyLayerOrder = useCallback(
    (orderedBottomFirst: CanvasNode[]) => {
      const updates = orderedBottomFirst
        .map((n, i) => ({ id: n.id, z: n.kind === "frame" ? Math.min(i, 0) : i + 1 }))
        .filter((u) => nodeById.get(u.id)?.z !== u.z);
      if (updates.length > 0) batchUpdateNodes.mutate({ updates });
    },
    [batchUpdateNodes, nodeById],
  );

  const moveLayer = useCallback(
    (node: CanvasNode, mode: "top" | "up" | "down" | "bottom") => {
      const order = layerOrder().filter((n) => n.kind !== "frame" || n.id === node.id);
      const idx = order.findIndex((n) => n.id === node.id);
      if (idx < 0) return;
      const next = [...order];
      next.splice(idx, 1);
      const target =
        mode === "top" ? next.length
        : mode === "bottom" ? 0
        : mode === "up" ? Math.min(next.length, idx + 1)
        : Math.max(0, idx - 1);
      next.splice(target, 0, node);
      applyLayerOrder(next);
      showNotice(
        mode === "top" ? "卡片已移到最上层"
        : mode === "bottom" ? "卡片已移到最下层"
        : mode === "up" ? "卡片已上移一层"
        : "卡片已下移一层",
      );
    },
    [layerOrder, applyLayerOrder, showNotice],
  );

  /** Drag reorder in the layer list: list is top-first, z is bottom-first. */
  const reorderLayersTopFirst = useCallback(
    (topFirst: CanvasNode[]) => {
      applyLayerOrder([...topFirst].reverse());
    },
    [applyLayerOrder],
  );

  /** Lock/unlock one or many cards. Mixed selection locks all
   *  first; only an all-locked selection unlocks (core rule). */
  const toggleLayerLocks = useCallback(
    (targets: CanvasNode[]) => {
      const locking = cardLockBatchTarget(targets.map((n) => n.data));
      if (locking == null) return;
      for (const n of targets) {
        if (isLayerLocked(n) === locking) continue;
        updateNode.mutate({
          id: n.id,
          data: { ...n.data, layerLocked: locking ? "1" : "" },
        });
      }
      showNotice(
        targets.length === 1
          ? locking
            ? "卡片已锁定，不能拖动/缩放"
            : "卡片已解锁"
          : locking
            ? `已锁定 ${targets.length} 张卡，不能拖动/缩放`
            : `已解锁 ${targets.length} 张卡`,
      );
    },
    [updateNode, showNotice],
  );
  const toggleLayerLock = useCallback(
    (node: CanvasNode) => toggleLayerLocks([node]),
    [toggleLayerLocks],
  );

  // ---- Card-internal layers （卡内图层） -------------------------------
  // One selected card -> its own background / image / text / shape /
  // stroke stack. Saves flush the inspector first so a stale property
  // draft can never overwrite layer data (both write node.data).
  const saveCardLayerData = useCallback(
    (node: CanvasNode, dataPatch: Record<string, string>, extra?: { title?: string; color?: string }) => {
      void flushInspector().then(() => {
        updateNode.mutate({
          id: node.id,
          data: { ...node.data, ...dataPatch },
          ...extra,
        });
      });
    },
    [flushInspector, updateNode],
  );

  const patchBuiltinLayer = useCallback(
    (node: CanvasNode, layerId: string, patch: BuiltinLayerState) => {
      const state = parseLayerState(node.data);
      state[layerId] = { ...state[layerId], ...patch };
      saveCardLayerData(node, { layerState: JSON.stringify(state) });
    },
    [saveCardLayerData],
  );

  const patchOverlayLayer = useCallback(
    (node: CanvasNode, layerId: string, patch: Partial<OverlayLayer>) => {
      const layers = parseOverlayLayers(node.data).map((l) =>
        l.id === layerId ? { ...l, ...patch } : l,
      );
      const serialized = serializeOverlayLayers(layers);
      if (serialized.length > 3900) {
        showNotice("图层内容太多了，先删掉一层或缩短文字再保存");
        return;
      }
      saveCardLayerData(node, { layers: serialized });
    },
    [saveCardLayerData, showNotice],
  );

  const addOverlayLayer = useCallback(
    (node: CanvasNode, type: "text" | "shape") => {
      const layers = parseOverlayLayers(node.data);
      if (layers.length >= MAX_OVERLAY_LAYERS) {
        showNotice(`一张卡最多 ${MAX_OVERLAY_LAYERS} 个添加图层，先删掉不用的`);
        return;
      }
      const layer = newOverlayLayer(type, layers.length);
      saveCardLayerData(node, {
        layers: serializeOverlayLayers([...layers, layer]),
      });
      setActiveLayerId(layer.id);
      showNotice(
        type === "text"
          ? "已添加文字层，在卡片上拖动定位，面板里改内容"
          : "已添加图形层，在卡片上拖动定位，拖右下角缩放",
      );
    },
    [saveCardLayerData, showNotice],
  );

  const deleteOverlayLayer = useCallback(
    (node: CanvasNode, layerId: string) => {
      const layers = parseOverlayLayers(node.data).filter((l) => l.id !== layerId);
      const order = cardLayersOf(node)
        .map((l) => l.id)
        .filter((id) => id !== layerId);
      saveCardLayerData(node, {
        layers: serializeOverlayLayers(layers),
        layerOrder: JSON.stringify(order),
      });
      setActiveLayerId(null);
      showNotice("图层已删除");
    },
    [saveCardLayerData, showNotice],
  );

  const duplicateOverlayLayer = useCallback(
    (node: CanvasNode, layerId: string) => {
      const layers = parseOverlayLayers(node.data);
      const source = layers.find((l) => l.id === layerId);
      if (!source) return;
      if (layers.length >= MAX_OVERLAY_LAYERS) {
        showNotice(`一张卡最多 ${MAX_OVERLAY_LAYERS} 个添加图层，先删掉不用的`);
        return;
      }
      const copy: OverlayLayer = {
        ...source,
        id: `ov-${Date.now().toString(36)}-${layers.length}`,
        name: `${source.name} 副本`.slice(0, 24),
        x: clamp(source.x + 0.04, -0.1, 1.1),
        y: clamp(source.y + 0.04, -0.1, 1.1),
        locked: false,
      };
      saveCardLayerData(node, {
        layers: serializeOverlayLayers([...layers, copy]),
      });
      setActiveLayerId(copy.id);
      showNotice("图层已复制");
    },
    [saveCardLayerData, showNotice],
  );

  /** Panel list is top-first; stored order is bottom-first. */
  const reorderCardLayers = useCallback(
    (node: CanvasNode, topFirstIds: string[]) => {
      saveCardLayerData(node, {
        layerOrder: JSON.stringify([...topFirstIds].reverse()),
      });
    },
    [saveCardLayerData],
  );

  const selectCardLayer = useCallback(
    (node: CanvasNode, layerId: string, openPanel: boolean) => {
      setSelectedId(node.id);
      setActiveLayerId(layerId);
      if (openPanel) {
        setShowAssets(false);
        setShowTimeline(false);
        setShowLayers(true);
      }
    },
    [setSelectedId],
  );

  // ---- Timeline （时间线） ---------------------------------------------
  const reorderShots = useCallback(
    (ordered: CanvasNode[]) => {
      const updates = ordered
        .map((shot, i) => ({
          id: shot.id,
          data: { ...shot.data, seq: String(i + 1) },
        }))
        .filter((_, i) => ordered[i]?.data.seq !== String(i + 1));
      if (updates.length > 0) batchUpdateNodes.mutate({ updates });
    },
    [batchUpdateNodes],
  );

  const moveShotInTimeline = useCallback(
    (shot: CanvasNode, dir: -1 | 1) => {
      const shots = sortedShots(nodes);
      const idx = shots.findIndex((n) => n.id === shot.id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= shots.length) return;
      const next = [...shots];
      const [moved] = next.splice(idx, 1);
      if (!moved) return;
      next.splice(target, 0, moved);
      reorderShots(next);
    },
    [nodes, reorderShots],
  );

  // ---- Subject / audio reference from a shot --------------------------
  const toggleShotLink = useCallback(
    async (shot: CanvasNode, target: CanvasNode) => {
      if (activeBoardId == null) return;
      const existing = edges.find(
        (e) =>
          (e.fromId === shot.id && e.toId === target.id) ||
          (e.fromId === target.id && e.toId === shot.id),
      );
      try {
        if (existing) {
          await api.deleteEdge({ id: existing.id });
          showNotice(`已取消引用「${target.title || KIND_META[target.kind].label}」`);
        } else {
          await api.createEdge({ boardId: activeBoardId, fromId: target.id, toId: shot.id });
          showNotice(
            target.kind === "audio"
              ? `音频「${target.title || "音频"}」已连到这一镜，导出分镜会带上`
              : `主体「${target.title || "主体"}」已引用到这一镜，生成自动带一致性提示词`,
          );
        }
        invalidateBoard();
      } catch {
        showNotice("操作失败，请再试一次", { kind: "error" });
      }
    },
    [activeBoardId, edges, invalidateBoard, showNotice],
  );

  const updateShapeStyle = useCallback(
    (node: CanvasNode, patch: Partial<ShapeStyle>) => {
      const style = { ...shapeStyleOf(node.data), ...patch };
      updateNode.mutate({
        id: node.id,
        data: { ...node.data, ...shapeStyleData(style) },
      });
    },
    [updateNode],
  );

  // ---- Audio upload ----------------------------------------------------
  const pickAudioFor = useCallback((nodeId: number | null) => {
    audioTargetRef.current = nodeId;
    audioInputRef.current?.click();
  }, []);

  const onAudioChosen = useCallback(
    async (
      file: File,
      opts?: { spot?: { x: number; y: number }; quiet?: boolean },
    ): Promise<boolean> => {
      if (!file.type.startsWith("audio/") && !/\.(mp3|wav|m4a|ogg|aac|flac|webm)$/i.test(file.name)) {
        if (!opts?.quiet) showNotice("请选择音频文件（MP3、WAV、M4A、OGG 等）");
        return false;
      }
      if (file.size > 20 * 1024 * 1024) {
        if (!opts?.quiet) showNotice("音频太大了，请选 20MB 以内的文件");
        return false;
      }
      try {
        // Duration + waveform peaks decoded locally; fall back to
        // metadata-only when the browser cannot decode the codec.
        let durationSec = 0;
        let waveform = "";
        try {
          const buf = await file.arrayBuffer();
          const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AC) {
            const ac = new AC();
            const decoded = await ac.decodeAudioData(buf.slice(0));
            durationSec = decoded.duration;
            const ch = decoded.getChannelData(0);
            const buckets = 56;
            const per = Math.max(1, Math.floor(ch.length / buckets));
            const peaks: number[] = [];
            for (let i = 0; i < buckets; i++) {
              let max = 0;
              for (let j = i * per; j < Math.min(ch.length, (i + 1) * per); j += Math.max(1, Math.floor(per / 64))) {
                max = Math.max(max, Math.abs(ch[j] ?? 0));
              }
              peaks.push(Math.max(4, Math.round(max * 100)));
            }
            waveform = peaks.join(",");
            void ac.close().catch(() => undefined);
          }
        } catch {
          /* waveform is best-effort */
        }
        if (!durationSec) {
          durationSec = await new Promise<number>((resolve) => {
            const el = document.createElement("audio");
            el.preload = "metadata";
            el.onloadedmetadata = () => resolve(Number.isFinite(el.duration) ? el.duration : 0);
            el.onerror = () => resolve(0);
            el.src = URL.createObjectURL(file);
          });
        }
        let target = audioTargetRef.current;
        if (target == null) {
          if (activeBoardId == null) return false;
          const meta = KIND_META.audio;
          const spot = opts?.spot
            ? { x: opts.spot.x - meta.w / 2, y: opts.spot.y - meta.h / 2 }
            : findFreeSpot(meta.w, meta.h, centerWorld());
          if (!opts?.quiet) revealSpot(spot.x, spot.y, meta.w, meta.h);
          const { node } = await api.createNode({
            boardId: activeBoardId,
            kind: "audio",
            title: file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "音频",
            x: Math.round(spot.x),
            y: Math.round(spot.y),
            w: meta.w,
            h: meta.h,
            color: meta.color,
            data: { category: "配音" },
          });
          target = node.id;
          setSelectedId(node.id);
          markFreshNode(node.id);
        }
        const { dataBase64, mimeType } = await fileToBase64(file);
        // Some Android pickers report no MIME type; infer from the
        // extension so the server's magic-byte check sees the truth.
        const extMime: Record<string, string> = {
          mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4",
          ogg: "audio/ogg", aac: "audio/aac", flac: "audio/flac",
          webm: "audio/webm",
        };
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
        await api.uploadAudio({
          nodeId: target,
          dataBase64,
          mimeType: mimeType || file.type || extMime[ext] || "audio/mpeg",
          fileName: file.name.slice(0, 120),
          durationSec: durationSec ? durationSec.toFixed(1) : "",
          waveform,
        });
        invalidateBoard();
        if (!opts?.quiet) showNotice(durationSec ? `音频已上传 · ${formatDuration(durationSec)}` : "音频已上传");
        return true;
      } catch (e) {
        if (!opts?.quiet) showNotice(e instanceof Error ? e.message : "上传音频失败，请再试一次", { kind: "error" });
        return false;
      } finally {
        audioTargetRef.current = null;
      }
    },
    [activeBoardId, centerWorld, findFreeSpot, invalidateBoard, markFreshNode, revealSpot, setSelectedId, showNotice],
  );

  // ---- Lottie upload / export ----------------------------------------
  const pickLottieFor = useCallback((nodeId: number | null) => {
    lottieTargetRef.current = nodeId;
    lottieInputRef.current?.click();
  }, []);

  const onLottieChosen = useCallback(
    async (
      file: File,
      opts?: { spot?: { x: number; y: number }; quiet?: boolean },
    ): Promise<boolean> => {
      if (!/\.json$/i.test(file.name) && file.type !== "application/json") {
        if (!opts?.quiet) showNotice("请选择 Lottie JSON 文件（AE Bodymovin / LottieFiles 导出的 .json）");
        return false;
      }
      if (file.size > 8 * 1024 * 1024) {
        if (!opts?.quiet) showNotice("Lottie 文件太大了，请选 8MB 以内的 JSON");
        return false;
      }
      try {
        const text = await file.text();
        const parsed = parseLottieJson(text);
        if (!parsed.ok) {
          if (!opts?.quiet) showNotice(parsed.error, { kind: "error" });
          return false;
        }
        let target = lottieTargetRef.current;
        if (target == null) {
          if (activeBoardId == null) return false;
          const meta = KIND_META.lottie;
          // Card aspect follows the animation stage, clamped sane.
          const aspect = parsed.meta.h / Math.max(1, parsed.meta.w);
          const h = Math.round(Math.min(420, Math.max(220, meta.w * aspect + 96)));
          const spot = opts?.spot
            ? { x: opts.spot.x - meta.w / 2, y: opts.spot.y - h / 2 }
            : findFreeSpot(meta.w, h, centerWorld());
          if (!opts?.quiet) revealSpot(spot.x, spot.y, meta.w, h);
          const { node } = await api.createNode({
            boardId: activeBoardId,
            kind: "lottie",
            title:
              (parsed.meta.name || file.name.replace(/\.json$/i, "")).slice(0, 40) ||
              "Lottie 动画",
            x: Math.round(spot.x),
            y: Math.round(spot.y),
            w: meta.w,
            h,
            color: meta.color,
            data: { ...(meta.defaultData ?? {}) },
          });
          target = node.id;
          setSelectedId(node.id);
          markFreshNode(node.id);
        }
        const { dataBase64 } = await fileToBase64(file);
        await api.uploadLottie({
          nodeId: target,
          dataBase64,
          fileName: file.name.slice(0, 120),
        });
        invalidateBoard();
        if (!opts?.quiet) showNotice(
          `Lottie 已导入 · ${Math.round(parsed.meta.durationSec * 10) / 10}秒 · ${Math.round(parsed.meta.fr)}fps · ${parsed.meta.layerCount} 图层`,
        );
        return true;
      } catch (e) {
        if (!opts?.quiet) showNotice(e instanceof Error ? e.message : "导入 Lottie 失败，请再试一次", { kind: "error" });
        return false;
      } finally {
        lottieTargetRef.current = null;
      }
    },
    [activeBoardId, centerWorld, findFreeSpot, invalidateBoard, markFreshNode, revealSpot, setSelectedId, showNotice],
  );

  /* Batch / folder import: many files (or a whole dropped folder)
     land as a grid of cards around the drop point. Sequential on
     purpose — uploads stay ordered and the board never floods;
     unsupported files are skipped and counted, batch capped. */
  const importFiles = useCallback(
    async (files: File[], origin?: { x: number; y: number }) => {
      if (readOnly) { showNotice("只读模式不能导入"); return; }
      if (importingRef.current) { showNotice("正在导入上一批，等它跑完"); return; }
      const plan = planImportBatch(files);
      if (plan.accepted.length === 0) {
        showNotice("没有可导入的文件（支持图片、音频、Lottie JSON）", { kind: "error" });
        return;
      }
      importingRef.current = true;
      const centre = origin ?? centerWorld();
      const total = plan.accepted.length;
      let ok = 0;
      try {
        for (let i = 0; i < total; i += 1) {
          const item = plan.accepted[i];
          if (!item) continue;
          if (total > 1) showNotice(`正在导入 ${i + 1}/${total} · ${item.file.name.slice(0, 24)}`);
          const spot = importGridSpot(i, total, centre, 288, 348);
          uploadTargetRef.current = null;
          audioTargetRef.current = null;
          lottieTargetRef.current = null;
          const done = item.kind === "image"
            ? await onFileChosen(item.file, { spot, quiet: total > 1 })
            : item.kind === "audio"
              ? await onAudioChosen(item.file, { spot, quiet: total > 1 })
              : await onLottieChosen(item.file, { spot, quiet: total > 1 });
          if (done) ok += 1;
        }
      } finally {
        importingRef.current = false;
      }
      invalidateBoard();
      if (total > 1 || plan.skipped > 0 || plan.overflow > 0) {
        const extra = [
          plan.skipped > 0 ? `跳过 ${plan.skipped} 个不支持的文件` : "",
          plan.overflow > 0 ? `超过单批上限，${plan.overflow} 个没导入（分批再拖）` : "",
          ok < total ? `${total - ok} 个导入失败` : "",
        ].filter(Boolean).join("；");
        showNotice(`已导入 ${ok}/${total} 个资产${extra ? `；${extra}` : ""}`,
          ok === 0 ? { kind: "error" } : undefined);
      }
      logClient("批量导入", `${ok}/${total} 个文件`);
    },
    // onFileChosen is re-created per render; the rest are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [readOnly, centerWorld, onAudioChosen, onLottieChosen, invalidateBoard, logClient, showNotice],
  );

  const exportLottieCard = useCallback(
    async (node: CanvasNode, format: "json" | "html" = "json") => {
      if (!node.imageUrl) {
        showNotice("这张 Lottie 卡还没上传动画文件");
        return;
      }
      const base = sanitizeFileBase(node.title || "Lottie动画", "Lottie动画");
      const filename = `${base}.${format}`;
      const target = await requestSaveTarget(filename);
      if (target.kind === "cancelled") {
        showNotice(saveNoticeText({ status: "cancelled", filename }));
        return;
      }
      try {
        const text = await fetchLottieText(node.imageUrl);
        const result =
          format === "json"
            ? await saveTextFile(text, filename, "application/json;charset=utf-8", target)
            : await saveTextFile(
                buildLottieHtmlPage({
                  title: node.title || "Lottie 动画",
                  animationJson: text,
                  settings: lottieSettingsOf(node.data),
                }),
                filename,
                "text/html;charset=utf-8",
                target,
              );
        showNotice(
          saveNoticeText(
            result,
            format === "json"
              ? `已导出选中卡「${node.title || "Lottie 动画"}」的 Lottie JSON`
              : `已导出选中卡「${node.title || "Lottie 动画"}」的 HTML 播放页`,
          ),
        );
      } catch {
        showNotice("导出 Lottie 失败，确认动画能播放后再试", { kind: "error" });
      }
    },
    [showNotice],
  );

  /** 一键给镜头编号: storyboard order = current seq, else reading order. */
  const numberShots = useCallback(() => {
    const shots = sortedShots(nodes);
    if (shots.length === 0) {
      showNotice("还没有镜头卡");
      return;
    }
    shots.forEach((shot, i) => {
      updateNode.mutate({
        id: shot.id,
        data: { ...shot.data, seq: String(i + 1) },
      });
    });
    showNotice(`已按顺序给 ${shots.length} 个镜头编号，导出分镜表会按镜号排`);
  }, [nodes, updateNode, showNotice]);

  const insertFromLibrary = useCallback(
    async (sourceNodeId: number, at?: { x: number; y: number }) => {
      if (activeBoardId == null || readOnly) return;
      const spot = at ?? centerWorld();
      try {
        const { node } = await api.insertFromLibrary({
          sourceNodeId,
          boardId: activeBoardId,
          x: Math.round(spot.x - nodeW(nodeById, sourceNodeId) / 2),
          y: Math.round(spot.y - 160),
        });
        setSelectedId(node.id);
        markFreshNode(node.id);
        invalidateBoard();
        showNotice(`已把「${node.title || "资产"}」放进当前画布`);
      } catch (e) {
        showNotice(e instanceof Error ? e.message : "放入画布失败，请再试一次");
      }
    },
    [activeBoardId, readOnly, centerWorld, nodeById, invalidateBoard, markFreshNode, showNotice],
  );

  /** Subject library → insert + reference onto the selected shot in one tap. */
  const insertSubjectAndLink = useCallback(
    async (sourceNodeId: number) => {
      if (activeBoardId == null || readOnly || selected?.kind !== "shot") return;
      try {
        const spot = centerWorld();
        const { node } = await api.insertFromLibrary({
          sourceNodeId,
          boardId: activeBoardId,
          x: Math.round(spot.x - 144),
          y: Math.round(spot.y - 210),
        });
        await api.createEdge({
          boardId: activeBoardId,
          fromId: node.id,
          toId: selected.id,
        });
        markFreshNode(node.id);
        invalidateBoard();
        showNotice(`主体「${node.title || "主体"}」已引用到「${selected.title || "镜头"}」，生成自动带一致性提示词`);
      } catch (e) {
        showNotice(e instanceof Error ? e.message : "引用主体失败，请再试一次", { kind: "error" });
      }
    },
    [activeBoardId, readOnly, selected, centerWorld, invalidateBoard, markFreshNode, showNotice],
  );

  /**
   * Create the four multi-angle slot cards beside a character and wire
   * them in. Returns the slot data patch for the inspector to merge.
   */
  const createAngleSlots = useCallback(
    async (character: CanvasNode): Promise<Record<string, string>> => {
      if (activeBoardId == null) return {};
      const patch: Record<string, string> = {};
      const missing = SLOT_DEFS.filter((slot) => {
        const id = Number(character.data[slot.key]);
        return !(Number.isFinite(id) && id > 0 && nodeById.has(id));
      });
      let row = 0;
      for (const slot of missing) {
        const { node } = await api.createNode({
          boardId: activeBoardId,
          kind: "image",
          title: `${character.title || "人物"} · ${slot.label}`,
          x: Math.round(character.x + character.w + 64 + (row % 2) * 300),
          y: Math.round(character.y + Math.floor(row / 2) * 370),
          w: 264,
          h: 330,
          color: "violet",
          data: {
            caption: `${slot.label}资产槽：${slot.hint}`,
            category: slot.key === "slotExpressions" ? "表情" : "参考图",
          },
        });
        patch[slot.key] = String(node.id);
        await api.createEdge({
          boardId: activeBoardId,
          fromId: node.id,
          toId: character.id,
          label: slot.label,
        });
        row += 1;
      }
      if (missing.length > 0) {
        await api.updateNode({
          id: character.id,
          data: { ...character.data, ...patch },
        });
        invalidateBoard();
        showNotice(
          `多角度资产槽已建好（${missing.map((m) => m.label).join("、")}），把对应图片上传到槽位卡上`,
        );
      } else {
        showNotice("四个资产槽都已经有了");
      }
      return patch;
    },
    [activeBoardId, nodeById, invalidateBoard, showNotice],
  );


  /** True multi-angle generation: one referenced generation per
   *  chosen view （正/侧/背/俯视/表情集）, landing as titled cards and
   *  filling the character's angle slots when they exist. Runs on the
   *  shared generation queue. */
  const runMultiAngle = useCallback(
    async (source: CanvasNode, angleKeys: string[]) => {
      const defs = ANGLE_DEFS.filter((d) => angleKeys.includes(d.key));
      if (defs.length === 0) return;
      if (batchGen && !batchGen.finished) {
        showNotice("生成队列正在跑，等这一批跑完再生成多角度");
        return;
      }
      const reference = await referencePayloadFor(referenceNodeFor(source, nodes, edges));
      const results = await runGenerationQueue(
        "多角度生成",
        defs.map((def) => ({
          key: `angle-${def.key}`,
          nodeId: source.id,
          title: `${source.title || "主体"} · ${def.label}`,
          instruction: def.instruction,
          orientation: def.key === "expressions" ? "square" as const : "portrait" as const,
          titleOverride: `${source.title || "主体"} · ${def.label}`,
          reference,
        })),
      );
      const slotPatch: Record<string, string> = {};
      for (const def of defs) {
        const nodeId = results.get(`angle-${def.key}`);
        if (def.slot && nodeId != null) slotPatch[def.slot] = String(nodeId);
      }
      if (Object.keys(slotPatch).length > 0 && (source.kind === "character" || source.kind === "subject")) {
        await api.updateNode({ id: source.id, data: { ...source.data, ...slotPatch } }).catch(() => undefined);
        invalidateBoard();
      }
      logClient("多角度生成", `${source.title || "主体"}：${defs.map((d) => d.label).join("/")}，成功 ${results.size}/${defs.length}${reference ? "，带参考图" : ""}`);
      showNotice(
        batchCancelRef.current
          ? `多角度已取消，完成 ${results.size}/${defs.length}`
          : results.size < defs.length
            ? `多角度完成，${defs.length - results.size} 个角度失败可在队列里重试`
            : `多角度生成好了：${defs.map((d) => d.label).join("、")}已落到画布${reference ? "（带参考图）" : ""}`,
      );
    },
    [batchGen, nodes, edges, invalidateBoard, logClient, showNotice, runGenerationQueue],
  );

  const createFrameAround = useCallback(
    (targets: CanvasNode[]) => {
      if (activeBoardId == null) return;
      const cards = targets.filter((n) => n.kind !== "frame");
      if (cards.length === 0) {
        addNode("frame");
        return;
      }
      const pad = 40;
      const minX = Math.min(...cards.map((n) => n.x)) - pad;
      const minY = Math.min(...cards.map((n) => n.y)) - pad - 28;
      const maxX = Math.max(...cards.map((n) => n.x + n.w)) + pad;
      const maxY = Math.max(...cards.map((n) => n.y + n.h)) + pad;
      const frameCount = nodes.filter((n) => n.kind === "frame").length;
      createNode.mutate({
        boardId: activeBoardId,
        kind: "frame",
        title: `分组 ${frameCount + 1}`,
        x: Math.round(minX),
        y: Math.round(minY),
        w: Math.round(clamp(maxX - minX, 320, 3000)),
        h: Math.round(clamp(maxY - minY, 240, 3000)),
        color: "blue",
        data: {},
        z: 0,
      });
      showNotice(`已把 ${cards.length} 张卡框成一组，拖分组框整组移动`);
    },
    [activeBoardId, addNode, createNode, nodes, showNotice],
  );

  const addCommentFor = useCallback(
    async (target: CanvasNode) => {
      if (activeBoardId == null) return;
      try {
        const meta = KIND_META.comment;
        const { node } = await api.createNode({
          boardId: activeBoardId,
          kind: "comment",
          title: `批注：${target.title || KIND_META[target.kind].label}`.slice(0, 80),
          x: Math.round(target.x + target.w + 40),
          y: Math.round(target.y),
          w: meta.w,
          h: meta.h,
          color: meta.color,
          data: { status: "open" },
        });
        await api.createEdge({
          boardId: activeBoardId,
          fromId: node.id,
          toId: target.id,
          label: "批注",
        });
        setSelectedId(node.id);
        markFreshNode(node.id);
        revealSpot(node.x, node.y, node.w, node.h);
        invalidateBoard();
        showNotice("批注卡已连到这张卡，写下修改意见吧");
      } catch {
        showNotice("加批注失败，请再试一次");
      }
    },
    [activeBoardId, invalidateBoard, markFreshNode, revealSpot, setSelectedId, showNotice],
  );

  const groupScopeOf = useCallback(
    (frame: CanvasNode): ExportScope => {
      const members = frameMembers(frame, nodes);
      const ids = new Set([frame.id, ...members.map((m) => m.id)]);
      return {
        nodes: [frame, ...members],
        edges: edges.filter((e) => ids.has(e.fromId) && ids.has(e.toId)),
        label: sanitizeFileBase(frame.title || "分组", "分组"),
      };
    },
    [nodes, edges],
  );

  const alignSelection = useCallback(
    (mode: AlignMode) => {
      const picked = selectedNodes.filter((n) => n.kind !== "frame");
      const cards = picked.filter((n) => !isLayerLocked(n));
      const skippedLocked = picked.length - cards.length;
      if (cards.length < 2) {
        if (skippedLocked > 0) {
          showNotice("锁定卡不参与对齐，先解锁或多选几张未锁定的卡");
        }
        return;
      }
      if ((mode === "distribute-x" || mode === "distribute-y") && cards.length < 3) {
        showNotice(mode === "distribute-x" ? "横向分布至少选 3 张卡" : "纵向分布至少选 3 张卡");
        return;
      }
      const updates = alignCards(cards, mode, 24);
      setOverrides((prev) => {
        const next = { ...prev };
        for (const u of updates) {
          const n = nodeById.get(u.id);
          if (n) next[u.id] = { x: u.x, y: u.y, w: n.w, h: n.h };
        }
        return next;
      });
      batchUpdateNodes.mutate({ updates });
      const labels: Record<AlignMode, string> = {
        left: "已左对齐", "center-x": "已水平居中对齐", right: "已右对齐",
        top: "已顶对齐", "middle-y": "已垂直居中对齐", bottom: "已底对齐",
        "distribute-x": "已横向等距分布", "distribute-y": "已纵向等距分布",
        "row-gap": "已横排等距排列（间距 24）", "column-gap": "已竖排等距排列（间距 24）",
      };
      showNotice(labels[mode] + (skippedLocked > 0 ? `；${skippedLocked} 张锁定卡没动` : ""));
    },
    [selectedNodes, nodeById, batchUpdateNodes, showNotice],
  );

  // ---- Keyboard shortcuts (Figma-style) ----------------------------
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target != null &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        closeMenus();
        setShowSearch((v) => !v);
        return;
      }
      if (e.code === "Space" && !typing) {
        e.preventDefault();
        if (!e.repeat) {
          spaceDownRef.current = true;
          setSpaceDown(true);
        }
        return;
      }
      if (e.key === "Escape") {
        if (showShortcuts) setShowShortcuts(false);
        else if (textToolArmed) setTextToolArmed(false);
        else if (showSearch) setShowSearch(false);
        else if (showGuide) finishGuide();
        else if (previewId != null) setPreviewId(null);
        else if (contextMenu) setContextMenu(null);
        else if (showHistory) setShowHistory(false);
        else if (showAiChat) setShowAiChat(false);
        else if (openPanel) setOpenPanel(null);
        else if (
          showBookmarks ||
          showShapeMenu ||
          showBoards ||
          showExportMenu ||
          showTopMore ||
          showMoreTools ||
          showBatchMore ||
          showBatchAlign
        )
          closeMenus();
        else if (showTemplates) setShowTemplates(false);
        else if (showTimeline) setShowTimeline(false);
        else if (showLayers) setShowLayers(false);
        else if (showAssets) setShowAssets(false);
        else if (showHelp) setShowHelp(false);
        else if (handTool) setHandTool(false);
        else {
          setConnectFromId(null);
          setSelectedId(null);
          setSelectedEdgeId(null);
        }
        return;
      }
      if (e.key === "?" && !typing) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (e.key === "Tab" && !typing && previewId == null && nodes.length > 0) {
        e.preventDefault();
        const sorted = [...nodes].sort((a, b) => a.z - b.z || a.id - b.id);
        const cur = sorted.findIndex((n) => n.id === selectedId);
        const next = e.shiftKey
          ? sorted[(cur <= 0 ? sorted.length : cur) - 1]
          : sorted[(cur + 1) % sorted.length];
        if (next) {
          setSelectedId(next.id);
          setSelectedEdgeId(null);
          revealSpot(next.x, next.y, next.w, next.h);
          showNotice(`已选「${next.title || KIND_META[next.kind].label}」，回车打开属性，方向键移动`);
        }
        return;
      }
      if (e.key === "Enter" && !typing && selectedId != null && previewId == null) {
        e.preventDefault();
        setOpenPanel({ kind: "inspector", nodeId: selectedId });
        return;
      }
      if (typing || previewId != null) return;
      if (
        readOnly &&
        !["+", "=", "-", "0"].includes(e.key)
      ) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (mod && (key === "y" || (key === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if (mod && key === "c") {
        const textSel = window.getSelection()?.toString() ?? "";
        if (!textSel && copySelectionToClipboard()) {
          e.preventDefault();
          showNotice(`已复制 ${selectedIds.length} 张卡，Ctrl+V 粘贴`);
        }
      } else if (mod && key === "v") {
        if (clipboardRef.current) {
          e.preventDefault();
          pasteClipboard();
        }
      } else if (mod && key === "d") {
        e.preventDefault();
        duplicateSelection();
      } else if (mod && key === "a") {
        e.preventDefault();
        setSelection(nodes.map((n) => n.id));
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedEdgeId != null) {
          e.preventDefault();
          deleteEdge.mutate(selectedEdgeId);
        } else if (selectedIds.length > 0) {
          e.preventDefault();
          deleteSelection();
        }
      } else if (key === "v" && !mod && !readOnly) {
        setHandTool(false);
        setTextToolArmed(false);
        setConnectFromId(null);
      } else if (key === "h" && !mod && !readOnly) {
        const next = !handTool;
        setHandTool(next);
        if (next) {
          setTextToolArmed(false);
          setConnectFromId(null);
          showNotice("抓手模式：按住任意位置拖动画布，按 V 回到选择");
        }
      } else if (key === "t" && !mod && !readOnly) {
        setHandTool(false);
        setTextToolArmed(true);
      } else if (key === "f" && !mod && selectedNodes.length > 0) {
        createFrameAround(selectedNodes);
      } else if (e.key === "+" || e.key === "=") {
        zoomStep(1.25);
      } else if (e.key === "-") {
        zoomStep(1 / 1.25);
      } else if (e.key === "0") {
        fitAll();
      } else if (e.key.startsWith("Arrow") && selectedNodes.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx =
          e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy =
          e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        const dragSet = new Set(selectedIds);
        for (const n of selectedNodes) {
          if (n.kind === "frame") {
            for (const m of frameMembers(n, nodes)) dragSet.add(m.id);
          }
        }
        const updates = [...dragSet].flatMap((id) => {
          const n = nodeById.get(id);
          return n && !isLayerLocked(n)
            ? [{ id, x: n.x + dx, y: n.y + dy }]
            : [];
        });
        if (updates.length === 0) {
          showNotice("卡片已锁定，点顶栏锁图标解锁后再移动");
          return;
        }
        setOverrides((prev) => {
          const next = { ...prev };
          for (const u of updates) {
            const n = nodeById.get(u.id);
            if (n) next[u.id] = { x: u.x, y: u.y, w: n.w, h: n.h };
          }
          return next;
        });
        batchUpdateNodes.mutate({ updates });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        spaceDownRef.current = false;
        setSpaceDown(false);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA")
      ) {
        return;
      }
      const pasted = Array.from(e.clipboardData?.files ?? []).filter(
        (f) => classifyImportFile(f.name, f.type) != null,
      );
      if (pasted.length > 0) {
        e.preventDefault();
        void importFiles(pasted);
      }
    };
    const onBlur = () => {
      spaceDownRef.current = false;
      setSpaceDown(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("paste", onPaste);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    previewId, contextMenu, showHistory, showSearch, showGuide, finishGuide,
    showBookmarks, showShapeMenu, showBoards, showExportMenu, showTopMore,
    showMoreTools, showBatchMore, showBatchAlign, showTimeline, showLayers,
    showAssets, showHelp, showTemplates, closeMenus, showAiChat, showShortcuts, selectedId, nodes, revealSpot,
    textToolArmed, readOnly, handTool, setHandTool,
    openPanel,
    selectedIds, selectedEdgeId,
    selectedNodes, nodes, nodeById, undo, redo, copySelectionToClipboard,
    pasteClipboard, duplicateSelection, deleteSelection, createFrameAround,
    zoomStep, fitAll, batchUpdateNodes, deleteEdge, setSelection,
    setSelectedId, showNotice,
  ]);

  const edgePath = (edge: CanvasEdge) => {
    const a = nodeById.get(edge.fromId);
    const b = nodeById.get(edge.toId);
    if (!a || !b) return null;
    const aCx = a.x + a.w / 2;
    const bCx = b.x + b.w / 2;
    const forward = bCx >= aCx;
    const x1 = forward ? a.x + a.w : a.x;
    const y1 = a.y + a.h / 2;
    const x2 = forward ? b.x : b.x + b.w;
    const y2 = b.y + b.h / 2;
    const bend = Math.max(50, Math.abs(x2 - x1) / 2);
    const dir = forward ? 1 : -1;
    return {
      d: `M ${x1} ${y1} C ${x1 + bend * dir} ${y1}, ${x2 - bend * dir} ${y2}, ${x2} ${y2}`,
      midX: (x1 + x2) / 2,
      midY: (y1 + y2) / 2,
      x2,
      y2,
      dir,
    };
  };

  const selectedEdge =
    selectedEdgeId != null
      ? (edges.find((e) => e.id === selectedEdgeId) ?? null)
      : null;
  useEffect(() => {
    if (selectedEdge) {
      setEdgeLabelDraft(
        edgeDisplayLabel(
          selectedEdge,
          nodeById.get(selectedEdge.fromId),
          nodeById.get(selectedEdge.toId),
        ),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEdgeId]);
  const selectedEdgeGeom = selectedEdge ? edgePath(selectedEdge) : null;
  const connectFrom =
    connectFromId != null ? (nodeById.get(connectFromId) ?? null) : null;
  const connectPreview = (() => {
    if (!connectFrom || !pointerWorld) return null;
    const x1 = connectFrom.x + connectFrom.w;
    const y1 = connectFrom.y + connectFrom.h / 2;
    const x2 = pointerWorld.x;
    const y2 = pointerWorld.y;
    const bend = Math.max(44, Math.abs(x2 - x1) / 2);
    return {
      d: `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`,
      x2,
      y2,
    };
  })();

  // Viewport culling: with many cards, off-screen cards/edges are not
  // rendered at all (selected/dragging/connecting always stay).
  const cullMargin = smoothMode ? 220 : nodes.length > 160 ? 260 : 480;
  const visibleRect = {
    x1: -viewport.x / viewport.k - cullMargin,
    y1: -viewport.y / viewport.k - cullMargin,
    x2: (canvasSize.w - viewport.x) / viewport.k + cullMargin,
    y2: (canvasSize.h - viewport.y) / viewport.k + cullMargin,
  };
  const culling = nodes.length > (smoothMode ? 12 : 24);
  const nodeVisible = (n: CanvasNode) =>
    !culling ||
    selectedIds.includes(n.id) ||
    n.id === draggingId ||
    n.id === connectFromId ||
    n.id === highlightId ||
    (n.x + n.w >= visibleRect.x1 &&
      n.x <= visibleRect.x2 &&
      n.y + n.h >= visibleRect.y1 &&
      n.y <= visibleRect.y2);
  const visibleNodes = nodes.filter((n) => !isHidden(n)).filter(nodeVisible);
  const perfNow = perfAssessment({
    nodeCount: nodes.length,
    imageCount: nodes.filter((n) => hasCardImage(n)).length,
    visibleCount: visibleNodes.length,
    heapUsedMb: (() => {
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      return mem ? mem.usedJSHeapSize / 1048576 : null;
    })(),
    heapLimitMb: (() => {
      const mem = (performance as unknown as { memory?: { jsHeapSizeLimit: number } }).memory;
      return mem ? mem.jsHeapSizeLimit / 1048576 : null;
    })(),
    deviceMemoryGb: (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? null,
  });
  useEffect(() => {
    if (activeBoardId == null || opening || perfNow.level !== "high") return;
    if (perfHintBoardRef.current === activeBoardId) return;
    perfHintBoardRef.current = activeBoardId;
    if (!smoothMode) {
      showNotice("这个画布卡和图片很多，开启流畅模式会更跟手", {
        kind: "info",
        actionLabel: "开启流畅模式",
        onAction: () => toggleSmoothMode(true),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeBoardId, opening, perfNow.level]);
  const visibleEdges = edges.filter((edge) => {
    const ha = nodeById.get(edge.fromId);
    const hb = nodeById.get(edge.toId);
    if ((ha && isHidden(ha)) || (hb && isHidden(hb))) return false;
    if (!culling) return true;
    const a = nodeById.get(edge.fromId);
    const b = nodeById.get(edge.toId);
    return (a != null && nodeVisible(a)) || (b != null && nodeVisible(b));
  });

  const toolbarBtn =
    "tool-rail-btn icon-lift relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]";

  // Jimeng edge "+" : insert a new card between the two ends of a
  // connection — the old edge is replaced by two edges through it.
  const insertOnEdge = async (edge: CanvasEdge, kind: Kind) => {
    if (activeBoardId == null || readOnly) return;
    const g = edgePath(edge);
    if (!g) return;
    setEdgeInsertId(null);
    const meta = KIND_META[kind];
    try {
      const { node: created } = await api.createNode({
        boardId: activeBoardId,
        kind,
        title: meta.defaultTitle,
        x: Math.round(g.midX - meta.w / 2),
        y: Math.round(g.midY - meta.h / 2),
        w: meta.w,
        h: meta.h,
        color: meta.color,
        data: { ...(meta.defaultData ?? {}) },
      });
      await api.deleteEdge({ id: edge.id });
      await api.createEdge({
        boardId: activeBoardId,
        fromId: edge.fromId,
        toId: created.id,
        label: edge.label ?? "",
      });
      await api.createEdge({
        boardId: activeBoardId,
        fromId: created.id,
        toId: edge.toId,
        label: "",
      });
      setSelectedId(created.id);
      setSelectedEdgeId(null);
      markFreshNode(created.id);
      invalidateBoard();
      showNotice(`已在连线中间插入${meta.label}卡`);
    } catch {
      showNotice("插入失败，请再试一次", { kind: "error" });
      invalidateBoard();
    }
  };

  const renderInspector = () => {
    const node = inspectorNode;
    if (!node) return null;
    return (
        <Inspector
          key={node.id}
          leaving={inspectorPresence.leaving}
          node={node}
          linkedCharacters={
            node.kind === "shot"
              ? linkedCharactersOf(node.id)
              : []
          }
          linkedPrompts={
            node.kind === "shot"
              ? linkedPromptsOf(node.id)
              : []
          }
          linkedAudio={node.kind === "shot" ? linkedAudioOf(node.id) : []}
          onToggleShotLink={(target) => void toggleShotLink(node, target)}
          onVideoPack={() => void exportVideoPack(node)}
          onOpenUiDesign={() => setUiEditorId(node.id)}
          onPickLottie={() => pickLottieFor(node.id)}
          memberCount={
            node.kind === "frame"
              ? frameMembers(node, nodes).length
              : 0
          }
          width={inspectorWidth}
          onWidthChange={setInspectorWidth}
          registerFlush={registerInspectorFlush}
          onClose={() => setOpenPanel(null)}
          onSave={async (patch) => {
            const known = lastSavedUpdatedAtRef.current.get(node.id);
            const expectedUpdatedAt =
              known && Date.parse(known) > Date.parse(node.updatedAt)
                ? known
                : node.updatedAt;
            await updateNode.mutateAsync({
              id: node.id,
              expectedUpdatedAt,
              ...patch,
              ...(node.kind === "text"
                ? {
                    h: measureTextHeight(
                      patch.data.text ?? "",
                      node.w,
                      textStyleOf(patch.data),
                    ),
                  }
                : {}),
            });
          }}
          invalidate={invalidateBoard}
          showNotice={showNotice}
          onSelectNode={(id) => setSelectedId(id)}
          allNodes={nodes}
          onCreateAngleSlots={() => createAngleSlots(node)}
          focusSection={
            inspectorFocus?.nodeId === node.id ? inspectorFocus : null
          }
        />
    );
  };

  // Generate panel: only after the top-bar 生成 icon is tapped.
  const renderGeneratePanel = () => {
    const node = inspectorNode;
    if (!node) return null;
    return (
      <GeneratePanel
        key={node.id}
        leaving={generatePresence.leaving}
        node={node}
        generating={generatingId === node.id}
        onClose={() => setOpenPanel(null)}
        flushBefore={flushInspector}
        invalidate={invalidateBoard}
        showNotice={showNotice}
        referenceNode={referenceNodeFor(node, nodes, edges)}
        onGenerateFromCard={(instruction, orientation, useReference) => {
          void (async () => {
            generateFromCard.mutate({
              sourceNodeId: node.id,
              instruction,
              orientation,
              reference: useReference
                ? await referencePayloadFor(referenceNodeFor(node, nodes, edges))
                : undefined,
            });
          })();
        }}
        onOpenVariants={(instruction) => {
          setVariantInstruction(instruction);
          setVariantNodeId(node.id);
        }}
        onSelectNode={(id) => setSelectedId(id)}
      />
    );
  };

  // 与 AI 对话 composer: opens from the capsule / card top bar and
  // senses the current selection as reference chips, live.
  const renderAiChat = () => (
    <AiChatComposer
      leaving={aiPresence.leaving}
      boardId={activeBoardId}
      refs={selectedImageRefs}
      singleNode={selectedIds.length <= 1 ? selected : null}
      readOnly={readOnly}
      onClose={() => setShowAiChat(false)}
      flushBefore={flushInspector}
      invalidate={invalidateBoard}
      showNotice={showNotice}
      onSelectNode={(id) => setSelectedId(id)}
    />
  );

  return (
    <div
      data-app-mounted="true"
      className="app-shell relative flex overflow-hidden bg-[var(--bg)] text-[var(--text)]"
    >
      {/* Asset column (Jimeng 资产管理): a separate docked column
          left of the canvas — never floating over it. Opening it
          shrinks the canvas area; closing returns full width.
          On phones it takes the whole screen and tapping a card
          closes it before flying there. */}
      {showLayers && (
        <LayersPanel
          nodes={[...layerOrder()].reverse()}
          selectedId={selectedId}
          card={selectedIds.length <= 1 ? selected : null}
          activeLayerId={activeLayerId}
          onActiveLayer={setActiveLayerId}
          onPatchBuiltin={patchBuiltinLayer}
          onPatchOverlay={patchOverlayLayer}
          onAddOverlay={addOverlayLayer}
          onDeleteOverlay={deleteOverlayLayer}
          onDuplicateOverlay={duplicateOverlayLayer}
          onReorderCardLayers={reorderCardLayers}
          onSaveCardText={(node, dataPatch, title) =>
            saveCardLayerData(node, dataPatch, title != null ? { title } : undefined)
          }
          onPickImage={(node) => pickImageFor(node.id)}
          onCutout={(node) => openPngExport(node.id, "transparent")}
          onEditImageText={(node) => openImageEditor(node.id, "text")}
          readOnly={readOnly}
          onSelect={(n) => {
            if (window.innerWidth < 640) {
              setShowLayers(false);
              window.setTimeout(() => focusNode(n), 230);
            } else focusNode(n);
          }}
          onToggleHidden={(n) => toggleHidden(n)}
          onToggleLock={(n) => toggleLayerLock(n)}
          onReorder={(topFirst) => reorderLayersTopFirst(topFirst)}
          onMove={(n, dir) => moveLayer(n, dir === -1 ? "up" : "down")}
          onClose={() => setShowLayers(false)}
        />
      )}
      {assetsPresence.mounted &&
        (assetsTab === "subjects" ? (
          <SubjectPanel
            leaving={assetsPresence.leaving}
            tab={assetsTab}
            onTabChange={setAssetsTab}
            readOnly={readOnly}
            selectedShotTitle={
              selected?.kind === "shot" ? selected.title || "未命名镜头" : null
            }
            onInsert={(id) => void insertFromLibrary(id)}
            onInsertAndLink={(id) => void insertSubjectAndLink(id)}
            onCreateSubject={() => {
              if (window.innerWidth < 640) setShowAssets(false);
              if (!readOnly) addNode("subject");
            }}
            onClose={() => setShowAssets(false)}
          />
        ) : assetsTab === "list" ? (
          <AssetList
            leaving={assetsPresence.leaving}
            tab={assetsTab}
            onTabChange={setAssetsTab}
            nodes={nodes}
            boardId={activeBoardId}
            searchNav={cardSearchNav}
            onSearchNavChange={setCardSearchNav}
            onSearchNavStep={stepCardSearch}
            onFocus={(n) => {
              if (window.innerWidth < 640) {
                setShowAssets(false);
                window.setTimeout(() => focusNode(n), 230);
              } else {
                focusNode(n);
              }
            }}
            onClose={() => setShowAssets(false)}
            onPreview={(n) => {
              if (window.innerWidth < 640) setShowAssets(false);
              setPreviewId(n.id);
            }}
            onToggleFavorite={(n) => toggleFavorite([n])}
            onToggleHidden={(n) => toggleHidden(n)}
            onCreateCharacter={() => {
              setShowAssets(false);
              if (!readOnly) addNode("character");
            }}
          />
        ) : (
          <LibraryPanel
            leaving={assetsPresence.leaving}
            tab={assetsTab}
            onTabChange={setAssetsTab}
            activeBoardId={activeBoardId}
            readOnly={readOnly}
            onInsert={(id) => {
              if (window.innerWidth < 640) {
                setShowAssets(false);
                window.setTimeout(() => void insertFromLibrary(id), 230);
              } else {
                void insertFromLibrary(id);
              }
            }}
            onClose={() => setShowAssets(false)}
          />
        ))}
      {/* Canvas area: chrome floats above it (top bar / left rail /
          on-demand right panels / zoom / AI capsule). */}
      <main className="relative min-w-0 flex-1">
        <div
          ref={canvasRef}
          role="application"
          aria-label="无限画布：选择工具拖空白框选，抓手工具或按住空格拖动画布，滚轮或双指缩放，拖动卡片移动位置"
          className={`canvas-dots no-touch-action absolute inset-0 select-none ${panning ? "cursor-grabbing" : connectFromId != null || textToolArmed ? "cursor-crosshair" : handTool || spaceDown ? "cursor-grab" : "cursor-default"}`}
          style={{
            backgroundSize: `${26 * viewport.k}px ${26 * viewport.k}px`,
            backgroundPosition: `${viewport.x}px ${viewport.y}px`,
          }}
          onDragOver={(e) => {
            if (
              e.dataTransfer.types.includes("application/x-canvas-library") ||
              e.dataTransfer.types.includes("Files")
            ) {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }
          }}
          onDrop={(e) => {
            const dropped = Array.from(e.dataTransfer.files ?? []);
            const hasItems = Array.from(e.dataTransfer.items ?? []).some(
              (it) => it.kind === "file",
            );
            if ((dropped.length > 0 || hasItems) && !readOnly) {
              e.preventDefault();
              const spot = screenToWorld(e.clientX, e.clientY);
              // Folder drop: walk directory entries when the browser
              // exposes them; plain multi-file drops use files[].
              void collectDroppedFiles(e.dataTransfer).then((files) =>
                importFiles(files.length > 0 ? files : dropped, spot),
              );
              return;
            }
            const raw = e.dataTransfer.getData("application/x-canvas-library");
            if (!raw) return;
            e.preventDefault();
            const id = Number(raw);
            if (Number.isFinite(id) && id > 0) {
              void insertFromLibrary(id, screenToWorld(e.clientX, e.clientY));
            }
          }}
          onPointerDown={onCanvasPointerDown}
          onPointerMove={onCanvasPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onDoubleClick={(e) => {
            if (readOnly || handToolRef.current) return;
            const w = screenToWorld(e.clientX, e.clientY);
            setContextMenu({
              x: e.clientX,
              y: e.clientY,
              worldX: w.x,
              worldY: w.y,
              nodeId: null,
              edgeId: null,
              createOnly: true,
            });
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            if (readOnly) return;
            const w = screenToWorld(e.clientX, e.clientY);
            setContextMenu({
              x: e.clientX,
              y: e.clientY,
              worldX: w.x,
              worldY: w.y,
              nodeId: null,
              edgeId: null,
              createOnly: false,
            });
          }}
        >
          <div
            className="absolute left-0 top-0"
            style={{
              transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.k})`,
              transformOrigin: "0 0",
            }}
          >
            {/* Edges */}
            <svg
              className="pointer-events-none absolute left-0 top-0 overflow-visible"
              width={1}
              height={1}
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="edge-arrow"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--edge)" />
                </marker>
              </defs>
              {visibleEdges.map((edge) => {
                const g = edgePath(edge);
                if (!g) return null;
                const isSel = edge.id === selectedEdgeId;
                return (
                  <g key={edge.id}>
                    <path
                      d={g.d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={18 / viewport.k}
                      className="pointer-events-auto cursor-pointer"
                      onPointerDown={(e) => {
                        if (
                          handToolRef.current ||
                          spaceDownRef.current ||
                          e.button === 1
                        )
                          return; // bubble to canvas: pan, don't select
                        e.stopPropagation();
                        setSelectedEdgeId(edge.id);
                        setSelectedId(null);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const w = screenToWorld(e.clientX, e.clientY);
                        setSelectedEdgeId(edge.id);
                        setSelectedId(null);
                        setContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          worldX: w.x,
                          worldY: w.y,
                          nodeId: null,
                          edgeId: edge.id,
                          createOnly: false,
                        });
                      }}
                    />
                    <path
                      d={g.d}
                      fill="none"
                      stroke={isSel ? "var(--accent)" : "var(--edge)"}
                      strokeWidth={(isSel ? 2.4 : 1.6) / Math.sqrt(viewport.k)}
                      strokeDasharray={isSel ? "6 6" : undefined}
                      pathLength={edge.id === freshEdgeId ? 1 : undefined}
                      className={
                        isSel
                          ? "edge-flow"
                          : edge.id === freshEdgeId
                            ? "edge-draw"
                            : undefined
                      }
                      markerEnd="url(#edge-arrow)"
                    />
                  </g>
                );
              })}
              {connectPreview && (
                <g>
                  <path
                    d={connectPreview.d}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth={2 / Math.sqrt(viewport.k)}
                    strokeDasharray="6 6"
                    className="edge-flow"
                  />
                  <circle
                    cx={connectPreview.x2}
                    cy={connectPreview.y2}
                    r={5 / viewport.k}
                    fill="var(--surface)"
                    stroke="var(--accent)"
                    strokeWidth={2 / viewport.k}
                  />
                </g>
              )}
            </svg>

            {/* Edge relation labels */}
            {visibleEdges.map((edge) => {
              const g = edgePath(edge);
              if (!g || edge.id === selectedEdgeId) return null;
              const label = edgeDisplayLabel(
                edge,
                nodeById.get(edge.fromId),
                nodeById.get(edge.toId),
              );
              if (!label) return null;
              return (
                <button
                  key={`label-${edge.id}`}
                  type="button"
                  aria-label={`连线标签：${label}，点击编辑`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => {
                    setSelectedEdgeId(edge.id);
                    setSelectedId(null);
                  }}
                  className="absolute whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--dim)] shadow-sm"
                  style={{
                    zIndex: 150000,
                    left: g.midX,
                    top: g.midY,
                    transform: `translate(-50%, -50%) scale(${clamp(1 / viewport.k, 0.6, 1.6)})`,
                  }}
                >
                  {label}
                </button>
              );
            })}

            {/* Edge "+" insert (Jimeng): on the selected edge or an
                edge touching the selected card, a plus at the
                midpoint inserts a new card between the two ends. */}
            {!readOnly &&
              visibleEdges.map((edge) => {
                const active =
                  edge.id === selectedEdgeId ||
                  edge.fromId === selectedId ||
                  edge.toId === selectedId;
                if (!active) return null;
                const g = edgePath(edge);
                if (!g) return null;
                const label = edgeDisplayLabel(
                  edge,
                  nodeById.get(edge.fromId),
                  nodeById.get(edge.toId),
                );
                const counter = clamp(1 / viewport.k, 0.4, 3.5);
                return (
                  <div
                    key={`insert-${edge.id}`}
                    className="absolute"
                    style={{
                      zIndex: 300000,
                      left: g.midX,
                      top: g.midY + (label ? 20 / viewport.k : 0),
                      transform: `translate(-50%, -50%) scale(${counter})`,
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      aria-label="在连线中间插入新卡片"
                      aria-expanded={edgeInsertId === edge.id}
                      title="在连线中间插入新卡"
                      onClick={() =>
                        setEdgeInsertId((cur) =>
                          cur === edge.id ? null : edge.id,
                        )
                      }
                      className="flex h-6 w-6 min-h-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--dim)] shadow-md hover:text-[var(--accent)]"
                    >
                      <Plus size={14} />
                    </button>
                    {edgeInsertId === edge.id && (
                      <div
                        role="menu"
                        aria-label="插入卡片类型"
                        className="dark-menu menu-in absolute left-1/2 top-full z-40 mt-1.5 w-40 rounded-2xl p-1.5"
                        style={{ transformOrigin: "50% 0", marginLeft: -80 }}
                      >
                        {(
                          [
                            ["prompt", "提示词卡"],
                            ["shot", "镜头卡"],
                            ["image", "参考图卡"],
                            ["note", "便签卡"],
                          ] as [Kind, string][]
                        ).map(([kind, label2]) => (
                          <MenuItem
                            key={kind}
                            type="button"
                            role="menuitem"
                            aria-label={`插入${label2}到连线中间`}
                            
                            onClick={() => void insertOnEdge(edge, kind)}
                          >
                            {KIND_META[kind].icon} {label2}
                          </MenuItem>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

            {/* Alignment snap guides (Figma pink) + spacing labels */}
            {snapGuides.x != null && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute"
                style={{
                  zIndex: 290000,
                  left: snapGuides.x,
                  top: -100000,
                  width: 1.5 / viewport.k,
                  height: 200000,
                  background: "#ff2e7e",
                  boxShadow: `0 0 ${6 / viewport.k}px rgba(255,46,126,0.55)`,
                }}
              />
            )}
            {snapGuides.y != null && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute"
                style={{
                  zIndex: 290000,
                  top: snapGuides.y,
                  left: -100000,
                  height: 1.5 / viewport.k,
                  width: 200000,
                  background: "#ff2e7e",
                  boxShadow: `0 0 ${6 / viewport.k}px rgba(255,46,126,0.55)`,
                }}
              />
            )}
            {snapGuides.x != null && snapGuides.labelX && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute whitespace-nowrap rounded-full font-semibold text-white"
                style={{
                  zIndex: 290001,
                  left: snapGuides.x,
                  top: snapGuides.atY,
                  transform: `translate(-50%, -160%) scale(${clamp(1 / viewport.k, 0.5, 2)})`,
                  background: "#ff2e7e",
                  fontSize: 11,
                  lineHeight: 1.5,
                  padding: "1px 8px",
                }}
              >
                {snapGuides.labelX}
              </div>
            )}
            {snapGuides.y != null && snapGuides.labelY && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute whitespace-nowrap rounded-full font-semibold text-white"
                style={{
                  zIndex: 290001,
                  left: snapGuides.atX,
                  top: snapGuides.y,
                  transform: `translate(12%, -50%) scale(${clamp(1 / viewport.k, 0.5, 2)})`,
                  background: "#ff2e7e",
                  fontSize: 11,
                  lineHeight: 1.5,
                  padding: "1px 8px",
                }}
              >
                {snapGuides.labelY}
              </div>
            )}
            {/* Live gap measurements to nearest neighbours */}
            {snapGuides.measures.map((m, i) => (
              <div key={i} aria-hidden="true" className="pointer-events-none absolute" style={{ zIndex: 290000, left: 0, top: 0 }}>
                <div
                  className="absolute"
                  style={m.vertical
                    ? { left: m.x1, top: Math.min(m.y1, m.y2), width: 1.2 / viewport.k, height: Math.abs(m.y2 - m.y1), background: "#ff2e7e", opacity: 0.85 }
                    : { left: Math.min(m.x1, m.x2), top: m.y1, height: 1.2 / viewport.k, width: Math.abs(m.x2 - m.x1), background: "#ff2e7e", opacity: 0.85 }}
                />
                <div
                  className="absolute whitespace-nowrap rounded-md font-semibold text-white"
                  style={{
                    left: (m.x1 + m.x2) / 2,
                    top: (m.y1 + m.y2) / 2,
                    transform: `translate(-50%, -50%) scale(${clamp(1 / viewport.k, 0.5, 2)})`,
                    background: "#ff2e7e",
                    fontSize: 11,
                    lineHeight: 1.5,
                    padding: "0 6px",
                  }}
                >
                  {m.label}
                </div>
              </div>
            ))}

            {/* Marquee selection box */}
            {marquee && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute rounded-[4px]"
                style={{
                  zIndex: 290000,
                  left: Math.min(marquee.x1, marquee.x2),
                  top: Math.min(marquee.y1, marquee.y2),
                  width: Math.abs(marquee.x2 - marquee.x1),
                  height: Math.abs(marquee.y2 - marquee.y1),
                  border: `${1.2 / viewport.k}px solid var(--accent)`,
                  background: "var(--accent-soft)",
                }}
              />
            )}

            {selectedEdge && selectedEdgeGeom && (
              <form
                aria-label="编辑连线标签"
                onPointerDown={(e) => e.stopPropagation()}
                onSubmit={(e) => {
                  e.preventDefault();
                  updateEdgeLabel.mutate({
                    id: selectedEdge.id,
                    label: edgeLabelDraft.trim(),
                  });
                }}
                className="glass-panel absolute flex items-center gap-1 rounded-full p-1"
                style={{
                  zIndex: 250000,
                  left: selectedEdgeGeom.midX,
                  top: selectedEdgeGeom.midY,
                  transform: `translate(-50%, -140%) scale(${clamp(1 / viewport.k, 0.6, 1.6)})`,
                }}
              >
                <input
                  aria-label="连线标签文字"
                  value={edgeLabelDraft}
                  {...FIELDS.updateEdgeLabel.label}
                  onChange={(e) => setEdgeLabelDraft(e.target.value)}
                  placeholder="如：出场 / 参考图"
                  className="w-28 rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs outline-none focus:bg-[var(--surface)]"
                />
                <button
                  type="submit"
                  aria-label="保存连线标签"
                  className="rounded-full bg-[var(--accent)] px-2.5 py-1.5 text-xs font-medium text-[var(--on-accent)]"
                >
                  保存
                </button>
                <button
                  type="button"
                  aria-label="删除这条连线"
                  onClick={() => deleteEdge.mutate(selectedEdge.id)}
                  className="flex items-center gap-1 rounded-full px-2 py-1.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--surface-2)]"
                >
                  <Trash2 size={13} /> 删除
                </button>
              </form>
            )}

            {/* Nodes */}
            {[...visibleNodes]
              .sort(
                (a, b) =>
                  a.z + (isPinned(a) ? 100000 : 0) -
                  (b.z + (isPinned(b) ? 100000 : 0)),
              )
              .map((node, i) => (
                <NodeCard
                  key={node.id}
                  node={node}
                  selected={selectedIds.includes(node.id)}
                  primary={node.id === selectedId}
                  selectionCount={selectedIds.length}
                  highlighted={node.id === highlightId}
                  memberCount={
                    node.kind === "frame"
                      ? frameMembers(node, nodes).length
                      : 0
                  }
                  coverUrl={(() => {
                    const coverId = Number(node.data.coverNodeId);
                    if (!Number.isFinite(coverId) || coverId <= 0) return null;
                    const cover = nodeById.get(coverId);
                    return cover && hasCardImage(cover) ? (cover.thumbUrl ?? cover.imageUrl ?? null) : null;
                  })()}
                  slotCount={
                    node.kind === "character"
                      ? slotFilledCount(node, nodes)
                      : null
                  }
                  shotIndex={
                    node.kind === "shot"
                      ? sortedShots(nodes).findIndex((n) => n.id === node.id)
                      : null
                  }
                  connectSource={node.id === connectFromId}
                  connectTarget={connectFromId != null && connectFromId !== node.id}
                  viewportK={viewport.k}
                  viewportX={viewport.x}
                  viewportY={viewport.y}
                  canvasW={canvasSize.w}
                  canvasH={canvasSize.h}
                  dragging={node.id === draggingId}
                  layoutAnimating={layoutAnimating}
                  enterDelay={
                    node.id === freshNodeId
                      ? 0
                      : staggerBoardId != null && staggerBoardId === activeBoardId
                        ? Math.min(i * 35, 280)
                        : null
                  }
                  onPointerDown={(e) => onNodePointerDown(e, node)}
                  onResizePointerDown={(e) => onResizePointerDown(e, node)}
                  onCopy={() => void copyNodePack(node)}
                  onDuplicate={() =>
                    void flushInspector().then(() =>
                      duplicateNode.mutate(node.id),
                    )
                  }
                  onConnect={() => {
                    setConnectFromId(node.id);
                    setSelectedId(node.id);
                    showNotice("再点一张卡片，就把它们连起来");
                  }}
                  onDelete={() => deleteNode.mutate(node.id)}
                  onToggleFavorite={() => toggleFavorite([node])}
                  onPreview={() => setPreviewId(node.id)}
                  onEditImage={(tab) => openImageEditor(node.id, tab)}
                  onExportPng={(mode) => openPngExport(node.id, mode)}
                  onMultiAngle={() => {
                    void flushInspector().then(() => setAngleNodeId(node.id));
                  }}
                  onToggleLock={() => toggleLock(node)}
                  onOpenUiDesign={() => setUiEditorId(node.id)}
                  onOpenPrototype={() => setPrototypeStartId(node.id)}
                  onOpenFrames={() => {
                    setOpenPanel({ kind: "inspector", nodeId: node.id });
                    setInspectorFocus({
                      nodeId: node.id,
                      section: "frames",
                      nonce: Date.now(),
                    });
                  }}
                  onOpenAnim={() => {
                    setOpenPanel({ kind: "inspector", nodeId: node.id });
                    setInspectorFocus({
                      nodeId: node.id,
                      section: "anim",
                      nonce: Date.now(),
                    });
                  }}
                  inspectorOpen={
                    openPanel?.kind === "inspector" &&
                    openPanel.nodeId === node.id
                  }
                  onToggleInspector={() =>
                    setOpenPanel((panel) =>
                      panel?.kind === "inspector" &&
                      panel.nodeId === node.id
                        ? null
                        : { kind: "inspector", nodeId: node.id },
                    )
                  }
                  onExportGroup={() => void exportZip(groupScopeOf(node))}
                  onExportGroupPng={() =>
                    void exportCanvasPng(groupScopeOf(node))
                  }
                  onExportGroupMarkdown={() =>
                    exportMarkdown(groupScopeOf(node))
                  }
                  onDeleteGroupContents={() => {
                    const members = frameMembers(node, nodes);
                    deleteNodes.mutate([
                      node.id,
                      ...members.map((m) => m.id),
                    ]);
                  }}
                  onPickImage={() => pickImageFor(node.id)}
                  onRemoveImage={() => removeNodeImage.mutate(node.id)}
                  onSaveTemplate={() => void saveNodeTemplate(node)}
                  onTogglePin={() => togglePin([node])}
                  onLayerAction={(mode) => moveLayer(node, mode)}
                  onToggleLayerLock={() => toggleLayerLock(node)}
                  onShapeStyle={(patch) => updateShapeStyle(node, patch)}
                  activeLayerId={node.id === selectedId ? activeLayerId : null}
                  onSelectLayer={(layerId, openPanel) =>
                    selectCardLayer(node, layerId, openPanel)
                  }
                  onMoveOverlay={(layerId, x, y, w, h) =>
                    patchOverlayLayer(node, layerId, { x, y, w, h })
                  }
                  onPickAudio={() => pickAudioFor(node.id)}
                  onPickLottie={() => pickLottieFor(node.id)}
                  onExportLottie={() => void exportLottieCard(node)}
                  subjectRefUrls={
                    node.kind === "subject"
                      ? (node.data.refIds ?? "")
                          .split(",")
                          .map(Number)
                          .filter((v) => v > 0)
                          .map((id) => nodeById.get(id))
                          .filter((n): n is CanvasNode => n != null && hasCardImage(n))
                          .map((n) => n.thumbUrl ?? n.imageUrl ?? "")
                      : []
                  }
                  onExportWorkflow={() =>
                    void flushInspector().then((ok) => {
                      if (ok) exportWorkflow();
                      else showNotice("参数没保存成功，先在属性面板重试再导出");
                    })
                  }
                  readOnly={readOnly}
                  generating={generatingId === node.id}
                  onGenerate={() =>
                    setOpenPanel((panel) =>
                      panel?.kind === "generate" &&
                      panel.nodeId === node.id
                        ? null
                        : { kind: "generate", nodeId: node.id },
                    )
                  }
                  editingText={editingTextId === node.id}
                  onCommitText={(text) => commitTextEdit(node, text)}
                  onTextStyle={(patch) => updateTextStyle(node, patch)}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    if (handToolRef.current) return;
                    if (node.kind === "ui") {
                      setSelectedId(node.id);
                      setUiEditorId(node.id);
                    } else if (node.kind === "text" && !readOnly) {
                      setSelectedId(node.id);
                      setEditingTextId(node.id);
                    } else if (hasCardImage(node)) setPreviewId(node.id);
                    else {
                      setSelectedId(node.id);
                      if (!readOnly)
                        setOpenPanel({ kind: "inspector", nodeId: node.id });
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const w = screenToWorld(e.clientX, e.clientY);
                    if (!selectedIds.includes(node.id)) {
                      setSelectedId(node.id);
                    } else {
                      setSelectedIdState(node.id);
                    }
                    setSelectedEdgeId(null);
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      worldX: w.x,
                      worldY: w.y,
                      nodeId: node.id,
                      edgeId: null,
                      createOnly: false,
                    });
                  }}
                />
              ))}
            {/* Multi-selection top bar: same dark capsule as the
                single-card bar, floating above the selection's
                bounding box and following it (edge avoidance like
                the single bar). 批量出图 / 批量导出 / 分组 / 对齐 /
                删除直达，复制、收藏、置顶收进「更多」。 */}
            {!readOnly &&
              selectedIds.length > 1 &&
              selectedNodes.length > 1 &&
              (() => {
                const minX = Math.min(...selectedNodes.map((n) => n.x));
                const minY = Math.min(...selectedNodes.map((n) => n.y));
                const maxX = Math.max(
                  ...selectedNodes.map((n) => n.x + n.w),
                );
                const maxY = Math.max(
                  ...selectedNodes.map((n) => n.y + n.h),
                );
                const k = viewport.k;
                const counter = clamp(1 / k, 0.4, 3.5);
                const cx = (minX + maxX) / 2;
                const screenCx = cx * k + viewport.x;
                const half = Math.min(190, Math.max(0, (canvasSize.w - 80) / 2));
                const shift =
                  clamp(
                    screenCx,
                    half + 72,
                    Math.max(half + 72, canvasSize.w - half - 8),
                  ) - screenCx;
                const flipped =
                  minY * k + viewport.y < 72 &&
                  maxY * k + viewport.y < canvasSize.h - 64;
                const menuCls = `dark-menu menu-panel absolute right-0 z-30 whitespace-normal ${
                  flipped
                    ? "menu-up-in bottom-full mb-1.5"
                    : "menu-in top-full mt-1.5"
                }`;
                const menuStyle = {
                  width: 224,
                  // Tall menus (align has 10 items) must stay on a
                  // phone screen: cap height and scroll inside.
                  maxHeight: "min(70vh, 520px)",
                  overflowY: "auto",
                  transformOrigin: flipped ? "100% 100%" : "100% 0",
                } as CSSProperties;
                return (
                  <div
                    className="absolute"
                    style={{
                      zIndex: 250000,
                      left: cx,
                      top: flipped ? maxY : minY,
                      transform: `translateX(calc(-50% + ${shift / k}px)) translateY(${
                        flipped
                          ? `${10 / clamp(k, 0.35, 2.5)}px`
                          : `calc(-100% - ${12 / clamp(k, 0.35, 2.5)}px)`
                      }) scale(${counter})`,
                      transformOrigin: flipped ? "50% 0" : "50% 100%",
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onWheel={(e) => e.stopPropagation()}
                  >
                    <div
                      ref={batchBarRef}
                      data-popup
                      role="toolbar"
                      aria-label="批量操作"
                      className="dark-bar node-toolbar-in relative flex items-center gap-0.5 whitespace-nowrap rounded-2xl p-1"
                      style={{ maxWidth: (canvasSize.w - 80) / (k * counter) }}
                    >
                      <div className="no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto">
                        <span className="shrink-0 px-2 text-xs font-medium text-white/60">
                          已选 {selectedIds.length} 张
                        </span>
                        {selectedNodes.some((n) =>
                          GENERATABLE_KINDS.includes(n.kind),
                        ) && (
                          <DarkBarButton
                            type="button"
                            aria-label="批量出图所选卡片"
                            title="批量出图"
                            iconOnly
                            onClick={() =>
                              void runBatchGenerate(selectedNodes)
                            }
                          >
                            <Sparkles size={16} className="text-[#ff8a3d]" />
                          </DarkBarButton>
                        )}
                        {selectedNodes.some((n) => hasCardImage(n)) && (
                          <DarkBarButton
                            type="button"
                            aria-label="批量导出透明 PNG 打包 ZIP"
                            title="批量导出透明 PNG（ZIP）"
                            iconOnly
                            onClick={() =>
                              void exportTransparentZip(selectedNodes)
                            }
                          >
                            <Download size={16} />
                          </DarkBarButton>
                        )}
                        {selectedNodes.some((n) => hasCardImage(n)) && (
                          <DarkBarButton
                            type="button"
                            aria-label="批量导出动态表情包 GIF 打包 ZIP"
                            title="批量动态表情包（每张按自己的动画导出 GIF，没设的按弹跳）"
                            iconOnly
                            onClick={() =>
                              void exportAnimatedZip(selectedNodes)
                            }
                          >
                            <Play size={16} className="text-[#ff8a3d]" />
                          </DarkBarButton>
                        )}
                        <DarkBarButton
                          type="button"
                          aria-label="把所选卡片框成一组"
                          title="框成一组"
                          iconOnly
                          onClick={() => createFrameAround(selectedNodes)}
                        >
                          <Group size={16} />
                        </DarkBarButton>
                      </div>
                      <span
                        aria-hidden="true"
                        className="dark-bar-divider"
                      />
                      <div className="relative shrink-0">
                        <DarkBarButton
                          type="button"
                          aria-label="对齐所选卡片"
                          aria-expanded={showBatchAlign}
                          title="对齐 / 等距分布"
                          iconOnly
                          onClick={() => {
                            closeMenus("batch");
                            setShowBatchAlign((v) => !v);
                            setShowBatchMore(false);
                          }}
                        >
<AlignStartVertical size={16} />
                        </DarkBarButton>
                        {showBatchAlign && (
                          <div
                            role="menu"
                            aria-label="对齐菜单"
                            className={menuCls}
                            style={menuStyle}
                          >
                            <MenuGroup>对齐</MenuGroup>
                            {([
                              ["left", "左对齐", <AlignStartVertical key="l" size={15} className="shrink-0" />],
                              ["center-x", "水平居中", <AlignCenterVertical key="cx" size={15} className="shrink-0" />],
                              ["right", "右对齐", <AlignEndVertical key="r" size={15} className="shrink-0" />],
                              ["top", "顶对齐", <AlignStartHorizontal key="t" size={15} className="shrink-0" />],
                              ["middle-y", "垂直居中", <AlignCenterHorizontal key="my" size={15} className="shrink-0" />],
                              ["bottom", "底对齐", <AlignEndHorizontal key="b" size={15} className="shrink-0" />],
                            ] as [AlignMode, string, ReactNode][]).map(([mode, label, icon]) => (
                              <MenuItem key={mode} type="button" role="menuitem" aria-label={`所选卡片${label}`}  onClick={() => { setShowBatchAlign(false); alignSelection(mode); }}>
                                {icon} {label}
                              </MenuItem>
                            ))}
                            <MenuGroup>分布与等距排列</MenuGroup>
                            {([
                              ["distribute-x", "横向等距分布", <AlignHorizontalDistributeCenter key="dx" size={15} className="shrink-0" />],
                              ["distribute-y", "纵向等距分布", <AlignVerticalDistributeCenter key="dy" size={15} className="shrink-0" />],
                              ["row-gap", "横排等距 24", <Columns3 key="rg" size={15} className="shrink-0" />],
                              ["column-gap", "竖排等距 24", <Rows3 key="cg" size={15} className="shrink-0" />],
                            ] as [AlignMode, string, ReactNode][]).map(([mode, label, icon]) => (
                              <MenuItem key={mode} type="button" role="menuitem" aria-label={`所选卡片${label}`}  onClick={() => { setShowBatchAlign(false); alignSelection(mode); }}>
                                {icon} {label}
                              </MenuItem>
                            ))}
                          </div>
                        )}
                      </div>
                      {(() => {
                        const allLocked = selectedNodes.every((n) =>
                          isLayerLocked(n),
                        );
                        return (
                          <DarkBarButton
                            type="button"
                            aria-label={
                              allLocked
                                ? "解锁所选卡片"
                                : "锁定所选卡片，防误拖"
                            }
                            aria-pressed={allLocked}
                            title={
                              allLocked
                                ? "所选卡片已锁定，点全部解锁"
                                : "锁定所选卡片（防误拖/缩放）"
                            }
                            iconOnly className="shrink-0"
                            onClick={() => toggleLayerLocks(selectedNodes)}
                          >
                            {allLocked ? (
                              <Lock size={16} />
                            ) : (
                              <LockOpen size={16} />
                            )}
                          </DarkBarButton>
                        );
                      })()}
                      <DarkBarButton
                        type="button"
                        aria-label="删除所选卡片"
                        title="删除（进回收站，可撤销）"
                        iconOnly className="shrink-0 text-[#ff8a7a]"
                        onClick={() => deleteSelection()}
                      >
                        <Trash2 size={16} />
                      </DarkBarButton>
                      <div className="relative shrink-0">
                        <DarkBarButton
                          type="button"
                          aria-label="更多批量操作"
                          aria-expanded={showBatchMore}
                          title="更多：复制、收藏、置顶"
                          iconOnly
                          onClick={() => {
                            closeMenus("batch");
                            setShowBatchMore((v) => !v);
                            setShowBatchAlign(false);
                          }}
                        >
<MoreHorizontal size={16} />
                        </DarkBarButton>
                        {showBatchMore && (
                          <div
                            role="menu"
                            aria-label="更多批量操作菜单"
                            className={menuCls}
                            style={menuStyle}
                          >
                            <MenuItem type="button" role="menuitem" aria-label="复制所选卡片"  onClick={() => { setShowBatchMore(false); duplicateSelection(); }}>
                              <Copy size={15} className="shrink-0" /> 复制
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="收藏所选卡片"  onClick={() => { setShowBatchMore(false); toggleFavorite(selectedNodes); }}>
                              <Star size={15} className="shrink-0" /> 收藏
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="置顶所选卡片"  onClick={() => { setShowBatchMore(false); togglePin(selectedNodes); }}>
                              <Pin size={15} className="shrink-0" /> 置顶
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="批量重命名所选卡片"  onClick={() => { setShowBatchMore(false); setBatchDialog("rename"); }}>
                              <SquarePen size={15} className="shrink-0" /> 批量重命名
                            </MenuItem>
                            <MenuItem type="button" role="menuitem" aria-label="批量打标签所选卡片"  onClick={() => { setShowBatchMore(false); setBatchDialog("tags"); }}>
                              <Bookmark size={15} className="shrink-0" /> 批量打标签
                            </MenuItem>
                          </div>
                        )}
                      </div>
                      <DarkBarButton
                        type="button"
                        aria-label="取消多选"
                        title="取消多选"
                        iconOnly className="shrink-0"
                        onClick={() => setSelectedId(null)}
                      >
                        <X size={15} />
                      </DarkBarButton>
                    </div>
                  </div>
                );
              })()}
          </div>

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
                  复制时会自动拼好带人物一致性的视频提示词。也可以加 IP-Adapter /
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
        </div>


      {/* Jimeng top bar: project name + 资产管理 + merged status
          on the left, search / export / more on the right
          （历史 / 主题 live in 更多）.
          No docked columns — the canvas runs full-screen under it. */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-40 flex items-start justify-between gap-2 px-3 pt-safe-offset-3 sm:px-4">
        <div className="glass-panel pointer-events-auto relative flex min-w-0 items-center gap-0.5 rounded-full p-1">
          <button
            type="button"
            data-popup
            aria-label="切换项目"
            aria-expanded={showBoards}
            onClick={() => {
              closeMenus("boards");
              closePanels();
              setShowBoards((v) => !v);
            }}
            className={`flex max-w-[30vw] items-center gap-1 rounded-full px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)] sm:max-w-[240px] ${showBoards ? "bg-[var(--surface-2)]" : ""}`}
          >
            <span className="truncate text-[15px] font-semibold tracking-tight">
              {activeBoard?.name ?? (openError ? "没打开" : "加载中…")}
            </span>
            <ChevronDown size={15} className="chevron-rotate shrink-0 text-[var(--dim)]" />
          </button>
          {boardsPresence.mounted && (
            <BoardMenu
              leaving={boardsPresence.leaving}
              boards={boards}
              activeId={activeBoardId}
              onSwitch={(id) => {
                setBoardId(id);
                setSelectedId(null);
                setSelectedEdgeId(null);
                setConnectFromId(null);
                setShowBoards(false);
              }}
              onClose={() => setShowBoards(false)}
              invalidate={invalidateBoard}
              showNotice={showNotice}
              onOpenStory={() => {
                setShowBoards(false);
                setShowStory(true);
              }}
            />
          )}
          <span aria-hidden="true" className="mx-0.5 h-5 w-px shrink-0 bg-[var(--border)]" />
          <button
            type="button"
            aria-label="资产管理：画布资产与全部资产"
            aria-pressed={showAssets}
            title="资产管理（画布资产 / 全部资产）"
            onClick={() => {
              closeMenus();
              setShowLayers(false);
              setShowTimeline(false);
              setShowAssets((v) => !v);
            }}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-medium hover:bg-[var(--surface-2)] ${showAssets ? "bg-[var(--surface-2)] text-[var(--accent)]" : ""}`}
          >
            <LayoutGrid size={16} className="shrink-0" />
            <span className="hidden min-[520px]:inline">资产管理</span>
          </button>
          <span className="hidden shrink-0 items-center gap-1.5 border-l border-[var(--border)] pl-2.5 pr-1 text-[11px] tabular-nums text-[var(--dim)] md:flex">
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${mutating > 0 ? "save-dot-busy bg-amber-400" : "bg-emerald-500"}`}
            />
            {nodes.length} 节点 ·{" "}
            {!isOnline || usingCache
              ? "离线缓存"
              : mutating > 0
                ? "保存中…"
                : syncConflict
                  ? "别处有更新"
                  : syncQuery.data
                    ? `已同步 ${new Date(syncQuery.data.serverTime).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false })}`
                    : "已保存"}
          </span>
        </div>
        <div className="glass-panel pointer-events-auto flex shrink-0 flex-nowrap items-center gap-0.5 rounded-full p-1">
          <button
            type="button"
            aria-label="全局搜索"
            aria-pressed={showSearch}
            title="全局搜索：卡片、提示词、标签、项目（Ctrl+K）"
            onClick={() => setShowSearch(true)}
            className={`flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-2)] ${showSearch ? "bg-[var(--surface-2)]" : ""}`}
          >
            <Search size={17} />
          </button>
          <div className="relative">
            <button
              type="button"
              data-popup
              aria-label="导出"
              aria-expanded={showExportMenu}
              onClick={() => {
                closeMenus("export");
                closePanels();
                if (!showExportMenu) setShowExportMore(false);
                setShowExportMenu((v) => !v);
              }}
              className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-2 text-sm font-medium text-[var(--on-accent)]"
            >
              {exportBusy ? (
                <Spinner size={15} />
              ) : (
                <Download size={15} />
              )}
              {exportBusy ? "导出中…" : "导出"}
              <ChevronDown size={14} className="chevron-rotate" />
            </button>
            {exportPresence.mounted && (
              <div
                data-popup
                role="menu"
                aria-label="导出菜单"
                className={`glass-panel menu-panel menu-panel-wide absolute right-0 top-full z-50 mt-2 max-h-[calc(100vh-96px)] overflow-y-auto ${exportPresence.leaving ? "menu-out leaving" : "menu-in"}`}
                style={{ transformOrigin: "100% 0" }}
              >
                {/* Slim export menu (Figma/Jimeng spec): one scope
                    line, common exports only — icon + name + ext,
                    no group headers, no explanatory paragraphs.
                    Low-frequency formats fold under 更多格式.
                    Selection is the code-export scope, stated up
                    front; no silent card swapping. */}
                <div className="flex items-center gap-2 px-2.5 pb-0.5 pt-2">
                  <p className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight">
                    导出「{activeBoard?.name ?? "项目"}」
                    <span className="ml-2 text-xs font-normal text-[var(--dim)]">
                      {nodes.length} 张卡
                    </span>
                  </p>
                  {exportSelection.length > 0 && (
                    <button
                      type="button"
                      aria-label="取消选中，代码改为导出全部画板"
                      className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium"
                      onClick={() => setSelectedId(null)}
                    >
                      取消选中
                    </button>
                  )}
                </div>
                <p
                  className="truncate px-2.5 pb-1.5 text-xs text-[var(--dim)]"
                  role="status"
                >
                  {exportSelection.length === 0
                    ? "未选中 · 代码导出全部 UI 画板，其余导出整项目"
                    : exportSelection.length === 1
                      ? `已选中「${exportSelection[0]?.title || "未命名"}」· 只导这张卡`
                      : `已选中 ${exportSelection.length} 张卡 · 代码只导选中画板`}
                </p>
                <ExportMenuItem
                  icon={<Archive size={17} />}
                  iconBg="var(--accent-soft)"
                  iconColor="var(--accent)"
                  title="资产包 ZIP"
                  badge="推荐"
                  ext=".zip"
                  busy={exportBusy === "zip"}
                  disabled={exportBusy != null}
                  onClick={() => {
                    setShowExportMenu(false);
                    void exportZip();
                  }}
                />
                <ExportMenuItem
                  icon={<ImageIcon size={17} />}
                  iconBg="rgba(167,139,250,0.16)"
                  iconColor="#a78bfa"
                  title="画布 PNG"
                  ext=".png"
                  busy={exportBusy === "png"}
                  disabled={exportBusy != null}
                  onClick={() => {
                    setShowExportMenu(false);
                    void exportCanvasPng();
                  }}
                />
                {codeTarget.mode === "selected-lottie" ? (
                  <>
                    <ExportMenuItem
                      icon={<CirclePlay size={17} />}
                      iconBg="rgba(217,79,112,0.14)"
                      iconColor="#d94f70"
                      title="选中卡 Lottie JSON"
                      ext=".json"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportLottieCard(codeTarget.node, "json");
                      }}
                    />
                    <ExportMenuItem
                      icon={<FileCode2 size={17} />}
                      iconBg="rgba(249,115,22,0.14)"
                      iconColor="#ea580c"
                      title="选中卡 HTML 播放页"
                      ext=".html"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportLottieCard(codeTarget.node, "html");
                      }}
                    />
                  </>
                ) : codeTarget.mode === "selected-image" ? (
                  <>
                    <ExportMenuItem
                      icon={<ImageIcon size={17} />}
                      iconBg="rgba(167,139,250,0.16)"
                      iconColor="#a78bfa"
                      title="选中卡 PNG"
                      ext=".png"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        openPngExport(codeTarget.node.id, "original");
                      }}
                    />
                    <ExportMenuItem
                      icon={<FileCode2 size={17} />}
                      iconBg="rgba(249,115,22,0.14)"
                      iconColor="#ea580c"
                      title="选中卡 HTML 图片页"
                      ext=".html"
                      busy={exportBusy === "uicode"}
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportSelectedImageHtml(codeTarget.node);
                      }}
                    />
                  </>
                ) : codeTarget.mode === "blocked" ? (
                  <ExportMenuItem
                    icon={<Archive size={17} />}
                    iconBg="rgba(20,184,166,0.14)"
                    iconColor="#14b8a6"
                    title="UI 代码包 ZIP"
                    badge="可编辑"
                    ext=".zip"
                    disabled={exportBusy != null}
                    onClick={() => {
                      setShowExportMenu(false);
                      showNotice(codeTarget.reason);
                    }}
                  />
                ) : (
                  <ExportMenuItem
                    icon={<Archive size={17} />}
                    iconBg="rgba(20,184,166,0.14)"
                    iconColor="#14b8a6"
                    title="UI 代码包 ZIP"
                    badge="可编辑"
                    ext=".zip"
                    busy={exportBusy === "uicode"}
                    disabled={exportBusy != null}
                    onClick={() => {
                      setShowExportMenu(false);
                      void exportUiCode("package");
                    }}
                  />
                )}
                <ExportMenuItem
                  icon={<FileJson size={17} />}
                  iconBg="rgba(99,102,241,0.14)"
                  iconColor="#6366f1"
                  title="项目数据 JSON"
                  ext=".json"
                  disabled={exportBusy != null}
                  onClick={() => {
                    setShowExportMenu(false);
                    void exportProjectJson();
                  }}
                />
                <ExportMenuItem
                  icon={<Upload size={17} />}
                  iconBg="var(--surface-2)"
                  iconColor="var(--dim)"
                  title="导入项目 JSON"
                  ariaLabel="导入项目 JSON"
                  ext="导入"
                  busy={exportBusy === "import"}
                  disabled={exportBusy != null}
                  onClick={() => {
                    setShowExportMenu(false);
                    importInputRef.current?.click();
                  }}
                />
                <MenuDivider />
                <button
                  type="button"
                  aria-label="更多格式"
                  aria-expanded={showExportMore}
                  onClick={() => setShowExportMore((v) => !v)}
                  className="flex w-full items-center gap-2.5 rounded-2xl px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--surface-2)] focus-visible:bg-[var(--surface-2)] focus-visible:outline-none"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-2)] text-[var(--dim)]"
                  >
                    <MoreHorizontal size={17} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium leading-snug">
                    更多格式
                  </span>
                  <ChevronDown
                    size={15}
                    className="chevron-rotate shrink-0 text-[var(--dim)]"
                  />
                </button>
                {showExportMore && (
                  <div>
                    {codeTarget.mode !== "selected-image" &&
                      codeTarget.mode !== "blocked" && (
                        <>
                          <ExportMenuItem
                            icon={<FileCode2 size={17} />}
                            iconBg="rgba(249,115,22,0.14)"
                            iconColor="#ea580c"
                            title="HTML/CSS 单文件"
                            ext={selectedUiFrame || uiFrameNodes.length <= 1 ? ".html" : ".zip"}
                            disabled={exportBusy != null}
                            onClick={() => {
                              setShowExportMenu(false);
                              void exportUiCode("html");
                            }}
                          />
                          <ExportMenuItem
                            icon={<Braces size={17} />}
                            iconBg="rgba(56,189,248,0.14)"
                            iconColor="#0284c7"
                            title="React + Tailwind"
                            ext={selectedUiFrame || uiFrameNodes.length <= 1 ? ".tsx" : ".zip"}
                            disabled={exportBusy != null}
                            onClick={() => {
                              setShowExportMenu(false);
                              void exportUiCode("react");
                            }}
                          />
                          <ExportMenuItem
                            icon={<Palette size={17} />}
                            iconBg="rgba(167,139,250,0.16)"
                            iconColor="#8b5cf6"
                            title="设计令牌 CSS"
                            ext={selectedUiFrame || uiFrameNodes.length <= 1 ? ".css" : ".zip"}
                            disabled={exportBusy != null}
                            onClick={() => {
                              setShowExportMenu(false);
                              void exportUiCode("tokens");
                            }}
                          />
                          <ExportMenuItem
                            icon={<FileJson size={17} />}
                            iconBg="rgba(99,102,241,0.14)"
                            iconColor="#6366f1"
                            title="design.json 设计源"
                            ext={selectedUiFrame || uiFrameNodes.length <= 1 ? ".json" : ".zip"}
                            disabled={exportBusy != null}
                            onClick={() => {
                              setShowExportMenu(false);
                              void exportUiCode("design");
                            }}
                          />
                        </>
                      )}
                    <ExportMenuItem
                      icon={<FileText size={17} />}
                      iconBg="rgba(56,189,248,0.14)"
                      iconColor="#38bdf8"
                      title="Markdown 资产包"
                      ext=".md"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        exportMarkdown();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Table2 size={17} />}
                      iconBg="rgba(132,204,22,0.16)"
                      iconColor="#65a30d"
                      title="CSV 资产清单"
                      ext=".csv"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        exportCsv();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Film size={17} />}
                      iconBg="rgba(132,204,22,0.16)"
                      iconColor="#65a30d"
                      title="分镜表 CSV"
                      ext=".csv"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        exportStoryboard();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Clapperboard size={17} />}
                      iconBg="rgba(249,99,2,0.12)"
                      iconColor="var(--accent)"
                      title="逐镜提示词包"
                      ext=".txt"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        exportShotPack();
                      }}
                    />
                    <ExportMenuItem
                      icon={<FileText size={17} />}
                      iconBg="rgba(56,189,248,0.14)"
                      iconColor="#0284c7"
                      title="字幕 SRT"
                      ext=".srt"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportSubtitles();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Film size={17} />}
                      iconBg="rgba(249,99,2,0.12)"
                      iconColor="var(--accent)"
                      title="剪辑清单（三轨）"
                      ext=".txt"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportEditList();
                      }}
                    />
                    <ExportMenuItem
                      icon={<ShieldCheck size={17} />}
                      iconBg="rgba(20,184,166,0.14)"
                      iconColor="#0d9488"
                      title="镜头质检报告"
                      ext=".md"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        void exportQcReport();
                      }}
                    />
                    <ExportMenuItem
                      icon={<Workflow size={17} />}
                      iconBg="rgba(20,184,166,0.14)"
                      iconColor="#14b8a6"
                      title="ComfyUI 工作流"
                      ext=".json"
                      disabled={exportBusy != null}
                      onClick={() => {
                        setShowExportMenu(false);
                        exportWorkflow();
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="relative">
            <button
              type="button"
              data-popup
              aria-label="更多"
              aria-expanded={showTopMore}
              title="更多：历史、主题、整理、预览、帮助"
              onClick={() => {
                closeMenus("topMore");
                closePanels();
                setShowTopMore((v) => !v);
              }}
              className={`relative flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-2)] ${showTopMore ? "bg-[var(--surface-2)]" : ""}`}
            >
              <MoreHorizontal size={18} />
              {readOnlyManual && (
                <span aria-hidden="true" className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
              )}
            </button>
            {topMorePresence.mounted && (
              <div
                data-popup
                role="menu"
                aria-label="更多菜单"
                className={`glass-panel menu-panel absolute right-0 top-full z-50 mt-2 max-h-[calc(100vh-96px)] overflow-y-auto ${topMorePresence.leaving ? "menu-out leaving" : "menu-in"}`}
                style={{ transformOrigin: "100% 0" }}
              >
                <MenuGroup>画布</MenuGroup>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label={readOnlyManual ? "退出只读预览" : "只读预览"}
                  aria-pressed={readOnlyManual}
                  disabled={usingCache}
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setReadOnly((v) => !v);
                    setConnectFromId(null);
                    setContextMenu(null);
                    showNotice(
                      readOnlyManual
                        ? "已退出只读，可以编辑了"
                        : "只读预览中：可平移、缩放、看图，不能改卡",
                    );
                  }}
                >
                  <Eye size={17} className="shrink-0 text-[var(--dim)]" />
                  {readOnlyManual ? "退出只读预览" : "只读预览"}
                  {readOnlyManual && <span className="menu-hint">开</span>}
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="版本历史"
                  aria-pressed={showHistory}
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setShowHistory(true);
                  }}
                >
                  <History size={17} className="shrink-0 text-[var(--dim)]" />
                  版本历史
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label={theme === "dark" ? "切换浅色主题" : "切换深色主题"}
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setTheme((t) => (t === "dark" ? "light" : "dark"));
                  }}
                >
                  {theme === "dark" ? (
                    <Sun size={17} className="shrink-0 text-[var(--dim)]" />
                  ) : (
                    <Moon size={17} className="shrink-0 text-[var(--dim)]" />
                  )}
                  {theme === "dark" ? "浅色主题" : "深色主题"}
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="撤销"
                  disabled={pastRef.current.length === 0 || historyBusy}
                  className="sm:hidden"
                  onClick={() => {
                    setShowTopMore(false);
                    undo();
                  }}
                >
                  <Undo2 size={17} className="shrink-0 text-[var(--dim)]" />
                  撤销
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="重做"
                  disabled={futureRef.current.length === 0 || historyBusy}
                  className="sm:hidden"
                  onClick={() => {
                    setShowTopMore(false);
                    redo();
                  }}
                >
                  <Redo2 size={17} className="shrink-0 text-[var(--dim)]" />
                  重做
                </MenuItem>
                {!readOnly && (
                  <>
                    <MenuGroup>整理</MenuGroup>
                    <MenuItem
                      type="button"
                      role="menuitem"
                      aria-label="智能整理"
                      aria-expanded={showTidyMenu}
                      
                      onClick={() => setShowTidyMenu((v) => !v)}
                    >
                      {duplicateBusy ? (
                        <Spinner size={17} className="shrink-0 text-[var(--dim)]" />
                      ) : (
                        <LayoutGrid size={17} className="shrink-0 text-[var(--dim)]" />
                      )}
                      智能整理
                      <ChevronDown size={15} className="chevron-rotate menu-hint" />
                    </MenuItem>
                    {showTidyMenu && (
                      <>
                        {(
                          [
                            ["type", "按类型分列"],
                            ["rows", "按类型横排"],
                            ["grid", "网格排版"],
                          ] as const
                        ).map(([mode, label]) => (
                          <MenuItem
                            key={mode}
                            type="button"
                            role="menuitem"
                            aria-label={label}
                            sub
                            onClick={() => {
                              setShowTopMore(false);
                              tidyLayout(mode);
                            }}
                          >
                            {label}
                          </MenuItem>
                        ))}
                        <MenuItem
                          type="button"
                          role="menuitem"
                          aria-label="镜头一键编号"
                          sub
                          onClick={() => {
                            setShowTopMore(false);
                            numberShots();
                          }}
                        >
                          镜头一键编号
                        </MenuItem>
                        <MenuItem
                          type="button"
                          role="menuitem"
                          aria-label="全部镜头批量出图"
                          sub
                          onClick={() => {
                            setShowTopMore(false);
                            void runBatchGenerate(sortedShots(nodes));
                          }}
                        >
                          全部镜头批量出图
                          <span className="menu-hint">{sortedShots(nodes).length} 镜</span>
                        </MenuItem>
                        <MenuItem
                          type="button"
                          role="menuitem"
                          aria-label="检测重复图片"
                          disabled={duplicateBusy}
                          sub
                          onClick={() => void detectDuplicates()}
                        >
                          检测重复图片
                        </MenuItem>
                      </>
                    )}
                  </>
                )}
                <MenuGroup>数据</MenuGroup>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="打开回收站"
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setDataPanel("trash");
                  }}
                >
                  <Trash2 size={17} className="shrink-0 text-[var(--dim)]" />
                  回收站
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="打开操作记录"
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setDataPanel("activity");
                  }}
                >
                  <Activity size={17} className="shrink-0 text-[var(--dim)]" />
                  操作记录
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="自动备份设置"
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setDataPanel("backup");
                  }}
                >
                  <ShieldCheck size={17} className="shrink-0 text-[var(--dim)]" />
                  自动备份
                  <span className="menu-hint">
                    {autoBackup.enabled
                      ? `已开启 · ${autoBackup.intervalMin} 分钟`
                      : "已关闭"}
                  </span>
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="打开运行状态"
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setDataPanel("ops");
                  }}
                >
                  <Activity size={17} className="shrink-0 text-[var(--dim)]" />
                  运行状态
                  {perfNow.level !== "ok" && offlineQueue.length === 0 && (
                    <span className="menu-hint">{perfNow.level === "high" ? "画布偏重" : `${nodes.length} 张卡`}</span>
                  )}
                  {offlineQueue.length > 0 && (
                    <span className="menu-hint">
                      待同步 {offlineQueue.length} 项
                    </span>
                  )}
                </MenuItem>
                <MenuGroup>帮助</MenuGroup>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="使用帮助"
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setShowHelp(true);
                  }}
                >
                  <HelpCircle size={17} className="shrink-0 text-[var(--dim)]" />
                  使用帮助
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label={`关于无限画布工作台，版本 ${APP_VERSION}`}
                  
                  onClick={() => {
                    setShowTopMore(false);
                    showNotice(`无限画布工作台 v${APP_VERSION} · 本版：${APP_RELEASE_NOTE}`);
                  }}
                >
                  <Info size={17} className="shrink-0 text-[var(--dim)]" />
                  关于
                  <span className="menu-hint">v{APP_VERSION}</span>
                </MenuItem>
                <MenuItem
                  type="button"
                  role="menuitem"
                  aria-label="三步新手引导"
                  
                  onClick={() => {
                    setShowTopMore(false);
                    setGuideStep(0);
                    setShowGuide(true);
                  }}
                >
                  <MousePointerClick size={17} className="shrink-0 text-[var(--dim)]" />
                  三步新手引导
                </MenuItem>
              </div>
            )}
          </div>
        </div>
      </header>

        {/* Connect banner */}
        {bannerPresence.mounted && bannerNode && (
          <div className={`${bannerPresence.leaving ? "banner-out leaving" : "banner-in"} absolute left-2 right-2 top-[76px] z-40 mx-auto flex w-fit max-w-[calc(100%-16px)] items-center gap-2 rounded-full bg-[var(--accent)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--on-accent)] shadow-lg`}>
            <span className="min-w-0">
              从「{bannerNode.title || KIND_META[bannerNode.kind].label}」连到…点另一张卡
            </span>
            <button
              type="button"
              aria-label="取消连线"
              onClick={() => setConnectFromId(null)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              style={{ background: "rgba(0,0,0,0.15)" }}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Text tool hint */}
        {textToolArmed && (
          <div className="banner-in absolute left-2 right-2 top-[76px] z-40 mx-auto flex w-fit max-w-[calc(100%-16px)] items-center gap-2 rounded-full bg-[var(--accent)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--on-accent)] shadow-lg">
            <span className="min-w-0">点画布任意位置放文字</span>
            <button
              type="button"
              aria-label="取消文字工具"
              onClick={() => setTextToolArmed(false)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              style={{ background: "rgba(0,0,0,0.15)" }}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Offline / pending-sync banner */}
        {(!isOnline || usingCache || offlineQueue.length > 0) && (
          <div
            role="status"
            aria-live="polite"
            className="banner-in absolute left-2 right-2 top-[76px] z-[35] mx-auto flex w-fit max-w-[calc(100%-16px)] items-center gap-2 rounded-full bg-[var(--text)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--bg)] shadow-lg"
          >
            <WifiOff size={15} className="shrink-0" />
            <span className="min-w-0">
              {!isOnline || usingCache
                ? `离线模式，编辑会保存在本机${offlineQueue.length > 0 ? `（待同步 ${offlineQueue.length} 项）` : ""}，联网后自动同步`
                : `有 ${offlineQueue.length} 项离线编辑待同步`}
            </span>
            <button
              type="button"
              aria-label={isOnline ? "立即同步离线编辑" : "重新连接"}
              onClick={() => {
                retryOpen();
                void replayQueue();
              }}
              className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold"
              style={{ background: "rgba(127,127,127,0.35)" }}
            >
              {isOnline ? "立即同步" : "重连"}
            </button>
          </div>
        )}

        {/* Jimeng left rail: floating vertical icon toolbar.
            Pure icons, name shows on hover (tooltip) / long-press
            title. Slides right when the asset drawer is open. */}
        {!readOnly && (
        <nav
          aria-label="添加卡片"
          className="glass-panel tool-rail absolute top-[72px] z-30 flex flex-col gap-0 rounded-[18px] p-1"
        >
          <button
            type="button"
            aria-label="选择工具"
            aria-pressed={!handTool && connectFromId == null && !textToolArmed}
            title="选择（V）：点卡片选中，拖空白框选，按住空格临时抓手"
            className={`${toolbarBtn} ${!handTool && connectFromId == null && !textToolArmed ? "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]" : ""}`}
            onClick={() => {
              setHandTool(false);
              setConnectFromId(null);
              setTextToolArmed(false);
            }}
          >
            <MousePointer2 size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">选择</span>
          </button>
          <button
            type="button"
            aria-label="抓手工具：按住拖动画布"
            aria-pressed={handTool}
            title="抓手（H）：按住任意位置拖动画布，再点一次或按 V 回到选择"
            className={`${toolbarBtn} ${handTool ? "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]" : ""}`}
            onClick={() => {
              const next = !handTool;
              setHandTool(next);
              if (next) {
                setConnectFromId(null);
                setTextToolArmed(false);
                showNotice("抓手模式：按住任意位置拖动画布，点选择工具退出");
              }
            }}
          >
            <Hand size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">抓手</span>
          </button>
          <span aria-hidden="true" className="mx-auto my-1 h-px w-5 shrink-0 bg-[var(--border)]" />
          <button
            type="button"
            aria-label="文字工具：点画布任意位置输入文字"
            aria-pressed={textToolArmed}
            title="文字（T）：点画布任意位置输入，双击文字再编辑"
            className={`${toolbarBtn} ${textToolArmed ? "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]" : ""}`}
            onClick={() => {
              setHandTool(false);
              setConnectFromId(null);
              setTextToolArmed((v) => !v);
            }}
          >
            <Type size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">文字</span>
          </button>
          <div className="relative shrink-0">
            <button
              type="button"
              data-popup
              aria-label="图形工具：矩形、圆形、线条、箭头"
              aria-expanded={showShapeMenu}
              title="图形（矩形 / 圆形 / 线条 / 箭头）"
              className={`${toolbarBtn} ${showShapeMenu ? "bg-[var(--surface-2)] text-[var(--text)]" : ""}`}
              onClick={() => { closeMenus("shape"); closePanels(); setShowShapeMenu((v) => !v); }}
            >
              <Shapes size={17} strokeWidth={1.8} />
              <span className="tool-tip" aria-hidden="true">图形</span>
            </button>
            {showShapeMenu && (
              <div data-popup role="menu" aria-label="图形菜单" className="glass-panel menu-panel menu-in absolute left-full top-0 z-50 ml-2.5" style={{ transformOrigin: "0 0" }}>
                <MenuGroup>图形</MenuGroup>
                {SHAPE_TYPES.map((t) => (
                  <MenuItem
                    key={t.key}
                    type="button"
                    role="menuitem"
                    aria-label={`新建${t.label}图形`}
                    
                    onClick={() => {
                      setShowShapeMenu(false);
                      const slim = t.key === "line" || t.key === "arrow";
                      addNode("shape", undefined, {
                        title: t.label,
                        w: slim ? 300 : 240,
                        h: slim ? 72 : t.key === "ellipse" ? 200 : 160,
                        data: { shapeType: t.key, fill: slim ? "" : "#2f8fc4", stroke: slim ? "#f96302" : "#17171a", strokeWidth: slim ? "4" : "2" },
                      });
                    }}
                  >
                    {t.key === "ellipse" ? <Circle size={16} /> : t.key === "triangle" ? <Triangle size={16} /> : t.key === "diamond" ? <Diamond size={16} /> : t.key === "arrow" ? <MoveUpRight size={16} /> : t.key === "line" ? <Minus size={16} /> : <Square size={16} />}
                    {t.label}
                  </MenuItem>
                ))}
              </div>
            )}
          </div>
          <button type="button" aria-label="新建提示词卡" title="提示词卡" className={toolbarBtn} onClick={() => addNode("prompt")}>
            <FileText size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">提示词</span>
          </button>
          <button type="button" aria-label="新建参考图卡" title="参考图卡" className={toolbarBtn} onClick={() => addNode("image")}>
            <ImageIcon size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">图片</span>
          </button>
          <button type="button" aria-label="新建人物卡" title="人物卡" className={toolbarBtn} onClick={() => addNode("character")}>
            <PersonStanding size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">人物</span>
          </button>
          <button type="button" aria-label="新建镜头卡" title="镜头卡（视频）" className={toolbarBtn} onClick={() => addNode("shot")}>
            <Clapperboard size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">镜头</span>
          </button>
          <button
            type="button"
            aria-label="连线"
            aria-pressed={connectFromId != null}
            title="连线"
            className={`${toolbarBtn} ${connectFromId != null ? "bg-[var(--accent)] text-[var(--on-accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]" : ""}`}
            onClick={() => {
              if (connectFromId != null) setConnectFromId(null);
              else if (selected) {
                setHandTool(false);
                setConnectFromId(selected.id);
                showNotice("再点一张卡片，就把它们连起来");
              } else showNotice("先点选一张卡片，再点连线");
            }}
          >
            <Link2 size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">连线</span>
          </button>
          <button
            type="button"
            aria-label="新建分组框"
            title="分组框（选中多张时框成一组）"
            className={toolbarBtn}
            onClick={() => {
              if (selectedNodes.length > 0) createFrameAround(selectedNodes);
              else addNode("frame");
            }}
          >
            <Frame size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">分组框</span>
          </button>
          <span aria-hidden="true" className="mx-auto my-1 h-px w-5 shrink-0 bg-[var(--border)]" />
          <button type="button" aria-label="上传参考图" title="上传参考图" className={toolbarBtn} onClick={() => pickImageFor(null)}>
            <Upload size={17} strokeWidth={1.8} />
            <span className="tool-tip" aria-hidden="true">上传</span>
          </button>
          <div className="relative shrink-0">
            <button
              type="button"
              data-popup
              aria-label="更多工具"
              aria-expanded={showMoreTools}
              title="更多工具：UI 设计、主体、音频、Lottie、卡片模板、图层、时间线、便签、批注、适配器"
              className={`${toolbarBtn} ${showMoreTools ? "bg-[var(--surface-2)] text-[var(--text)]" : ""}`}
              onClick={() => {
                closeMenus("moreTools");
                closePanels();
                setShowMoreTools((v) => !v);
              }}
            >
              <MoreHorizontal size={17} strokeWidth={1.8} />
              <span className="tool-tip" aria-hidden="true">更多工具</span>
            </button>
            {moreToolsPresence.mounted && (
              <div
                data-popup
                role="menu"
                aria-label="更多工具菜单"
                className={`glass-panel menu-panel absolute bottom-0 left-full z-50 ml-2.5 max-h-[calc(100vh-24px)] overflow-y-auto ${moreToolsPresence.leaving ? "menu-out leaving" : "menu-in"}`}
                style={{ transformOrigin: "0 100%" }}
              >
                <MenuGroup>添加</MenuGroup>
                <MenuItem type="button" role="menuitem" aria-label="新建主体卡"  onClick={() => { setShowMoreTools(false); addNode("subject"); }}>
                  <Fingerprint size={17} className="shrink-0 text-[var(--accent)]" /> 主体
                  <span className="menu-hint">多参考图 · 一致性</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="新建 UI 设计画板"  onClick={() => { setShowMoreTools(false); addNode("ui"); }}>
                  <LayoutDashboard size={17} className="shrink-0 text-[#6366f1]" /> UI 设计
                  <span className="menu-hint">画板 · 组件 · 令牌</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="AI 一句话生成 UI 界面"  onClick={() => { closeMenus(); setShowUiGenerate(true); }}>
                  <Sparkles size={17} className="shrink-0 text-[var(--accent)]" /> AI 生成 UI
                  <span className="menu-hint">一句话出界面</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="上传音频新建音频卡"  onClick={() => { setShowMoreTools(false); pickAudioFor(null); }}>
                  <AudioLines size={17} className="shrink-0 text-[#14b8a6]" /> 音频
                  <span className="menu-hint">配音 / 音效 / 配乐</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="导入 Lottie JSON 新建动画卡"  onClick={() => { setShowMoreTools(false); pickLottieFor(null); }}>
                  <CirclePlay size={17} className="shrink-0 text-[#d94f70]" /> Lottie 动画
                  <span className="menu-hint">导入 JSON · 画布播放</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="批量导入图片音频 Lottie"  onClick={() => { setShowMoreTools(false); batchInputRef.current?.click(); }}>
                  <Files size={17} className="shrink-0 text-[var(--accent)]" /> 批量导入
                  <span className="menu-hint">多选图片 / 音频 / Lottie</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="导入整个文件夹"  onClick={() => { setShowMoreTools(false); folderInputRef.current?.click(); }}>
                  <FolderUp size={17} className="shrink-0 text-[var(--accent)]" /> 导入文件夹
                  <span className="menu-hint">整文件夹资产一次进画布</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="打开卡片模板"  onClick={() => { closeMenus(); setShowTemplates(true); }}>
                  <LayoutTemplate size={17} className="shrink-0 text-[var(--accent)]" /> 卡片模板
                  <span className="menu-hint">存好的卡一键复用</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="打开图层面板"  onClick={() => { closeMenus(); setShowAssets(false); setShowTimeline(false); setShowLayers(true); }}>
                  <Layers size={17} className="shrink-0 text-[var(--dim)]" /> 图层
                  <span className="menu-hint">排序 · 锁定 · 隐藏</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="打开时间线"  onClick={() => { closeMenus(); setShowAssets(false); setShowLayers(false); setShowTimeline(true); }}>
                  <Film size={17} className="shrink-0 text-[var(--dim)]" /> 时间线
                  <span className="menu-hint">镜头轨道 · 预览</span>
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="新建便签"  onClick={() => { setShowMoreTools(false); addNode("note"); }}>
                  <StickyNote size={17} className="shrink-0 text-[var(--dim)]" /> 便签
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="新建批注卡"  onClick={() => { setShowMoreTools(false); addNode("comment"); }}>
                  <MessageSquarePlus size={17} className="shrink-0 text-[var(--dim)]" /> 批注
                  
                </MenuItem>
                <MenuGroup>适配器（ComfyUI）</MenuGroup>
                <MenuItem type="button" role="menuitem" aria-label="新建 IP-Adapter 节点"  onClick={() => { setShowMoreTools(false); addNode("ipadapter"); }}>
                  <Blend size={17} className="shrink-0 text-[#14b8a6]" /> IP-Adapter
                  
                </MenuItem>
                <MenuItem type="button" role="menuitem" aria-label="新建 InstantID 节点"  onClick={() => { setShowMoreTools(false); addNode("instantid"); }}>
                  <ScanFace size={17} className="shrink-0 text-[#6366f1]" /> InstantID
                  
                </MenuItem>
              </div>
            )}
          </div>
        </nav>
        )}

        {/* Card-search navigation capsule: after a jump closes the
            asset panel (phones) or the user closes it (desktop),
            prev/next + hit count stay reachable over the canvas. */}
        {cardSearchNav &&
          !assetsPresence.mounted &&
          cardSearchNav.boardId === activeBoardId &&
          cardSearchNav.hitIds.length > 0 && (
            <div
              role="group"
              aria-label="搜索结果导航"
              className="dark-bar banner-in absolute bottom-safe-offset-16 left-1/2 z-40 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-0.5 rounded-full p-1 sm:bottom-[72px]"
            >
              <span className="flex min-w-0 items-center gap-1.5 pl-2.5 text-[13px]">
                <Search size={14} className="shrink-0 opacity-70" />
                <span className="max-w-[110px] truncate">{cardSearchNav.query}</span>
                <span
                  role="status"
                  aria-label={`第 ${Math.max(0, cardSearchNav.hitIds.indexOf(cardSearchNav.currentId ?? -1) + 1)} 个命中，共 ${cardSearchNav.hitIds.length} 个`}
                  className="shrink-0 tabular-nums opacity-80"
                >
                  {searchHitCountLabel(
                    cardSearchNav.currentId == null
                      ? -1
                      : cardSearchNav.hitIds.indexOf(cardSearchNav.currentId),
                    cardSearchNav.hitIds.length,
                  )}
                </span>
              </span>
              <button
                type="button"
                aria-label="上一个命中卡片"
                title="上一个命中（Shift+回车）"
                onClick={() => stepCardSearch(-1)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
              >
                <ChevronUp size={18} />
              </button>
              <button
                type="button"
                aria-label="下一个命中卡片"
                title="下一个命中（回车）"
                onClick={() => stepCardSearch(1)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
              >
                <ChevronDown size={18} />
              </button>
              <button
                type="button"
                aria-label="结束搜索导航"
                title="结束搜索导航"
                onClick={() => setCardSearchNav(null)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
              >
                <X size={16} />
              </button>
            </div>
          )}

        {/* Zoom controls: bottom-left capsule (Jimeng) */}
        {/* z-40: the bookmark menu hangs off this capsule and must
            paint above the minimap (z-30) sitting just over it. */}
        <div className="glass-panel absolute bottom-safe-offset-3 left-3 z-40 flex items-center gap-0 rounded-full p-0.5 sm:bottom-4 sm:left-4">
          <button
            type="button"
            aria-label="撤销"
            title="撤销（Ctrl+Z）"
            disabled={pastRef.current.length === 0 || historyBusy}
            className="hidden h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-35 sm:flex"
            onClick={undo}
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            aria-label="重做"
            title="重做（Ctrl+Shift+Z）"
            disabled={futureRef.current.length === 0 || historyBusy}
            className="hidden h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-35 sm:flex"
            onClick={redo}
          >
            <Redo2 size={14} />
          </button>
          <span aria-hidden="true" className="mx-0.5 hidden h-4 w-px bg-[var(--border)] sm:block" />
          <button
            type="button"
            aria-label="缩小"
            className="flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            onClick={() => zoomStep(1 / 1.25)}
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            aria-label="回到 100%"
            title="回到 100%"
            className="min-h-0 min-w-[36px] rounded-full px-0.5 text-[11px] tabular-nums sm:min-w-[38px] text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            onClick={() => zoomStep(1 / viewport.k)}
          >
            {Math.round(viewport.k * 100)}%
          </button>
          <button
            type="button"
            aria-label="放大"
            className="flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            onClick={() => zoomStep(1.25)}
          >
            <Plus size={14} />
          </button>
          <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[var(--border)]" />
          <button
            type="button"
            aria-label="适应全部卡片"
            title="适应全部"
            className="flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            onClick={() => fitAll()}
          >
            <Maximize size={13} />
          </button>
          <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[var(--border)]" />
          <button
            type="button"
            aria-label={showTimeline ? "关闭时间线" : "打开时间线"}
            aria-pressed={showTimeline}
            className={`zoom-tip-btn relative flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full hover:bg-[var(--surface-2)] hover:text-[var(--text)] ${showTimeline ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
            onClick={() => { closeMenus(); setShowLayers(false); setShowAssets(false); setShowTimeline((v) => !v); }}
          >
            <Film size={13} />
            <span className="zoom-tip" aria-hidden="true">时间线</span>
          </button>
          <button
            type="button"
            aria-label={showLayers ? "关闭图层面板" : "打开图层面板"}
            aria-pressed={showLayers}
            className={`zoom-tip-btn relative flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full hover:bg-[var(--surface-2)] hover:text-[var(--text)] ${showLayers ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
            onClick={() => { closeMenus(); setShowAssets(false); setShowTimeline(false); setShowLayers((v) => !v); }}
          >
            <Layers size={13} />
            <span className="zoom-tip" aria-hidden="true">图层</span>
          </button>
          <button
            type="button"
            aria-label={showMinimap ? "关闭小地图" : "打开小地图"}
            aria-pressed={showMinimap}
            className={`zoom-tip-btn relative flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full hover:bg-[var(--surface-2)] hover:text-[var(--text)] ${showMinimap ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
            onClick={() => { closeMenus(); toggleMinimap(); }}
          >
            <MapIcon size={13} />
            <span className="zoom-tip" aria-hidden="true">小地图</span>
          </button>
          <span aria-hidden="true" className="mx-0.5 hidden h-4 w-px bg-[var(--border)] sm:block" />
          <div className="relative shrink-0">
            <button
              type="button"
              data-popup
              aria-label="书签视角"
              aria-expanded={showBookmarks}
              className={`zoom-tip-btn relative flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full hover:bg-[var(--surface-2)] hover:text-[var(--text)] ${showBookmarks ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
              onClick={() => { closeMenus("bookmarks"); closePanels(); setShowBookmarks((v) => !v); }}
            >
              <Bookmark size={13} />
              <span className="zoom-tip" aria-hidden="true">书签视角</span>
            </button>
          </div>
          {bookmarksPresence.mounted && activeBoardId != null && (
            <BookmarkMenu
              leaving={bookmarksPresence.leaving}
              boardId={activeBoardId}
              viewport={viewport}
              onJump={(v) => {
                animateViewport(v);
                setShowBookmarks(false);
              }}
              onClose={() => setShowBookmarks(false)}
              showNotice={showNotice}
            />
          )}
        </div>

        {showTimeline && (
          <TimelinePanel
            shots={sortedShots(nodes)}
            nodes={nodes}
            edges={edges}
            selectedId={selectedId}
            readOnly={readOnly}
            onSelect={(shot) => focusNode(shot)}
            onMove={(shot, dir) => moveShotInTimeline(shot, dir)}
            onReorder={(ordered) => reorderShots(ordered)}
            onPreview={() => setTimelinePreview(true)}
            onExportSrt={() => void exportSubtitles()}
            onExportEditList={() => void exportEditList()}
            onAddShot={() => addNode("shot")}
            onClose={() => setShowTimeline(false)}
          />
        )}
        {timelinePreview && sortedShots(nodes).length > 0 && (
          <TimelinePreview
            shots={sortedShots(nodes)}
            nodes={nodes}
            edges={edges}
            onSelect={(shot) => focusNode(shot)}
            onClose={() => setTimelinePreview(false)}
          />
        )}

        {/* Minimap */}
        {showMinimap && !showTimeline && nodes.length > 0 && (
          <Minimap
            nodes={nodes}
            viewport={viewport}
            canvasW={canvasSize.w}
            canvasH={canvasSize.h}
            selectedId={selectedId}
            selectedIds={selectedIds}
            onJump={(wx, wy) => {
              const el = canvasRef.current;
              if (!el) return;
              animateViewport({
                k: viewport.k,
                x: el.clientWidth / 2 - wx * viewport.k,
                y: el.clientHeight / 2 - wy * viewport.k,
              });
            }}
          />
        )}

        {/* On-demand right panels: 属性 / 生成 / AI — each appears
            only when its function is picked, never on selection. */}
        {inspectorPresence.mounted && renderInspector()}
        {generatePresence.mounted && renderGeneratePanel()}
        {aiPresence.mounted && renderAiChat()}

        {syncConflict && syncQuery.data && (
          <div role="alert" className="glass-panel banner-in absolute left-0 right-0 top-[68px] z-40 mx-auto flex w-fit max-w-[calc(100vw-24px)] items-center gap-2 rounded-full py-1.5 pl-3.5 pr-1.5 text-[13px] font-medium">
            <AlertTriangle size={15} className="shrink-0 text-[var(--warning)]" />
            <span className="min-w-0 truncate">画布已在别处更新（{syncQuery.data.nodeCount} 张卡），刷新看最新版</span>
            <button type="button" aria-label="刷新画布到最新版" onClick={() => { setSyncDismissedAt(syncQuery.data?.updatedAt ?? ""); void boardQuery.refetch(); void syncQuery.refetch(); showNotice("已刷新到最新版"); }} className="shrink-0 rounded-full bg-[var(--accent)] px-3 py-1.5 text-[13px] font-semibold text-[var(--on-accent)]">刷新</button>
            <button type="button" aria-label="暂不刷新，继续看当前版" onClick={() => setSyncDismissedAt(syncQuery.data?.updatedAt ?? "")} className="shrink-0 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] font-medium">先不刷</button>
          </div>
        )}

        {readOnlyManual && selected && (
          <button
            type="button"
            aria-label={`给选中卡「${selected.title || "未命名"}」加批注评论`}
            onClick={() => void addCommentFor(selected)}
            className="glass-panel absolute bottom-safe-offset-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-medium"
            style={{ marginLeft: "-72px" }}
          >
            <MessageSquarePlus size={15} className="text-[var(--accent)]" /> 给这张卡加批注
          </button>
        )}

        {/* 与 AI 对话 capsule (Jimeng bottom-right): opens the
            composer. Selecting picture(s) is sensed right here —
            the capsule carries the first thumbnail + count, and
            the composer opens with them as reference chips. */}
        {!showAiChat && (
          <button
            type="button"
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
            className={`glass-panel absolute bottom-safe-offset-3 right-3 text-[var(--text)] z-30 h-9 min-h-0 items-center gap-1.5 rounded-full py-0 pl-2 pr-3.5 text-[13px] font-medium sm:bottom-4 sm:right-4 sm:h-8 ${openPanel ? "hidden sm:flex" : "flex"}`}
          >
            {selectedImageRefs.length > 0 ? (
              <img
                src={
                  selectedImageRefs[0]?.thumbUrl ??
                  selectedImageRefs[0]?.imageUrl ??
                  ""
                }
                alt=""
                className="h-6 w-6 shrink-0 rounded-full object-cover"
                style={{ background: "var(--surface-2)" }}
              />
            ) : (
              <Sparkles size={14} className="ml-1.5 text-[var(--info)]" />
            )}
            与 AI 对话
            {selectedImageRefs.length > 1 && (
              <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[11px] font-semibold leading-none text-[var(--on-accent)]">
                {selectedImageRefs.length} 张图
              </span>
            )}
          </button>
        )}

        {/* Context menu (right-click / double-click blank) */}
        {contextMenu && (
          <>
            <div
              aria-hidden="true"
              className="absolute inset-0 z-40"
              onPointerDown={() => setContextMenu(null)}
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu(null);
              }}
            />
            <div
              role="menu"
              aria-label="画布菜单"
              className="glass-panel menu-panel menu-in absolute z-50 max-h-[calc(100vh-32px)] overflow-y-auto"
              style={{
                left: clamp(
                  contextMenu.x -
                    (canvasRef.current?.getBoundingClientRect().left ?? 0),
                  8,
                  Math.max(8, canvasSize.w - 280),
                ),
                top: clamp(
                  contextMenu.y -
                    (canvasRef.current?.getBoundingClientRect().top ?? 0),
                  8,
                  Math.max(8, canvasSize.h - 360),
                ),
                transformOrigin: "0 0",
              }}
            >
              {(() => {
                const targetNode =
                  contextMenu.nodeId != null
                    ? (nodeById.get(contextMenu.nodeId) ?? null)
                    : null;
                const close = () => setContextMenu(null);
                const at = { x: contextMenu.worldX, y: contextMenu.worldY };
                if (contextMenu.edgeId != null) {
                  return (
                    <>
                      <ContextMenuItem
                        label="编辑连线标签"
                        onClick={() => {
                          setSelectedEdgeId(contextMenu.edgeId);
                          close();
                        }}
                      />
                      <ContextMenuItem
                        label="删除这条连线"
                        danger
                        onClick={() => {
                          if (contextMenu.edgeId != null) {
                            deleteEdge.mutate(contextMenu.edgeId);
                          }
                          close();
                        }}
                      />
                    </>
                  );
                }
                if (targetNode) {
                  const multi = selectedIds.length > 1;
                  return (
                    <>
                      <p className="truncate px-3 pb-1 pt-2 text-xs font-medium text-[var(--dim)]">
                        {multi
                          ? `已选 ${selectedIds.length} 张卡`
                          : `${KIND_META[targetNode.kind].label}：${targetNode.title || "未命名"}`}
                      </p>
                      {hasCardImage(targetNode) && !multi && (
                        <ContextMenuItem
                          label="放大预览图片"
                          onClick={() => {
                            setPreviewId(targetNode.id);
                            close();
                          }}
                        />
                      )}
                      {!multi &&
                        (targetNode.kind === "character" ||
                          targetNode.kind === "shot" ||
                          targetNode.kind === "image" ||
                          targetNode.kind === "prompt") && (
                          <ContextMenuItem
                            label={
                              targetNode.kind === "shot"
                                ? "一键生成分镜图"
                                : "AI 生成新图"
                            }
                            onClick={() => {
                              void (async () => {
                                generateFromCard.mutate({
                                  sourceNodeId: targetNode.id,
                                  instruction: "",
                                  reference: await referencePayloadFor(referenceNodeFor(targetNode, nodes, edges)),
                                });
                              })();
                              close();
                            }}
                          />
                        )}
                      {!multi &&
                        (targetNode.kind === "character" ||
                          targetNode.kind === "shot" ||
                          targetNode.kind === "image" ||
                          targetNode.kind === "prompt") && (
                          <ContextMenuItem
                            label="多版本生成，九宫格挑选"
                            onClick={() => {
                              setVariantInstruction("");
                              setVariantNodeId(targetNode.id);
                              close();
                            }}
                          />
                        )}
                      {!multi && hasCardImage(targetNode) && (
                        <ContextMenuItem
                          label="编辑图片（裁剪 / 文字 / 圈注）"
                          onClick={() => {
                            openImageEditor(targetNode.id);
                            close();
                          }}
                        />
                      )}
                      {!multi && hasCardImage(targetNode) && (
                        <ContextMenuItem
                          label="导出 PNG（原图 / 透明抠图）…"
                          onClick={() => {
                            openPngExport(targetNode.id);
                            close();
                          }}
                        />
                      )}
                      {multi &&
                        selectedNodes.some((n) =>
                          GENERATABLE_KINDS.includes(n.kind),
                        ) && (
                          <ContextMenuItem
                            label="批量出图所选卡片"
                            onClick={() => {
                              void runBatchGenerate(selectedNodes);
                              close();
                            }}
                          />
                        )}
                      {multi &&
                        selectedNodes.some((n) => hasCardImage(n)) && (
                          <ContextMenuItem
                            label="批量导出透明 PNG（ZIP）"
                            onClick={() => {
                              void exportTransparentZip(selectedNodes);
                              close();
                            }}
                          />
                        )}
                      {!multi && targetNode.kind !== "comment" && (
                        <ContextMenuItem
                          label="加批注"
                          onClick={() => {
                            void addCommentFor(targetNode);
                            close();
                          }}
                        />
                      )}
                      {!multi && (
                        <ContextMenuItem
                          label="复制提示词"
                          onClick={() => {
                            void copyNodePack(targetNode);
                            close();
                          }}
                        />
                      )}
                      <ContextMenuItem
                        label={multi ? "复制所选卡片" : "复制这张卡"}
                        hint="Ctrl+D"
                        onClick={() => {
                          duplicateSelection();
                          close();
                        }}
                      />
                      <ContextMenuItem
                        label={
                          selectedNodes.some((n) => !isFavorite(n))
                            ? "收藏"
                            : "取消收藏"
                        }
                        onClick={() => {
                          toggleFavorite(
                            multi ? selectedNodes : [targetNode],
                          );
                          close();
                        }}
                      />
                      <ContextMenuItem
                        label={
                          selectedNodes.some((n) => !isPinned(n))
                            ? "置顶（始终在最上面）"
                            : "取消置顶"
                        }
                        onClick={() => {
                          togglePin(multi ? selectedNodes : [targetNode]);
                          close();
                        }}
                      />
                      {targetNode.kind === "frame" && !multi ? (
                        <ContextMenuItem
                          label="导出这一组（ZIP）"
                          onClick={() => {
                            void exportZip(groupScopeOf(targetNode));
                            close();
                          }}
                        />
                      ) : (
                        <ContextMenuItem
                          label="框成一组"
                          hint="F"
                          onClick={() => {
                            createFrameAround(
                              multi ? selectedNodes : [targetNode],
                            );
                            close();
                          }}
                        />
                      )}
                      {!multi && targetNode.kind !== "frame" && (
                        <ContextMenuItem
                          label="连线到另一张卡"
                          onClick={() => {
                            setConnectFromId(targetNode.id);
                            setSelectedId(targetNode.id);
                            showNotice("再点一张卡片，就把它们连起来");
                            close();
                          }}
                        />
                      )}
                      {!multi && (
                        <>
                          <ContextMenuItem label="移到最上层" onClick={() => { moveLayer(targetNode, "top"); close(); }} />
                          <ContextMenuItem label="上移一层" onClick={() => { moveLayer(targetNode, "up"); close(); }} />
                          <ContextMenuItem label="下移一层" onClick={() => { moveLayer(targetNode, "down"); close(); }} />
                          <ContextMenuItem label="移到最下层" onClick={() => { moveLayer(targetNode, "bottom"); close(); }} />
                          <ContextMenuItem
                            label={isLayerLocked(targetNode) ? "解锁卡片" : "锁定卡片"}
                            onClick={() => { toggleLayerLock(targetNode); close(); }}
                          />
                        </>
                      )}
                      <ContextMenuItem
                        label={multi ? "删除所选卡片" : "删除这张卡"}
                        hint="Del"
                        danger
                        onClick={() => {
                          deleteSelection();
                          close();
                        }}
                      />
                    </>
                  );
                }
                return (
                  <>
                    <p className="px-3 pb-1 pt-2 text-xs font-medium text-[var(--dim)]">
                      {contextMenu.createOnly ? "在这里新建" : "新建卡片"}
                    </p>
                    <ContextMenuItem label="文字" hint="T" onClick={() => { addNode("text", at); close(); }} />
                    <ContextMenuItem label="图形（矩形）" onClick={() => { addNode("shape", at); close(); }} />
                    <ContextMenuItem label="UI 设计画板" onClick={() => { addNode("ui", at); close(); }} />
                    <ContextMenuItem label="主体卡" onClick={() => { addNode("subject", at); close(); }} />
                    <ContextMenuItem label="音频卡" onClick={() => { addNode("audio", at); close(); }} />
                    <ContextMenuItem label="Lottie 动画卡" onClick={() => { addNode("lottie", at); close(); }} />
                    <ContextMenuItem label="人物卡" onClick={() => { addNode("character", at); close(); }} />
                    <ContextMenuItem
                      label="上传参考图"
                      onClick={() => {
                        uploadSpotRef.current = at;
                        pickImageFor(null);
                        close();
                      }}
                    />
                    <ContextMenuItem label="镜头卡" onClick={() => { addNode("shot", at); close(); }} />
                    <ContextMenuItem label="提示词卡" onClick={() => { addNode("prompt", at); close(); }} />
                    <ContextMenuItem label="便签" onClick={() => { addNode("note", at); close(); }} />
                    <ContextMenuItem label="批注卡" onClick={() => { addNode("comment", at); close(); }} />
                    <ContextMenuItem label="分组框" onClick={() => { addNode("frame", at); close(); }} />
                    <ContextMenuItem label="IP-Adapter 节点" onClick={() => { addNode("ipadapter", at); close(); }} />
                    <ContextMenuItem label="InstantID 节点" onClick={() => { addNode("instantid", at); close(); }} />
                    {!contextMenu.createOnly && (
                      <>
                        <div aria-hidden="true" className="mx-2 my-1 h-px bg-[var(--border)]" />
                        <ContextMenuItem
                          label="粘贴"
                          hint="Ctrl+V"
                          onClick={() => {
                            pasteClipboard();
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="全选"
                          hint="Ctrl+A"
                          onClick={() => {
                            setSelection(nodes.map((n) => n.id));
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="适应全部卡片"
                          hint="0"
                          onClick={() => {
                            fitAll();
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="按类型排齐"
                          onClick={() => {
                            tidyLayout("type");
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="网格排版"
                          onClick={() => {
                            tidyLayout("grid");
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="检测重复图片"
                          onClick={() => {
                            void detectDuplicates();
                            close();
                          }}
                        />
                        <div aria-hidden="true" className="mx-2 my-1 h-px bg-[var(--border)]" />
                        <ContextMenuItem
                          label="一句话 AI 建项目"
                          onClick={() => {
                            setShowStory(true);
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="回收站"
                          onClick={() => {
                            setDataPanel("trash");
                            close();
                          }}
                        />
                        <ContextMenuItem
                          label="操作记录"
                          onClick={() => {
                            setDataPanel("activity");
                            close();
                          }}
                        />
                      </>
                    )}
                  </>
                );
              })()}
            </div>
          </>
        )}

        {/* Generation queue: per-job 排队/生成中/完成/失败, ETA,
            cancel one waiting job or the whole queue, retry failures */}
        {batchGen && (() => {
          const elapsed = Math.max(0, queueNow - batchGen.startedAt);
          const finishedCount = batchGen.items.filter((i) => i.status === "done" || i.status === "failed").length;
          const eta = batchGen.finished ? null : queueEtaMs(finishedCount, batchGen.total, elapsed);
          const failedItems = batchGen.items.filter((i) => i.status === "failed");
          const statusMeta = {
            waiting: { label: "排队中", cls: "text-[var(--dim)]" },
            running: { label: "生成中", cls: "text-[var(--accent)]" },
            done: { label: "完成", cls: "text-[var(--success)]" },
            failed: { label: "失败", cls: "text-[var(--danger)]" },
            cancelled: { label: "已取消", cls: "text-[var(--dim)]" },
          } as const;
          return (
          <div
            role="status"
            aria-label="生成队列"
            className="glass-panel banner-in absolute left-2 right-2 top-[72px] z-40 mx-auto w-[min(420px,calc(100%-16px))] rounded-[20px] px-4 py-3"
          >
            <div className="flex items-center gap-2.5">
              {batchGen.finished ? (
                <Check size={16} className="shrink-0 text-emerald-500" />
              ) : (
                <Spinner size={16} className="shrink-0 text-[var(--accent)]" />
              )}
              <p className="min-w-0 flex-1 text-sm font-medium">
                {batchGen.finished
                  ? batchGen.cancelled
                    ? `${batchGen.label}已取消（${batchGen.items.filter((i) => i.status === "done").length}/${batchGen.total} 完成）`
                    : `${batchGen.label}完成（${batchGen.items.filter((i) => i.status === "done").length}/${batchGen.total} 成功）`
                  : `${batchGen.label}队列 ${batchGen.done}/${batchGen.total} · 正在生成「${batchGen.current}」`}
                {!batchGen.finished && (
                  <span className="block text-xs font-normal text-[var(--dim)]">
                    {generationCostHint(batchGen.total)} · 已用 {formatDurationMs(elapsed)}{eta != null ? ` · 预计还需 ${formatDurationMs(eta)}` : " · 第一张出来后显示预计时间"}
                  </span>
                )}
              </p>
              <button
                type="button"
                aria-label={queueExpanded ? "收起生成队列明细" : "展开生成队列明细"}
                aria-expanded={queueExpanded}
                onClick={() => setQueueExpanded((v) => !v)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
              >
                <ChevronDown size={15} className={`chevron-rotate ${queueExpanded ? "rotate-180" : ""}`} />
              </button>
              {!batchGen.finished && (
                <button
                  type="button"
                  aria-label="取消整个生成队列"
                  onClick={() => { batchCancelRef.current = true; }}
                  className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium"
                >
                  <Square size={12} /> 取消队列
                </button>
              )}
              {batchGen.finished && failedItems.length > 0 && (
                <button
                  type="button"
                  aria-label="重试生成队列里失败的任务"
                  onClick={() => {
                    const jobs = failedItems.map((it) => ({
                      key: it.key, nodeId: it.nodeId, title: it.title,
                      instruction: it.instruction, orientation: it.orientation,
                      titleOverride: it.titleOverride,
                    }));
                    void runGenerationQueue(`${batchGen.label}重试`, jobs);
                  }}
                  className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--on-accent)]"
                >
                  <RefreshCw size={12} /> 重试失败 {failedItems.length}
                </button>
              )}
              {batchGen.finished && (
                <button
                  type="button"
                  aria-label="关闭生成队列"
                  onClick={() => setBatchGen(null)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <div aria-hidden="true" className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-2)]">
              <div
                className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                style={{ width: `${batchGen.total > 0 ? Math.round((batchGen.done / batchGen.total) * 100) : 0}%` }}
              />
            </div>
            {queueExpanded && (
              <ul className="mt-2 max-h-44 space-y-0.5 overflow-y-auto" aria-label="生成队列明细">
                {batchGen.items.map((it, idx) => (
                  <li key={it.key} className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-[13px] hover:bg-[var(--surface-2)]">
                    <span className="w-5 shrink-0 text-center text-xs tabular-nums text-[var(--dim)]">{idx + 1}</span>
                    {it.status === "running"
                      ? <Spinner size={14} className="shrink-0 text-[var(--accent)]" />
                      : it.status === "done"
                        ? <Check size={14} className="shrink-0 text-[var(--success)]" />
                        : it.status === "failed"
                          ? <AlertTriangle size={14} className="shrink-0 text-[var(--danger)]" />
                          : <Clock size={14} className="shrink-0 text-[var(--dim)]" />}
                    <span className="min-w-0 flex-1 truncate">{it.title}</span>
                    <span className={`shrink-0 text-xs font-medium ${statusMeta[it.status].cls}`}>
                      {statusMeta[it.status].label}{it.attempts > 0 && it.status === "running" ? " · 自动重试中" : it.attempts > 0 && it.status === "failed" ? " · 已自动重试" : ""}
                    </span>
                    {!batchGen.finished && it.status === "waiting" && (
                      <button
                        type="button"
                        aria-label={`取消排队任务「${it.title}」`}
                        onClick={() => {
                          batchSkipRef.current.add(it.key);
                          setBatchGen((prev) => prev
                            ? { ...prev, items: prev.items.map((x) => x.key === it.key ? { ...x, status: "cancelled" as const } : x) }
                            : prev);
                        }}
                        className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium"
                      >
                        取消
                      </button>
                    )}
                    {batchGen.finished && it.status === "failed" && (
                      <button
                        type="button"
                        aria-label={`重试失败任务「${it.title}」`}
                        onClick={() => void runGenerationQueue(`${batchGen.label}重试`, [{
                          key: it.key, nodeId: it.nodeId, title: it.title,
                          instruction: it.instruction, orientation: it.orientation,
                          titleOverride: it.titleOverride,
                        }])}
                        className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--accent)]"
                      >
                        重试
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          );
        })()}

        {/* Duplicate-image cleanup */}
        {duplicateGroups != null && (
          <aside
            aria-label="重复图片检测结果"
            className="glass-panel list-in absolute inset-x-3 top-[72px] z-40 flex max-h-[74%] flex-col rounded-[24px] sm:inset-x-auto sm:right-4 sm:top-[72px] sm:w-[360px]"
          >
            <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-3">
              <CopyCheck size={17} className="text-[#fb7185]" />
              <h2 className="flex-1 text-[15px] font-semibold tracking-tight">
                重复图片
                <span className="ml-2 text-xs font-normal text-[var(--dim)]">
                  {duplicateGroups.length} 组
                </span>
              </h2>
              <button
                type="button"
                aria-label="关闭重复图片面板"
                onClick={() => setDuplicateGroups(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
              >
                <X size={17} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
              {duplicateGroups.length === 0 ? (
                <p className="px-2 py-6 text-center text-sm leading-relaxed text-[var(--dim)]">
                  没有发现重复图片，画布很干净。
                </p>
              ) : (
                duplicateGroups.map((group, gi) => {
                  // Precomputed once per group render instead of
                  // scanning every edge for every card in the sort.
                  const edgeCounts = new Map<number, number>();
                  for (const e of edges) {
                    edgeCounts.set(e.fromId, (edgeCounts.get(e.fromId) ?? 0) + 1);
                    if (e.toId !== e.fromId)
                      edgeCounts.set(e.toId, (edgeCounts.get(e.toId) ?? 0) + 1);
                  }
                  const edgeCountOf = (id: number) => edgeCounts.get(id) ?? 0;
                  const suggested = [...group].sort((a, b) =>
                    duplicateKeeperScore({ title: b.title, data: b.data, edgeCount: edgeCountOf(b.id) }) -
                    duplicateKeeperScore({ title: a.title, data: a.data, edgeCount: edgeCountOf(a.id) }),
                  )[0];
                  const keeperId = duplicateKeeper[gi] ?? suggested?.id ?? group[0]?.id;
                  return (
                  <div
                    key={gi}
                    className="mb-3 rounded-2xl bg-[var(--surface-2)] p-3"
                  >
                    <p className="text-xs font-medium text-[var(--dim)]">
                      第 {gi + 1} 组 · {group.length} 张相同/近似图片 · 点「保留」选合并到哪张
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {group.map((n) => (
                        <div key={n.id} className="w-[76px]">
                          <button
                            type="button"
                            aria-label={`定位到${n.title || "未命名"}`}
                            onClick={() => focusNode(n)}
                            className="block w-full text-left"
                          >
                            {n.imageUrl && (
                              <img
                                src={n.thumbUrl ?? n.imageUrl}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className={`h-[72px] w-[72px] rounded-xl object-cover ${keeperId === n.id ? "ring-2 ring-[var(--accent)]" : ""}`}
                              />
                            )}
                            <span className="mt-1 block truncate text-[11px] text-[var(--dim)]">
                              {n.title || "未命名"}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`合并时保留「${n.title || "未命名"}」`}
                            aria-pressed={keeperId === n.id}
                            onClick={() => setDuplicateKeeper((prev) => ({ ...prev, [gi]: n.id }))}
                            className={`mt-1 w-full rounded-full px-2 py-1 text-[11px] font-semibold ${keeperId === n.id ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)] text-[var(--dim)]"}`}
                            style={{ minHeight: 0 }}
                          >
                            {keeperId === n.id ? "保留这张" : "保留"}
                            {suggested?.id === n.id ? " · 推荐" : ""}
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label={`合并第 ${gi + 1} 组重复图片到保留卡`}
                      disabled={duplicateMerging}
                      onClick={() => void mergeDuplicateGroup(group, keeperId ?? group[0]?.id ?? 0)}
                      className="mt-2.5 w-full rounded-full bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-50"
                    >
                      {duplicateMerging ? "合并中…" : `合并到保留卡（标签/字段/连线不丢，删其余 ${group.length - 1} 张）`}
                    </button>
                    <button
                      type="button"
                      aria-label={`不合并，直接删除第 ${gi + 1} 组其余重复卡`}
                      disabled={duplicateMerging}
                      onClick={() => {
                        const extras = group.filter((n) => n.id !== keeperId).map((n) => n.id);
                        deleteNodes.mutate(extras);
                        setDuplicateGroups((prev) =>
                          prev ? prev.filter((_, i) => i !== gi) : prev,
                        );
                      }}
                      className="mt-1.5 w-full rounded-full bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--danger)] disabled:opacity-50"
                    >
                      不合并，直接删其余 {group.length - 1} 张
                    </button>
                  </div>
                  );
                })
              )}
            </div>
          </aside>
        )}

        {/* Version history */}
        {showHistory && (
          <HistoryPanel
            snapshots={snapshotsQuery.data?.snapshots ?? []}
            loading={snapshotsQuery.isPending}
            loadError={snapshotsQuery.isError}
            onRetryLoad={() => void snapshotsQuery.refetch()}
            saving={createSnapshot.isPending}
            restoring={restoreSnapshot.isPending}
            onClose={() => setShowHistory(false)}
            onSaveManual={(name) => createSnapshot.mutate(name)}
            onRestore={(id) => restoreSnapshot.mutate(id)}
            onDelete={(id) => deleteSnapshot.mutate(id)}
            currentNodes={nodes.map((n) => ({
              id: n.id, title: n.title, kind: n.kind,
              x: n.x, y: n.y, w: n.w, h: n.h,
              hash: stableDataHash(n.data), imageBlobKey: n.imageBlobKey,
            }))}
          />
        )}

        {/* Image preview */}
        {previewId != null && (
          <ImagePreview
            nodes={nodes.filter((n) => hasCardImage(n))}
            currentId={previewId}
            onSelect={setPreviewId}
            onClose={() => setPreviewId(null)}
            onCopy={(n) => void copyNodePack(n)}
            onNotice={showNotice}
            onFocus={(n) => {
              setPreviewId(null);
              focusNode(n);
            }}
            onEdit={
              readOnly
                ? undefined
                : (n) => {
                    setPreviewId(null);
                    openImageEditor(n.id);
                  }
            }
            onExportPng={(n) => {
              setPreviewId(null);
              openPngExport(n.id);
            }}
          />
        )}

        {/* One-sentence AI project */}
        {showStory && (
          <StoryProjectDialog
            onClose={() => setShowStory(false)}
            showNotice={showNotice}
            onCreated={(id, name, nodeCount) => {
              setShowStory(false);
              invalidateBoard();
              setBoardId(id);
              setSelectedId(null);
              setSelectedEdgeId(null);
              showNotice(
                `AI 已建好「${name}」：人物与分镜卡排好了（${nodeCount} 张），逐张检查改好再生成`,
              );
            }}
          />
        )}

        {/* Multi-variant picker */}
        {variantNodeId != null &&
          (() => {
            const target = nodeById.get(variantNodeId);
            if (!target) return null;
            return (
              <VariantPicker
                node={target}
                referenceNode={referenceNodeFor(target, nodes, edges)}
                initialInstruction={variantInstruction}
                locked={isLocked(target)}
                onClose={() => setVariantNodeId(null)}
                showNotice={showNotice}
                invalidate={invalidateBoard}
                onPlaced={(id) => setSelectedId(id)}
              />
            );
          })()}

        {batchDialog && selectedNodes.length > 1 && (
          <BatchEditDialog
            mode={batchDialog}
            nodes={selectedNodes}
            onClose={() => setBatchDialog(null)}
            onApply={(updates) => {
              batchUpdateNodes.mutate({ updates });
              showNotice(batchDialog === "rename" ? `已重命名 ${updates.length} 张卡` : `已更新 ${updates.length} 张卡的标签`);
              logClient(batchDialog === "rename" ? "批量重命名" : "批量打标签", `${updates.length} 张卡`);
            }}
          />
        )}
        {angleNodeId != null && (() => {
          const target = nodeById.get(angleNodeId);
          if (!target) return null;
          return (
            <MultiAngleDialog
              node={target}
              referenceNode={referenceNodeFor(target, nodes, edges)}
              onClose={() => setAngleNodeId(null)}
              onCreateSlots={() => void createAngleSlots(target)}
              onRun={(keys) => void runMultiAngle(target, keys)}
            />
          );
        })()}

        {/* Image editor */}
        {imageEditId != null &&
          (() => {
            const target = nodeById.get(imageEditId);
            if (!target || !target.imageUrl) return null;
            return (
              <ImageEditor
                key={`${target.id}-${imageEditTab}`}
                node={target}
                initialTab={imageEditTab}
                locked={isLocked(target)}
                onClose={() => setImageEditId(null)}
                showNotice={showNotice}
                invalidate={invalidateBoard}
                onSelectNode={(id) => setSelectedId(id)}
              />
            );
          })()}

        {/* Single-image PNG export / fine cutout */}
        {pngExportId != null &&
          (() => {
            const target = nodeById.get(pngExportId);
            if (!target || !target.imageUrl) return null;
            return (
              <PngExportDialog
                key={`${target.id}-${pngExportMode}`}
                node={target}
                initialMode={pngExportMode}
                canSave={!readOnly}
                onClose={() => setPngExportId(null)}
                showNotice={showNotice}
                invalidate={invalidateBoard}
                onSelectNode={(id) => setSelectedId(id)}
                onLog={logClient}
              />
            );
          })()}

        {/* Trash / activity / backup */}
        {dataPanel && (
          <DataPanel
            tab={dataPanel}
            onTab={setDataPanel}
            onClose={() => setDataPanel(null)}
            activeBoardId={activeBoardId}
            activeBoardName={activeBoard?.name ?? ""}
            showNotice={showNotice}
            invalidate={invalidateBoard}
            onSwitchBoard={(id) => {
              setBoardId(id);
              setSelectedId(null);
              setSelectedEdgeId(null);
            }}
            autoBackup={autoBackup}
            onAutoBackupChange={(patch) =>
              saveAutoBackup({ ...autoBackup, ...patch })
            }
            onBackupNow={() => {
              saveAutoBackup({
                ...autoBackup,
                lastAt: Date.now(),
                lastKey:
                  activeBoardId != null
                    ? `${activeBoardId}:${boardStateKey({ nodes: serverNodes, edges })}`
                    : autoBackup.lastKey,
              });
              logClient("手动备份", `「${activeBoard?.name ?? "项目"}」资产包 ZIP`);
              void exportZip();
            }}
            backupBusy={exportBusy != null}
            offlineQueueCount={offlineQueue.length}
            onSyncNow={() => void replayQueue()}
            perf={{
              openMs: boardOpenMs,
              nodeCount: nodes.length,
              imageCount: nodes.filter((n) => hasCardImage(n)).length,
              visibleCount: visibleNodes.length,
              smoothMode,
            }}
            onToggleSmoothMode={toggleSmoothMode}
            onDetectDuplicates={() => { setDataPanel(null); void detectDuplicates(); }}
          />
        )}

        {/* Saved card templates （更多工具 → 卡片模板） */}
        {showTemplates && (
          <CardTemplatesPanel
            activeBoardId={activeBoardId}
            templateSpot={() => {
              const c = centerWorld();
              return { x: c.x - 140, y: c.y - 160 };
            }}
            onApplied={(node) => {
              setSelectedId(node.id);
              markFreshNode(node.id);
              revealSpot(node.x, node.y, node.w, node.h);
            }}
            onClose={() => setShowTemplates(false)}
            invalidate={invalidateBoard}
            showNotice={showNotice}
          />
        )}

        {/* UI design mode: Figma-style editor + AI generate */}
        {uiEditorId != null && nodeById.get(uiEditorId)?.kind === "ui" && (
          <UiDesignEditor
            nodeId={uiEditorId}
            title={nodeById.get(uiEditorId)?.title ?? "UI 设计"}
            designJson={nodeById.get(uiEditorId)?.data.uiDesign ?? ""}
            readOnly={readOnly}
            flowTargets={nodes
              .filter((n) => n.kind === "ui" && n.id !== uiEditorId)
              .map((n) => ({ nodeId: n.id, title: n.title || "UI 画板" }))}
            onSave={async (design) => {
              const node = nodeById.get(uiEditorId);
              if (!node) return;
              await updateNode.mutateAsync({
                id: node.id,
                title: design.name.slice(0, 80) || node.title,
                data: { ...node.data, uiDesign: serializeDesign(design) },
                ...(node.w !== design.frame.w || node.h !== design.frame.h
                  ? { w: design.frame.w, h: design.frame.h }
                  : {}),
              });
            }}
            onClose={() => setUiEditorId(null)}
            showNotice={showNotice}
          />
        )}
        {showUiGenerate && (
          <UiGenerateDialog
            onCreated={(title, design) => {
              setShowUiGenerate(false);
              addNode("ui", undefined, {
                title: title.slice(0, 80) || "UI 设计",
                w: design.frame.w,
                h: design.frame.h,
                data: { uiDesign: serializeDesign(design) },
              });
              showNotice("UI 界面已生成，选中卡片点顶栏「UI 设计」打开编辑器");
            }}
            onClose={() => setShowUiGenerate(false)}
            showNotice={showNotice}
          />
        )}

        {/* Prototype preview: multi-board flow, tap to jump */}
        {prototypeStartId != null && (
          <PrototypePreview
            screens={nodes
              .filter((n) => n.kind === "ui")
              .map((n) => ({
                nodeId: n.id,
                title: n.title || "UI 画板",
                design: parseDesign(n.data.uiDesign),
              }))}
            startNodeId={prototypeStartId}
            flowEdges={edges
              .filter((e) =>
                nodeById.get(e.fromId)?.kind === "ui" &&
                nodeById.get(e.toId)?.kind === "ui",
              )
              .map((e) => ({ fromId: e.fromId, toId: e.toId, label: e.label ?? "" }))}
            onClose={() => setPrototypeStartId(null)}
            onLocate={(id) => {
              setPrototypeStartId(null);
              const target = nodeById.get(id);
              if (target) focusNode(target);
            }}
          />
        )}

        {/* Help */}
        {helpPresence.mounted && (
          <div
            className={`${helpPresence.leaving ? "backdrop-out leaving" : "backdrop-in"} absolute inset-0 z-50 flex items-end justify-center p-0 backdrop-blur-sm sm:items-center sm:p-6`}
            style={{ background: "rgba(0,0,0,0.5)" }}
            onClick={() => setShowHelp(false)}
          >
            <div
              role="dialog"
              aria-label="使用帮助"
              className={`glass-panel ${helpPresence.leaving ? "dialog-out" : "dialog-in"} max-h-[86%] w-full max-w-lg overflow-y-auto rounded-t-[24px] px-6 pb-safe-offset-6 pt-6 sm:rounded-[24px]`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between">
                <h2 className="text-lg font-semibold tracking-tight">怎么用这块画布</h2>
                <button
                  type="button"
                  aria-label="关闭帮助"
                  onClick={() => setShowHelp(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  type="button"
                  aria-label="重新看三步新手引导"
                  onClick={() => {
                    setShowHelp(false);
                    setGuideStep(0);
                    setShowGuide(true);
                  }}
                  variant="primary"
                >
                  <MousePointerClick size={15} /> 三步新手引导
                </Button>
                <Button
                  type="button"
                  aria-label="打开全局搜索"
                  onClick={() => {
                    setShowHelp(false);
                    setShowSearch(true);
                  }}
                  variant="ghost"
                >
                  <Search size={15} /> 全局搜索
                  <span className="kbd">Ctrl K</span>
                </Button>
              </div>
              <div className="mt-2 divide-y divide-[var(--border)] text-sm leading-relaxed">
                <HelpSection title="图形、层级、音频、时间线、主体">
                  <p className="pb-3 text-[var(--dim)]">
                    图形：左侧工具条图形按钮建矩形/圆形/三角/菱形/线条/箭头，选中顶栏改类型、填充、描边、圆角、透明度和旋转，拖拽缩放，属性里可写图形内文字。
                    图层：选中一张卡，左下角图层按钮打开的是这张卡内部的图层——背景、图片、文字、图形、描边各一层，可显示隐藏、锁定、调透明度、拖动排序，点文字层直接改字、点图片层换图或抠图；还能添加独立的文字层和图形层，在卡上拖动定位，不烧进图片，导出时自动合并。没选中卡时同一面板是卡片列表，管画布上卡片的叠放顺序，也可拖动排序、隐藏、锁定卡片防误拖；选中卡顶栏「更多 → 卡片层级」也能移到最上/上移/下移/最下，点选卡片不会自动置顶。
                    音频：「更多工具 → 音频」上传配音/音效/配乐（也可拖文件进画布），卡上看波形、播放、时长；连到镜头卡或在镜头属性里点选引用，导出分镜表会带音频信息。
                    时间线：左下角时间线按钮打开底部三轨（视频/字幕/音频对齐），镜头按镜号排、宽度按时长，带转场与质检标记，拖动或左右箭头调序，点镜头定位画布，点预览按顺序播图片加字幕（连了音频会按混音音量一起播），轨头可导出字幕 SRT 和剪辑清单。图片动画：选中图片/人物/主体/镜头卡点顶栏播放图标，选推拉摇移、呼吸、弹跳等预设，调时长速度循环幅度，预览播放后导出 GIF、WebP 动图、MP4 短片或 Lottie JSON（预设转关键帧、图片内嵌）；一键动态表情包套弹跳透明 GIF，多选卡片可批量打包表情包 ZIP；设了动画的图在时间线预览里和字幕、音频同轨对齐播放，剪辑清单也会标注。Lottie：左侧「更多工具 → Lottie 动画」导入 AE Bodymovin / LottieFiles 的 .json（也可直接拖进画布），画布上自动播放，属性面板调速度与循环（循环/往返/单次），可导出 Lottie JSON 或 HTML 播放页；资产包 ZIP 收进 lottie/ 文件夹。UI 设计组件库有 Lottie 动画占位组件，导出代码带 lottie-web 播放器引用和占位 animation.json，换成自己的文件同名替换即可。
                    主体：「更多工具 → 主体」建主体卡，挂多张参考图、写一致性提示词并可锁定；资产管理「主体库」汇总所有项目的主体，镜头属性里点选引用或主体库里「引用到镜头」，生成和导出自动带主体提示词。
                  </p>
                </HelpSection>
                <HelpSection title="UI 设计（App / Web 界面）">
                  <p className="pb-3 text-[var(--dim)]">
                    左侧「更多工具 → UI 设计」建一张画板卡（手机 390×844 等尺寸），或「AI 生成 UI」一句话出界面（如「记账 App 首页深色」）。选中卡点顶栏「UI 设计」或双击卡片打开编辑器：左侧组件库 30 个模块（导航栏、表单、指标行、定价、聊天、表格等）和图层树，中间拖拽缩放元素，右侧改属性、主题令牌（主色/背景/圆角全局生效）、AI 改稿与品评（对比度/越界/点击区可一键修复），导出 HTML、React+Tailwind、设计令牌 CSS 和 design.json。编辑器里 Ctrl+Z 撤销、Delete 删除、Ctrl+D 复制、方向键微移。选中元素可切组件状态（默认/按下/禁用），一键生成三状态变体行并排评审，导出带 data-state 和 disabled。多画板流程：在编辑器属性里给按钮设置「点击跳转」目标画板，或在画布上用连线连两张 UI 画板，选中卡点顶栏「原型」预览，点蓝框区域跳转、可返回，底部流程条也能沿连线走。
                  </p>
                </HelpSection>
                <HelpSection title="全局搜索与最近使用">
                  <p className="pb-3 text-[var(--dim)]">
                    按 Ctrl+K（或点右上角搜索）打开全局搜索：卡片名、提示词、标签、项目名一起搜，
                    本项目和其他项目的卡都能找到，点结果直接飞过去并高亮；上下方向键选、回车打开。
                    空格分词多关键词一起匹配（如「小鹿 定稿」），#标签只搜标签（如「#定稿」），
                    -词排除（如「小鹿 -森林」），双引号包住的是完整短语、空格不拆词
                    （如「"小鹿 lumi"」只找连着写的，-「"完整短语"」排除整句）；
                    节点列表和资产库搜索同样支持。
                    不输入时显示最近搜索、最近用过的卡和收藏/置顶的常用卡。
                  </p>
                </HelpSection>
                <HelpSection title="反馈、撤销与防误操作">
                  <p className="pb-3 text-[var(--dim)]">
                    保存、生成、导出都有明确状态提示；操作失败会说明原因并给「重试」按钮。
                    删除卡片后提示里有「撤销」，点一下就恢复；删除项目、彻底删除回收站、
                    恢复旧版本这类危险操作都要二次确认，不会一碰就没。
                  </p>
                </HelpSection>
                <HelpSection title="画布操作">
                  <p className="pb-3 text-[var(--dim)]">
                    鼠标拖动空白处框选多张卡（Shift 加选）；左侧抓手工具（H）按住任意位置拖动画布，选择模式下按住空格或中键临时抓手，触摸拖动平移、双指捏合缩放；滚轮、双指捏合缩放；双击空白处在该位置新建卡片，右键打开菜单；拖卡片时粉色参考线吸附对齐，间距会吸附到 8/16/24/32 等常用值并标注与邻居的实时距离；拖到屏幕边缘画布平滑自动滚动，越往边越快；双击图片卡放大预览，可左右切换。
                  </p>
                </HelpSection>
                <HelpSection title="快捷键与批量操作">
                  <p className="pb-3 text-[var(--dim)]">
                    Ctrl+Z 撤销、Ctrl+Shift+Z 重做；Ctrl+C / Ctrl+V 复制粘贴卡片（也能直接粘贴剪贴板里的图片）；Ctrl+D
                    复制所选；Ctrl+A 全选；Delete 删除；方向键微调位置（Shift 加速）；F
                    把所选框成一组；0 适应全部；Tab 依次选卡、回车打开属性、? 打开快捷键面板；Ctrl+K 是搜索加命令面板（输入 &gt; 只看命令，如新建卡、图层、主题、导出）。框选后选区上方会出现批量顶栏，可批量出图、导出、分组、对齐（左/中/右/顶/中/底、横纵等距分布、横排/竖排等距 24）、删除，更多里有批量重命名（前缀加编号或查找替换）和批量打标签。
                  </p>
                </HelpSection>
                <HelpSection title="分组框、标签与收藏">
                  <p className="pb-3 text-[var(--dim)]">
                    选中几张卡点多选工具条「框成一组」或按 F，就能框成一组：拖分组框整组移动，选中分组框可单独导出这一组（ZIP / PNG /
                    Markdown）。每张卡在属性面板「属性」组里打标签（分类和标签在同一行），收藏在卡片顶栏「更多」菜单里；顶部「资产管理 → 画布资产」按分组和类型列出全部卡，可按类型、标签、收藏筛选，点结果会飞过去并高亮，点眼睛隐藏/显示。
                  </p>
                </HelpSection>
                <HelpSection title="版本历史">
                  <p className="pb-3 text-[var(--dim)]">
                    画布会自动保存版本快照（打开时和编辑过程中），点右上角「更多 → 版本历史」查看；也可以手动保存一个命名版本。每个版本可「预览对比」：看该版本图片缩略图，并与当前画布对比新增/删除/改动/移动，恢复前先看清会发生什么；选入两个版本还能互相对比。恢复旧版本前会自动备份当前状态，不怕恢复错。
                  </p>
                </HelpSection>
                <HelpSection title="人物资产怎么做">
                  <p className="pb-3 text-[var(--dim)]">
                    一张人物卡 = 一个角色的底稿：外貌、服装、气质写具体，点「AI
                    扩写英文提示词」生成一致性提示词，再上传或 AI
                    生成定妆参考图。之后每集生成视频，都粘贴同一段提示词、用同一张参考图，人物就不容易变脸。
                  </p>
                </HelpSection>
                <HelpSection title="镜头与连线">
                  <p className="pb-3 text-[var(--dim)]">
                    新建镜头卡写场景、动作、运镜；选中人物卡点「连线」再点镜头卡，复制镜头提示词时会自动带上出场人物和连线提示词卡的内容，检查器「首尾帧与视频提示词」里能预览拼好的全文。连线中间有关系标签（如「出场」「参考图」），点标签可改文字或删除连线。
                  </p>
                </HelpSection>
                <HelpSection title="IP-Adapter / InstantID 节点">
                  <p className="pb-3 text-[var(--dim)]">
                    点左侧工具条「更多工具」里的适配器可以加两种节点：IP-Adapter
                    用参考图锁人物外观、服装与风格；InstantID
                    用一张正脸图锁身份，仅支持 SDXL。把节点和人物卡连线，导出时会带上人物提示词；
                    多个适配器按画布上从左到右的顺序串联。节点上可以上传参考图预览，
                    参数（权重、强度、噪声等）选中后点顶栏属性图标，在面板里改。
                  </p>
                </HelpSection>
                <HelpSection title="卡片上直接生成">
                  <p className="pb-3 text-[var(--dim)]">
                    选中人物卡，点顶栏的生成图标打开生成面板，写想要的表情/动作（如「挥手打招呼」），按人物一致性提示词出图，结果自动落成新卡并连回来；镜头卡在生成面板点「生成分镜图」会拼出场人物和镜头字段。参考图卡没有备注框，在生成面板写一句想生成什么即可（不写就按卡名生成）。资产批量导入：左侧「更多工具 → 批量导入 / 导入文件夹」，或把多个文件、整个文件夹直接拖进画布（单批最多 60 个，图片/音频/Lottie 混选也行，不支持的自动跳过并计数），导入的卡按网格排在落点周围；复制多个文件粘贴进来同样批量导入。生成历史也在生成面板里，点一张可和本卡图对比、放回画布、设为本卡图或删记录；点两张的「对比」可并排选优，多版本挑选里同样可选两版并排对比。批量出图和多角度共用生成队列：顶部逐项显示排队/生成中/完成/失败、将消耗几次生成和预计剩余时间，排队的可单独取消，网络等临时失败会自动重试 1 次，再失败可单独或整批手动重试；「多版本 4 / 9」「换到本卡」「扩写提示词」收在生成面板的「高级设置」里。当前生成通道按文字提示词出图，不直接传参考图，提示词越具体越像。
                  </p>
                </HelpSection>
                <HelpSection title="模板与复用">
                  <p className="pb-3 text-[var(--dim)]">
                    点顶部项目名切换项目，名字旁的铅笔可改名；「新建画布」里可建空白画布、一句话
                    AI 建项目，或从「短剧项目 / IP 表情包 / 人物
                    IP」模板新建带预置卡片的项目。选中任意卡，在卡片顶栏「更多」菜单点「存为模板」，之后在左侧「更多工具
                    → 卡片模板」里一键放到任何项目，图片和字段一起带过去。
                  </p>
                </HelpSection>
                <HelpSection title="批注与只读预览">
                  <p className="pb-3 text-[var(--dim)]">
                    左侧工具条「更多工具 → 批注」或右键卡片「加批注」，把修改意见连到具体卡上，可标待处理/已解决。右上角「更多 → 只读预览」进入只读模式：只能平移、缩放、看图，选中卡还能加批注，演示时防误改；想发给别人看，导出资产包 ZIP 或画布 PNG。顶栏会显示同步状态；画布在别处被更新时会提示刷新，不会悄悄覆盖。
                  </p>
                </HelpSection>
                <HelpSection title="智能整理与性能">
                  <p className="pb-3 text-[var(--dim)]">
                    右上角「更多 → 智能整理」可按类型分列、按类型横排（人物一排、镜头一排）或网格排版，还能检测重复图片：选保留哪张（默认推荐信息最全的），合并时标签、字段和连线都并到保留卡再删多余的，不丢东西。上传的大图会自动压缩并生成缩略图，图片渐进加载（先模糊缩略图、大图淡入），卡片放大显示时才加载原图；卡很多时画布外面的卡不渲染。「更多 → 运行状态」有画布性能：打开耗时、卡/图片数、当前渲染数、页面内存（浏览器提供时）和流畅模式开关，画布偏重时还会主动提示。
                  </p>
                </HelpSection>
                <HelpSection title="视频分镜工作流">
                  <p className="pb-3 text-[var(--dim)]">
                    镜头卡有镜号、景别、机位、运镜、焦段、光线、节拍、时长、台词、音效/配乐、转场、运动方向、目标模型（可灵/即梦/Veo 等）和负面词，复制与导出时按目标模型格式自动拼提示词；检查器里有镜头质检清单（景别/运镜/光线/台词时长/主体/首尾帧/接缝方向），看完片段下通过/需修复/废弃结论。音频卡有说话人音色、开始偏移、音量 dB、淡入淡出和节拍点；图片卡有用途（首帧/尾帧/参考）、一致性锚点和衔接提示。右上角「更多 → 智能整理」里可一键给镜头编号；镜头检查器「首尾帧与视频提示词」里能挂首帧/尾帧图片卡（生成历史里也能一键设为首尾帧）。导出菜单「更多格式」里有分镜表
                    CSV 和逐镜提示词包，资产包 ZIP 里也会带上。
                  </p>
                </HelpSection>
                <HelpSection title="角色一致性与多角度槽位">
                  <p className="pb-3 text-[var(--dim)]">
                    人物卡面板可锁定参考图与一致性提示词：锁定后不能改，生成新表情和镜头出图时自动带上提示词、负面词和一致性备注。生成面板默认带参考图生成：自动用主体定稿图（或连线的主体图）锁定长相比例，开关就在生成按钮下面。卡片顶栏「多角度」可选正面/侧面/背面/俯视/表情集真生成，每个角度一张卡并自动填进资产槽；也可以只建槽位卡手动放图。镜头卡属性「首尾帧与视频提示词」里有导出视频包：缺首尾帧先带参考图自动生成，再把提示词、负面词、首尾帧和主体参考图打成 ZIP。
                  </p>
                </HelpSection>
                <HelpSection title="跨项目资产库">
                  <p className="pb-3 text-[var(--dim)]">
                    顶部「资产管理 → 全部资产」汇总所有项目的人物、参考图、提示词和镜头，按分类（背景/道具/场景/表情等）和关键词搜索；点「放入画布」或直接拖到画布上，就能在当前项目复用，原项目不受影响。图片卡在属性面板「属性」组里选素材分类，资产库里就按分类找。
                  </p>
                </HelpSection>
                <HelpSection title="书签视角、置顶与离线">
                  <p className="pb-3 text-[var(--dim)]">
                    左下角缩放条里的书签按钮可保存当前视角，常用区域一键跳回；小地图图标点一下开关小地图，小地图可点击或拖动跳转。重要卡在卡片顶栏「更多」菜单或右键菜单置顶，始终在最上面；分类、标签、标记色和封面图在属性面板「属性」组里改，收藏也在顶栏「更多」菜单里。网络断开时画布切到离线缓存，编辑已有卡片会保存在本机排队，恢复网络后自动同步（顶部横幅显示待同步数量）；新建卡、生成和上传需要联网。同一张卡在其他设备改过时，旧版本保存会被拦下并提示刷新，不会互相覆盖；没保存完的编辑也会留草稿，异常关闭后重开这张卡自动恢复。
                  </p>
                </HelpSection>
                <HelpSection title="AI 助手与一句话建项目">
                  <p className="pb-3 text-[var(--dim)]">
                    沉浸式全屏画布：顶部细栏左边是项目名和「资产管理」，右边是搜索、导出、更多（历史和主题收在「更多」里）；左侧浮动竖工具条是纯图标（悬停看名称）：选择、抓手、文字、图片、人物、镜头、连线、分组框、上传，更多工具里有便签、批注和适配器；左下角是缩放条，右下角是「与 AI 对话」。点「资产管理」，左侧展开独立的资产栏（不在画布里，画布自动让位）：画布资产按分组列缩略图和名称、点定位、点眼睛隐藏，全部资产汇总所有项目；收起后画布恢复全宽。选中卡片只出现蓝色描边和顶栏，不弹窗；点顶栏的属性图标才在右侧打开属性面板（名称、字段、分类标签，每组可折叠，左边缘可拖动调整宽度，双击恢复默认），点空白处收起。右下角「与 AI 对话」打开悬浮输入框：选中图片会自动作为引用出现在输入框上方（胶囊上也能看到缩略图），打字点发送，图和要求一起发到主对话，改好的新图放回画布新卡；引用可点叉去掉，换一张选中自动更新，多选带多张，没选中就是普通对话。选中一张卡时输入框里还有改提示词、想台词、拆镜头三个快捷标签，结果可一键写回卡片。深色是默认主题，顶部「更多」里可切浅色。手机上属性是底部面板，资产栏占满屏、点卡自动收起并飞过去。连线中间的加号可在两张卡之间插入新卡。改动会自动保存，顶部小字显示节点数和保存状态。动作都在选中卡片上方浮出的深色顶栏里，一排（悬停看名称）：生成、多角度、抠图、超清、编辑、导出、锁定、属性，人物卡多一个参考锁定（锁参考图和一致性提示词），镜头卡多一个首尾帧；点了哪个功能才出现对应面板或弹窗；复制、连线、收藏、替换/移除图片、存模板、置顶和删除收在顶栏「更多」菜单里，防误点；同一个功能只出现一处。选中框是蓝色，卡片名字显示在左上角；多选时顶栏变成批量操作（批量出图、批量导出、分组、对齐、锁定、删除），跟着选区走。空白画布上的「一句话
                    AI 建项目」，输入剧情梗概，人物卡和分镜卡会自动生成并排好。
                  </p>
                </HelpSection>
                <HelpSection title="批量生成与多版本挑选">
                  <p className="pb-3 text-[var(--dim)]">
                    框选多张镜头/人物卡，批量顶栏点批量出图图标排队逐个生成，顶部有进度，失败的可单独重试；右上角「更多 → 智能整理」里也能全部镜头批量出图。单张卡在生成面板「高级设置」里点「多版本 4 / 9」一次生成
                    4 或 9 版候选，九宫格里挑中意的放回画布或设为参考图。
                  </p>
                </HelpSection>
                <HelpSection title="图片编辑与标注">
                  <p className="pb-3 text-[var(--dim)]">
                    有图片的卡可点顶栏的编辑图标，做裁剪（可选比例）、文字（点图加字、添加图形、拖动定位、字体选择、弯曲字、字幕/标题/标注预设，保存为独立图层不烧进原图，导出时自动合并）、涂抹（画笔直接画、橡皮擦除）和局部重绘（涂抹选区加一句话，AI 只换涂抹区域）、圈注（在图上画圈写意见，可生成批注卡）；图层面板每层还能调混合模式和阴影，文字层可调描边颜色与宽度；画布上加文字点左侧工具条的 T（或按 T 键）再点任意位置，双击文字再编辑，选中后顶栏可改预设、字号、加粗、对齐、颜色、背景和描边，拖右下角改宽度、高度自动跟随；抠图点顶栏剪刀图标，超清（2
                    倍放大锐化）点顶栏超清图标，同一个功能只有一个入口。编辑结果点「应用」写回本卡，或「存为新卡」保留原图。单张保存到电脑点卡片顶栏的导出图标存原图 PNG，或点抠图图标（剪刀虚线）存透明 PNG（右键卡片或大图预览里也有）：抠图默认去贴纸描边（白色描边和阴影圈一起去掉），默认深色底预览检查白边；羽化、收边、去描边开关和擦除/补回笔刷收在「高级设置」里，再选原尺寸/1024/512
                    下载。多选图片卡后点多选顶栏的批量导出图标，批量抠图打包 ZIP。
                  </p>
                </HelpSection>
                <HelpSection title="回收站、操作记录、自动备份与运行状态">
                  <p className="pb-3 text-[var(--dim)]">
                    删除的卡片和整个项目先进回收站（右上角「更多」里），图片和连线可一起恢复，彻底删除才真正清理。「操作记录」能看谁改了什么（连线、版本、模板、书签、批量编辑都记）。「运行状态」看服务是否正常、待同步离线编辑、近一小时生成/AI 次数（防刷上限每分钟 60 次）、保存冲突和慢操作记录。自动备份开启后，画布有改动且到了间隔，会自动把资产包
                    ZIP 下载到你的设备；间隔和开关也在「更多」里设置。
                  </p>
                </HelpSection>
                <HelpSection title="手机手势">
                  <p className="pb-3 text-[var(--dim)]">
                    双指捏合缩放、单指拖动平移；长按卡片或空白处弹出菜单（和右键一样）；拖卡到屏幕边缘，画布会自动滚动，方便把卡拖到远处。左侧竖工具条是纯图标：选择、抓手、文字、图片、人物、镜头、连线、分组框、上传，便签、批注和适配器收在「更多工具」里。
                  </p>
                </HelpSection>
                <HelpSection title="导出与导入">
                  <p className="pb-3 text-[var(--dim)]">
                    右上角「导出」只列常用项：资产包 ZIP
                    把全部卡片图片、提示词文本和项目数据打包成一个压缩包，最适合存电脑备份；画布
                    PNG 把整块画布导成一张高清图；UI 代码包 ZIP
                    把 UI 设计画板导出为可编辑代码（选中画板只导该画板，选中图片卡只导这张图的
                    PNG / HTML 图片页，不会偷换成别的画板，没选中才导全部画板，每画板一个文件夹），含
                    HTML/CSS 单文件、React+Tailwind 组件、设计令牌 CSS 和
                    design.json，打开就能改；项目数据 JSON
                    是卡片、位置与连线的完整备份，选「导入项目
                    JSON」即可恢复成一个新项目（图片不随 JSON
                    恢复，按资产包里的 images 文件夹重新上传）。低频格式收在「更多格式」里：单文件
                    HTML、React、设计令牌、design.json、Markdown 资产包、CSV
                    资产清单、分镜表 CSV、逐镜提示词包和 ComfyUI 工作流
                    JSON（拖进 ComfyUI 即可导入，记得换成自己的底模和参考图，并先装好
                    ComfyUI_IPAdapter_plus / ComfyUI_InstantID
                    插件和对应模型）。所有导出文件名都带项目名和日期。
                  </p>
                </HelpSection>
              </div>
            </div>
          </div>
        )}

        {/* Notice: typed toast, optional 撤销/重试 action */}
        {notice && (
          <Toast notice={notice} leaving={noticeLeaving} onDismiss={dismissNotice} />
        )}

        {/* Onboarding guide */}
        {showGuide && !opening && (
          <OnboardingGuide
            step={guideStep}
            onStep={setGuideStep}
            onSkip={finishGuide}
            onFinish={finishGuide}
            onCreateCharacter={() => {
              finishGuide();
              if (!readOnly) addNode("character");
            }}
          />
        )}

        {showShortcuts && (
          <DialogShell onClose={() => setShowShortcuts(false)}>
            <div role="dialog" aria-label="快捷键面板" className="glass-panel dialog-in max-h-[88%] w-full max-w-lg overflow-y-auto rounded-t-[24px] px-5 pb-safe-offset-5 pt-5 sm:rounded-[24px]" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-2">
                <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Keyboard size={19} className="text-[var(--accent)]" /> 快捷键</h2>
                <IconButton type="button" aria-label="关闭快捷键面板" onClick={() => setShowShortcuts(false)} variant="plain"><X size={18} /></IconButton>
              </div>
              <dl className="mt-3 space-y-1 text-sm">
                {[
                  ["Ctrl / Cmd + K", "全局搜索与命令面板（输入 > 只看命令）"],
                  ["?", "打开 / 关闭本面板"],
                  ["Tab / Shift + Tab", "依次选中下一张 / 上一张卡"],
                  ["Enter", "打开选中卡的属性面板"],
                  ["方向键（Shift 加速）", "移动选中卡 1px / 10px"],
                  ["Ctrl / Cmd + Z / Shift + Z", "撤销 / 重做"],
                  ["Ctrl / Cmd + C / V / D / A", "复制 / 粘贴 / 复制一份 / 全选"],
                  ["Delete / Backspace", "删除选中卡或连线（进回收站）"],
                  ["T", "文字工具，点画布任意位置加字"],
                  ["F", "把选中卡框成一组"],
                  ["+ / - / 0", "放大 / 缩小 / 适应全部"],
                  ["V / H", "选择工具 / 抓手工具（按住拖动画布）"],
                  ["空格 / 中键拖动", "临时抓手，平移画布"],
                  ["Esc", "关闭面板或取消选中"],
                ].map(([key, desc]) => (
                  <div key={key} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-[var(--surface-2)]">
                    <dt className="w-44 shrink-0"><span className="kbd">{key}</span></dt>
                    <dd className="min-w-0 flex-1 text-[var(--dim)]">{desc}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">键盘选中卡后，顶栏、图层方向键和属性面板都可用键盘操作；焦点环在深浅主题下都可见。</p>
            </div>
          </DialogShell>
        )}

        {/* Global search palette */}
        {showSearch && (
          <GlobalSearch
            nodes={nodes}
            boards={boards}
            activeBoardId={activeBoardId}
            recent={recentCards}
            readOnly={readOnly}
            onClose={() => setShowSearch(false)}
            onJump={jumpToCard}
            onSwitchBoard={(id) => {
              setShowSearch(false);
              setBoardId(id);
              setSelectedId(null);
              setSelectedEdgeId(null);
              setConnectFromId(null);
            }}
            onInsert={(id) => {
              setShowSearch(false);
              void insertFromLibrary(id);
            }}
            commands={[
              { label: "新建 UI 设计画板", keywords: "ui design figma huaban jiemian 设计 界面 画板", run: () => addNode("ui") },
              { label: "原型预览（多画板流程跳转）", keywords: "prototype yuanxing liucheng tiaozhuan 原型 流程 跳转 预览", run: () => {
                const first = selected?.kind === "ui" ? selected : nodes.find((n) => n.kind === "ui");
                if (first) setPrototypeStartId(first.id);
                else showNotice("还没有 UI 画板，先建一张 UI 设计卡");
              } },
              { label: "AI 一句话生成 UI 界面", keywords: "ui ai generate figma jiemian 生成 界面", run: () => setShowUiGenerate(true) },
              { label: "新建主体卡", keywords: "subject zhuti 新建", run: () => addNode("subject") },
              { label: "新建人物卡", keywords: "character renwu 新建", run: () => addNode("character") },
              { label: "新建镜头卡", keywords: "shot jingtou 视频 新建", run: () => addNode("shot") },
              { label: "新建文字卡", keywords: "text wenzi 新建", run: () => addNode("text") },
              { label: "导入 Lottie 动画", keywords: "lottie donghua json bodymovin 动画 导入", run: () => pickLottieFor(null) },
              { label: "打开图层面板", keywords: "layers tuceng", run: () => { setShowAssets(false); setShowTimeline(false); setShowLayers(true); } },
              { label: "打开资产管理", keywords: "assets zichan", run: () => { setShowLayers(false); setShowTimeline(false); setShowAssets(true); } },
              { label: showMinimap ? "关闭小地图" : "打开小地图", keywords: "minimap xiaoditu", run: () => setShowMinimap((v) => !v) },
              { label: theme === "dark" ? "切换浅色主题" : "切换深色主题", keywords: "theme zhuti dark light", run: () => setTheme((t) => (t === "dark" ? "light" : "dark")) },
              { label: "适应全部卡片", keywords: "fit quanbu 缩放", run: () => fitAll() },
              { label: "智能整理布局", keywords: "tidy zhengli 布局", run: () => tidyLayout() },
              { label: "导出 Markdown", keywords: "export daochu markdown", run: () => exportMarkdown() },
              { label: handTool ? "切换到选择工具" : "切换到抓手工具（拖动画布）", keywords: "hand grab pan zhuashou tuodong pingyi 抓手 平移", run: () => { const next = !handTool; setHandTool(next); if (next) { setConnectFromId(null); setTextToolArmed(false); } } },
              { label: "批量导入资产（多选图片/音频/Lottie）", keywords: "batch import piliang daoru 批量 导入 上传", run: () => batchInputRef.current?.click() },
              { label: "导入整个文件夹", keywords: "folder import wenjianjia 文件夹 导入", run: () => folderInputRef.current?.click() },
              { label: "打开时间线", keywords: "timeline shijianxian 时间线 镜头", run: () => { setShowAssets(false); setShowLayers(false); setShowTimeline(true); } },
              { label: "版本历史", keywords: "history versions banben 版本 历史 快照", run: () => setShowHistory(true) },
              { label: "回收站", keywords: "trash huishouzhan 回收站 删除 恢复", run: () => setDataPanel("trash") },
              { label: "运行状态与流畅模式", keywords: "ops perf liuchang 运行 状态 性能 流畅", run: () => setDataPanel("ops") },
              { label: smoothMode ? "关闭流畅模式" : "开启流畅模式（大画布更跟手）", keywords: "smooth liuchang 流畅 性能 卡顿", run: () => toggleSmoothMode(!smoothMode) },
              { label: "三步新手引导", keywords: "guide onboarding yindao 引导 新手", run: () => { setGuideStep(0); setShowGuide(true); } },
              { label: `关于 · 版本 v${APP_VERSION}`, keywords: "about version guanyu banben 关于 版本", run: () => showNotice(`无限画布工作台 v${APP_VERSION} · 本版：${APP_RELEASE_NOTE}`) },
              { label: "快捷键面板", keywords: "shortcuts kuaijiejian keyboard", run: () => setShowShortcuts(true) },
              { label: "使用帮助", keywords: "help bangzhu", run: () => setShowHelp(true) },
            ]}
          />
        )}
      </main>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        aria-label="选择参考图文件"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onFileChosen(file);
        }}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac,.webm"
        aria-label="选择音频文件"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onAudioChosen(file);
        }}
      />
      <input
        ref={lottieInputRef}
        type="file"
        accept=".json,application/json"
        aria-label="选择 Lottie JSON 动画文件"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onLottieChosen(file);
        }}
      />
      <input
        ref={batchInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac,.webm,.json,application/json"
        aria-label="批量选择要导入的图片音频或 Lottie 文件"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length > 0) void importFiles(files);
        }}
      />
      <input
        ref={(el) => {
          folderInputRef.current = el;
          // webkitdirectory is not in React's attribute types.
          if (el) el.setAttribute("webkitdirectory", "");
        }}
        type="file"
        multiple
        aria-label="选择要导入的整个文件夹"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length > 0) void importFiles(files);
        }}
      />
      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        aria-label="选择要导入的项目 JSON 文件"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void onImportFile(file);
        }}
      />
    </div>
  );
}

function NodeCard(props: {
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

interface LottieAnimHandle {
  play: () => void;
  pause: () => void;
  destroy: () => void;
  setSpeed: (n: number) => void;
  setDirection: (d: number) => void;
  addEventListener: (name: string, cb: () => void) => void;
}
const lottieTextCache = new Map<string, Promise<string>>();
function fetchLottieText(url: string): Promise<string> {
  let p = lottieTextCache.get(url);
  if (!p) {
    p = fetch(url).then(async (res) => {
      if (!res.ok) throw new Error("fetch failed");
      return res.text();
    });
    p.catch(() => lottieTextCache.delete(url));
    lottieTextCache.set(url, p);
  }
  return p;
}

function LottiePlayer(props: {
  url: string;
  settings: LottieSettings;
  playing: boolean;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const animRef = useRef<LottieAnimHandle | null>(null);
  const [failed, setFailed] = useState(false);
  const { url } = props;
  const loop = props.settings.loop;
  const speed = props.settings.speed;
  const playing = props.playing;

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    void (async () => {
      try {
        const [text, mod] = await Promise.all([
          fetchLottieText(url),
          // Light build: SVG renderer without the expression
          // engine (the full player's eval is refused by the
          // closed-bundle build); shape/mask/keyframe animations
          // — the overwhelming majority — play identically.
          import("lottie-web/build/player/lottie_light"),
        ]);
        if (cancelled || !hostRef.current) return;
        const parsed = parseLottieJson(text);
        if (!parsed.ok) {
          setFailed(true);
          return;
        }
        hostRef.current.textContent = "";
        const anim = mod.default.loadAnimation({
          container: hostRef.current,
          renderer: "svg",
          loop: loop !== "once",
          autoplay: playing,
          // lottie-web mutates the data it is given; hand it a copy.
          animationData: JSON.parse(text) as Record<string, unknown>,
        }) as unknown as LottieAnimHandle;
        anim.setSpeed(speed);
        if (loop === "pingpong") {
          let dir = 1;
          anim.addEventListener("loopComplete", () => {
            dir = -dir;
            anim.setDirection(dir);
            anim.play();
          });
        }
        animRef.current = anim;
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      animRef.current?.destroy();
      animRef.current = null;
    };
    // speed/playing are applied by the effects below, no remount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, loop]);

  useEffect(() => {
    animRef.current?.setSpeed(speed);
  }, [speed]);
  useEffect(() => {
    const anim = animRef.current;
    if (!anim) return;
    if (playing) anim.play();
    else anim.pause();
  }, [playing]);

  if (failed) {
    return (
      <div className={`flex items-center justify-center px-3 text-center text-xs text-[var(--dim)] ${props.className ?? ""}`}>
        动画加载失败，点顶栏上传图标重新选文件
      </div>
    );
  }
  return <div ref={hostRef} aria-hidden="true" className={props.className} />;
}

/** Lottie 属性区：大预览 + 播放/速度/循环 + 导出 JSON / HTML
 *  播放页 / 替换文件。Settings autosave with the inspector. */
function LottieSection(props: {
  node: CanvasNode;
  title: string;
  data: Record<string, string>;
  onPatch: (patch: Record<string, string>) => void;
  onPickLottie: () => void;
  showNotice: (t: string) => void;
}) {
  const s = lottieSettingsOf(props.data);
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [playing, setPlaying] = useState(!reducedMotion);
  const [busy, setBusy] = useState<"json" | "html" | null>(null);
  const patch = (next: LottieSettings) => props.onPatch(lottieSettingsToData(next));
  const checker =
    "repeating-conic-gradient(rgba(128,128,140,0.22) 0% 25%, rgba(128,128,140,0.05) 0% 50%) 0 0 / 18px 18px";

  const runExport = async (format: "json" | "html") => {
    if (busy || !props.node.imageUrl) return;
    const base = sanitizeFileBase(props.title || "Lottie动画", "Lottie动画");
    const filename = `${base}.${format}`;
    const target = await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      props.showNotice(saveNoticeText({ status: "cancelled", filename }));
      return;
    }
    setBusy(format);
    try {
      const text = await fetchLottieText(props.node.imageUrl);
      const result =
        format === "json"
          ? await saveTextFile(text, filename, "application/json;charset=utf-8", target)
          : await saveTextFile(
              buildLottieHtmlPage({ title: props.title || "Lottie 动画", animationJson: text, settings: s }),
              filename,
              "text/html;charset=utf-8",
              target,
            );
      props.showNotice(
        saveNoticeText(
          result,
          format === "json"
            ? "Lottie JSON，可直接给 App / Web / 小程序用"
            : "HTML 播放页，动画内嵌、引用 lottie-web 播放器",
        ),
      );
    } catch {
      props.showNotice("导出 Lottie 失败，确认这张卡的动画能播放后再试");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div
        className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-[var(--border)]"
        style={{ background: checker }}
      >
        {props.node.imageUrl ? (
          <LottiePlayer
            url={props.node.imageUrl}
            settings={s}
            playing={playing}
            className="absolute inset-0 [&>svg]:h-full [&>svg]:w-full"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 px-4 text-center text-xs text-[var(--dim)]">
            <CirclePlay size={22} strokeWidth={1.6} />
            还没上传动画，点下面「上传 Lottie JSON」
          </div>
        )}
        <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white">
          {lottieSummaryOf(props.data)}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          aria-label={playing ? "暂停 Lottie 预览" : "播放 Lottie 预览"}
          disabled={!props.node.imageUrl}
          onClick={() => setPlaying((v) => !v)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-40"
        >
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <span className="min-w-0 flex-1 truncate text-xs text-[var(--dim)]">
          {props.data.fileName || "AE Bodymovin / LottieFiles 导出的 .json"}
          {props.data.lottieW && props.data.lottieH
            ? ` · ${props.data.lottieW}×${props.data.lottieH}`
            : ""}
        </span>
      </div>
      <Segmented
        label="速度"
        value={s.speed}
        options={LOTTIE_SPEEDS.map((v) => ({ value: v, label: `${v}×` }))}
        onChange={(v) => patch({ ...s, speed: v })}
      />
      <Segmented<LottieLoop>
        label="循环"
        value={s.loop}
        options={[
          { value: "loop", label: "循环" },
          { value: "pingpong", label: "往返" },
          { value: "once", label: "单次" },
        ]}
        onChange={(v) => patch({ ...s, loop: v })}
      />
      <div className="mt-3 grid grid-cols-2 gap-1.5" role="group" aria-label="导出 Lottie">
        <button
          type="button"
          aria-label="导出 Lottie JSON 文件"
          disabled={!props.node.imageUrl || busy != null}
          onClick={() => void runExport("json")}
          className="flex items-center justify-center gap-1 rounded-full bg-[var(--surface-2)] px-2 py-2.5 text-[13px] font-semibold disabled:opacity-40"
        >
          {busy === "json" ? <Spinner size={14} /> : <Download size={14} />}
          Lottie JSON
        </button>
        <button
          type="button"
          aria-label="导出 HTML 播放页（内嵌动画，引用 lottie-web 播放器）"
          disabled={!props.node.imageUrl || busy != null}
          onClick={() => void runExport("html")}
          className="flex items-center justify-center gap-1 rounded-full bg-[var(--surface-2)] px-2 py-2.5 text-[13px] font-semibold disabled:opacity-40"
        >
          {busy === "html" ? <Spinner size={14} /> : <Download size={14} />}
          HTML 播放页
        </button>
      </div>
      <button
        type="button"
        aria-label={props.node.imageUrl ? "替换 Lottie 动画文件" : "上传 Lottie JSON 动画文件"}
        onClick={props.onPickLottie}
        className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)]"
      >
        <Upload size={15} /> {props.node.imageUrl ? "替换动画文件" : "上传 Lottie JSON"}
      </button>
      <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
        画布上自动播放；资产包 ZIP 会把动画收进 lottie/ 文件夹，选中这张卡在导出菜单里也能单独导出。带 AE 表达式的动画在画布上不跑表达式，导出的 JSON 本身完整无损。
      </p>
    </div>
  );
}

/** 图片动画 panel (Jimeng 图生视频 / CapCut 动效 pattern): preset
 *  grid, live preview with play/scrub, duration/speed/loop/intensity,
 *  on-device GIF / animated WebP / MP4 export, and a one-click
 *  sticker recipe for expression cards. Settings live in the card's
 *  data record and autosave with the rest of the inspector. */
function ImageAnimSection(props: {
  node: CanvasNode;
  title: string;
  data: Record<string, string>;
  onPatch: (patch: Record<string, string>) => void;
  showNotice: (t: string) => void;
}) {
  const s = animSettingsOf(props.data);
  const settingsRef = useRef(s);
  settingsRef.current = s;
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [playing, setPlaying] = useState(!reducedMotion);
  const [exporting, setExporting] = useState<AnimExportFormat | "lottie" | null>(null);
  const [pct, setPct] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const sliderRef = useRef<HTMLInputElement | null>(null);
  const timeRef = useRef<HTMLSpanElement | null>(null);
  const elapsedRef = useRef(0);
  const anchorRef = useRef(0);

  const apply = useCallback((elapsed: number) => {
    const st = settingsRef.current;
    const tr = animTransform(st.preset, animProgressAt(elapsed, st), st.intensity, st.easing);
    if (imgRef.current) {
      imgRef.current.style.transform = animCssTransform(tr);
      imgRef.current.style.opacity = String(tr.opacity);
    }
    const period = Math.max(0.1, exportDurationSec(st, "gif"));
    const frac = Math.min(1, Math.max(0, st.loop === "once" ? elapsed / period : (elapsed % period) / period));
    if (fillRef.current) fillRef.current.style.width = `${frac * 100}%`;
    if (sliderRef.current && document.activeElement !== sliderRef.current) {
      sliderRef.current.value = String(Math.round(frac * 1000));
    }
    if (timeRef.current) {
      timeRef.current.textContent = `${(frac * period).toFixed(1)} / ${period.toFixed(1)}秒`;
    }
  }, []);

  useEffect(() => {
    if (!playing || s.preset === "none") {
      apply(elapsedRef.current);
      return;
    }
    let raf = 0;
    anchorRef.current = performance.now() - elapsedRef.current * 1000;
    const tick = (now: number) => {
      const st = settingsRef.current;
      elapsedRef.current = Math.max(0, (now - anchorRef.current) / 1000);
      if (st.loop === "once" && elapsedRef.current >= cycleSec(st)) {
        elapsedRef.current = cycleSec(st);
        apply(elapsedRef.current);
        setPlaying(false);
        return;
      }
      apply(elapsedRef.current);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, s.preset, apply]);

  // Parameter edits while paused update the preview frame at once.
  useEffect(() => {
    if (!playing) apply(elapsedRef.current);
  });

  const patch = (next: AnimSettings) => props.onPatch(animSettingsToData(next));
  const pickPreset = (key: AnimSettings["preset"]) => {
    const preset = animPresetOf(key);
    patch({ ...s, preset: key, loop: preset.loop, easing: preset.easing });
    elapsedRef.current = 0;
    anchorRef.current = performance.now();
    setPlaying(key !== "none" && !reducedMotion);
  };

  const runExport = async (format: AnimExportFormat, override?: AnimSettings) => {
    const st = override ?? s;
    if (exporting || !props.node.imageUrl) return;
    if (st.preset === "none") {
      props.showNotice("先选一个动画预设，再导出动图");
      return;
    }
    setExporting(format);
    setPct(0);
    try {
      const predicted = animFileName(props.title, st, format === "video" ? "mp4" : format);
      const target = format === "video" ? undefined : await requestSaveTarget(predicted);
      if (target?.kind === "cancelled") {
        props.showNotice(saveNoticeText({ status: "cancelled", filename: predicted }));
        return;
      }
      if (format === "video") props.showNotice("正在录制短片，保持这个页面打开…");
      const { blob, ext } = await renderAnimatedBlob(props.node.imageUrl, st, format, (p) =>
        setPct((prev) => (p === prev ? prev : p)),
      );
      const result = await saveBlob(blob, animFileName(props.title, st, ext), target);
      props.showNotice(
        saveNoticeText(result, `${animLabel(st) ?? ""} · 长边 ${st.size}px`),
      );
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "导出动图失败，请再试一次");
    } finally {
      setExporting(null);
    }
  };

  // Preset -> Lottie JSON: the picture is embedded (resized to the
  // export size) and the preset becomes keyframed transform, the
  // same shape AE Bodymovin exports for App / Web use.
  const runLottieExport = async () => {
    if (exporting || !props.node.imageUrl) return;
    if (s.preset === "none") {
      props.showNotice("先选一个动画预设，再导出 Lottie");
      return;
    }
    const filename = animFileName(props.title, s, "json");
    const target = await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      props.showNotice(saveNoticeText({ status: "cancelled", filename }));
      return;
    }
    setExporting("lottie");
    try {
      const res = await fetch(props.node.imageUrl);
      if (!res.ok) throw new Error("图片读取失败，确认这张卡的图片能打开");
      const objectUrl = URL.createObjectURL(await res.blob());
      try {
        const img = await loadImageElement(objectUrl);
        const { w, h } = animOutputSize(img, s);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("这个浏览器不支持画布导出");
        if (s.bg !== "transparent") {
          ctx.fillStyle = s.bg === "white" ? "#ffffff" : "#000000";
          ctx.fillRect(0, 0, w, h);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, w, h);
        const lottie = buildImageLottie(s, {
          name: props.title || "图片动画",
          imageDataUri: canvas.toDataURL("image/png"),
          imageW: w,
          imageH: h,
        });
        const result = await saveTextFile(
          JSON.stringify(lottie),
          filename,
          "application/json;charset=utf-8",
          target,
        );
        props.showNotice(
          saveNoticeText(result, `${animLabel(s) ?? ""} · Lottie JSON，图片内嵌、关键帧驱动`),
        );
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "导出 Lottie 失败，请再试一次");
    } finally {
      setExporting(null);
    }
  };

  const shotDur = props.node.kind === "shot" ? parseDurationSeconds(props.data.duration) : 0;
  const checker =
    "repeating-conic-gradient(rgba(128,128,140,0.22) 0% 25%, rgba(128,128,140,0.05) 0% 50%) 0 0 / 18px 18px";
  return (
    <div>
      <div
        className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-[var(--border)]"
        style={{
          background:
            s.bg === "transparent" ? checker : s.bg === "white" ? "#ffffff" : "#000000",
        }}
      >
        {props.node.imageUrl && (
          <img
            ref={imgRef}
            src={props.node.thumbUrl ?? props.node.imageUrl}
            alt={`${props.title || "图片"}动画预览`}
            className="absolute inset-0 h-full w-full object-contain p-[3%]"
            draggable={false}
          />
        )}
        <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white">
          {animLabel(s) ?? "静态图片 · 选预设开始动"}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          aria-label={playing ? "暂停动画预览" : "播放动画预览"}
          disabled={s.preset === "none"}
          onClick={() => {
            if (!playing && s.loop === "once" && elapsedRef.current >= cycleSec(s)) {
              elapsedRef.current = 0;
            }
            setPlaying((v) => !v);
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-40"
        >
          {playing && s.preset !== "none" ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <button
          type="button"
          aria-label="从头播放动画预览"
          disabled={s.preset === "none"}
          onClick={() => {
            elapsedRef.current = 0;
            anchorRef.current = performance.now();
            apply(0);
            setPlaying(!reducedMotion);
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] disabled:opacity-40"
        >
          <RotateCcw size={15} />
        </button>
        <div className="relative min-w-0 flex-1">
          <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-[var(--surface-2)]">
            <div ref={fillRef} className="h-full rounded-full bg-[var(--accent)]" style={{ width: "0%" }} />
          </div>
          <input
            ref={sliderRef}
            type="range"
            aria-label="动画预览进度"
            min={0}
            max={1000}
            step={1}
            defaultValue={0}
            disabled={s.preset === "none"}
            onChange={(e) => {
              const period = Math.max(0.1, exportDurationSec(settingsRef.current, "gif"));
              elapsedRef.current = (Number(e.target.value) / 1000) * period;
              setPlaying(false);
              apply(elapsedRef.current);
            }}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>
        <span ref={timeRef} className="shrink-0 text-[11px] tabular-nums text-[var(--dim)]">
          0.0 / {exportDurationSec(s, "gif").toFixed(1)}秒
        </span>
      </div>

      {(["镜头", "表情"] as const).map((group) => (
        <div key={group} className="mt-3">
          <p className="text-xs font-medium text-[var(--dim)]">
            {group === "镜头" ? "镜头运动" : "表情动效"}
          </p>
          <div
            className={`mt-1.5 grid gap-1.5 ${group === "镜头" ? "grid-cols-5" : "grid-cols-4"}`}
            role="group"
            aria-label={`${group}动画预设`}
          >
            {ANIM_PRESETS.filter((p) => p.group === group).map((p) => (
              <button
                key={p.key}
                type="button"
                aria-label={`动画预设：${p.label}，${p.hint}`}
                aria-pressed={s.preset === p.key}
                title={p.hint}
                onClick={() => pickPreset(p.key)}
                className={`truncate rounded-xl px-1 py-2 text-[13px] font-medium ${
                  s.preset === p.key
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "bg-[var(--surface-2)]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      ))}

      <div className="mt-3 flex items-center gap-2">
        <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">时长</span>
        <input
          type="range"
          aria-label="动画单次时长（秒）"
          min={0.4}
          max={6}
          step={0.1}
          value={s.durationSec}
          onChange={(e) => patch({ ...s, durationSec: Number(e.target.value) })}
          className="min-w-0 flex-1"
        />
        <span className="w-16 shrink-0 text-right text-xs tabular-nums text-[var(--dim)]">
          {s.durationSec.toFixed(1)}秒/次
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">幅度</span>
        <input
          type="range"
          aria-label="动画幅度"
          min={0}
          max={100}
          step={1}
          value={Math.round(s.intensity * 100)}
          onChange={(e) => patch({ ...s, intensity: Number(e.target.value) / 100 })}
          className="min-w-0 flex-1"
        />
        <span className="w-16 shrink-0 text-right text-xs tabular-nums text-[var(--dim)]">
          {Math.round(s.intensity * 100)}%
        </span>
      </div>
      <Segmented
        label="速度"
        value={s.speed}
        options={ANIM_SPEEDS.map((v) => ({ value: v, label: `${v}×` }))}
        onChange={(v) => patch({ ...s, speed: v })}
      />
      <Segmented<AnimLoop>
        label="循环"
        value={s.loop}
        options={[
          { value: "loop", label: "循环" },
          { value: "pingpong", label: "往返" },
          { value: "once", label: "单次" },
        ]}
        onChange={(v) => patch({ ...s, loop: v })}
      />
      <Segmented<AnimEasing>
        label="缓动"
        value={s.easing}
        options={[
          { value: "smooth", label: "平滑" },
          { value: "linear", label: "匀速" },
        ]}
        onChange={(v) => patch({ ...s, easing: v })}
      />
      <Segmented<AnimBg>
        label="背景"
        value={s.bg}
        options={[
          { value: "transparent", label: "透明" },
          { value: "white", label: "白色" },
          { value: "black", label: "黑色" },
        ]}
        onChange={(v) => patch({ ...s, bg: v })}
      />
      <Segmented
        label="尺寸"
        value={s.size}
        options={ANIM_SIZES.map((v) => ({ value: v, label: String(v) }))}
        onChange={(v) => patch({ ...s, size: v })}
      />

      {shotDur > 0 && s.preset !== "none" && (
        <p className="mt-2.5 text-xs leading-relaxed text-[var(--dim)]">
          这一镜 {shotDur} 秒，动画单次 {cycleSec(s).toFixed(1)} 秒，时间线预览里和字幕、音频同轨对齐播放。
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-1.5" role="group" aria-label="导出动图">
        {(
          [
            ["gif", "GIF 动图"],
            ["webp", "WebP 动图"],
            ["video", "MP4 短片"],
          ] as [AnimExportFormat, string][]
        ).map(([format, label]) => (
          <button
            key={format}
            type="button"
            aria-label={`导出${label}`}
            disabled={s.preset === "none" || exporting != null}
            onClick={() => void runExport(format)}
            className="flex items-center justify-center gap-1 rounded-full bg-[var(--surface-2)] px-2 py-2.5 text-[13px] font-semibold disabled:opacity-40"
          >
            {exporting === format ? (
              <>
                <Spinner size={14} /> {pct}%
              </>
            ) : (
              <>
                <Download size={14} /> {label}
              </>
            )}
          </button>
        ))}
        <button
          type="button"
          aria-label="导出 Lottie JSON（预设转关键帧，图片内嵌）"
          disabled={s.preset === "none" || exporting != null}
          onClick={() => void runLottieExport()}
          className="flex items-center justify-center gap-1 rounded-full bg-[var(--surface-2)] px-2 py-2.5 text-[13px] font-semibold disabled:opacity-40"
        >
          {exporting === "lottie" ? (
            <Spinner size={14} />
          ) : (
            <CirclePlay size={14} />
          )}
          Lottie JSON
        </button>
      </div>
      <button
        type="button"
        aria-label="一键动态表情包：套用弹跳预设并导出透明 GIF"
        disabled={exporting != null}
        onClick={() => {
          patch(STICKER_SETTINGS);
          elapsedRef.current = 0;
          setPlaying(!reducedMotion);
          void runExport("gif", STICKER_SETTINGS);
        }}
        className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-40"
      >
        <Wand2 size={15} /> 一键动态表情包
        <span className="text-xs font-normal opacity-80">弹跳 · 透明 · 360 GIF</span>
      </button>
      <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
        {s.loop === "once"
          ? "单次模式：GIF / WebP / MP4 / Lottie 都只播一遍。"
          : "GIF / WebP / Lottie 无限循环，MP4 录两遍（本机不支持 MP4 时自动存 WebM）。"}
        选中卡片时画布上也会动，时间线预览自动带上这张图的动画。
      </p>
    </div>
  );
}

function InspectorSection(props: {
  title: string;
  hint?: string;
  open: boolean;
  onToggle: () => void;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={props.id}
      aria-label={props.title}
      className="mt-1 scroll-mt-3 border-t border-[var(--border)]"
    >
      <button
        type="button"
        aria-expanded={props.open}
        aria-label={`${props.open ? "收起" : "展开"}${props.title}`}
        onClick={props.onToggle}
        className="flex w-full items-center gap-2 py-2.5 text-left"
      >
        <span className="shrink-0 text-[13px] font-semibold">{props.title}</span>
        {props.hint && (
          <span className="min-w-0 flex-1 truncate text-right text-[11px] text-[var(--dim)]">
            {props.hint}
          </span>
        )}
        <ChevronDown
          size={15}
          className="chevron-rotate shrink-0 text-[var(--dim)]"
        />
      </button>
      {props.open && <div className="pb-3">{props.children}</div>}
    </section>
  );
}

/** Fields shown up front per kind; the rest fold into 「更多设定」.
 *  Adapters keep every parameter visible (they are the point).
 *  `category` is always pulled into the one-line 分类/标签 row. */
const PRIMARY_FIELDS: Partial<Record<Kind, string[]>> = {
  text: ["text"],
  shape: ["label"],
  audio: ["note", "transcript", "speaker"],
  lottie: ["note"],
  subject: ["appearance", "outfit", "vibe", "prompt"],
  character: ["appearance", "outfit", "vibe", "prompt"],
  image: [],
  prompt: ["prompt"],
  shot: ["seq", "shotSize", "scene", "action", "camera", "lighting", "dialogue", "duration"],
  note: ["text"],
  comment: ["text", "status"],
  frame: ["note"],
  ui: ["note"],
};

function Inspector(props: {
  leaving: boolean;
  node: CanvasNode;
  linkedCharacters: CanvasNode[];
  linkedPrompts: CanvasNode[];
  linkedAudio: CanvasNode[];
  onToggleShotLink: (target: CanvasNode) => void;
  onVideoPack: () => void;
  onOpenUiDesign: () => void;
  onPickLottie: () => void;
  memberCount: number;
  width: number;
  onWidthChange: (w: number) => void;
  registerFlush: (fn: (() => Promise<boolean>) | null) => void;
  onClose: () => void;
  onSave: (patch: {
    title?: string;
    data: Record<string, string>;
    color: string;
  }) => Promise<void>;
  invalidate: () => void;
  showNotice: (t: string) => void;
  onSelectNode: (id: number) => void;
  allNodes: CanvasNode[];
  onCreateAngleSlots: () => Promise<Record<string, string>>;
  focusSection?: { section: "frames" | "anim"; nonce: number } | null;
}) {
  const { node } = props;
  const meta = KIND_META[node.kind];
  const [title, setTitle] = useState(node.title);
  const [data, setData] = useState<Record<string, string>>({ ...node.data });
  const [color, setColor] = useState(node.color);
  const [baseline, setBaseline] = useState(() =>
    JSON.stringify({ title: node.title, data: node.data, color: node.color }),
  );
  const [saveState, setSaveState] = useState<
    "saved" | "pending" | "saving" | "error"
  >("saved");
  // Figma groups, all open by default so one screen shows the whole
  // card; each folds from its title row. Actions (upload / edit /
  // export / delete / template) live on the card's top bar; this
  // panel only edits properties.
  const [propsOpen, setPropsOpen] = useState(true);
  const [textStyleOpen, setTextStyleOpen] = useState(true);
  const [moreFieldsOpen, setMoreFieldsOpen] = useState(false);
  const [lockOpen, setLockOpen] = useState(false);
  const [shotExtraOpen, setShotExtraOpen] = useState(false);
  const [qcOpen, setQcOpen] = useState(true);
  const [imageQcOpen, setImageQcOpen] = useState(true);
  const [animOpen, setAnimOpen] = useState(true);
  const [audioMixOpen, setAudioMixOpen] = useState(true);
  const focusSection = props.focusSection;
  useEffect(() => {
    if (!focusSection) return;
    if (focusSection.section === "anim") setAnimOpen(true);
    else setShotExtraOpen(true);
    const t = window.setTimeout(() => {
      document
        .getElementById(
          focusSection.section === "anim"
            ? `inspector-anim-${node.id}`
            : `inspector-frames-${node.id}`,
        )
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
    return () => window.clearTimeout(t);
  }, [focusSection, node.id]);

  const dirty =
    JSON.stringify({ title: title.trim(), data, color }) !== baseline;

  // Auto-save: edits debounce-save on their own; the header shows the
  // state instead of a big save button. flushSave() is awaited before
  // actions that read the card server-side (generate / template /
  // workflow export / AI assistant) and on unmount, so nothing typed
  // is ever left behind unsaved.
  const stateRef = useRef({ title, data, color, baseline });
  stateRef.current = { title, data, color, baseline };
  const propsRef = useRef(props);
  propsRef.current = props;
  const savePromiseRef = useRef<Promise<boolean> | null>(null);
  const flushSave = useCallback((): Promise<boolean> => {
    if (savePromiseRef.current) {
      return savePromiseRef.current.then(() => flushSave());
    }
    const cur = stateRef.current;
    const snapshot = JSON.stringify({
      title: cur.title.trim(),
      data: cur.data,
      color: cur.color,
    });
    if (snapshot === cur.baseline) return Promise.resolve(true);
    setSaveState("saving");
    const base = JSON.parse(cur.baseline) as { title: string };
    let p!: Promise<boolean>;
    p = (async () => {
      try {
        await propsRef.current.onSave({
          // Title only rides along when it changed, so field edits
          // don't spam the activity log with an edit entry per burst.
          title: cur.title.trim() !== base.title ? cur.title.trim() : undefined,
          data: cur.data,
          color: cur.color,
        });
        stateRef.current = { ...stateRef.current, baseline: snapshot };
        setBaseline(snapshot);
        setSaveState("saved");
        return true;
      } catch {
        setSaveState("error");
        return false;
      } finally {
        if (savePromiseRef.current === p) savePromiseRef.current = null;
      }
    })();
    savePromiseRef.current = p;
    return p.then((ok) => {
      if (!ok) return false;
      const now = stateRef.current;
      const nowSnap = JSON.stringify({
        title: now.title.trim(),
        data: now.data,
        color: now.color,
      });
      return nowSnap === snapshot ? true : flushSave();
    });
  }, []);

  useEffect(() => {
    if (!dirty) return;
    setSaveState((s) => (s === "saved" ? "pending" : s));
    const t = window.setTimeout(() => void flushSave(), 900);
    return () => window.clearTimeout(t);
  }, [dirty, title, data, color, flushSave]);

  /* Crash recovery: unsaved edits persist as a local draft the moment
     they diverge, so an abnormal close (WebView killed, battery,
     crash) loses nothing. The draft clears once the save lands;
     reopening the card restores a fresh draft and autosaves it. */
  const draftKey = `canvas-draft-${node.id}`;
  const draftRestoredRef = useRef(false);
  useEffect(() => {
    if (draftRestoredRef.current) return;
    draftRestoredRef.current = true;
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) return;
      const draft = JSON.parse(raw) as {
        title?: string;
        data?: Record<string, string>;
        color?: string;
        savedAt?: number;
        baseline?: string;
      };
      if (!isDraftFresh(draft.savedAt ?? 0, Date.now())) {
        window.localStorage.removeItem(draftKey);
        return;
      }
      // Only restore when the card itself has not moved on since the
      // draft was taken (same baseline) — otherwise the server copy
      // is newer and wins.
      if (draft.baseline !== baseline) {
        window.localStorage.removeItem(draftKey);
        return;
      }
      if (typeof draft.title === "string") setTitle(draft.title);
      if (draft.data && typeof draft.data === "object") setData(draft.data);
      if (typeof draft.color === "string") setColor(draft.color);
      propsRef.current.showNotice("已恢复上次没保存完的编辑，正在自动保存");
    } catch {
      /* draft is best-effort */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const draftPersistArmedRef = useRef(false);
  useEffect(() => {
    // First run is the pre-restore render: don't delete the draft
    // the restore effect just read.
    if (!draftPersistArmedRef.current) {
      draftPersistArmedRef.current = true;
      return undefined;
    }
    try {
      if (!dirty) {
        window.localStorage.removeItem(draftKey);
        return undefined;
      }
      const t = window.setTimeout(() => {
        try {
          window.localStorage.setItem(
            draftKey,
            JSON.stringify({
              title,
              data,
              color,
              baseline,
              savedAt: Date.now(),
            }),
          );
        } catch {
          /* quota */
        }
      }, 250);
      return () => window.clearTimeout(t);
    } catch {
      return undefined;
    }
  }, [dirty, title, data, color, baseline, draftKey]);
  // Last-moment draft write if the page is being hidden/killed.
  useEffect(() => {
    const onHide = () => {
      const cur = stateRef.current;
      const snapshot = JSON.stringify({
        title: cur.title.trim(),
        data: cur.data,
        color: cur.color,
      });
      if (snapshot === cur.baseline) return;
      try {
        window.localStorage.setItem(
          draftKey,
          JSON.stringify({
            title: cur.title,
            data: cur.data,
            color: cur.color,
            baseline: cur.baseline,
            savedAt: Date.now(),
          }),
        );
      } catch {
        /* best-effort */
      }
    };
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [draftKey]);

  // Flush on unmount (deselect / switch card / close).
  useEffect(() => () => void flushSave(), [flushSave]);

  // Let the card action bar save pending property edits before it
  // generates / exports / duplicates this card server-side.
  const registerFlush = props.registerFlush;
  useEffect(() => {
    registerFlush(flushSave);
    // No unregister on unmount: the 生成 / AI panel that replaces
    // this one awaits flushInspector() before reading the card
    // server-side, and flushSave is idempotent once saved. The
    // next inspector mount overwrites the registration.
  }, [registerFlush, flushSave]);

  // Adopt outside changes (toolbar favourite, image-editor annotations…)
  // when the user has no unsaved edits of their own in flight.
  const nodeSnapshot = JSON.stringify({
    title: node.title,
    data: node.data,
    color: node.color,
  });
  useEffect(() => {
    if (dirty || nodeSnapshot === baseline) return;
    setTitle(node.title);
    setData({ ...node.data });
    setColor(node.color);
    setBaseline(nodeSnapshot);
  }, [nodeSnapshot, dirty, baseline, node.title, node.data, node.color]);

  const locked =
    (node.kind === "character" || node.kind === "subject") && data.locked === "1";
  const imageOptions = props.allNodes.filter(
    (n) => n.id !== node.id && hasCardImage(n) && n.kind !== "frame",
  );
  const nodeTitle = (raw: string | undefined) => {
    const id = Number(raw);
    if (!Number.isFinite(id) || id <= 0) return null;
    return props.allNodes.find((n) => n.id === id) ?? null;
  };
  const inputCls =
    "w-full rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm leading-relaxed outline-none transition-colors placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]";

  const categoryField = meta.fields.find((f) => f.key === "category") ?? null;
  const primaryKeys = PRIMARY_FIELDS[node.kind];
  const primaryFields = primaryKeys
    ? primaryKeys
        .map((k) => meta.fields.find((f) => f.key === k))
        .filter((f): f is FieldDef => f != null)
    : meta.fields.filter((f) => f.key !== "category");
  const secondaryFields = primaryKeys
    ? meta.fields.filter(
        (f) =>
          f.key !== "category" &&
          !primaryKeys.includes(f.key) &&
          // Image cards have no 说明/提示词 fields in the sidebar;
          // stored values still feed generation server-side.
          !(node.kind === "image" && (f.key === "caption" || f.key === "prompt")),
      )
    : [];
  const secondaryFilled = secondaryFields.filter((f) =>
    (data[f.key] ?? "").trim(),
  ).length;

  const renderField = (f: FieldDef) => (
    <div key={f.key} className="mt-3" title={f.hint}>
      <div className="flex items-center gap-2">
        <label
          className="flex-1 text-xs font-medium text-[var(--dim)]"
          htmlFor={`field-${f.key}`}
        >
          {f.label}
        </label>
        {f.key === "prompt" && (data.prompt ?? "").trim() && (
          <button
            type="button"
            aria-label={`复制${f.label}`}
            onClick={() =>
              void copyText(data.prompt ?? "").then((ok) =>
                props.showNotice(ok ? "提示词已复制" : "复制失败，请手动选中"),
              )
            }
            className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium"
          >
            <Copy size={12} /> 复制
          </button>
        )}
      </div>
      {f.type === "select" && f.options ? (
        <select
          id={`field-${f.key}`}
          aria-label={f.label}
          disabled={locked && (f.key === "prompt" || f.key === "negative")}
          className={`${inputCls} mt-1 disabled:opacity-60`}
          value={data[f.key] ?? f.options[0]?.value ?? ""}
          onChange={(e) => setData((d) => ({ ...d, [f.key]: e.target.value }))}
        >
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : f.rows ? (
        <textarea
          id={`field-${f.key}`}
          aria-label={f.label}
          disabled={locked && (f.key === "prompt" || f.key === "negative")}
          className={`${inputCls} mt-1 disabled:opacity-60`}
          rows={f.rows}
          value={data[f.key] ?? ""}
          placeholder={f.placeholder}
          onChange={(e) => setData((d) => ({ ...d, [f.key]: e.target.value }))}
        />
      ) : (
        <input
          id={`field-${f.key}`}
          aria-label={f.label}
          disabled={locked && (f.key === "prompt" || f.key === "negative")}
          className={`${inputCls} mt-1 disabled:opacity-60`}
          type={f.type === "number" ? "number" : "text"}
          inputMode={f.type === "number" ? "decimal" : undefined}
          min={f.min}
          max={f.max}
          step={f.step}
          value={data[f.key] ?? ""}
          placeholder={f.placeholder}
          onChange={(e) => setData((d) => ({ ...d, [f.key]: e.target.value }))}
        />
      )}
    </div>
  );

  return (
    <aside
      aria-label={`编辑${meta.label}卡片`}
      className={`glass-panel inspector-float ${props.leaving ? "inspector-out leaving" : "inspector-in"} absolute inset-x-0 bottom-0 z-40 flex max-h-[62%] flex-col rounded-t-[24px] sm:inset-x-auto sm:bottom-[76px] sm:right-4 sm:top-[76px] sm:max-h-none sm:rounded-[24px]`}
      style={{ "--insp-w": `${props.width}px` } as CSSProperties}
    >
      {/* Drag to resize (desktop); double-click resets. */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="拖动调整侧边栏宽度"
        aria-valuenow={Math.round(props.width)}
        aria-valuemin={INSPECTOR_MIN_W}
        aria-valuemax={INSPECTOR_MAX_W}
        tabIndex={0}
        title="拖动调整侧边栏宽度，双击恢复默认"
        className="inspector-resizer absolute bottom-0 left-0 top-0 z-10 hidden w-2 sm:block"
        onDoubleClick={() => props.onWidthChange(INSPECTOR_DEFAULT_W)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            props.onWidthChange(props.width + 16);
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            props.onWidthChange(props.width - 16);
          }
        }}
        onPointerDown={(e) => {
          e.preventDefault();
          const startX = e.clientX;
          const startW = props.width;
          const onMove = (ev: PointerEvent) =>
            props.onWidthChange(startW + (startX - ev.clientX));
          const onUp = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        }}
      />
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-3.5 py-2.5">
        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]"
          style={{
            background: tintOf(color, 0.16),
            color: CARD_COLORS[color] ?? CARD_COLORS.orange,
          }}
        >
          {meta.icon}
        </span>
        <p className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-medium">
          {meta.label}卡
          {saveState === "error" ? (
            <button
              type="button"
              aria-label="保存失败，点此重试"
              onClick={() => void flushSave()}
              className="shrink-0 rounded-full bg-[var(--danger-soft)] px-2 py-0.5 text-xs font-medium text-[var(--danger)]"
            >
              保存失败 · 重试
            </button>
          ) : (
            <span className="flex shrink-0 items-center gap-1 text-xs font-normal text-[var(--dim)]">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${saveState === "saved" ? "bg-emerald-500" : "save-dot-busy bg-amber-500"}`}
              />
              {saveState === "saved"
                ? "已保存"
                : saveState === "saving"
                  ? "保存中…"
                  : "待保存…"}
            </span>
          )}
        </p>
        <IconButton
          type="button"
          aria-label="关闭编辑面板"
          onClick={() => {
            void flushSave();
            props.onClose();
          }}
          variant="plain"
        >
          <X size={18} />
        </IconButton>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-4 pt-3">
        <input
          id="node-title"
          aria-label="卡片名称"
          className={`${inputCls} text-[15px] font-semibold tracking-tight`}
          {...FIELDS.expandPrompt.name}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={meta.defaultTitle}
        />

        {primaryFields.map(renderField)}

        {node.kind === "text" &&
          (() => {
            const style = textStyleOf(data);
            const apply = (patch: Partial<TextStyle>) =>
              setData((d) => ({
                ...d,
                ...textStyleData({ ...textStyleOf(d), ...patch }),
              }));
            const swatch = (
              hex: string,
              field: "color" | "bg",
              label: string,
            ) => (
              <button
                key={`${field}-${hex || "none"}`}
                type="button"
                aria-label={label}
                aria-pressed={style[field] === hex}
                title={label}
                onClick={() => apply({ [field]: hex, preset: "" })}
                className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                style={{
                  background: hex
                    ? hex
                    : "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)",
                  borderColor:
                    style[field] === hex ? "var(--text)" : "var(--border)",
                }}
              />
            );
            return (
              <InspectorSection
                title="文字样式"
                hint={
                  TEXT_PRESETS.find((pr) => pr.key === style.preset)
                    ?.label ?? `${Math.round(style.fontSize)}px`
                }
                open={textStyleOpen}
                onToggle={() => setTextStyleOpen((o) => !o)}
              >
                <div className="flex flex-wrap gap-1.5">
                  {TEXT_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      aria-label={`套用${preset.label}预设`}
                      aria-pressed={style.preset === preset.key}
                      onClick={() =>
                        apply({ ...preset.style, preset: preset.key })
                      }
                      className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium ${
                        style.preset === preset.key
                          ? "bg-[var(--accent)] text-[var(--on-accent)]"
                          : "bg-[var(--surface-2)]"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    字号
                  </span>
                  <input
                    type="range"
                    aria-label="字号"
                    min={12}
                    max={96}
                    step={1}
                    value={Math.round(style.fontSize)}
                    onChange={(e) =>
                      apply({ fontSize: Number(e.target.value), preset: "" })
                    }
                    className="min-w-0 flex-1"
                  />
                  <span className="w-10 shrink-0 text-right text-[13px] tabular-nums">
                    {Math.round(style.fontSize)}px
                  </span>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={style.bold ? "取消加粗" : "加粗"}
                    aria-pressed={style.bold}
                    onClick={() => apply({ bold: !style.bold, preset: "" })}
                    className={`flex h-9 w-9 items-center justify-center rounded-full ${
                      style.bold
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface-2)]"
                    }`}
                  >
                    <Bold size={16} />
                  </button>
                  {(
                    [
                      ["left", AlignLeft, "左对齐"],
                      ["center", AlignCenter, "居中对齐"],
                      ["right", AlignRight, "右对齐"],
                    ] as const
                  ).map(([align, Icon, label]) => (
                    <button
                      key={align}
                      type="button"
                      aria-label={label}
                      aria-pressed={style.align === align}
                      onClick={() => apply({ align, preset: "" })}
                      className={`flex h-9 w-9 items-center justify-center rounded-full ${
                        style.align === align
                          ? "bg-[var(--accent)] text-[var(--on-accent)]"
                          : "bg-[var(--surface-2)]"
                      }`}
                    >
                      <Icon size={16} />
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label={style.stroke ? "关闭描边" : "开启描边"}
                    aria-pressed={style.stroke}
                    onClick={() =>
                      apply({ stroke: !style.stroke, preset: "" })
                    }
                    className={`rounded-full px-3.5 py-2 text-[13px] font-medium ${
                      style.stroke
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface-2)]"
                    }`}
                  >
                    描边
                  </button>
                </div>
                <div className="mt-3 flex items-center gap-1.5">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    颜色
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {swatch("", "color", "跟随主题颜色")}
                    {TEXT_COLORS.map((hex) =>
                      swatch(hex, "color", `文字颜色 ${hex}`),
                    )}
                    <label
                      className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border)] text-[11px] text-white"
                      title="自定义文字颜色"
                      style={{
                        background:
                          "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)",
                      }}
                    >
                      +
                      <input
                        type="color"
                        aria-label="自定义文字颜色"
                        className="absolute inset-0 cursor-pointer opacity-0"
                        value={style.color || "#f96302"}
                        onChange={(e) =>
                          apply({ color: e.target.value, preset: "" })
                        }
                      />
                    </label>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    背景
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {swatch("", "bg", "无背景")}
                    {TEXT_COLORS.map((hex) =>
                      swatch(hex, "bg", `背景色 ${hex}`),
                    )}
                    <label
                      className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border)] text-[11px] text-white"
                      title="自定义背景色"
                      style={{
                        background:
                          "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)",
                      }}
                    >
                      +
                      <input
                        type="color"
                        aria-label="自定义背景色"
                        className="absolute inset-0 cursor-pointer opacity-0"
                        value={style.bg || "#000000"}
                        onChange={(e) =>
                          apply({ bg: e.target.value, preset: "" })
                        }
                      />
                    </label>
                  </div>
                </div>
              </InspectorSection>
            );
          })()}

        {node.kind === "shape" &&
          (() => {
            const style = shapeStyleOf(data);
            const apply = (patch: Partial<ShapeStyle>) =>
              setData((d) => ({ ...d, ...shapeStyleData({ ...shapeStyleOf(d), ...patch }) }));
            const colorRow = (field: "fill" | "stroke", label: string) => (
              <div className="mt-2.5 flex items-center gap-1.5">
                <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">{label}</span>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={field === "fill" ? "无填充" : "无描边"}
                    aria-pressed={style[field] === ""}
                    onClick={() => apply({ [field]: "" })}
                    className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                    style={{ background: "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)", borderColor: style[field] === "" ? "var(--text)" : "var(--border)" }}
                  />
                  {TEXT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`${label} ${hex}`}
                      aria-pressed={style[field] === hex}
                      onClick={() => apply({ [field]: hex })}
                      className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                      style={{ background: hex, borderColor: style[field] === hex ? "var(--text)" : "var(--border)" }}
                    />
                  ))}
                  <label className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border)] text-[11px] text-white" title={`自定义${label}`} style={{ background: "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)" }}>
                    +
                    <input type="color" aria-label={`自定义${label}`} className="absolute inset-0 cursor-pointer opacity-0" value={style[field] || "#2f8fc4"} onChange={(e) => apply({ [field]: e.target.value })} />
                  </label>
                </div>
              </div>
            );
            const slider = (label: string, value: number, min: number, max: number, unit: string, onChange: (v: number) => void) => (
              <div className="mt-2.5 flex items-center gap-2">
                <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">{label}</span>
                <input type="range" aria-label={label} min={min} max={max} step={1} value={value} onChange={(e) => onChange(Number(e.target.value))} className="min-w-0 flex-1" />
                <span className="w-12 shrink-0 text-right text-[13px] tabular-nums">{value}{unit}</span>
              </div>
            );
            return (
              <InspectorSection title="图形样式" hint={SHAPE_TYPES.find((t) => t.key === style.shapeType)?.label} open={textStyleOpen} onToggle={() => setTextStyleOpen((o) => !o)}>
                <div className="flex flex-wrap gap-1.5">
                  {SHAPE_TYPES.map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      aria-label={`改为${t.label}`}
                      aria-pressed={style.shapeType === t.key}
                      onClick={() => apply({ shapeType: t.key })}
                      className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium ${style.shapeType === t.key ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {colorRow("fill", "填充")}
                {colorRow("stroke", "描边")}
                {slider("描边宽", style.strokeWidth, 0, 16, "px", (v) => apply({ strokeWidth: v }))}
                {style.shapeType === "rect" && slider("圆角", style.radius, 0, 80, "px", (v) => apply({ radius: v }))}
                {slider("透明度", Math.round(style.opacity * 100), 5, 100, "%", (v) => apply({ opacity: v / 100 }))}
                {slider("旋转", Math.round(style.rotation), -180, 180, "°", (v) => apply({ rotation: v }))}
              </InspectorSection>
            );
          })()}

        {/* 属性组: 分类 / 标签 / 标记色 / 封面（收藏、置顶在卡片顶栏） */}
        <InspectorSection
          title="属性"
          hint={data.category || undefined}
          open={propsOpen}
          onToggle={() => setPropsOpen((o) => !o)}
        >
          <div className="flex items-center gap-1.5">
            {categoryField?.options && (
              <select
                aria-label={categoryField.label}
                className="w-[92px] shrink-0 rounded-xl border border-transparent bg-[var(--surface-2)] px-2 py-2 text-[13px] outline-none focus:border-[var(--accent)]"
                value={data.category ?? categoryField.options[0]?.value ?? ""}
                onChange={(e) =>
                  setData((d) => ({ ...d, category: e.target.value }))
                }
              >
                {categoryField.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            )}
            <input
              aria-label="标签，用空格分隔"
              className={`${inputCls} min-w-0 flex-1 text-[13px]`}
              value={data.tags ?? ""}
              placeholder="标签，空格分隔"
              onChange={(e) => setData((d) => ({ ...d, tags: e.target.value }))}
            />
          </div>
          <div className="mt-2.5 flex items-center gap-1.5">
            <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
              标记色
            </span>
            {Object.entries(CARD_COLORS).map(([key, hex]) => (
              <button
                key={key}
                type="button"
                aria-label={`标记色 ${key}`}
                aria-pressed={color === key}
                onClick={() => setColor(key)}
                className="color-swatch box-border h-6 w-6 min-h-0 shrink-0 rounded-full border-2 p-0"
                style={{
                  background: hex,
                  borderColor: color === key ? "var(--text)" : "transparent",
                }}
              />
            ))}
          </div>
          {node.kind !== "frame" && node.kind !== "text" && node.kind !== "shape" && node.kind !== "audio" && node.kind !== "lottie" && (
            <div className="mt-2.5 flex items-center gap-2">
              <label
                className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]"
                htmlFor="field-cover"
              >
                封面图
              </label>
              <select
                id="field-cover"
                aria-label="选择卡片封面图"
                title="可选，盖过本卡图片显示"
                className="min-w-0 flex-1 rounded-xl border border-transparent bg-[var(--surface-2)] px-2.5 py-2 text-[13px] outline-none focus:border-[var(--accent)]"
                value={data.coverNodeId ?? ""}
                onChange={(e) =>
                  setData((d) => ({ ...d, coverNodeId: e.target.value }))
                }
              >
                <option value="">不用封面</option>
                {imageOptions.map((n) => (
                  <option key={n.id} value={String(n.id)}>
                    {n.title || "未命名图片"}
                  </option>
                ))}
              </select>
            </div>
          )}
        </InspectorSection>

        {secondaryFields.length > 0 && (
          <InspectorSection
            title="更多设定"
            hint={
              secondaryFilled > 0
                ? `已填 ${secondaryFilled}/${secondaryFields.length} 项`
                : secondaryFields.map((f) => f.label.split("（")[0]).join(" / ")
            }
            open={moreFieldsOpen}
            onToggle={() => setMoreFieldsOpen((o) => !o)}
          >
            <div className="-mt-3">{secondaryFields.map(renderField)}</div>
          </InspectorSection>
        )}

        {(node.kind === "character" || node.kind === "subject") && (
          <InspectorSection
            title={node.kind === "subject" ? "主体参考图与一致性锁定" : "一致性锁定与多角度槽"}
            hint={node.kind === "subject" ? `${locked ? "已锁定" : "未锁定"} · 参考图 ${(data.refIds ?? "").split(",").filter(Boolean).length} 张` : `${locked ? "已锁定" : "未锁定"} · 角度 ${SLOT_DEFS.filter((slot) => nodeTitle(data[slot.key])).length}/4`}
            open={lockOpen}
            onToggle={() => setLockOpen((o) => !o)}
          >
            <div className="flex items-center gap-2">
              <Lock size={15} className={locked ? "text-[var(--accent)]" : "text-[var(--dim)]"} />
              <p className="flex-1 text-sm font-semibold">
                {locked ? "已锁定参考图与一致性提示词" : "锁定参考图与一致性提示词"}
              </p>
              <button
                type="button"
                aria-label={locked ? "解锁这张卡" : "锁定这张卡"}
                aria-pressed={locked}
                onClick={() =>
                  setData((d) => ({ ...d, locked: locked ? "" : "1" }))
                }
                className={`rounded-full px-3.5 py-2 text-[13px] font-medium ${locked ? "bg-[var(--surface-2)]" : "bg-[var(--accent)] text-[var(--on-accent)]"}`}
              >
                {locked ? "解锁" : "锁定"}
              </button>
            </div>
            {node.kind === "subject" && (
              <div className="mt-3 border-t border-[var(--border)] pt-3">
                <p className="text-xs font-medium text-[var(--dim)]">
                  参考图库 · 已挂 {(data.refIds ?? "").split(",").filter(Boolean).length} 张（点选挂上/摘下）
                </p>
                {imageOptions.length === 0 ? (
                  <p className="mt-2 text-sm text-[var(--dim)]">画布上还没有图片卡，先上传定稿图再回来挂。</p>
                ) : (
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {imageOptions.map((img) => {
                      const refIds = (data.refIds ?? "").split(",").map(Number).filter((v) => v > 0);
                      const active = refIds.includes(img.id);
                      return (
                        <button
                          key={img.id}
                          type="button"
                          aria-label={`${active ? "摘下" : "挂上"}参考图「${img.title || "未命名"}」`}
                          aria-pressed={active}
                          title={img.title || "未命名"}
                          onClick={() =>
                            setData((d) => {
                              const ids = (d.refIds ?? "").split(",").map(Number).filter((v) => v > 0);
                              const next = active ? ids.filter((id) => id !== img.id) : [...ids, img.id];
                              return { ...d, refIds: next.join(",") };
                            })
                          }
                          className={`relative overflow-hidden rounded-xl ${active ? "shadow-[0_0_0_2px_var(--selection)]" : "opacity-75"}`}
                        >
                          <img src={img.thumbUrl ?? img.imageUrl ?? ""} alt="" loading="lazy" decoding="async" className="h-14 w-full bg-[var(--surface-2)] object-cover" />
                          {active && (
                            <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--selection)] text-white"><Check size={12} /></span>
                          )}
                          <span className="block truncate px-1 py-1 text-[10px] font-medium">{img.title || "未命名"}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                  镜头引用这个主体后，生成与导出会自动带上一致性提示词、负面词和参考图清单。
                </p>
              </div>
            )}
            {node.kind === "character" && (
            <div className="mt-3 border-t border-[var(--border)] pt-3">
              <p className="text-xs font-medium text-[var(--dim)]">
                多角度资产槽 · {SLOT_DEFS.filter((slot) => nodeTitle(data[slot.key])).length}/4
              </p>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {SLOT_DEFS.map((slot) => {
                  const target = nodeTitle(data[slot.key]);
                  return (
                    <button
                      key={slot.key}
                      type="button"
                      aria-label={
                        target
                          ? `定位到${slot.label}槽位卡「${target.title || "未命名"}」`
                          : `${slot.label}槽位还没填`
                      }
                      disabled={!target}
                      onClick={() => target && props.onSelectNode(target.id)}
                      className="overflow-hidden rounded-xl bg-[var(--surface-2)] text-center disabled:opacity-70"
                    >
                      {target?.imageUrl ? (
                        <img
                          src={target.thumbUrl ?? target.imageUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-14 w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-14 items-center justify-center text-[var(--dim)]">
                          <ImagePlus size={16} />
                        </span>
                      )}
                      <span className="block py-1 text-[11px] font-medium">
                        {slot.label}
                        {target ? "" : " · 空"}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 space-y-2">
                {SLOT_DEFS.map((slot) => (
                  <div key={slot.key} className="flex items-center gap-2">
                    <label
                      className="w-14 shrink-0 text-xs font-medium text-[var(--dim)]"
                      htmlFor={`slot-${slot.key}`}
                    >
                      {slot.label}槽
                    </label>
                    <select
                      id={`slot-${slot.key}`}
                      aria-label={`选择${slot.label}资产槽图片卡`}
                      className={`${inputCls} min-w-0 flex-1`}
                      value={data[slot.key] ?? ""}
                      onChange={(e) =>
                        setData((d) => ({ ...d, [slot.key]: e.target.value }))
                      }
                    >
                      <option value="">未填（{slot.hint}）</option>
                      {imageOptions.map((n) => (
                        <option key={n.id} value={String(n.id)}>
                          {n.title || "未命名图片"}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              <button
                type="button"
                aria-label="一键创建多角度资产槽卡"
                onClick={() => {
                  void flushSave()
                    .then(() => props.onCreateAngleSlots())
                    .then((patch) => setData((d) => ({ ...d, ...patch })))
                    .catch(() =>
                      props.showNotice("创建资产槽失败，请再试一次"),
                    );
                }}
                className="mt-2.5 w-full rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium"
              >
                一键创建缺失的槽位卡（正 / 侧 / 背 / 表情集）
              </button>
            </div>
            )}
          </InspectorSection>
        )}

        {node.kind === "shot" && (
          <InspectorSection
            id={`inspector-frames-${node.id}`}
            title="首尾帧与视频提示词"
            hint={`${data.firstFrameId ? "首帧已挂" : "无首帧"} · ${data.lastFrameId ? "尾帧已挂" : "无尾帧"}`}
            open={shotExtraOpen}
            onToggle={() => setShotExtraOpen((o) => !o)}
          >
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["firstFrameId", "首帧图"],
                  ["lastFrameId", "尾帧图"],
                ] as const
              ).map(([key, label]) => {
                const target = nodeTitle(data[key]);
                return (
                  <div key={key}>
                    {target?.imageUrl ? (
                      <button
                        type="button"
                        aria-label={`定位到${label}卡「${target.title || "未命名"}」`}
                        onClick={() => props.onSelectNode(target.id)}
                        className="block w-full overflow-hidden rounded-xl"
                      >
                        <img
                          src={target.thumbUrl ?? target.imageUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-20 w-full bg-[var(--surface-2)] object-cover"
                        />
                      </button>
                    ) : (
                      <div className="flex h-20 items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] text-xs text-[var(--dim)]">
                        还没挂{label}
                      </div>
                    )}
                    <label className="mt-1.5 block text-xs font-medium text-[var(--dim)]" htmlFor={`frame-${key}`}>
                      {label}
                    </label>
                    <select
                      id={`frame-${key}`}
                      aria-label={`选择${label}图片卡`}
                      className={`${inputCls} mt-1`}
                      value={data[key] ?? ""}
                      onChange={(e) =>
                        setData((d) => ({ ...d, [key]: e.target.value }))
                      }
                    >
                      <option value="">不挂</option>
                      {imageOptions.map((n) => (
                        <option key={n.id} value={String(n.id)}>
                          {n.title || "未命名图片"}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 border-t border-[var(--border)] pt-3">
              <p className="text-xs font-medium text-[var(--dim)]">
                出场主体 / 人物（点选引用，生成自动带一致性提示词）
              </p>
              {props.allNodes.filter((n) => n.kind === "subject" || n.kind === "character").length === 0 ? (
                <p className="mt-1 text-sm text-[var(--dim)]">画布上还没有主体/人物卡，先在工具条「更多工具」建主体。</p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {props.allNodes
                    .filter((n) => n.kind === "subject" || n.kind === "character")
                    .map((c) => {
                      const active = props.linkedCharacters.some((x) => x.id === c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          aria-label={`${active ? "取消引用" : "引用"}主体「${c.title || "未命名"}」到这一镜`}
                          aria-pressed={active}
                          onClick={() => props.onToggleShotLink(c)}
                          className={`flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 text-xs font-medium ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                        >
                          {hasCardImage(c) ? (
                            <img src={c.thumbUrl ?? c.imageUrl ?? ""} alt="" className="h-6 w-6 rounded-full object-cover" />
                          ) : (
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--dim)]"><Fingerprint size={13} /></span>
                          )}
                          {c.title || "未命名"}
                          {active && <Check size={12} />}
                        </button>
                      );
                    })}
                </div>
              )}
              <p className="mt-3 text-xs font-medium text-[var(--dim)]">
                音频（点选连到这一镜，导出分镜与时间线预览会带上）
              </p>
              {props.allNodes.filter((n) => n.kind === "audio").length === 0 ? (
                <p className="mt-1 text-sm text-[var(--dim)]">还没有音频卡，在工具条「更多工具 → 音频」上传配音/音效。</p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {props.allNodes
                    .filter((n) => n.kind === "audio")
                    .map((a) => {
                      const active = props.linkedAudio.some((x) => x.id === a.id);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          aria-label={`${active ? "取消引用" : "引用"}音频「${a.title || "音频"}」到这一镜`}
                          aria-pressed={active}
                          onClick={() => props.onToggleShotLink(a)}
                          className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                        >
                          <AudioLines size={13} />
                          {a.title || "音频"}
                          {audioDurationOf(a) > 0 && <span className="tabular-nums opacity-75">{formatDuration(audioDurationOf(a))}</span>}
                          {active && <Check size={12} />}
                        </button>
                      );
                    })}
                </div>
              )}
              {props.linkedPrompts.length > 0 && (
                <>
                  <p className="mt-2 text-xs font-medium text-[var(--dim)]">
                    连线提示词卡
                  </p>
                  <p className="mt-1 text-sm">
                    {props.linkedPrompts.map((c) => c.title || "未命名").join("、")}
                  </p>
                </>
              )}
              <p className="mt-2 text-xs font-medium text-[var(--dim)]">
                视频提示词预览
              </p>
              <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-[var(--surface-2)] p-2.5 text-[13px] leading-relaxed text-[var(--dim)]">
                {shotVideoPrompt(
                  { ...node, title, data },
                  props.linkedCharacters,
                  props.linkedPrompts,
                  frameTitlesOf({ ...node, data }, props.allNodes),
                ) || "填好场景和动作后这里会自动拼好。"}
              </p>
              <button
                type="button"
                aria-label="复制拼好的视频提示词"
                onClick={() => {
                  const text = shotVideoPrompt(
                    { ...node, title, data },
                    props.linkedCharacters,
                    props.linkedPrompts,
                    frameTitlesOf({ ...node, data }, props.allNodes),
                  );
                  if (!text.trim()) {
                    props.showNotice("先填场景或动作，再复制");
                    return;
                  }
                  void copyText(text).then((ok) =>
                    props.showNotice(
                      ok ? "拼好的提示词已复制" : "复制失败，请手动选中文字复制",
                    ),
                  );
                }}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-medium text-[var(--on-accent)]"
              >
                <Copy size={15} /> 一键复制拼好的提示词
              </button>
              <button
                type="button"
                aria-label="导出视频提示词包，缺首尾帧时先自动生成"
                onClick={() => props.onVideoPack()}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium"
              >
                <Clapperboard size={15} /> 导出视频包（提示词 + 首尾帧 + 参考图）
              </button>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">没挂首尾帧时会先带参考图自动生成两帧再打包，ZIP 里有提示词、负面词、首帧、尾帧和出场主体参考图。</p>
              <div className="mt-3 border-t border-[var(--border)] pt-3">
                <p className="text-xs font-medium text-[var(--dim)]">
                  模型适配 · {videoModelOf(data.model).label}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">{videoModelOf(data.model).hint}在「更多设定 → 目标模型」切换，复制和逐镜导出自动按该格式打包。</p>
                <p className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-[var(--surface-2)] p-2.5 text-[13px] leading-relaxed text-[var(--dim)]">
                  {formatModelPrompt(
                    data.model ?? "",
                    shotPartsOf(
                      data,
                      props.linkedCharacters.map((c) => (c.data.prompt ?? "").trim() || c.title),
                      frameTitlesOf({ ...node, data }, props.allNodes),
                    ),
                  ) || "填好场景和动作后这里会按模型格式拼好。"}
                </p>
              </div>
            </div>
          </InspectorSection>
        )}

        {node.kind === "shot" && (() => {
          const order = sortedShots(props.allNodes);
          const idx = order.findIndex((x) => x.id === node.id);
          const prev = idx > 0 ? order[idx - 1] : undefined;
          const checks = shotQcChecks(data, {
            linkedSubjects: props.linkedCharacters.length,
            hasFirstFrame: !!data.firstFrameId,
            hasLastFrame: !!data.lastFrameId,
            durationSec: parseDurationSeconds(data.duration),
            prevDirection: prev?.data.screenDir,
            prevLighting: prev?.data.lighting,
            prevScene: prev?.data.scene,
          });
          const sum = qcSummary(checks);
          const verdict = data.qcVerdict || "未检";
          return (
            <InspectorSection
              title="镜头质检"
              hint={`${verdict} · ${sum.ok} 过${sum.warn ? ` / ${sum.warn} 警告` : ""}${sum.missing ? ` / ${sum.missing} 缺失` : ""}`}
              open={qcOpen}
              onToggle={() => setQcOpen((o) => !o)}
            >
              <ul className="space-y-1.5">
                {checks.map((c) => (
                  <li key={c.key} className="flex items-start gap-2 text-[13px] leading-relaxed">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        c.status === "ok"
                          ? "bg-[var(--success-soft)] text-[var(--success)]"
                          : c.status === "warn"
                            ? "bg-[var(--warning-soft)] text-[var(--warning)]"
                            : "bg-[var(--danger-soft)] text-[var(--danger)]"
                      }`}
                    >
                      {c.status === "ok" ? "✓" : c.status === "warn" ? "!" : "✗"}
                    </span>
                    <span className="min-w-0">
                      <span className="font-medium">{c.label}</span>
                      <span className="text-[var(--dim)]"> · {c.hint}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs font-medium text-[var(--dim)]">看完生成片段下结论（重点看尾 2 秒和接缝）</p>
              <div className="mt-1.5 flex gap-1.5" role="group" aria-label="质检结论">
                {["通过", "需修复", "废弃"].map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-label={`质检结论：${v}`}
                    aria-pressed={verdict === v}
                    onClick={() => setData((d) => ({ ...d, qcVerdict: verdict === v ? "未检" : v }))}
                    className={`flex-1 rounded-full px-3 py-2 text-[13px] font-medium ${verdict === v ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                  >
                    {v}
                  </button>
                ))}
              </div>
              {verdict === "需修复" && (
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">修复只改一个变量（运镜/负面词/首帧选一），改多了不知道是哪处起作用。备注写在「更多设定 → 质检备注」。</p>
              )}
            </InspectorSection>
          );
        })()}

        {node.kind === "image" && (() => {
          const checks = imageConsistencyChecks(data, hasCardImage(node));
          const sum = qcSummary(checks);
          const hint = frameLinkHint(data, title);
          return (
            <InspectorSection
              title="一致性与首尾帧衔接"
              hint={`${data.frameRole || data.category || "用途未定"} · ${sum.ok}/${checks.length} 齐`}
              open={imageQcOpen}
              onToggle={() => setImageQcOpen((o) => !o)}
            >
              <ul className="space-y-1.5">
                {checks.map((c) => (
                  <li key={c.key} className="flex items-start gap-2 text-[13px] leading-relaxed">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        c.status === "ok"
                          ? "bg-[var(--success-soft)] text-[var(--success)]"
                          : c.status === "warn"
                            ? "bg-[var(--warning-soft)] text-[var(--warning)]"
                            : "bg-[var(--danger-soft)] text-[var(--danger)]"
                      }`}
                    >
                      {c.status === "ok" ? "✓" : c.status === "warn" ? "!" : "✗"}
                    </span>
                    <span className="min-w-0">
                      <span className="font-medium">{c.label}</span>
                      <span className="text-[var(--dim)]"> · {c.hint}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs font-medium text-[var(--dim)]">衔接提示{data.frameLink ? "" : "（草稿，写入后可改）"}</p>
              <p className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-[var(--surface-2)] p-2.5 text-[13px] leading-relaxed text-[var(--dim)]">{hint}</p>
              {!data.frameLink && (
                <button
                  type="button"
                  aria-label="把衔接提示草稿写入这张卡"
                  onClick={() => setData((d) => ({ ...d, frameLink: hint }))}
                  className="mt-2 w-full rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium"
                >
                  写入衔接提示
                </button>
              )}
            </InspectorSection>
          );
        })()}

        {ANIMATABLE_KINDS.includes(node.kind) && hasCardImage(node) && (
          <InspectorSection
            id={`inspector-anim-${node.id}`}
            title="图片动画"
            hint={animLabel(animSettingsOf(data)) ?? "推拉摇移 / 弹跳 / 呼吸…"}
            open={animOpen}
            onToggle={() => setAnimOpen((o) => !o)}
          >
            <ImageAnimSection
              node={node}
              title={title}
              data={data}
              onPatch={(patch) => setData((d) => ({ ...d, ...patch }))}
              showNotice={props.showNotice}
            />
          </InspectorSection>
        )}

        {node.kind === "lottie" && (
          <InspectorSection
            title="Lottie 动画"
            hint={lottieSummaryOf(data)}
            open={animOpen}
            onToggle={() => setAnimOpen((o) => !o)}
          >
            <LottieSection
              node={node}
              title={title}
              data={data}
              onPatch={(patch) => setData((d) => ({ ...d, ...patch }))}
              onPickLottie={props.onPickLottie}
              showNotice={props.showNotice}
            />
          </InspectorSection>
        )}

        {node.kind === "audio" && (() => {
          const dur = audioDurationOf(node);
          const fit = dialogueFit(data.transcript ?? "", dur);
          const db = parseVolumeDb(data.volume);
          return (
            <InspectorSection
              title="混音与时间轴"
              hint={`${data.category || "配音"}${db != null ? ` · ${db > 0 ? "+" : ""}${db}dB` : ""}${dur > 0 ? ` · ${formatDuration(dur)}` : ""}`}
              open={audioMixOpen}
              onToggle={() => setAudioMixOpen((o) => !o)}
            >
              <p className="text-[13px] leading-relaxed">{audioMixHint(data)}</p>
              {(data.transcript ?? "").trim() && (
                <p className={`mt-1.5 text-[13px] leading-relaxed ${fit.level === "over" ? "text-[var(--danger)]" : "text-[var(--dim)]"}`}>
                  台词{dur > 0 ? fit.hint : `约需 ${fit.speechSec} 秒说完，上传音频后自动对时长`}
                </p>
              )}
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">
                在镜头检查器里把这张音频连到镜头，时间线音频轨、字幕 SRT 和剪辑清单会自动带上{data.startAt ? `（开始偏移 ${data.startAt} 秒）` : ""}。说话人/音量/淡入淡出/节拍点在「更多设定」里改。
              </p>
            </InspectorSection>
          );
        })()}

        {node.kind === "frame" && (
          <p className="mt-3 text-xs font-medium text-[var(--dim)]">
            分组内有 {props.memberCount} 张卡 · 拖框整组移动
          </p>
        )}
        {node.kind === "ui" && (
          <div className="mt-3">
            <p className="text-xs font-medium text-[var(--dim)]">
              {designSummary(parseDesign(data.uiDesign))} · 双击卡片也可打开
            </p>
            <button
              type="button"
              aria-label="打开 UI 设计编辑器"
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)]"
              onClick={props.onOpenUiDesign}
            >
              <LayoutDashboard size={16} /> 打开 UI 设计编辑器
            </button>
          </div>
        )}


      </div>
    </aside>
  );
}

/** Generate panel: opens only from the card top-bar 生成 icon.
 *  Instruction + orientation + the one generate button, with
 *  多版本 / 换到本卡 / 扩写提示词 as small options and the
 *  generation history below — everything generation in one place,
 *  nothing duplicated in the property panel. */
function GeneratePanel(props: {
  leaving: boolean;
  node: CanvasNode;
  generating: boolean;
  onClose: () => void;
  flushBefore: () => Promise<boolean>;
  invalidate: () => void;
  showNotice: (t: string) => void;
  referenceNode: CanvasNode | null;
  onGenerateFromCard: (
    instruction: string,
    orientation: "portrait" | "square" | "landscape",
    useReference: boolean,
  ) => void;
  onOpenVariants: (instruction: string) => void;
  onSelectNode: (id: number) => void;
}) {
  const { node } = props;
  const meta = KIND_META[node.kind];
  const locked = node.kind === "character" && node.data.locked === "1";
  const [orientation, setOrientation] = useState<
    "portrait" | "square" | "landscape"
  >(node.kind === "shot" ? "landscape" : "portrait");
  const [genInstruction, setGenInstruction] = useState("");
  const [useReference, setUseReference] = useState(true);
  const [selectedGenId, setSelectedGenId] = useState<number | null>(null);
  const [compareGenIds, setCompareGenIds] = useState<number[]>([]);
  const inputCls =
    "w-full rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm leading-relaxed outline-none transition-colors placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]";

  const expand = useMutation({
    mutationFn: async () => {
      await props.flushBefore();
      const r = await api.expandPrompt({
        name: node.title,
        appearance: node.data.appearance ?? "",
        outfit: node.data.outfit ?? "",
        vibe: node.data.vibe ?? "",
        style: node.data.style ?? "",
      });
      await api.updateNode({
        id: node.id,
        data: { ...node.data, prompt: r.prompt, negative: r.negative },
      });
    },
    onSuccess: () => {
      props.invalidate();
      props.showNotice("提示词已扩写并保存到卡片");
    },
    onError: (e) =>
      props.showNotice(e instanceof Error ? e.message : "扩写失败，请再试一次"),
  });

  // 换到本卡 prompt: stored prompt/caption if the card has one, else
  // its fields / title, plus the instruction typed here.
  const referencePrompt = () => {
    const data = node.data;
    const base = [
      (data.prompt ?? "").trim() ||
        [data.appearance, data.outfit, data.vibe, data.style, data.caption]
          .map((s) => (s ?? "").trim())
          .filter(Boolean)
          .join(", ") ||
        (node.kind === "image" &&
        node.title.trim() &&
        node.title.trim() !== "参考图"
          ? node.title.trim()
          : ""),
      genInstruction.trim(),
    ]
      .filter(Boolean)
      .join(", ");
    if (!base) return "";
    const full =
      node.kind === "character" || node.kind === "subject"
        ? `${base}, character reference sheet, full body, front view, neutral plain background, consistent character design, no text, no watermark`
        : base;
    return full.slice(0, 2000);
  };

  const generate = useMutation({
    mutationFn: async () => {
      await props.flushBefore();
      return api.generateImage({
        nodeId: node.id,
        prompt: referencePrompt(),
        orientation,
        reference: useReference ? await referencePayloadFor(props.referenceNode) : undefined,
      });
    },
    onSuccess: (r) => {
      props.showNotice(r.referenceUsed ? "参考图生成好了（已带参考图）" : "参考图生成好了");
      props.invalidate();
    },
    onError: () => props.showNotice("生成失败，请换个描述再试"),
  });

  const generationsQuery = useQuery({
    queryKey: ["generations", node.id],
    queryFn: () => api.listGenerations({ nodeId: node.id }),
    retry: 1,
  });
  const generations = generationsQuery.data?.generations ?? [];
  const selectedGen = generations.find((g) => g.id === selectedGenId) ?? null;
  const placeGeneration = useMutation({
    mutationFn: (generationId: number) =>
      api.placeGeneration({
        generationId,
        x: node.x + node.w + 56,
        y: node.y + node.h + 40,
      }),
    onSuccess: ({ node: placed }) => {
      props.showNotice("已放回画布");
      props.invalidate();
      props.onSelectNode(placed.id);
    },
    onError: () => props.showNotice("放回画布失败，请再试一次"),
  });
  const applyGeneration = useMutation({
    mutationFn: (generationId: number) =>
      api.applyGeneration({ generationId, nodeId: node.id }),
    onSuccess: () => {
      props.showNotice("已设为这张卡的参考图");
      props.invalidate();
    },
    onError: () => props.showNotice("设置失败，请再试一次"),
  });
  const deleteGeneration = useMutation({
    mutationFn: (id: number) => api.deleteGeneration({ id }),
    onSuccess: () => {
      setSelectedGenId(null);
      props.showNotice("生成记录已删除，画布上的卡不受影响");
      void generationsQuery.refetch();
    },
    onError: () => props.showNotice("删除失败，请再试一次"),
  });
  const setFrameFromGen = async (
    key: "firstFrameId" | "lastFrameId",
    resultNodeId: number,
  ) => {
    try {
      await props.flushBefore();
      await api.updateNode({
        id: node.id,
        data: { ...node.data, [key]: String(resultNodeId) },
      });
      props.invalidate();
      props.showNotice(key === "firstFrameId" ? "已设为首帧" : "已设为尾帧");
    } catch {
      props.showNotice("设置失败，请再试一次");
    }
  };

  return (
    <aside
      aria-label={`生成面板：${node.title || meta.label}`}
      className={`${SIDE_PANEL_CLS} ${props.leaving ? "inspector-out leaving" : "inspector-in"}`}
    >
      <SidePanelHeader
        icon={<Sparkles size={16} />}
        title="生成"
        subtitle={node.title || meta.label}
        onClose={props.onClose}
        closeLabel="关闭生成面板"
      />
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-safe-offset-4 pt-3 sm:pb-4">
        <input
          id="gen-instruction"
          aria-label={
            node.kind === "character" ? "想要的表情或动作" : "生成补充要求"
          }
          className={inputCls}
          {...FIELDS.generateFromCard.instruction}
          value={genInstruction}
          onChange={(e) => setGenInstruction(e.target.value)}
          placeholder={
            node.kind === "character"
              ? "想要的表情 / 动作，如：挥手打招呼"
              : node.kind === "shot"
                ? "补充要求（可选），如：夜景，暖色灯光"
                : node.kind === "image"
                  ? "想生成什么，如：同一只小鹿挥手，浅色背景"
                  : "补充要求（可选），如：换个角度，浅色背景"
          }
        />
        <div className="mt-2 flex gap-1.5">
          <select
            aria-label="生成图片方向"
            className="w-[76px] shrink-0 rounded-full border border-transparent bg-[var(--surface-2)] px-2.5 py-2 text-[13px] outline-none focus:border-[var(--accent)]"
            value={orientation}
            onChange={(e) =>
              setOrientation(
                e.target.value as "portrait" | "square" | "landscape",
              )
            }
          >
            <option value="portrait">竖版</option>
            <option value="square">方形</option>
            <option value="landscape">横版</option>
          </select>
          <button
            type="button"
            aria-label={
              node.kind === "shot"
                ? "生成分镜图"
                : node.kind === "character"
                  ? "生成新表情"
                  : "生成新图"
            }
            disabled={props.generating}
            onClick={() =>
              void props
                .flushBefore()
                .then(() =>
                  props.onGenerateFromCard(genInstruction.trim(), orientation, useReference),
                )
            }
            className="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
          >
            {props.generating ? (
              <>
                <Spinner size={15} /> 生成中…
              </>
            ) : (
              <>
                <Sparkles size={15} />
                {node.kind === "shot"
                  ? "生成分镜图"
                  : node.kind === "character"
                    ? "生成新表情"
                    : "生成新图"}
              </>
            )}
          </button>
        </div>
        {props.referenceNode?.imageUrl ? (
          <button
            type="button"
            aria-label={useReference ? "生成时带参考图，点击关闭" : "生成时不带参考图，点击开启"}
            aria-pressed={useReference}
            onClick={() => setUseReference((v) => !v)}
            className={`mt-2 flex w-full items-center gap-2 rounded-2xl px-2.5 py-2 text-left text-[13px] font-medium ${useReference ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
          >
            <img src={props.referenceNode.thumbUrl ?? props.referenceNode.imageUrl} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" />
            <span className="min-w-0 flex-1 truncate">
              带参考图生成 · {props.referenceNode.title || "主体定稿图"}
            </span>
            <span className="shrink-0 text-xs">{useReference ? "已开" : "已关"}</span>
          </button>
        ) : (
          <p className="mt-2 rounded-2xl bg-[var(--surface-2)] px-3 py-2 text-xs leading-relaxed text-[var(--dim)]">
            还没有参考图：给主体卡放一张定稿图并连上，生成时会自动带上，保持同一主体。
          </p>
        )}
        <AdvancedFold hint="多版本 · 换到本卡">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            aria-label="多版本生成九宫格挑选"
            onClick={() =>
              void props
                .flushBefore()
                .then(() => props.onOpenVariants(genInstruction.trim()))
            }
            className="flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)]"
          >
            <LayoutGrid size={13} /> 多版本 4 / 9
          </button>
          {(node.kind === "character" || node.kind === "image") && (
            <button
              type="button"
              aria-label="AI 生成并换到这张卡上"
              title="生成一张直接换到这张卡上，旧图留在生成历史里"
              disabled={generate.isPending || !referencePrompt() || locked}
              onClick={() => generate.mutate()}
              className="flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)] disabled:opacity-50"
            >
              {generate.isPending ? (
                <Spinner size={13} />
              ) : (
                <RefreshCw size={13} />
              )}
              {generate.isPending ? "生成中…" : "换到本卡"}
            </button>
          )}
          {node.kind === "character" && (
            <button
              type="button"
              aria-label="AI 扩写英文提示词"
              disabled={expand.isPending || locked}
              onClick={() => expand.mutate()}
              className="flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)] disabled:opacity-50"
            >
              {expand.isPending ? (
                <Spinner size={13} />
              ) : (
                <Wand2 size={13} />
              )}
              {expand.isPending ? "扩写中…" : "扩写提示词"}
            </button>
          )}
        </div>
        </AdvancedFold>
        {generations.length > 0 && (
          <div className="mt-3 border-t border-[var(--border)] pt-3">
            <p className="text-xs font-medium text-[var(--dim)]">
              生成历史 · {generations.length} 张
            </p>
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {generations.map((g) => (
                <div key={g.id} className="flex shrink-0 flex-col items-center gap-1">
                <button
                  type="button"
                  aria-label={`查看生成图 ${g.instruction || g.id}`}
                  aria-pressed={selectedGen?.id === g.id}
                  onClick={() =>
                    setSelectedGenId(selectedGen?.id === g.id ? null : g.id)
                  }
                  className={`overflow-hidden rounded-xl ${
                    selectedGen?.id === g.id
                      ? "ring-2 ring-[var(--accent)]"
                      : "ring-1 ring-[var(--border)]"
                  }`}
                >
                  {g.imageUrl ? (
                    <img
                      src={g.imageUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-12 w-12 object-cover"
                    />
                  ) : (
                    <span className="flex h-12 w-12 items-center justify-center bg-[var(--surface-2)] text-[var(--dim)]">
                      <ImageIcon size={18} />
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  aria-label={`${compareGenIds.includes(g.id) ? "取消对比" : "加入对比"}生成图 ${g.instruction || g.id}`}
                  aria-pressed={compareGenIds.includes(g.id)}
                  onClick={() => setCompareGenIds((prev) =>
                    prev.includes(g.id) ? prev.filter((x) => x !== g.id) : [...prev.slice(-1), g.id],
                  )}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${compareGenIds.includes(g.id) ? "bg-[var(--selection)] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
                  style={{ minHeight: 0 }}
                >
                  对比
                </button>
                </div>
              ))}
            </div>
            {compareGenIds.length === 2 && (
              <div aria-label="两张生成图并排对比" className="mt-2 rounded-2xl bg-[var(--surface-2)] p-2">
                <p className="pb-1.5 text-xs font-medium text-[var(--dim)]">并排对比选优</p>
                <div className="grid grid-cols-2 gap-2">
                  {compareGenIds.map((gid) => {
                    const g = generations.find((x) => x.id === gid);
                    if (!g) return null;
                    return (
                      <figure key={gid} className="min-w-0">
                        {g.imageUrl
                          ? <img src={g.imageUrl} alt={`对比生成图 ${g.instruction || g.id}`} className="h-36 w-full rounded-xl bg-[var(--surface)] object-contain" loading="lazy" decoding="async" />
                          : <div className="flex h-36 items-center justify-center rounded-xl bg-[var(--surface)] text-xs text-[var(--dim)]">图片已失效</div>}
                        <figcaption className="mt-1 truncate text-center text-[11px] text-[var(--dim)]">
                          {g.instruction || "生成图"} · {new Date(g.createdAt).toLocaleDateString("zh-CN")}
                        </figcaption>
                        <div className="mt-1 flex gap-1">
                          <button type="button" aria-label={`把对比图 ${g.instruction || g.id} 放回画布`}
                            disabled={placeGeneration.isPending}
                            onClick={() => placeGeneration.mutate(g.id)}
                            className="flex-1 rounded-full bg-[var(--surface)] px-2 py-1.5 text-xs font-medium disabled:opacity-50">
                            放回画布
                          </button>
                          {(node.kind === "character" || node.kind === "image") && (
                            <button type="button" aria-label={`把对比图 ${g.instruction || g.id} 设为本卡图`}
                              disabled={applyGeneration.isPending}
                              onClick={() => applyGeneration.mutate(g.id)}
                              className="flex-1 rounded-full bg-[var(--accent)] px-2 py-1.5 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-50">
                              选这张
                            </button>
                          )}
                        </div>
                      </figure>
                    );
                  })}
                </div>
              </div>
            )}
            {selectedGen && (
              <div className="mt-2">
                <div className="grid grid-cols-2 gap-2">
                  <figure>
                    {node.imageUrl ? (
                      <img
                        src={node.thumbUrl ?? node.imageUrl}
                        alt="当前卡片图"
                        className="h-24 w-full rounded-xl bg-[var(--surface-2)] object-contain"
                      />
                    ) : (
                      <div className="flex h-24 items-center justify-center rounded-xl bg-[var(--surface-2)] text-xs text-[var(--dim)]">
                        本卡暂无图
                      </div>
                    )}
                    <figcaption className="mt-1 text-center text-[11px] text-[var(--dim)]">
                      本卡当前图
                    </figcaption>
                  </figure>
                  <figure>
                    {selectedGen.imageUrl ? (
                      <img
                        src={selectedGen.imageUrl}
                        alt="选中的生成图"
                        className="h-24 w-full rounded-xl bg-[var(--surface-2)] object-contain"
                      />
                    ) : (
                      <div className="flex h-24 items-center justify-center rounded-xl bg-[var(--surface-2)] text-xs text-[var(--dim)]">
                        图片已失效
                      </div>
                    )}
                    <figcaption className="mt-1 truncate text-center text-[11px] text-[var(--dim)]">
                      {selectedGen.instruction || "生成图"} ·{" "}
                      {new Date(selectedGen.createdAt).toLocaleDateString(
                        "zh-CN",
                      )}
                    </figcaption>
                  </figure>
                </div>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    aria-label="把这张生成图放回画布"
                    disabled={placeGeneration.isPending}
                    onClick={() => placeGeneration.mutate(selectedGen.id)}
                    className="flex-1 rounded-full bg-[var(--surface-2)] px-2 py-2 text-xs font-medium disabled:opacity-50"
                  >
                    放回画布
                  </button>
                  {node.kind === "shot" && selectedGen.resultNodeId != null && (
                    <>
                      <button
                        type="button"
                        aria-label="把这张生成图设为首帧"
                        onClick={() =>
                          void setFrameFromGen(
                            "firstFrameId",
                            selectedGen.resultNodeId as number,
                          )
                        }
                        className="flex-1 rounded-full bg-[var(--surface-2)] px-2 py-2 text-xs font-medium"
                      >
                        设为首帧
                      </button>
                      <button
                        type="button"
                        aria-label="把这张生成图设为尾帧"
                        onClick={() =>
                          void setFrameFromGen(
                            "lastFrameId",
                            selectedGen.resultNodeId as number,
                          )
                        }
                        className="flex-1 rounded-full bg-[var(--surface-2)] px-2 py-2 text-xs font-medium"
                      >
                        设为尾帧
                      </button>
                    </>
                  )}
                  {(node.kind === "character" || node.kind === "image") && (
                    <button
                      type="button"
                      aria-label="把这张生成图设为本卡参考图"
                      disabled={applyGeneration.isPending}
                      onClick={() => applyGeneration.mutate(selectedGen.id)}
                      className="flex-1 rounded-full bg-[var(--surface-2)] px-2 py-2 text-xs font-medium disabled:opacity-50"
                    >
                      设为本卡图
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="删除这条生成记录"
                    disabled={deleteGeneration.isPending}
                    onClick={() => deleteGeneration.mutate(selectedGen.id)}
                    className="rounded-full bg-[var(--surface-2)] px-3 py-2 text-xs font-medium text-[var(--danger)] disabled:opacity-50"
                  >
                    删除记录
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

/** 与 AI 对话 (Jimeng-style composer): a floating input box at the
 *  bottom-right. Whatever picture(s) are selected on the canvas ride
 *  along as reference chips above the input — click a picture and it
 *  is already sensed here, no separate send step or confirm dialog.
 *  Typing + send hands the words and the referenced originals to the
 *  main chat together; Muse edits there and puts the result back as
 *  a new card. Chips come off with their ×, changing the selection
 *  updates them live, multi-select carries several, and with nothing
 *  selected it is a plain message to the main chat. The AI-assistant
 *  quick tags （改提示词 / 想台词 / 拆镜头） live here too when one
 *  card is selected; their results write back on tap. */
function AiChatComposer(props: {
  leaving: boolean;
  boardId: number | null;
  /** Selected picture cards, live from the canvas selection. */
  refs: CanvasNode[];
  /** The one selected card (any kind), or null on multi / none. */
  singleNode: CanvasNode | null;
  readOnly: boolean;
  onClose: () => void;
  flushBefore: () => Promise<boolean>;
  invalidate: () => void;
  showNotice: (t: string) => void;
  onSelectNode: (id: number) => void;
}) {
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [dismissedIds, setDismissedIds] = useState<number[]>([]);
  const [sentLog, setSentLog] = useState<{ text: string; note: string }[]>(
    [],
  );
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const single = props.singleNode;

  // A removed chip stays removed while its card stays selected;
  // deselecting forgets the removal, so re-selecting re-attaches it.
  useEffect(() => {
    const live = new Set([
      ...props.refs.map((n) => n.id),
      ...(single ? [single.id] : []),
    ]);
    setDismissedIds((prev) => {
      const next = prev.filter((id) => live.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [props.refs, single]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  // Capsule input: one line tall as a pill, grows with the text
  // (up to a cap, then scrolls) so the capsule shape adapts.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input]);
  const activeRefs = props.refs.filter((n) => !dismissedIds.includes(n.id));
  // One selected card drives the quick tags; removing its chip (or
  // its picture reference) drops that context too.
  const aiNode =
    single && !dismissedIds.includes(single.id) ? single : null;
  const nodeChip = aiNode && !hasCardImage(aiNode) ? aiNode : null;

  const [aiResult, setAiResult] = useState<{
    nodeId: number;
    mode: "rewrite-prompt" | "dialogue" | "split-shots" | "ask";
    text: string;
    shots: {
      title: string;
      scene: string;
      action: string;
      camera: string;
      dialogue: string;
      duration: string;
      shotSize: string;
      angle: string;
      lighting: string;
      beats: string;
    }[];
  } | null>(null);
  const [aiCreatingShots, setAiCreatingShots] = useState(false);
  const singleId = single?.id ?? null;
  useEffect(() => {
    setAiResult(null);
  }, [singleId]);

  const send = useMutation({
    mutationFn: () =>
      api.sendToChat({
        boardId: props.boardId ?? 0,
        nodeIds: activeRefs.slice(0, 12).map((n) => n.id),
        contextNodeId: nodeChip?.id ?? null,
        instruction: input.trim(),
      }),
    onSuccess: ({ count }) => {
      const note =
        count > 0
          ? `已发到主对话 · 带 ${count} 张图引用，改好放回画布新卡`
          : nodeChip
            ? `已发到主对话 · 引用「${nodeChip.title || KIND_META[nodeChip.kind].label}」`
            : "已发到主对话，去对话里看回复";
      setSentLog((prev) => [...prev, { text: input.trim(), note }].slice(-3));
      setInput("");
      setError("");
      inputRef.current?.focus();
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "发送失败，请再试一次"),
  });
  const canSend =
    input.trim().length > 0 && !send.isPending && props.boardId != null;

  const aiAssist = useMutation({
    mutationFn: async (
      mode: "rewrite-prompt" | "dialogue" | "split-shots" | "ask",
    ) => {
      if (!aiNode) throw new Error("先选中一张卡");
      // The assistant reads the card server-side; save first so it
      // sees what is on screen.
      await props.flushBefore();
      return api.aiAssist({
        nodeId: aiNode.id,
        mode,
        instruction: input.trim(),
      });
    },
    onSuccess: (r, mode) => {
      if (aiNode)
        setAiResult({ nodeId: aiNode.id, mode, text: r.text, shots: r.shots });
      props.showNotice("AI 写好了，检查后写回卡片");
    },
    onError: (e) =>
      props.showNotice(
        e instanceof Error ? e.message : "AI 助手失败，请再试一次",
      ),
  });

  const saveData = async (
    node: CanvasNode,
    patch: Record<string, string>,
    notice: string,
  ) => {
    try {
      await props.flushBefore();
      await api.updateNode({ id: node.id, data: { ...node.data, ...patch } });
      props.invalidate();
      props.showNotice(notice);
    } catch {
      props.showNotice("写回失败，请再试一次");
    }
  };

  const writeBackAi = () => {
    if (!aiResult || !aiNode || aiResult.nodeId !== aiNode.id) return;
    const node = aiNode;
    const locked = node.kind === "character" && node.data.locked === "1";
    const text = aiResult.text.trim();
    if (!text) return;
    if (aiResult.mode === "rewrite-prompt") {
      if (node.kind === "note" || node.kind === "comment") {
        void saveData(node, { text }, "已写入正文");
      } else if (locked) {
        props.showNotice("这张人物卡已锁定，先解锁再写回提示词");
      } else {
        void saveData(
          node,
          { prompt: text },
          node.kind === "image"
            ? "已存为这张图的生成提示词，点生成时自动带上"
            : "已写入提示词",
        );
      }
    } else if (aiResult.mode === "dialogue") {
      if (node.kind === "shot") {
        void saveData(node, { dialogue: text }, "已写入台词");
      } else if (node.kind === "character") {
        void saveData(node, { lines: text }, "已写入标志台词");
      } else if (node.kind === "note" || node.kind === "comment") {
        void saveData(
          node,
          { text: node.data.text ? `${node.data.text}\n${text}` : text },
          "已追加到正文",
        );
      } else {
        props.showNotice("这张卡没有台词字段，点「存为便签」留住它");
      }
    }
  };

  const createAiShots = async () => {
    if (!aiResult || !aiNode || aiResult.shots.length === 0 || aiCreatingShots)
      return;
    const node = aiNode;
    setAiCreatingShots(true);
    try {
      let firstId: number | null = null;
      for (let i = 0; i < aiResult.shots.length; i++) {
        const shot = aiResult.shots[i];
        if (!shot) continue;
        const { node: created } = await api.createNode({
          boardId: node.boardId,
          kind: "shot",
          title: shot.title.slice(0, 80) || `镜头 ${i + 1}`,
          x: Math.round(node.x + node.w + 64),
          y: Math.round(node.y + i * 348),
          w: 288,
          h: 300,
          color: "lime",
          data: {
            seq: String(i + 1),
            shotSize: shot.shotSize,
            scene: shot.scene,
            action: shot.action,
            camera: shot.camera,
            dialogue: shot.dialogue,
            duration: shot.duration,
            angle: shot.angle,
            lighting: shot.lighting,
            beats: shot.beats,
          },
        });
        if (firstId == null) firstId = created.id;
        await api
          .createEdge({
            boardId: node.boardId,
            fromId: node.id,
            toId: created.id,
            label:
              node.kind === "character"
                ? "出场"
                : node.kind === "shot"
                  ? "拆分镜头"
                  : "参考",
          })
          .catch(() => undefined);
      }
      props.invalidate();
      props.showNotice(
        `已拆出 ${aiResult.shots.length} 个镜头卡，排在这张卡右边并连好线`,
      );
      if (firstId != null) props.onSelectNode(firstId);
    } catch {
      props.showNotice("创建镜头卡失败，请再试一次");
    } finally {
      setAiCreatingShots(false);
    }
  };

  const saveAiAsNote = async () => {
    const aiText = aiResult?.text.trim() ?? "";
    if (!aiNode || aiText.length === 0) {
      props.showNotice("AI 还没有结果，先点上面的按钮生成");
      return;
    }
    const node = aiNode;
    try {
      const { node: created } = await api.createNode({
        boardId: node.boardId,
        kind: "note",
        title: `AI 助手：${node.title || KIND_META[node.kind].label}`.slice(0, 80),
        x: Math.round(node.x + node.w + 48),
        y: Math.round(node.y),
        w: 272,
        h: 220,
        color: "sand",
        data: { text: aiText },
      });
      await api
        .createEdge({
          boardId: node.boardId,
          fromId: node.id,
          toId: created.id,
          label: "AI 助手",
        })
        .catch(() => undefined);
      props.invalidate();
      props.showNotice("已存为便签卡，连在这张卡旁边");
    } catch {
      props.showNotice("存便签失败，请再试一次");
    }
  };

  const fillInput = (text: string) => {
    setInput(text);
    setError("");
    inputRef.current?.focus();
  };
  const placeholder =
    activeRefs.length === 1
      ? `说说想怎么改「${activeRefs[0]?.title || "这张图"}」…`
      : activeRefs.length > 1
        ? `说说想怎么改这 ${activeRefs.length} 张图…`
        : aiNode
          ? `说说想对「${aiNode.title || KIND_META[aiNode.kind].label}」做什么…`
          : "和 Muse 说点什么…";
  const chipBtn =
    "flex min-h-0 shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--border)] disabled:opacity-50";

  return (
    <aside
      aria-label="与 AI 对话"
      className={`glass-panel absolute inset-x-3 bottom-safe-offset-3 z-40 rounded-[24px] p-3 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:w-[420px] text-[var(--text)] ${
        props.leaving ? "menu-up-out leaving" : "menu-up-in"
      }`}
      style={{ transformOrigin: "100% 100%" }}
    >
      <div className="flex items-center gap-1.5 px-1">
        <Sparkles size={15} className="shrink-0 text-[var(--info)]" />
        <p className="min-w-0 flex-1 truncate text-[13px] font-medium">
          与 AI 对话
          <span className="ml-2 text-xs font-normal text-[var(--dim)]">
            {activeRefs.length > 0
              ? `已引用 ${activeRefs.length} 张图`
              : nodeChip
                ? `已引用「${nodeChip.title || KIND_META[nodeChip.kind].label}」`
                : "选中图片会自动带上引用"}
          </span>
        </p>
        <button
          type="button"
          aria-label="关闭与 AI 对话"
          onClick={props.onClose}
          className="flex h-8 min-h-0 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
        >
          <X size={16} />
        </button>
      </div>

      {(sentLog.length > 0 || aiResult || aiAssist.isPending) && (
        <div className="mt-2 max-h-64 space-y-2 overflow-y-auto px-1">
          {sentLog.map((m, i) => (
            <div key={i}>
              <p className="ml-auto w-fit max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-[var(--accent)] px-3 py-2 text-[13px] leading-relaxed text-[var(--on-accent)]">
                {m.text}
              </p>
              <p className="mt-1 text-right text-[11px] text-[var(--dim)]">
                {m.note}
              </p>
            </div>
          ))}
          {aiAssist.isPending && (
            <p className="flex items-center gap-1.5 text-xs text-[var(--dim)]">
              <Spinner size={13} /> AI 正在看这张卡…
            </p>
          )}
          {aiResult && aiNode && aiResult.nodeId === aiNode.id && (
            <div className="rounded-2xl bg-[var(--surface-2)] p-2.5">
              {aiResult.text && (
                <p className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[var(--text)]">
                  {aiResult.text}
                </p>
              )}
              {aiResult.shots.length > 0 && (
                <ul className="mt-1.5 max-h-48 space-y-1 overflow-y-auto text-[13px] leading-relaxed text-[var(--text)]">
                  {aiResult.shots.map((shot, i) => (
                    <li key={i}>
                      <span className="font-medium">{shot.title}</span>
                      <span className="text-[var(--dim)]">
                        {shot.shotSize ? ` · ${shot.shotSize}` : ""}
                        {shot.scene ? ` · ${shot.scene}` : ""}
                        {shot.action ? ` · ${shot.action}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {((aiResult.mode === "rewrite-prompt" &&
                  aiNode.kind !== "ipadapter" &&
                  aiNode.kind !== "instantid" &&
                  aiNode.kind !== "frame") ||
                  (aiResult.mode === "dialogue" &&
                    (aiNode.kind === "shot" ||
                      aiNode.kind === "character" ||
                      aiNode.kind === "note" ||
                      aiNode.kind === "comment"))) &&
                  aiResult.text.trim() && (
                    <button
                      type="button"
                      aria-label="把 AI 结果写回这张卡"
                      onClick={writeBackAi}
                      className="min-h-0 rounded-full bg-[var(--accent)] px-3 py-1.5 text-[13px] font-medium text-[var(--on-accent)]"
                    >
                      写回卡片
                    </button>
                  )}
                {aiResult.mode === "split-shots" &&
                  aiResult.shots.length > 0 && (
                    <button
                      type="button"
                      aria-label="创建 AI 拆出的镜头卡"
                      disabled={aiCreatingShots}
                      onClick={() => void createAiShots()}
                      className="flex min-h-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-[13px] font-medium text-[var(--on-accent)] disabled:opacity-50"
                    >
                      {aiCreatingShots ? (
                        <Spinner size={13} />
                      ) : (
                        <Clapperboard size={13} />
                      )}
                      创建 {aiResult.shots.length} 张镜头卡
                    </button>
                  )}
                {aiResult.text.trim() && (
                  <>
                    <button
                      type="button"
                      aria-label="把 AI 结果存为便签卡"
                      onClick={() => void saveAiAsNote()}
                      className="min-h-0 rounded-full bg-[var(--surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--text)]"
                    >
                      存为便签
                    </button>
                    <button
                      type="button"
                      aria-label="复制 AI 结果"
                      onClick={() =>
                        void copyText(aiResult.text).then((ok) =>
                          props.showNotice(
                            ok ? "已复制" : "复制失败，请手动选中",
                          ),
                        )
                      }
                      className="min-h-0 rounded-full bg-[var(--surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--text)]"
                    >
                      复制
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {(activeRefs.length > 0 || nodeChip) && (
        <div className="mt-2 flex flex-wrap gap-1.5 px-1">
          {activeRefs.map((n) => (
            <span
              key={n.id}
              className="flex min-w-0 items-center gap-1.5 rounded-full bg-[var(--surface-2)] py-1 pl-1 pr-1"
            >
              <img
                src={n.thumbUrl ?? n.imageUrl ?? ""}
                alt={n.title || "引用的图"}
                className="h-9 w-9 shrink-0 rounded-full object-cover"
                style={{ background: "var(--surface)" }}
              />
              <span className="max-w-[128px] truncate text-[13px] text-[var(--text)]">
                {n.title || "未命名"}
              </span>
              <button
                type="button"
                aria-label={`去掉引用「${n.title || "未命名"}」`}
                title="去掉这张引用"
                onClick={() =>
                  setDismissedIds((prev) => [...prev, n.id])
                }
                className="flex h-6 min-h-0 w-6 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--border)] hover:text-[var(--text)]"
              >
                <X size={13} />
              </button>
            </span>
          ))}
          {nodeChip && (
            <span className="flex min-w-0 items-center gap-1.5 rounded-full bg-[var(--surface-2)] py-1.5 pl-3 pr-1">
              <span className="shrink-0 text-[var(--dim)]">
                {KIND_META[nodeChip.kind].icon}
              </span>
              <span className="max-w-[160px] truncate text-[13px] text-[var(--text)]">
                {nodeChip.title || KIND_META[nodeChip.kind].label}
              </span>
              <button
                type="button"
                aria-label={`去掉引用「${nodeChip.title || KIND_META[nodeChip.kind].label}」`}
                title="去掉这张引用"
                onClick={() =>
                  setDismissedIds((prev) => [...prev, nodeChip.id])
                }
                className="flex h-6 min-h-0 w-6 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--border)] hover:text-[var(--text)]"
              >
                <X size={13} />
              </button>
            </span>
          )}
          {activeRefs.length > 12 && (
            <span className="self-center text-[11px] text-[var(--dim)]">
              一次最多带 12 张
            </span>
          )}
        </div>
      )}

      {/* Capsule input (theme-adapted): pill shell in the panel's
          own surface tones, send button nested in its right end,
          focus ring follows the capsule instead of a rectangle. */}
      <div className="ai-capsule mt-2 flex items-end gap-1.5 rounded-[28px] border border-[var(--border)] bg-[var(--surface-2)] py-1.5 pl-4 pr-1.5">
        <textarea
          ref={inputRef}
          aria-label="给 Muse 的话，选中图片会自动带上引用"
          {...FIELDS.sendToChat.instruction}
          rows={1}
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing &&
              canSend
            ) {
              e.preventDefault();
              send.mutate();
            }
          }}
          placeholder={placeholder}
          className="capsule-input max-h-[128px] min-w-0 flex-1 resize-none overflow-y-auto bg-transparent py-2 text-sm leading-relaxed text-[var(--text)] outline-none placeholder:text-[var(--dim)]"
        />
        <button
          type="button"
          aria-label={
            activeRefs.length > 0
              ? `发送到对话，带上 ${Math.min(activeRefs.length, 12)} 张引用图`
              : "发送到对话"
          }
          title="发送到主对话（Enter）"
          disabled={!canSend}
          onClick={() => send.mutate()}
          className={`flex h-9 min-h-0 w-9 shrink-0 items-center justify-center rounded-full ${
            canSend
              ? "bg-[var(--accent)] text-[var(--on-accent)]"
              : "bg-[var(--border)] text-[var(--dim)]"
          }`}
        >
          {send.isPending ? (
            <Spinner size={17} />
          ) : (
            <ArrowUp size={18} />
          )}
        </button>
      </div>
      {error && (
        <p className="mt-1.5 px-3 text-[13px] text-[var(--danger)]">{error}</p>
      )}

      {(activeRefs.length > 0 || (aiNode && !props.readOnly)) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1">
          {activeRefs.length > 0 &&
            (
              [
                ["换表情", "换一个表情，其他不变"],
                ["加字幕", "加字幕："],
                ["换背景", "换个背景"],
                ["抠干净", "去掉白边，抠干净"],
              ] as const
            ).map(([label, q]) => (
              <button
                key={q}
                type="button"
                aria-label={`填入要求：${q}`}
                onClick={() => fillInput(q)}
                className={chipBtn}
              >
                {label}
              </button>
            ))}
          {aiNode &&
            !props.readOnly &&
            (
              [
                [
                  "rewrite-prompt",
                  aiNode.kind === "note" || aiNode.kind === "comment"
                    ? "改写文字"
                    : "改提示词",
                ],
                ["dialogue", "想台词"],
                ["split-shots", "拆镜头"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-label={`AI ${label}`}
                title="在本画布里直接生成，结果可写回卡片"
                disabled={aiAssist.isPending}
                onClick={() => aiAssist.mutate(mode)}
                className={chipBtn}
              >
                <Bot size={13} className="text-[var(--info)]" />
                {label}
              </button>
            ))}
        </div>
      )}
    </aside>
  );
}

/** Project popup, Jimeng-style: just the project list + 新建画布.
 *  Rename is inline (pencil beside the name, or double-click it);
 *  creating expands in place (blank / one-sentence AI / project
 *  templates). Card templates live in 更多工具 → 卡片模板 and
 *  trash / activity / backup in the top-right 更多 menu — one
 *  function, one entry. */
function BoardMenu(props: {
  leaving: boolean;
  boards: Board[];
  activeId: number | null;
  onSwitch: (id: number) => void;
  onClose: () => void;
  invalidate: () => void;
  showNotice: (t: string) => void;
  onOpenStory: () => void;
}) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const create = useMutation({
    mutationFn: (name: string) => api.createBoard({ name }),
    onSuccess: ({ id }) => {
      setNewName("");
      props.invalidate();
      props.onSwitch(id);
      props.showNotice("新画布建好了");
    },
    onError: () => props.showNotice("新建画布失败"),
  });
  const renameBoard = useMutation({
    mutationFn: (args: { id: number; name: string }) => api.renameBoard(args),
    onSuccess: () => {
      setEditingId(null);
      props.invalidate();
      props.showNotice("已改名");
    },
    onError: () => props.showNotice("改名失败"),
  });
  const deleteBoard = useMutation({
    mutationFn: (id: number) => api.deleteBoard({ id }),
    onSuccess: (_d, id) => {
      setConfirmDeleteId(null);
      props.invalidate();
      const next = props.boards.find((b) => b.id !== id);
      if (next) props.onSwitch(next.id);
      else props.onClose();
      props.showNotice("项目已移入回收站，可在右上角「更多 → 回收站」恢复");
    },
    onError: () => props.showNotice("删除项目失败"),
  });
  const createFromTemplate = useMutation({
    mutationFn: (args: {
      template: "short-drama" | "sticker-pack" | "character-ip";
      name: string;
    }) => api.createBoardFromTemplate(args),
    onSuccess: ({ id, nodeCount }, args) => {
      props.invalidate();
      props.onSwitch(id);
      props.showNotice(
        `已用模板新建「${args.name}」（${nodeCount} 张预置卡），改名填内容即可`,
      );
    },
    onError: () => props.showNotice("用模板新建失败，请再试一次"),
  });

  const startRename = (b: Board) => {
    setConfirmDeleteId(null);
    setEditingId(b.id);
    setDraft(b.name);
  };
  const submitRename = (b: Board) => {
    const name = draft.trim();
    if (!name || name === b.name) {
      setEditingId(null);
      return;
    }
    renameBoard.mutate({ id: b.id, name });
  };

  const inputCls =
    "min-w-0 flex-1 rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none transition-colors placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]";
  const iconBtn =
    "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface-2)]";

  return (
    <div
      data-popup
      aria-label="项目菜单"
      className={`glass-panel menu-panel menu-panel-wide absolute left-0 top-full z-50 mt-2 max-h-[calc(100vh-96px)] overflow-y-auto ${props.leaving ? "menu-out leaving" : "menu-in"}`}
      style={{ transformOrigin: "0 0" }}
    >
      <MenuGroup>项目</MenuGroup>
      <ul className="max-h-64 overflow-y-auto">
        {props.boards.map((b, i) => {
          const isActive = b.id === props.activeId;
          return (
            <li
              key={b.id}
              className="stagger-in"
              style={{ animationDelay: `${Math.min(i * 30, 180)}ms` }}
            >
              {editingId === b.id ? (
                <form
                  className="flex items-center gap-1 px-1 py-0.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitRename(b);
                  }}
                >
                  <input
                    autoFocus
                    aria-label={`给项目 ${b.name} 改名`}
                    className={inputCls}
                    {...FIELDS.renameBoard.name}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.stopPropagation();
                        setEditingId(null);
                      }
                    }}
                  />
                  <button
                    type="submit"
                    aria-label="保存新名字"
                    disabled={!draft.trim() || renameBoard.isPending}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-50"
                  >
                    <Check size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="取消改名"
                    onClick={() => setEditingId(null)}
                    className={iconBtn}
                  >
                    <X size={15} />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    aria-label={
                      isActive ? `当前项目 ${b.name}` : `切换到项目 ${b.name}`
                    }
                    aria-current={isActive || undefined}
                    title={isActive ? "双击改名" : undefined}
                    onClick={() => {
                      if (!isActive) props.onSwitch(b.id);
                    }}
                    onDoubleClick={() => startRename(b)}
                    className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[var(--surface-2)] ${
                      isActive ? "bg-[var(--surface-2)] font-medium" : ""
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-2)] text-[var(--dim)]"
                      style={
                        isActive
                          ? {
                              background: "var(--border)",
                              color: "var(--accent)",
                            }
                          : undefined
                      }
                    >
                      <LayoutGrid size={15} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{b.name}</span>
                    {isActive && (
                      <Check
                        size={16}
                        className="shrink-0 text-[var(--accent)]"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`重命名项目 ${b.name}`}
                    title="改名"
                    onClick={() => startRename(b)}
                    className={`${iconBtn} hover:text-[var(--text)]`}
                  >
                    <PenLine size={14} />
                  </button>
                  {props.boards.length > 1 &&
                    (confirmDeleteId === b.id ? (
                      <button
                        type="button"
                        aria-label={`确认删除项目 ${b.name}`}
                        onClick={() => deleteBoard.mutate(b.id)}
                        className="shrink-0 rounded-lg bg-[var(--danger)] px-2 py-1.5 text-xs font-medium text-white"
                      >
                        确认删
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label={`删除项目 ${b.name}`}
                        title="删除项目（进回收站）"
                        onClick={() => setConfirmDeleteId(b.id)}
                        className={`${iconBtn} hover:text-[var(--danger)]`}
                      >
                        <Trash2 size={15} />
                      </button>
                    ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <MenuDivider />
      <MenuItem
        type="button"
        aria-label="新建画布"
        aria-expanded={creating}
        onClick={() => setCreating((v) => !v)}
        
      >
        <span className="flex-1 font-medium">新建画布</span>
        <Plus
          size={17}
          className={`shrink-0 text-[var(--dim)] transition-transform duration-200 ${
            creating ? "rotate-45" : ""
          }`}
        />
      </MenuItem>
      {creating && (
        <form
          className="px-1 pb-1 pt-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (!create.isPending)
              create.mutate(newName.trim() || "未命名项目");
          }}
        >
          <input
            autoFocus
            aria-label="新画布名称"
            className={`${inputCls} w-full`}
            {...FIELDS.createBoard.name}
            value={newName}
            placeholder="名称，不填为未命名项目"
            onChange={(e) => setNewName(e.target.value)}
          />
          <button
            type="submit"
            disabled={create.isPending}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-[var(--on-accent)] disabled:opacity-50"
          >
            {create.isPending ? (
              <Spinner size={15} />
            ) : (
              <Plus size={15} />
            )}
            空白画布
          </button>
          <button
            type="button"
            aria-label="一句话 AI 建项目"
            onClick={props.onOpenStory}
            className="mt-2 flex w-full items-center gap-2 rounded-2xl bg-[var(--accent-soft)] px-3 py-2.5 text-left"
          >
            <Bot size={17} className="shrink-0 text-[var(--accent)]" />
            <span className="text-sm font-semibold text-[var(--accent)]">
              一句话 AI 建项目
            </span>
          </button>
          <p className="px-1 pb-1 pt-3 text-xs font-medium text-[var(--dim)]">
            从模板新建
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ["short-drama", "短剧项目"],
                ["sticker-pack", "IP 表情包"],
                ["character-ip", "人物 IP"],
              ] as const
            ).map(([template, label]) => (
              <button
                key={template}
                type="button"
                aria-label={`用${label}模板新建项目`}
                disabled={createFromTemplate.isPending}
                onClick={() =>
                  createFromTemplate.mutate({
                    template,
                    name: newName.trim() || label,
                  })
                }
                className="rounded-2xl bg-[var(--surface-2)] px-2 py-2.5 text-left hover:bg-[var(--border)] disabled:opacity-50"
              >
                <span className="block text-[13px] font-medium leading-snug">
                  {label}
                </span>
              </button>
            ))}
          </div>
        </form>
      )}
    </div>
  );
}

/** Saved card templates （更多工具 → 卡片模板）: click one to drop
 *  it on the current canvas, trash to delete the template. */
function CardTemplatesPanel(props: {
  activeBoardId: number | null;
  templateSpot: () => { x: number; y: number };
  onApplied: (node: CanvasNode) => void;
  onClose: () => void;
  invalidate: () => void;
  showNotice: (t: string) => void;
}) {
  const templatesQuery = useQuery({
    queryKey: ["card-templates"],
    queryFn: () => api.listTemplates({}),
    retry: 1,
  });
  const templates = templatesQuery.data?.templates ?? [];
  const applyTemplate = useMutation({
    mutationFn: (templateId: number) => {
      const spot = props.templateSpot();
      return api.applyTemplate({
        templateId,
        boardId: props.activeBoardId ?? 0,
        x: Math.round(spot.x),
        y: Math.round(spot.y),
      });
    },
    onSuccess: ({ node }) => {
      props.invalidate();
      props.onClose();
      props.onApplied(node);
      props.showNotice(`模板卡「${node.title || "未命名"}」已放到画布上`);
    },
    onError: () => props.showNotice("使用模板失败，请再试一次"),
  });
  const deleteTemplate = useMutation({
    mutationFn: (id: number) => api.deleteTemplate({ id }),
    onSuccess: () => {
      props.showNotice("模板已删除，已放上画布的卡不受影响");
      void templatesQuery.refetch();
    },
    onError: () => props.showNotice("删除模板失败"),
  });

  return (
    <DialogShell onClose={props.onClose}>
      <div
        role="dialog"
        aria-label="卡片模板"
        className="glass-panel dialog-in flex max-h-[88%] w-full max-w-md flex-col rounded-t-[24px] px-5 pb-safe-offset-5 pt-5 sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold tracking-tight">
            卡片模板
            {templates.length > 0 && (
              <span className="ml-2 text-xs font-normal text-[var(--dim)]">
                {templates.length} 个 · 点开放到当前画布
              </span>
            )}
          </h2>
          <IconButton
            type="button"
            aria-label="关闭卡片模板"
            onClick={props.onClose}
            variant="plain"
          >
            <X size={18} />
          </IconButton>
        </div>
        <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
          {templatesQuery.isPending ? (
            <p className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--dim)]">
              <Spinner size={16} /> 读取模板…
            </p>
          ) : templatesQuery.isError ? (
            <div className="py-8 text-center">
              <p className="text-sm text-[var(--dim)]">模板没读出来，模板还在。</p>
              <Button
                type="button"
                aria-label="重新读取卡片模板"
                onClick={() => void templatesQuery.refetch()}
                variant="ghost" className="mt-3"
              >
                重新读取
              </Button>
            </div>
          ) : templates.length === 0 ? (
            <p className="py-8 text-center text-sm leading-relaxed text-[var(--dim)]">
              还没有模板。
              <br />
              选中任意卡，在卡片顶栏「更多」里存为模板。
            </p>
          ) : (
            <ul>
              {templates.map((tpl) => (
                <li key={tpl.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`把模板 ${tpl.name} 放到当前画布`}
                    disabled={applyTemplate.isPending || props.activeBoardId == null}
                    onClick={() => applyTemplate.mutate(tpl.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[var(--surface-2)] disabled:opacity-50"
                  >
                    {tpl.imageUrl && tpl.kind !== "audio" && tpl.kind !== "lottie" ? (
                      <img
                        src={tpl.imageUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="h-10 w-10 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                        {KIND_META[tpl.kind].icon}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {tpl.name}
                      </span>
                      <span className="block text-[11px] text-[var(--dim)]">
                        {KIND_META[tpl.kind].label}卡
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`删除模板 ${tpl.name}`}
                    onClick={() => deleteTemplate.mutate(tpl.id)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--danger)]"
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </DialogShell>
  );
}

/** Shared header for the merged 资产 panel: title, 本项目/跨项目
 *  segmented tabs, close. Both tabs render at the same spot/size. */
function AssetsHeader(props: {
  tab: "list" | "library" | "subjects";
  onTabChange: (tab: "list" | "library" | "subjects") => void;
  countLabel: string;
  onClose?: () => void;
}) {
  const tabBtn = (active: boolean) =>
    `flex-1 rounded-full py-1 text-[13px] font-medium ${active ? "bg-[var(--surface)] text-[var(--text)] shadow-sm" : "text-[var(--dim)]"}`;
  return (
    <div className="border-b border-[var(--border)] px-3 pb-2.5 pt-safe-offset-3">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-[15px] font-semibold tracking-tight">
          资产管理
          <span className="ml-2 text-xs font-normal text-[var(--dim)]">
            {props.countLabel}
          </span>
        </h2>
        {props.onClose && (
          <button
            type="button"
            aria-label="关闭资产面板"
            onClick={props.onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
          >
            <X size={16} />
          </button>
        )}
      </div>
      <div
        role="tablist"
        aria-label="资产范围"
        className="mt-1.5 flex gap-1 rounded-full bg-[var(--surface-2)] p-0.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={props.tab === "list"}
          aria-label="画布资产"
          className={tabBtn(props.tab === "list")}
          onClick={() => props.onTabChange("list")}
        >
          画布资产
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={props.tab === "library"}
          aria-label="全部资产"
          className={tabBtn(props.tab === "library")}
          onClick={() => props.onTabChange("library")}
        >
          全部资产
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={props.tab === "subjects"}
          aria-label="主体库"
          className={tabBtn(props.tab === "subjects")}
          onClick={() => props.onTabChange("subjects")}
        >
          主体库
        </button>
      </div>
    </div>
  );
}

/** Colour swatches for layer editors (background / text / fill /
 *  stroke), with a custom colour picker and an optional 无/默认. */
function LayerSwatches(props: {
  label: string;
  value: string;
  disabled?: boolean;
  noneLabel?: string;
  onPick: (color: string) => void;
}) {
  const colors = ["#ffffff", "#17171a", ...TEXT_COLORS.filter((c) => c !== "#ffffff" && c !== "#17171a")];
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={props.label}>
      {props.noneLabel && (
        <button
          type="button"
          aria-label={`${props.label}：${props.noneLabel}`}
          aria-pressed={props.value === ""}
          disabled={props.disabled}
          onClick={() => props.onPick("")}
          className={`flex h-7 items-center rounded-full px-2.5 text-xs font-medium disabled:opacity-40 ${props.value === "" ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
        >
          {props.noneLabel}
        </button>
      )}
      {colors.map((hex) => (
        <button
          key={hex}
          type="button"
          aria-label={`${props.label} ${hex}`}
          aria-pressed={props.value.toLowerCase() === hex}
          disabled={props.disabled}
          onClick={() => props.onPick(hex)}
          className="h-7 w-7 shrink-0 rounded-full border-2 disabled:opacity-40"
          style={{
            background: hex,
            borderColor: props.value.toLowerCase() === hex ? "var(--selection)" : "var(--border)",
          }}
        />
      ))}
      <label className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-[var(--border)] text-[var(--dim)]" title="自定义颜色">
        <Paintbrush size={13} aria-hidden="true" />
        <input
          type="color"
          aria-label={`${props.label}：自定义颜色`}
          disabled={props.disabled}
          value={/^#[0-9a-f]{6}$/i.test(props.value) ? props.value : "#f96302"}
          onChange={(e) => props.onPick(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

const LAYER_TYPE_LABEL: Record<CardLayerType, string> = {
  background: "背景层",
  image: "图片层",
  text: "文字层",
  shape: "图形层",
  stroke: "描边层",
};

function layerTypeIcon(type: CardLayerType) {
  switch (type) {
    case "background": return <Square size={15} fill="currentColor" />;
    case "image": return <ImageIcon size={15} />;
    case "text": return <Type size={15} />;
    case "shape": return <Shapes size={15} />;
    case "stroke": return <Square size={15} />;
  }
}

/** Layers panel, two scopes like the big tools:
 *  - one card selected: 图层 = that card's internal stack
 *    （背景 / 图片 / 文字 / 图形 / 描边 + added text/shape layers),
 *    each with show/hide, lock, opacity and drag reorder;
 *  - nothing / many selected: 卡片列表 = canvas card stacking.
 *  A segmented switch keeps both reachable while a card is selected. */
function LayersPanel(props: {
  nodes: CanvasNode[]; // top-first, for the card list
  selectedId: number | null;
  card: CanvasNode | null; // the single selected card, if any
  activeLayerId: string | null;
  onActiveLayer: (id: string | null) => void;
  onPatchBuiltin: (node: CanvasNode, layerId: string, patch: BuiltinLayerState) => void;
  onPatchOverlay: (node: CanvasNode, layerId: string, patch: Partial<OverlayLayer>) => void;
  onAddOverlay: (node: CanvasNode, type: "text" | "shape") => void;
  onDeleteOverlay: (node: CanvasNode, layerId: string) => void;
  onDuplicateOverlay: (node: CanvasNode, layerId: string) => void;
  onReorderCardLayers: (node: CanvasNode, topFirstIds: string[]) => void;
  onSaveCardText: (node: CanvasNode, dataPatch: Record<string, string>, title?: string) => void;
  onPickImage: (node: CanvasNode) => void;
  onCutout: (node: CanvasNode) => void;
  onEditImageText: (node: CanvasNode) => void;
  readOnly: boolean;
  onSelect: (n: CanvasNode) => void;
  onToggleHidden: (n: CanvasNode) => void;
  onToggleLock: (n: CanvasNode) => void;
  onReorder: (topFirst: CanvasNode[]) => void;
  onMove: (n: CanvasNode, dir: -1 | 1) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"card" | "list">("card");
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [listDragId, setListDragId] = useState<number | null>(null);
  const [listOverId, setListOverId] = useState<number | null>(null);
  const card = props.card;
  const cardId = card?.id ?? null;
  useEffect(() => {
    setTab(cardId != null ? "card" : "list");
  }, [cardId]);
  const showCard = card != null && tab === "card";
  const layers = card ? [...cardLayersOf(card)].reverse() : []; // top-first
  const overlayCount = card ? parseOverlayLayers(card.data).length : 0;
  const inputCls =
    "w-full rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm leading-relaxed outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)] disabled:opacity-50";
  const chipBtn = (active: boolean) =>
    `flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium disabled:opacity-40 ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`;

  const moveLayerRow = (layer: CardLayer, dir: -1 | 1) => {
    if (!card) return;
    const ids = layers.map((l) => l.id);
    const idx = ids.indexOf(layer.id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= ids.length) return;
    const next = [...ids];
    const [moved] = next.splice(idx, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    props.onReorderCardLayers(card, next);
  };

  const toggleLayerFlag = (layer: CardLayer, flag: "hidden" | "locked") => {
    if (!card) return;
    if (layer.builtin) props.onPatchBuiltin(card, layer.id, { [flag]: !layer[flag] });
    else props.onPatchOverlay(card, layer.id, { [flag]: !layer[flag] });
  };

  const setLayerOpacity = (layer: CardLayer, opacity: number) => {
    if (!card) return;
    if (layer.builtin) props.onPatchBuiltin(card, layer.id, { opacity });
    else props.onPatchOverlay(card, layer.id, { opacity });
  };

  const renderLayerEditor = (layer: CardLayer) => {
    if (!card) return null;
    const locked = layer.locked || props.readOnly;
    const ov = layer.overlay;
    return (
      <div className="space-y-2.5 px-3 pb-3 pt-1">
        <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
          <span className="w-14 shrink-0">透明度 {Math.round(layer.opacity * 100)}%</span>
          <input
            type="range"
            aria-label={`图层「${layer.name}」透明度`}
            min={5}
            max={100}
            step={1}
            value={Math.round(layer.opacity * 100)}
            disabled={locked}
            onChange={(e) => setLayerOpacity(layer, Number(e.target.value) / 100)}
            className="min-w-0 flex-1"
          />
        </label>
        <div className="flex items-center gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-[var(--dim)]">
            <span className="shrink-0">混合模式</span>
            <select
              aria-label={`图层「${layer.name}」混合模式`}
              value={layer.blend}
              disabled={locked}
              onChange={(e) => {
                if (layer.builtin) props.onPatchBuiltin(card, layer.id, { blend: e.target.value });
                else props.onPatchOverlay(card, layer.id, { blend: e.target.value });
              }}
              className="min-w-0 flex-1 rounded-full border border-transparent bg-[var(--surface-2)] px-2.5 py-1.5 text-[13px] text-[var(--text)] outline-none focus:border-[var(--accent)]"
            >
              {BLEND_MODES.map((m) => (
                <option key={m.key} value={m.key}>{m.label}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
          <span className="w-14 shrink-0">阴影 {Math.round(layer.shadow)}px</span>
          <input
            type="range"
            aria-label={`图层「${layer.name}」阴影`}
            min={0}
            max={32}
            step={1}
            value={Math.round(layer.shadow)}
            disabled={locked}
            onChange={(e) => {
              const shadow = Number(e.target.value);
              if (layer.builtin) props.onPatchBuiltin(card, layer.id, { shadow });
              else props.onPatchOverlay(card, layer.id, { shadow });
            }}
            className="min-w-0 flex-1"
          />
        </label>
        {layer.locked && (
          <p className="text-xs text-[var(--dim)]">这一层已锁定，点锁图标解锁后才能改。</p>
        )}

        {layer.id === "background" && (
          <>
            <p className="text-xs font-medium text-[var(--dim)]">背景颜色</p>
            <LayerSwatches
              label="背景颜色"
              value={card.data.cardBg ?? ""}
              disabled={locked}
              noneLabel="默认"
              onPick={(color) => props.onSaveCardText(card, { cardBg: color })}
            />
          </>
        )}

        {layer.id === "image" && (
          <div className="space-y-2">
            {hasCardImage(card) ? (
              <SafeImage src={card.thumbUrl ?? card.imageUrl ?? ""} alt="" compact className="h-20 w-full rounded-xl bg-[var(--surface-2)] object-contain" />
            ) : (
              <p className="text-xs text-[var(--dim)]">这张卡还没有图片。</p>
            )}
            <div className="flex flex-wrap gap-1.5">
              <button type="button" aria-label={hasCardImage(card) ? "替换这张卡的图片" : "上传图片到这张卡"} disabled={locked} onClick={() => props.onPickImage(card)} className={chipBtn(false)}>
                <Upload size={13} /> {hasCardImage(card) ? "换图" : "上传图片"}
              </button>
              {hasCardImage(card) && (
                <>
                  <button type="button" aria-label="抠图导出透明 PNG" disabled={props.readOnly} onClick={() => props.onCutout(card)} className={chipBtn(false)}>
                    <ScissorsLineDashed size={13} /> 抠图
                  </button>
                  <button type="button" aria-label="在图片上加文字或图形图层" disabled={locked} onClick={() => props.onEditImageText(card)} className={chipBtn(false)}>
                    <Type size={13} /> 加字 / 图形
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {layer.id === "text" && layer.builtin && (
          <div className="space-y-2">
            {card.kind !== "text" && card.kind !== "shape" && (
              <input
                key={`${card.id}-title-${card.title}`}
                aria-label="卡片标题（文字层）"
                defaultValue={card.title}
                placeholder="卡片标题"
                disabled={locked}
                {...FIELDS.updateNode.title}
                onBlur={(e) => {
                  const title = e.target.value.trim();
                  if (title && title !== card.title) props.onSaveCardText(card, {}, title);
                }}
                className={inputCls}
              />
            )}
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-[var(--dim)]">
                {primaryTextFieldOf(card.kind).label}
              </span>
              <textarea
                key={`${card.id}-text-${card.data[primaryTextFieldOf(card.kind).key] ?? ""}`}
                aria-label={`${primaryTextFieldOf(card.kind).label}（文字层）`}
                defaultValue={card.data[primaryTextFieldOf(card.kind).key] ?? ""}
                placeholder="直接在这里改文字，失焦保存"
                rows={3}
                disabled={locked}
                onBlur={(e) => {
                  const key = primaryTextFieldOf(card.kind).key;
                  if (e.target.value !== (card.data[key] ?? "")) {
                    props.onSaveCardText(card, { [key]: e.target.value });
                  }
                }}
                className={`${inputCls} resize-none`}
              />
            </label>
          </div>
        )}

        {layer.id === "shape" && layer.builtin && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="图形类型">
              {SHAPE_TYPES.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  aria-label={`图形类型：${t.label}`}
                  aria-pressed={shapeStyleOf(card.data).shapeType === t.key}
                  disabled={locked}
                  onClick={() => props.onSaveCardText(card, { shapeType: t.key })}
                  className={chipBtn(shapeStyleOf(card.data).shapeType === t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <p className="text-xs font-medium text-[var(--dim)]">填充颜色</p>
            <LayerSwatches
              label="图形填充颜色"
              value={card.data.fill ?? ""}
              disabled={locked}
              noneLabel="无填充"
              onPick={(color) => props.onSaveCardText(card, { fill: color })}
            />
          </div>
        )}

        {layer.id === "stroke" && layer.builtin && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-[var(--dim)]">描边颜色</p>
            {card.kind === "shape" ? (
              <>
                <LayerSwatches
                  label="描边颜色"
                  value={card.data.stroke ?? ""}
                  disabled={locked}
                  noneLabel="无描边"
                  onPick={(color) => props.onSaveCardText(card, { stroke: color })}
                />
                <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
                  <span className="w-14 shrink-0">描边宽 {shapeStyleOf(card.data).strokeWidth}px</span>
                  <input
                    type="range"
                    aria-label="描边宽度"
                    min={0}
                    max={16}
                    step={1}
                    value={shapeStyleOf(card.data).strokeWidth}
                    disabled={locked}
                    onChange={(e) => props.onSaveCardText(card, { strokeWidth: e.target.value })}
                    className="min-w-0 flex-1"
                  />
                </label>
              </>
            ) : (
              <>
                <LayerSwatches
                  label="描边颜色"
                  value={builtinStateOf(card, "stroke").color ?? ""}
                  disabled={locked}
                  noneLabel="默认"
                  onPick={(color) => props.onPatchBuiltin(card, "stroke", { color })}
                />
                <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
                  <span className="w-14 shrink-0">描边宽 {builtinStateOf(card, "stroke").width ?? (card.kind === "frame" ? 1.6 : 1)}px</span>
                  <input
                    type="range"
                    aria-label="描边宽度"
                    min={0}
                    max={6}
                    step={0.5}
                    value={builtinStateOf(card, "stroke").width ?? (card.kind === "frame" ? 1.6 : 1)}
                    disabled={locked}
                    onChange={(e) => props.onPatchBuiltin(card, "stroke", { width: Number(e.target.value) })}
                    className="min-w-0 flex-1"
                  />
                </label>
              </>
            )}
          </div>
        )}

        {ov && ov.type === "text" && (
          <div className="space-y-2">
            <textarea
              key={`${card.id}-${ov.id}-${ov.text}`}
              aria-label={`文字层「${ov.name}」内容`}
              defaultValue={ov.text}
              placeholder="输入文字，支持换行"
              rows={2}
              disabled={locked}
              onBlur={(e) => {
                if (e.target.value !== ov.text) {
                  props.onPatchOverlay(card, ov.id, { text: e.target.value });
                }
              }}
              className={`${inputCls} resize-none`}
            />
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
              <span className="w-14 shrink-0">字号</span>
              <input
                type="range"
                aria-label="文字层字号"
                min={3}
                max={20}
                step={0.5}
                value={Math.round(ov.size * 1000) / 10}
                disabled={locked}
                onChange={(e) => props.onPatchOverlay(card, ov.id, { size: Number(e.target.value) / 100 })}
                className="min-w-0 flex-1"
              />
            </label>
            <p className="text-xs font-medium text-[var(--dim)]">文字颜色</p>
            <LayerSwatches
              label="文字颜色"
              value={ov.color}
              disabled={locked}
              onPick={(color) => props.onPatchOverlay(card, ov.id, { color })}
            />
            {ov.bg && contrastRatio(ov.color, ov.bg) < 3 && (
              <p className="rounded-xl bg-[var(--warning-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--warning)]">
                文字和背景对比度只有 {contrastRatio(ov.color, ov.bg).toFixed(1)}:1，看着费劲，建议换深一点或浅一点的颜色。
              </p>
            )}
            <p className="text-xs font-medium text-[var(--dim)]">文字背景</p>
            <LayerSwatches
              label="文字背景"
              value={ov.bg}
              disabled={locked}
              noneLabel="无背景"
              onPick={(color) => props.onPatchOverlay(card, ov.id, { bg: color })}
            />
            <div className="flex flex-wrap gap-1.5">
              <button type="button" aria-label="文字层加粗" aria-pressed={ov.bold} disabled={locked} onClick={() => props.onPatchOverlay(card, ov.id, { bold: !ov.bold })} className={chipBtn(ov.bold)}>
                <Bold size={13} /> 加粗
              </button>
              <button type="button" aria-label="文字层描边" aria-pressed={ov.textStroke} disabled={locked} onClick={() => props.onPatchOverlay(card, ov.id, { textStroke: !ov.textStroke })} className={chipBtn(ov.textStroke)}>
                描边
              </button>
              {(
                [
                  ["left", "左对齐", <AlignLeft key="l" size={13} />],
                  ["center", "居中", <AlignCenter key="c" size={13} />],
                  ["right", "右对齐", <AlignRight key="r" size={13} />],
                ] as const
              ).map(([align, label, icon]) => (
                <button
                  key={align}
                  type="button"
                  aria-label={`文字层${label}`}
                  aria-pressed={ov.align === align}
                  disabled={locked}
                  onClick={() => props.onPatchOverlay(card, ov.id, { align })}
                  className={chipBtn(ov.align === align)}
                >
                  {icon} {label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="文字字体">
              {FONT_PRESETS.map((f) => (
                <button key={f.key} type="button" aria-label={`字体：${f.label}`} aria-pressed={ov.font === f.key} disabled={locked}
                  onClick={() => props.onPatchOverlay(card, ov.id, { font: f.key })}
                  className={chipBtn(ov.font === f.key)} style={{ fontFamily: f.family }}>
                  {f.label}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
              <span className="w-14 shrink-0">弯曲 {Math.round(ov.curve)}</span>
              <input type="range" aria-label="文字弯曲程度" min={-100} max={100} step={5} value={Math.round(ov.curve)} disabled={locked}
                onChange={(e) => props.onPatchOverlay(card, ov.id, { curve: Number(e.target.value) })} className="min-w-0 flex-1" />
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
              <span className="w-14 shrink-0">描边宽 {ov.strokeTextWidth}px</span>
              <input type="range" aria-label="文字描边宽度" min={0} max={12} step={0.5} value={ov.strokeTextWidth} disabled={locked}
                onChange={(e) => props.onPatchOverlay(card, ov.id, { strokeTextWidth: Number(e.target.value) })} className="min-w-0 flex-1" />
            </label>
            <p className="text-xs font-medium text-[var(--dim)]">描边颜色</p>
            <LayerSwatches
              label="文字描边颜色"
              value={ov.strokeTextColor}
              disabled={locked}
              noneLabel="自动"
              onPick={(color) => props.onPatchOverlay(card, ov.id, { strokeTextColor: color })}
            />
            <p className="text-xs text-[var(--dim)]">在卡片上拖动这段文字移动位置；导出图片时自动合并，不烧进原图。</p>
          </div>
        )}

        {ov && ov.type === "shape" && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="图形层类型">
              {SHAPE_TYPES.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  aria-label={`图形层类型：${t.label}`}
                  aria-pressed={ov.shapeType === t.key}
                  disabled={locked}
                  onClick={() => props.onPatchOverlay(card, ov.id, { shapeType: t.key })}
                  className={chipBtn(ov.shapeType === t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <p className="text-xs font-medium text-[var(--dim)]">填充颜色</p>
            <LayerSwatches
              label="图形层填充颜色"
              value={ov.fill}
              disabled={locked}
              noneLabel="无填充"
              onPick={(color) => props.onPatchOverlay(card, ov.id, { fill: color })}
            />
            <p className="text-xs font-medium text-[var(--dim)]">描边颜色</p>
            <LayerSwatches
              label="图形层描边颜色"
              value={ov.strokeColor}
              disabled={locked}
              noneLabel="无描边"
              onPick={(color) => props.onPatchOverlay(card, ov.id, { strokeColor: color })}
            />
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
              <span className="w-14 shrink-0">宽度 {Math.round(ov.w * 100)}%</span>
              <input type="range" aria-label="图形层宽度" min={8} max={110} step={1} value={Math.round(ov.w * 100)} disabled={locked} onChange={(e) => props.onPatchOverlay(card, ov.id, { w: Number(e.target.value) / 100 })} className="min-w-0 flex-1" />
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
              <span className="w-14 shrink-0">高度 {Math.round(ov.h * 100)}%</span>
              <input type="range" aria-label="图形层高度" min={5} max={110} step={1} value={Math.round(ov.h * 100)} disabled={locked} onChange={(e) => props.onPatchOverlay(card, ov.id, { h: Number(e.target.value) / 100 })} className="min-w-0 flex-1" />
            </label>
            <p className="text-xs text-[var(--dim)]">在卡片上拖动图形移动，拖右下角缩放；导出时自动合并。</p>
          </div>
        )}

        {ov && (
          <div className="flex gap-1.5">
            <button type="button" aria-label={`复制图层「${ov.name}」`} disabled={props.readOnly} onClick={() => props.onDuplicateOverlay(card, ov.id)} className={chipBtn(false)}>
              <Copy size={13} /> 复制图层
            </button>
            <button
              type="button"
              aria-label={`删除图层「${ov.name}」`}
              disabled={locked}
              onClick={() => props.onDeleteOverlay(card, ov.id)}
              className="flex h-8 items-center gap-1 rounded-full bg-[var(--danger-soft)] px-2.5 text-xs font-medium text-[var(--danger)] disabled:opacity-40"
            >
              <Trash2 size={13} /> 删除图层
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      aria-label={showCard ? "卡内图层" : "卡片列表"}
      className="asset-column asset-column-in relative z-40 flex h-full w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] sm:w-[320px]"
    >
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 pb-2.5 pt-safe-offset-3">
        <Layers size={16} className="shrink-0 text-[var(--accent)]" />
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold tracking-tight">
          {showCard && card ? (
            <>
              图层
              <span className="ml-2 text-xs font-normal text-[var(--dim)]">
                {card.title || KIND_META[card.kind].label} · {layers.length} 层
              </span>
            </>
          ) : (
            <>
              卡片列表
              <span className="ml-2 text-xs font-normal text-[var(--dim)]">{props.nodes.length} 张卡 · 上面盖下面</span>
            </>
          )}
        </h2>
        <button type="button" aria-label={showCard ? "关闭图层面板" : "关闭卡片列表"} onClick={props.onClose} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)]">
          <X size={16} />
        </button>
      </div>

      {card ? (
        <div className="flex gap-1.5 border-b border-[var(--border)] px-3 py-2" role="group" aria-label="图层范围">
          <button type="button" aria-label="看选中卡片内部的图层" aria-pressed={tab === "card"} onClick={() => setTab("card")} className={`flex-1 ${chipBtn(tab === "card")} justify-center`}>
            卡内图层
          </button>
          <button type="button" aria-label="看画布上全部卡片的列表" aria-pressed={tab === "list"} onClick={() => setTab("list")} className={`flex-1 ${chipBtn(tab === "list")} justify-center`}>
            卡片列表
          </button>
        </div>
      ) : (
        <p className="border-b border-[var(--border)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--dim)]">
          选中一张卡，这里就显示它内部的背景、图片、文字、图形和描边层；现在是画布全部卡片的叠放顺序。
        </p>
      )}

      {showCard && card ? (
        <>
          <div className="flex gap-1.5 px-3 pt-2.5">
            <button
              type="button"
              aria-label="给这张卡添加文字层"
              disabled={props.readOnly || overlayCount >= MAX_OVERLAY_LAYERS}
              onClick={() => props.onAddOverlay(card, "text")}
              className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[var(--accent)] px-3 py-2 text-[13px] font-semibold text-[var(--on-accent)] disabled:opacity-40"
            >
              <Plus size={14} /> 文字层
            </button>
            <button
              type="button"
              aria-label="给这张卡添加图形层"
              disabled={props.readOnly || overlayCount >= MAX_OVERLAY_LAYERS}
              onClick={() => props.onAddOverlay(card, "shape")}
              className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-2 text-[13px] font-semibold disabled:opacity-40"
            >
              <Plus size={14} /> 图形层
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
            {layers.map((layer, i) => {
              const active = props.activeLayerId === layer.id;
              return (
                <div
                  key={layer.id}
                  draggable={!props.readOnly}
                  onDragStart={(e) => { setDragId(layer.id); e.dataTransfer.effectAllowed = "move"; }}
                  onDragEnd={() => { setDragId(null); setOverId(null); }}
                  onDragOver={(e) => { e.preventDefault(); setOverId(layer.id); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!dragId || dragId === layer.id) return;
                    const ids = layers.map((l) => l.id);
                    const from = ids.indexOf(dragId);
                    const to = ids.indexOf(layer.id);
                    if (from < 0 || to < 0) return;
                    const next = [...ids];
                    const [moved] = next.splice(from, 1);
                    if (!moved) return;
                    next.splice(to, 0, moved);
                    props.onReorderCardLayers(card, next);
                    setDragId(null);
                    setOverId(null);
                  }}
                  className={`rounded-xl ${active ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-2)]"} ${overId === layer.id && dragId !== layer.id ? "shadow-[inset_0_2px_0_var(--selection)]" : ""} ${dragId === layer.id ? "opacity-50" : ""}`}
                >
                  <div className="flex w-full items-center gap-0.5 pr-1">
                    <span aria-hidden="true" className="flex h-9 w-5 shrink-0 cursor-grab items-center justify-center text-[var(--dim)]">
                      <GripVertical size={14} />
                    </span>
                    <button
                      type="button"
                      aria-label={`选中图层「${layer.name}」`}
                      aria-expanded={active}
                      onClick={() => props.onActiveLayer(active ? null : layer.id)}
                      className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1 py-1.5 text-left"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px]" style={{ background: tintOf(card.color, 0.16), color: colorOf(card) }}>
                        {layerTypeIcon(layer.type)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-[13px] font-medium ${layer.hidden ? "text-[var(--dim)] line-through" : ""}`}>
                          {layer.name}
                        </span>
                        <span className="block truncate text-[11px] text-[var(--dim)]">
                          {LAYER_TYPE_LABEL[layer.type]}
                          {layer.builtin ? "" : " · 添加层"}
                          {layer.hidden ? " · 已隐藏" : ""}
                          {layer.locked ? " · 已锁定" : ""}
                          {layer.opacity < 1 ? ` · ${Math.round(layer.opacity * 100)}%` : ""}
                        </span>
                      </span>
                    </button>
                    {!props.readOnly && (
                      <>
                        <button type="button" aria-label={`把图层「${layer.name}」上移一层`} title="上移一层" disabled={i === 0} onClick={() => moveLayerRow(layer, -1)} className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-30">
                          <ChevronUpIcon />
                        </button>
                        <button type="button" aria-label={`把图层「${layer.name}」下移一层`} title="下移一层" disabled={i === layers.length - 1} onClick={() => moveLayerRow(layer, 1)} className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-30">
                          <ChevronDown size={15} />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      aria-label={`${layer.locked ? "解锁" : "锁定"}图层「${layer.name}」`}
                      aria-pressed={layer.locked}
                      title={layer.locked ? "解锁这一层" : "锁定这一层，防误改"}
                      disabled={props.readOnly}
                      onClick={() => toggleLayerFlag(layer, "locked")}
                      className={`flex h-8 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--surface)] disabled:opacity-40 ${layer.locked ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}
                    >
                      {layer.locked ? <Lock size={14} /> : <LockOpen size={14} />}
                    </button>
                    <button
                      type="button"
                      aria-label={`${layer.hidden ? "显示" : "隐藏"}图层「${layer.name}」`}
                      aria-pressed={layer.hidden}
                      title={layer.hidden ? "显示这一层" : "隐藏这一层"}
                      disabled={props.readOnly}
                      onClick={() => toggleLayerFlag(layer, "hidden")}
                      className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)] disabled:opacity-40"
                    >
                      {layer.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  {active && renderLayerEditor(layer)}
                </div>
              );
            })}
          </div>
          <p className="border-t border-[var(--border)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--dim)]">
            上面的层盖住下面的层。拖动行或点箭头调顺序，点图层展开改内容；添加的文字 / 图形是独立图层，不烧进图片，导出时自动合并。
          </p>
        </>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
            {props.nodes.length === 0 && (
              <p className="px-3 py-8 text-center text-sm text-[var(--dim)]">画布还是空的，建卡后这里按叠放顺序排。</p>
            )}
            {props.nodes.map((n) => (
              <div
                key={n.id}
                draggable={!props.readOnly}
                onDragStart={(e) => { setListDragId(n.id); e.dataTransfer.effectAllowed = "move"; }}
                onDragEnd={() => { setListDragId(null); setListOverId(null); }}
                onDragOver={(e) => { e.preventDefault(); setListOverId(n.id); }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (listDragId == null || listDragId === n.id) return;
                  const list = [...props.nodes];
                  const from = list.findIndex((x) => x.id === listDragId);
                  const to = list.findIndex((x) => x.id === n.id);
                  if (from < 0 || to < 0) return;
                  const [moved] = list.splice(from, 1);
                  if (!moved) return;
                  list.splice(to, 0, moved);
                  props.onReorder(list);
                  setListDragId(null);
                  setListOverId(null);
                }}
                className={`flex w-full items-center gap-0.5 rounded-xl pr-1 ${props.selectedId === n.id ? "bg-[var(--accent-soft)]" : "hover:bg-[var(--surface-2)]"} ${listOverId === n.id && listDragId !== n.id ? "shadow-[inset_0_2px_0_var(--selection)]" : ""} ${listDragId === n.id ? "opacity-50" : ""}`}
              >
                <span aria-hidden="true" className="flex h-9 w-5 shrink-0 cursor-grab items-center justify-center text-[var(--dim)]">
                  <GripVertical size={14} />
                </span>
                <button
                  type="button"
                  aria-label={`选中卡片「${n.title || KIND_META[n.kind].label}」`}
                  onClick={() => props.onSelect(n)}
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1 py-1.5 text-left"
                >
                  {hasCardImage(n) ? (
                    <SafeImage src={n.thumbUrl ?? n.imageUrl ?? ""} alt="" compact className="h-8 w-8 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px]" style={{ background: tintOf(n.color, 0.16), color: colorOf(n) }}>
                      {KIND_META[n.kind].icon}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[13px] font-medium ${isHidden(n) ? "text-[var(--dim)] line-through" : ""}`}>
                      {n.title || KIND_META[n.kind].label}
                    </span>
                    <span className="block truncate text-[11px] text-[var(--dim)]">
                      {KIND_META[n.kind].label}{isPinned(n) ? " · 置顶" : ""}{isHidden(n) ? " · 已隐藏" : ""}{isLayerLocked(n) ? " · 已锁定" : ""}
                    </span>
                  </span>
                </button>
                {!props.readOnly && (
                  <>
                    <button type="button" aria-label={`把卡片「${n.title || "未命名"}」上移一层`} title="上移一层" onClick={() => props.onMove(n, -1)} className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)]">
                      <ChevronUpIcon />
                    </button>
                    <button type="button" aria-label={`把卡片「${n.title || "未命名"}」下移一层`} title="下移一层" onClick={() => props.onMove(n, 1)} className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)]">
                      <ChevronDown size={15} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  aria-label={`${isLayerLocked(n) ? "解锁" : "锁定"}卡片「${n.title || "未命名"}」`}
                  aria-pressed={isLayerLocked(n)}
                  title={isLayerLocked(n) ? "解锁卡片" : "锁定卡片（防误拖）"}
                  onClick={() => props.onToggleLock(n)}
                  className={`flex h-8 w-7 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--surface)] ${isLayerLocked(n) ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}
                >
                  {isLayerLocked(n) ? <Lock size={14} /> : <LockOpen size={14} />}
                </button>
                <button
                  type="button"
                  aria-label={`${isHidden(n) ? "显示" : "隐藏"}卡片「${n.title || "未命名"}」`}
                  aria-pressed={isHidden(n)}
                  title={isHidden(n) ? "显示卡片" : "隐藏卡片"}
                  onClick={() => props.onToggleHidden(n)}
                  className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
                >
                  {isHidden(n) ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            ))}
          </div>
          <p className="border-t border-[var(--border)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--dim)]">
            这是画布上卡片的叠放顺序，拖动行或点箭头调整。选中一张卡后切到「卡内图层」，看它内部的背景、图片、文字、图形和描边层。
          </p>
        </>
      )}
    </aside>
  );
}

function ChevronUpIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m18 15-6-6-6 6" />
    </svg>
  );
}

/** The card whose picture represents a shot on the timeline: the
 *  shot's own image, else its first frame, else a linked subject /
 *  character / image card. Its animation settings ride along. */
function TimelinePanel(props: {
  shots: CanvasNode[];
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  selectedId: number | null;
  readOnly: boolean;
  onSelect: (shot: CanvasNode) => void;
  onMove: (shot: CanvasNode, dir: -1 | 1) => void;
  onReorder: (ordered: CanvasNode[]) => void;
  onPreview: () => void;
  onExportSrt: () => void;
  onExportEditList: () => void;
  onAddShot: () => void;
  onClose: () => void;
}) {
  const [dragId, setDragId] = useState<number | null>(null);
  const totalSec = props.shots.reduce((sum, s) => sum + parseDurationSeconds(s.data.duration), 0);
  const ranges = shotTimeRanges(props.shots.map((x) => parseDurationSeconds(x.data.duration)));
  const widths = props.shots.map((shot) =>
    Math.round(clamp(104 + parseDurationSeconds(shot.data.duration) * 22, 112, 240)),
  );
  const unchecked = props.shots.filter((x) => !x.data.qcVerdict || x.data.qcVerdict === "未检").length;
  const needsFix = props.shots.filter((x) => x.data.qcVerdict === "需修复").length;
  return (
    <section
      aria-label="时间线"
      className="glass-panel banner-in absolute inset-x-2 bottom-safe-offset-20 z-30 max-h-[64%] overflow-y-auto rounded-[20px] sm:inset-x-4 sm:bottom-[64px]"
    >
      <div className="flex items-center gap-2 px-3.5 pt-2.5">
        <Film size={15} className="shrink-0 text-[var(--accent)]" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
          时间线
          <span className="ml-2 text-xs font-normal tabular-nums text-[var(--dim)]">
            {props.shots.length} 镜{totalSec > 0 ? ` · 约 ${formatTimecode(totalSec)}` : ""}
            {props.shots.length > 0 && unchecked > 0 ? ` · 未质检 ${unchecked}` : ""}
            {needsFix > 0 ? ` · 需修复 ${needsFix}` : ""}
          </span>
        </h2>
        {props.shots.length > 0 && (
          <>
            <button
              type="button"
              aria-label="导出字幕 SRT"
              onClick={props.onExportSrt}
              className="hidden shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium sm:flex"
            >
              字幕 SRT
            </button>
            <button
              type="button"
              aria-label="导出剪辑清单"
              onClick={props.onExportEditList}
              className="hidden shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium sm:flex"
            >
              剪辑清单
            </button>
            <button
              type="button"
              aria-label="预览播放时间线"
              onClick={props.onPreview}
              className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)]"
            >
              <Play size={13} /> 预览
            </button>
          </>
        )}
        {!props.readOnly && (
          <button type="button" aria-label="在时间线末尾新建镜头" onClick={props.onAddShot} className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium">
            <Plus size={13} /> 镜头
          </button>
        )}
        <button type="button" aria-label="关闭时间线" onClick={props.onClose} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)]">
          <X size={15} />
        </button>
      </div>
      {props.shots.length === 0 ? (
        <p className="px-3.5 pb-3.5 pt-1 text-sm text-[var(--dim)]">
          还没有镜头卡。建镜头卡后会按镜号排成视频/字幕/音频三轨，可拖动调序、预览播放。
        </p>
      ) : (
        <div className="no-scrollbar overflow-x-auto px-3.5 pb-3 pt-2">
          <div className="flex gap-2" role="group" aria-label="视频轨">
            {props.shots.map((shot, i) => {
              const dur = parseDurationSeconds(shot.data.duration);
              const thumb = shotThumbUrl(shot, props.nodes, props.edges);
              const subjects = linkedOfKind(props.nodes, props.edges, shot.id, ["subject", "character"]);
              const active = props.selectedId === shot.id;
              const verdict = shot.data.qcVerdict;
              return (
                <div
                  key={shot.id}
                  draggable={!props.readOnly}
                  onDragStart={(e) => { setDragId(shot.id); e.dataTransfer.effectAllowed = "move"; }}
                  onDragEnd={() => setDragId(null)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragId == null || dragId === shot.id) return;
                    const list = [...props.shots];
                    const from = list.findIndex((x) => x.id === dragId);
                    const to = list.findIndex((x) => x.id === shot.id);
                    if (from < 0 || to < 0) return;
                    const [moved] = list.splice(from, 1);
                    if (!moved) return;
                    list.splice(to, 0, moved);
                    props.onReorder(list);
                    setDragId(null);
                  }}
                  className={`shrink-0 overflow-hidden rounded-2xl border ${active ? "border-[var(--selection)]" : "border-[var(--border)]"} bg-[var(--surface)] ${dragId === shot.id ? "opacity-50" : ""}`}
                  style={{ width: widths[i] }}
                >
                  <button
                    type="button"
                    aria-label={`定位到镜 ${shotSeqLabel(shot, i)}「${shot.title || "未命名镜头"}」`}
                    onClick={() => props.onSelect(shot)}
                    className="block w-full text-left"
                  >
                    <span className="relative block h-[40px] bg-[var(--surface-2)] sm:h-[62px]">
                      {thumb ? (
                        <SafeImage src={thumb} alt="" compact className="absolute inset-0 h-full w-full object-cover" />
                      ) : (
                        <span className="flex h-full items-center justify-center text-[var(--dim)]"><Clapperboard size={20} /></span>
                      )}
                      <span className="absolute left-1.5 top-1.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
                        镜 {shotSeqLabel(shot, i)}
                      </span>
                      {verdict && verdict !== "未检" && (
                        <span className={`absolute right-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold text-white ${verdict === "通过" ? "bg-emerald-600/85" : verdict === "需修复" ? "bg-amber-600/90" : "bg-red-600/85"}`}>
                          {verdict}
                        </span>
                      )}
                      <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] tabular-nums text-white">
                        {formatTimecode(ranges[i]?.start ?? 0)}
                      </span>
                      {dur > 0 && (
                        <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] tabular-nums text-white">{shot.data.duration}</span>
                      )}
                    </span>
                    <span className="block truncate px-2 pt-1.5 text-xs font-semibold">{shot.title || "未命名镜头"}</span>
                    <span className="block truncate px-2 pb-1 text-[11px] text-[var(--dim)]">
                      {[
                        shot.data.shotSize,
                        shot.data.camera,
                        subjects.map((x) => x.title || "主体").join("、"),
                        (() => {
                          const src = shotImageNode(shot, props.nodes, props.edges);
                          const label = src ? animLabel(animSettingsOf(src.data)) : null;
                          return label ? `动画 ${label}` : "";
                        })(),
                      ]
                        .filter(Boolean)
                        .join(" · ") || shot.data.scene || "还没填内容"}
                    </span>
                  </button>
                  {!props.readOnly && (
                    <div className="flex items-center justify-between border-t border-[var(--border)] px-1 py-0.5">
                      <button type="button" aria-label={`把镜 ${shotSeqLabel(shot, i)} 前移`} disabled={i === 0} onClick={() => props.onMove(shot, -1)} className="flex h-7 w-8 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface-2)] disabled:opacity-30">
                        <ChevronLeft size={14} />
                      </button>
                      <span aria-hidden="true" className="truncate text-[10px] text-[var(--dim)]">
                        {i < props.shots.length - 1 ? `转场 ${shot.data.transition || "硬切"}` : `${i + 1}/${props.shots.length}`}
                      </span>
                      <button type="button" aria-label={`把镜 ${shotSeqLabel(shot, i)} 后移`} disabled={i === props.shots.length - 1} onClick={() => props.onMove(shot, 1)} className="flex h-7 w-8 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface-2)] disabled:opacity-30">
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-2" role="group" aria-label="字幕轨">
            {props.shots.map((shot, i) => {
              const fit = dialogueFit(shot.data.dialogue ?? "", parseDurationSeconds(shot.data.duration));
              return (
                <div
                  key={shot.id}
                  style={{ width: widths[i] }}
                  className={`flex h-6 shrink-0 items-center overflow-hidden rounded-lg px-2 text-[11px] leading-tight ${
                    shot.data.dialogue
                      ? fit.level === "over"
                        ? "bg-[var(--danger-soft)] text-[var(--danger)]"
                        : "bg-[var(--surface-2)] text-[var(--text)]"
                      : "bg-[var(--surface-2)] text-[var(--dim)] opacity-60"
                  }`}
                  title={shot.data.dialogue ? `${shot.data.dialogue}（${fit.hint}）` : "无台词"}
                >
                  <span className="truncate">{shot.data.dialogue ? `「${shot.data.dialogue}」` : "字幕 · 无台词"}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-2" role="group" aria-label="音频轨">
            {props.shots.map((shot, i) => {
              const audios = linkedOfKind(props.nodes, props.edges, shot.id, ["audio"]);
              return (
                <div
                  key={shot.id}
                  style={{ width: widths[i] }}
                  className={`flex h-6 shrink-0 items-center gap-1 overflow-hidden rounded-lg px-2 text-[11px] leading-tight ${
                    audios.length
                      ? "bg-[rgba(26,158,143,0.14)] text-[var(--text)]"
                      : "bg-[var(--surface-2)] text-[var(--dim)] opacity-60"
                  }`}
                  title={audios.length ? audios.map((a) => audioMixHint(a.data)).join("；") : "还没连音频卡"}
                >
                  <AudioLines size={11} className="shrink-0" />
                  <span className="truncate">
                    {audios.length
                      ? audios
                          .map((a) => {
                            const db = parseVolumeDb(a.data.volume);
                            return `${a.title || "音频"}${db != null ? ` ${db > 0 ? "+" : ""}${db}dB` : ""}`;
                          })
                          .join("、")
                      : shot.data.sound || "音频 · 未连"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

/** Timeline preview: plays shots in order — image, subtitle, linked audio. */
function TimelinePreview(props: {
  shots: CanvasNode[];
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  onSelect: (shot: CanvasNode) => void;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const shot = props.shots[Math.min(index, props.shots.length - 1)];
  const shotDur = shot ? clamp(parseDurationSeconds(shot.data.duration) || 3, 2, 10) : 3;
  useEffect(() => { setElapsed(0); }, [index]);
  useEffect(() => {
    if (!playing || !shot) return;
    const t = window.setInterval(() => setElapsed((v) => v + 0.1), 100);
    return () => window.clearInterval(t);
  }, [playing, shot]);
  useEffect(() => {
    if (elapsed < shotDur) return;
    if (index < props.shots.length - 1) setIndex(index + 1);
    else setPlaying(false);
  }, [elapsed, shotDur, index, props.shots.length]);
  const linkedAudio = shot ? linkedOfKind(props.nodes, props.edges, shot.id, ["audio"]).find((a) => a.imageUrl) : undefined;
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const db = parseVolumeDb(linkedAudio?.data.volume);
    el.volume = db == null ? 1 : clamp(Math.pow(10, db / 20), 0, 1);
    if (playing) void el.play().catch(() => undefined);
    else el.pause();
  }, [playing, index, linkedAudio?.id, linkedAudio?.data.volume]);
  if (!shot) return null;
  const thumb = shotThumbUrl(shot, props.nodes, props.edges);
  const animSrc = shotImageNode(shot, props.nodes, props.edges);
  const animSettings = animSrc ? animSettingsOf(animSrc.data) : null;
  const animTr =
    animSettings && animSettings.preset !== "none"
      ? animTransform(
          animSettings.preset,
          animProgressAt(elapsed, animSettings),
          animSettings.intensity,
          animSettings.easing,
        )
      : null;
  const subjects = linkedOfKind(props.nodes, props.edges, shot.id, ["subject", "character"]);
  return (
    <div role="dialog" aria-modal="true" aria-label="时间线预览" className="absolute inset-0 z-50 flex flex-col bg-black/92 backdrop-blur-sm">
      <div className="flex items-center gap-2 px-4 pt-safe-offset-3 text-white">
        <p className="flex-1 truncate text-sm font-semibold">
          镜 {shotSeqLabel(shot, index)} · {shot.title || "未命名镜头"}
          <span className="ml-2 text-xs font-normal text-white/60">{index + 1}/{props.shots.length}{subjects.length ? ` · ${subjects.map((x) => x.title || "主体").join("、")}` : ""}{index < props.shots.length - 1 ? ` · 转场 ${shot.data.transition || "硬切"}` : ""}</span>
        </p>
        <button type="button" aria-label="定位到当前镜头卡" onClick={() => { props.onSelect(shot); props.onClose(); }} className="shrink-0 rounded-full bg-white/12 px-3 py-1.5 text-xs font-medium">定位到卡</button>
        <button type="button" aria-label="关闭时间线预览" onClick={props.onClose} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/12">
          <X size={17} />
        </button>
      </div>
      <div className="relative min-h-0 flex-1 px-4 py-3">
        {thumb ? (
          <img
            src={thumb}
            alt={`${shot.title || "镜头"}预览图`}
            className="absolute inset-0 m-auto max-h-full max-w-full rounded-2xl object-contain"
            style={
              animTr
                ? {
                    transform: animCssTransform(animTr),
                    opacity: animTr.opacity,
                    transition: "transform 100ms linear, opacity 100ms linear",
                  }
                : undefined
            }
          />
        ) : (
          <div className="flex h-full items-center justify-center text-white/50"><Clapperboard size={44} /></div>
        )}
        {(shot.data.dialogue ?? "").trim() && (
          <p className="absolute inset-x-4 bottom-5 mx-auto w-fit max-w-[92%] rounded-xl bg-black/65 px-4 py-2 text-center text-base font-semibold leading-snug text-white">
            {shot.data.dialogue}
          </p>
        )}
      </div>
      <div className="px-4 pb-safe-offset-4">
        <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-100" style={{ width: `${clamp((elapsed / shotDur) * 100, 0, 100)}%` }} />
        </div>
        <div className="mt-3 flex items-center justify-center gap-2">
          <button type="button" aria-label="上一镜" disabled={index === 0} onClick={() => setIndex(Math.max(0, index - 1))} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white disabled:opacity-35">
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            aria-label={playing ? "暂停预览" : "播放预览"}
            onClick={() => {
              if (!playing && index === props.shots.length - 1 && elapsed >= shotDur) { setIndex(0); setElapsed(0); }
              setPlaying((v) => !v);
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]"
          >
            {playing ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <button type="button" aria-label="下一镜" disabled={index >= props.shots.length - 1} onClick={() => setIndex(Math.min(props.shots.length - 1, index + 1))} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white disabled:opacity-35">
            <ChevronRight size={18} />
          </button>
          <span className="ml-2 text-xs tabular-nums text-white/60">{shot.data.duration || `${shotDur} 秒`}{animSettings && animLabel(animSettings) ? ` · 动画 ${animLabel(animSettings)}` : ""}{linkedAudio ? ` · 音频「${linkedAudio.title || "音频"}」` : ""}</span>
        </div>
      </div>
      {linkedAudio?.imageUrl && <audio key={linkedAudio.id} ref={audioRef} src={linkedAudio.imageUrl} preload="auto" />}
    </div>
  );
}

/** Subject library （主体库）: every subject/character across projects,
 *  insert into this canvas or reference straight onto the selected shot. */
function SubjectPanel(props: {
  leaving: boolean;
  tab: "list" | "library" | "subjects";
  onTabChange: (tab: "list" | "library" | "subjects") => void;
  readOnly: boolean;
  selectedShotTitle: string | null;
  onInsert: (id: number) => void;
  onInsertAndLink: (id: number) => void;
  onCreateSubject: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const library = useQuery({ queryKey: ["library"], queryFn: () => api.listLibrary({}) });
  const items = (library.data?.items ?? []).filter(
    (it) =>
      (it.kind === "subject" || it.kind === "character") &&
      (!query.trim() || it.title.toLowerCase().includes(query.trim().toLowerCase()) || it.summary.toLowerCase().includes(query.trim().toLowerCase())),
  );
  return (
    <aside
      aria-label="主体库"
      className={`asset-column ${props.leaving ? "asset-column-out leaving" : "asset-column-in"} relative z-40 flex h-full w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] sm:w-[340px]`}
    >
      <AssetsHeader tab={props.tab} onTabChange={props.onTabChange} countLabel={`${items.length} 个主体`} onClose={props.onClose} />
      <div className="flex items-center gap-1.5 px-3 pt-2.5">
        <div className="relative min-w-0 flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 text-[var(--dim)]" style={{ transform: "translateY(-50%)" }} />
          <Input
            aria-label="搜索主体"
            variant="pill" className="pl-9"
            value={query}
            placeholder="搜索主体…"
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {!props.readOnly && (
          <button type="button" aria-label="新建主体卡" onClick={props.onCreateSubject} className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)]">
            <Plus size={13} /> 主体
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {library.isPending && <p className="px-2 py-6 text-center text-sm text-[var(--dim)]">加载主体库…</p>}
        {!library.isPending && items.length === 0 && (
          <p className="px-3 py-8 text-center text-sm leading-relaxed text-[var(--dim)]">
            还没有主体。建一张主体卡，挂多张参考图、写一致性提示词，镜头引用后生成自动带上。
          </p>
        )}
        {items.map((it) => (
          <div key={it.id} className="mb-1.5 flex items-center gap-2.5 rounded-2xl bg-[var(--surface-2)] p-2">
            {it.imageUrl ? (
              <SafeImage src={it.imageUrl} alt="" compact className="h-14 w-14 shrink-0 rounded-xl object-cover" />
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><Fingerprint size={22} /></span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{it.title || "未命名主体"}</span>
              <span className="block truncate text-xs text-[var(--dim)]">{it.boardName} · {KIND_META[it.kind].label}</span>
              <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-[var(--dim)]">{it.summary || "还没写外观/提示词"}</span>
            </span>
            {!props.readOnly && (
              <span className="flex shrink-0 flex-col gap-1">
                <button type="button" aria-label={`把主体「${it.title || "未命名"}」放入当前画布`} onClick={() => props.onInsert(it.id)} className="rounded-full bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium">
                  放入画布
                </button>
                {props.selectedShotTitle && (
                  <button type="button" aria-label={`把主体「${it.title || "未命名"}」引用到当前镜头`} onClick={() => props.onInsertAndLink(it.id)} className="rounded-full bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-[var(--on-accent)]">
                    引用到镜头
                  </button>
                )}
              </span>
            )}
          </div>
        ))}
      </div>
      {props.selectedShotTitle && (
        <p className="border-t border-[var(--border)] px-3.5 py-2.5 text-xs text-[var(--dim)]">
          当前镜头「{props.selectedShotTitle}」：点「引用到镜头」直接连上，生成自动带主体提示词。
        </p>
      )}
    </aside>
  );
}

/** Card-search navigation state, owned by the canvas so it
 *  outlives the asset panel (see the floating capsule). */
interface CardSearchNav {
  boardId: number | null;
  query: string;
  /** Hit card ids in canvas reading order. */
  hitIds: number[];
  currentId: number | null;
}

function AssetList(props: {
  leaving: boolean;
  tab: "list" | "library" | "subjects";
  onTabChange: (tab: "list" | "library" | "subjects") => void;
  nodes: CanvasNode[];
  boardId: number | null;
  searchNav: CardSearchNav | null;
  onSearchNavChange: Dispatch<SetStateAction<CardSearchNav | null>>;
  onSearchNavStep: (delta: number) => void;
  onFocus: (n: CanvasNode) => void;
  onClose: () => void;
  onPreview: (n: CanvasNode) => void;
  onToggleFavorite: (n: CanvasNode) => void;
  onToggleHidden: (n: CanvasNode) => void;
  onCreateCharacter: () => void;
}) {
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<Kind | "all">("all");
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [favOnly, setFavOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  // Big boards: render in slices so opening the list stays instant.
  const [visibleLimit, setVisibleLimit] = useState(150);
  const order: Kind[] = [
    "frame",
    "ui",
    "text",
    "shape",
    "subject",
    "character",
    "audio",
    "lottie",
    "ipadapter",
    "instantid",
    "shot",
    "prompt",
    "image",
    "comment",
    "note",
  ];
  const allTags = [
    ...new Set(props.nodes.flatMap((n) => tagsOf(n))),
  ].sort((a, b) => a.localeCompare(b, "zh-CN"));
  const favCount = props.nodes.filter((n) => isFavorite(n)).length;
  const assetSearchIndex = useMemo(
    () =>
      buildSearchIndex(
        props.nodes.map((n) => ({
          id: n.id,
          title: n.title || "",
          tags: tagsOf(n).join(" "),
          kindLabel: KIND_META[n.kind].label,
          fieldValues: Object.entries(n.data).filter(([k]) => k !== "uiDesign" && k !== "layers").map(([, v]) => v),
        })),
      ),
    [props.nodes],
  );
  const matchedIds = query.trim()
    ? new Set(
        searchIndexQuery(assetSearchIndex, query, props.nodes.length).map(
          (hit) => hit.id,
        ),
      )
    : null;
  const filtered = props.nodes.filter((n) => {
    if (kindFilter !== "all" && n.kind !== kindFilter) return false;
    if (tagFilter && !tagsOf(n).includes(tagFilter)) return false;
    if (favOnly && !isFavorite(n)) return false;
    return matchedIds == null || matchedIds.has(n.id);
  });

  // Search-result navigation: while searching, the visible hits
  // (search + active filters) form the walk list, in canvas reading
  // order. Report it up so prev/next works from the panel and from
  // the floating capsule after the panel closes; the current hit
  // survives list changes as long as it is still a hit.
  const searchHits = query.trim() ? orderSearchHits(filtered) : [];
  const searchHitIds = searchHits.map((n) => n.id);
  const searchHitKey = searchHitIds.join(",");
  const prevQueryRef = useRef("");
  const { onSearchNavChange, boardId } = props;
  useEffect(() => {
    const q = query.trim();
    const wasSearching = prevQueryRef.current !== "";
    prevQueryRef.current = q;
    if (!q) {
      // Only clear when the user cleared a search in this panel;
      // a fresh mount (panel reopened) must not wipe the capsule.
      if (wasSearching) onSearchNavChange(null);
      return;
    }
    const ids = searchHitKey ? searchHitKey.split(",").map(Number) : [];
    onSearchNavChange((prev) => ({
      boardId,
      query: q,
      hitIds: ids,
      currentId:
        prev && prev.boardId === boardId && prev.currentId != null && ids.includes(prev.currentId)
          ? prev.currentId
          : null,
    }));
  }, [query, searchHitKey, boardId, onSearchNavChange]);
  const currentHitId =
    props.searchNav && props.searchNav.boardId === props.boardId
      ? props.searchNav.currentId
      : null;
  const currentHitIndex =
    currentHitId == null ? -1 : searchHitIds.indexOf(currentHitId);
  // Keep the current hit's row in view while stepping.
  useEffect(() => {
    if (currentHitId == null) return;
    document
      .getElementById(`asset-row-${currentHitId}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [currentHitId]);

  // Jimeng grouping: cards inside a frame list under that frame's
  // title (indented, thumbnail + name); the rest group by kind.
  const shown = filtered.slice(0, visibleLimit);
  const frames = shown.filter((n) => n.kind === "frame");
  const membersOf = (frame: CanvasNode) =>
    shown.filter(
      (n) => n.kind !== "frame" && frameMembers(frame, props.nodes).some((m) => m.id === n.id),
    );
  const groupedIds = new Set(frames.flatMap((f) => membersOf(f).map((m) => m.id)));
  const ungrouped = shown.filter((n) => n.kind !== "frame" && !groupedIds.has(n.id));

  const renderRow = (n: CanvasNode, i: number, indent = false) => (
    <div
      key={n.id}
      id={`asset-row-${n.id}`}
      className={`${query ? "" : "stagger-in"} flex w-full items-center gap-0.5 rounded-xl pr-1 hover:bg-[var(--surface-2)] ${n.id === currentHitId ? "bg-[var(--accent-soft)]" : ""} ${indent ? "ml-5 w-[calc(100%-20px)]" : ""}`}
      style={query ? undefined : { animationDelay: `${Math.min(i * 25, 200)}ms` }}
    >
      <button
        type="button"
        aria-label={`定位到${n.title || "未命名"}`}
        onClick={() => props.onFocus(n)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1.5 py-1.5 text-left"
      >
        {hasCardImage(n) ? (
          <SafeImage
            src={n.thumbUrl ?? n.imageUrl ?? ""}
            alt=""
            compact
            className="h-9 w-9 shrink-0 rounded-lg object-cover"
          />
        ) : (
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
            style={{ background: tintOf(n.color, 0.16), color: colorOf(n) }}
          >
            {KIND_META[n.kind].icon}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 truncate text-[13px] font-medium">
            <span className={`truncate ${isHidden(n) ? "text-[var(--dim)] line-through" : ""}`}>
              {n.title || "未命名"}
            </span>
            {isFavorite(n) && (
              <Star size={12} fill="#f59e0b" color="#f59e0b" className="shrink-0" />
            )}
          </span>
          <span className="block truncate text-xs text-[var(--dim)]">
            {n.kind === "frame"
              ? `${frameMembers(n, props.nodes).length} 张卡`
              : (summaryLines(n)[0] ?? "还没填内容")}
            {isHidden(n) ? " · 已隐藏" : ""}
            {tagsOf(n).length > 0 ? ` · ${tagsOf(n).join(" ")}` : ""}
          </span>
        </span>
      </button>
      {hasCardImage(n) && (
        <button
          type="button"
          aria-label={`预览${n.title || "未命名"}的图片`}
          onClick={() => props.onPreview(n)}
          className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
        >
          <Maximize size={15} />
        </button>
      )}
      <button
        type="button"
        aria-label={`${isHidden(n) ? "显示" : "隐藏"}${n.title || "未命名"}`}
        aria-pressed={isHidden(n)}
        title={isHidden(n) ? "显示这张卡" : "隐藏这张卡"}
        onClick={() => props.onToggleHidden(n)}
        className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
      >
        {isHidden(n) ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
      <button
        type="button"
        aria-label={`${isFavorite(n) ? "取消收藏" : "收藏"}${n.title || "未命名"}`}
        aria-pressed={isFavorite(n)}
        onClick={() => props.onToggleFavorite(n)}
        className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)]"
      >
        <Star
          size={15}
          fill={isFavorite(n) ? "#f59e0b" : "none"}
          color={isFavorite(n) ? "#f59e0b" : "currentColor"}
        />
      </button>
    </div>
  );

  return (
    <aside
      aria-label="资产管理：画布资产"
      className={`asset-column ${props.leaving ? "asset-column-out leaving" : "asset-column-in"} relative z-40 flex h-full w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] sm:w-[340px]`}
    >
      <AssetsHeader
        tab={props.tab}
        onTabChange={props.onTabChange}
        countLabel={`节点 ${props.nodes.length}`}
        onClose={props.onClose}
      />
      <div className="flex items-center gap-1.5 px-3 pt-2.5">
        <div className="relative min-w-0 flex-1">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 text-[var(--dim)]"
            style={{ transform: "translateY(-50%)" }}
          />
          <Input
            aria-label="搜索卡片"
            variant="pill" className="pl-9"
            value={query}
            placeholder="搜索节点（空格分词，#标签，-排除）…"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // Enter walks the hits (Shift+Enter backwards), like
              // find-in-page. Never hijack Enter while an IME is
              // composing — that Enter confirms the candidate.
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              if (!query.trim() || searchHits.length === 0) return;
              e.preventDefault();
              props.onSearchNavStep(e.shiftKey ? -1 : 1);
            }}
          />
        </div>
        <button
          type="button"
          aria-label="筛选：类型、收藏与标签"
          aria-expanded={showFilters}
          title="筛选"
          onClick={() => setShowFilters((v) => !v)}
          className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)] ${showFilters ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
        >
          <SlidersHorizontal size={16} />
          {(kindFilter !== "all" || tagFilter != null || favOnly) && (
            <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
          )}
        </button>
      </div>
      {query.trim() && (
        <div
          role="group"
          aria-label="搜索结果导航"
          className="flex items-center gap-1 px-3 pt-1.5"
        >
          {searchHits.length === 0 ? (
            <p role="status" className="min-w-0 flex-1 text-xs leading-relaxed text-[var(--dim)]">
              没有命中「{query.trim()}」的卡片，换个关键词，或清掉筛选再试
            </p>
          ) : (
            <p
              role="status"
              aria-label={`第 ${currentHitIndex + 1} 个命中，共 ${searchHits.length} 个`}
              className="min-w-0 flex-1 text-xs text-[var(--dim)]"
            >
              命中{" "}
              <span className="font-medium tabular-nums text-[var(--text)]">
                {searchHitCountLabel(currentHitIndex, searchHits.length)}
              </span>
              <span className="hidden sm:inline"> · 回车跳下一个，Shift+回车跳上一个</span>
            </p>
          )}
          <button
            type="button"
            aria-label="上一个命中卡片"
            title="上一个命中（Shift+回车）"
            disabled={searchHits.length === 0}
            onClick={() => props.onSearchNavStep(-1)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-35"
          >
            <ChevronUp size={18} />
          </button>
          <button
            type="button"
            aria-label="下一个命中卡片"
            title="下一个命中（回车）"
            disabled={searchHits.length === 0}
            onClick={() => props.onSearchNavStep(1)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-35"
          >
            <ChevronDown size={18} />
          </button>
        </div>
      )}
      {showFilters && (
      <div className="flex flex-wrap gap-1.5 px-3 pt-2">
        <button
          type="button"
          aria-label="筛选全部类型"
          aria-pressed={kindFilter === "all"}
          onClick={() => setKindFilter("all")}
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${kindFilter === "all" ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
        >
          全部
        </button>
        {order
          .filter((kind) => props.nodes.some((n) => n.kind === kind))
          .map((kind) => (
            <button
              key={kind}
              type="button"
              aria-label={`只看${KIND_META[kind].label}`}
              aria-pressed={kindFilter === kind}
              onClick={() =>
                setKindFilter((cur) => (cur === kind ? "all" : kind))
              }
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${kindFilter === kind ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
            >
              {KIND_META[kind].label}
            </button>
          ))}
        <button
          type="button"
          aria-label="只看收藏"
          aria-pressed={favOnly}
          onClick={() => setFavOnly((v) => !v)}
          className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${favOnly ? "bg-[var(--warning-soft)] text-[var(--warning)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
        >
          <Star size={11} fill={favOnly ? "currentColor" : "none"} /> 收藏
          {favCount > 0 ? ` ${favCount}` : ""}
        </button>
        {allTags.map((tag) => (
          <button
            key={tag}
            type="button"
            aria-label={`只看标签 ${tag}`}
            aria-pressed={tagFilter === tag}
            onClick={() =>
              setTagFilter((cur) => (cur === tag ? null : tag))
            }
            className={`rounded-full px-2.5 py-1 text-xs font-medium ${tagFilter === tag ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--accent-soft)] text-[var(--accent)]"}`}
          >
            {tag}
          </button>
        ))}
      </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
        {filtered.length === 0 &&
          (props.nodes.length === 0 ? (
            <EmptyState
              icon={<Layers size={24} />}
              title="画布还是空的"
              hint="建第一张人物卡后，这里会按分组汇总画布资产，点任意一行就能飞过去。"
              actionLabel="新建人物卡"
              onAction={props.onCreateCharacter}
            />
          ) : (
            <EmptyState
              icon={<Search size={24} />}
              title="没有符合的卡"
              hint="换个关键词，或者清掉类型 / 标签 / 收藏筛选再看。"
              actionLabel="清除全部筛选"
              onAction={() => {
                setQuery("");
                setKindFilter("all");
                setTagFilter(null);
                setFavOnly(false);
              }}
            />
          ))}
        {frames.map((frame) => (
          <div key={frame.id} className="mb-1">
            {renderRow(frame, 0)}
            {membersOf(frame).map((n, i) => renderRow(n, i, true))}
          </div>
        ))}
        {order
          .filter((kind) => kind !== "frame")
          .map((kind) => {
            const group = ungrouped.filter((n) => n.kind === kind);
            if (group.length === 0) return null;
            return (
              <div key={kind} className="mb-1">
                <p className="px-2 pb-0.5 pt-1.5 text-[11px] font-medium text-[var(--dim)]">
                  {KIND_META[kind].label} · {group.length}
                </p>
                {group.map((n, i) => renderRow(n, i))}
              </div>
            );
          })}
      </div>
      {filtered.length > visibleLimit && (
        <button
          type="button"
          aria-label="显示更多卡片"
          onClick={() => setVisibleLimit((v) => v + 150)}
          className="mx-3 mb-3 rounded-full bg-[var(--surface-2)] px-3 py-2 text-xs font-medium text-[var(--dim)] hover:text-[var(--text)]"
        >
          显示更多（已显示 {visibleLimit} / 共 {filtered.length} 张）
        </button>
      )}
    </aside>
  );
}

type LibraryItem = ApiResponse<typeof api, "listLibrary">["items"][number];

/** Cross-project asset library: search, filter by category, drag in. */
function LibraryPanel(props: {
  leaving: boolean;
  tab: "list" | "library" | "subjects";
  onTabChange: (tab: "list" | "library" | "subjects") => void;
  activeBoardId: number | null;
  readOnly: boolean;
  onInsert: (id: number) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("全部");
  const [showFilters, setShowFilters] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(60);
  const library = useQuery({
    queryKey: ["library"],
    queryFn: () => api.listLibrary({}),
    retry: 1,
  });
  const items: LibraryItem[] = library.data?.items ?? [];
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return ["全部", ...[...counts.keys()].sort()];
  }, [items]);
  const visible = items.filter((item) => {
    if (category !== "全部" && item.category !== category) return false;
    if (!query.trim()) return true;
    return matchesAllTerms(
      [item.title, item.boardName, item.category, item.tags, item.summary].join(" "),
      query,
      item.tags,
    );
  });
  return (
    <aside
      aria-label="资产管理：全部资产"
      className={`asset-column ${props.leaving ? "asset-column-out leaving" : "asset-column-in"} relative z-40 flex h-full w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] sm:w-[340px]`}
    >
      <AssetsHeader
        tab={props.tab}
        onTabChange={props.onTabChange}
        countLabel={`全部项目 · ${items.length} 件`}
        onClose={props.onClose}
      />
      <div className="border-b border-[var(--border)] px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]"
            />
            <Input
              aria-label="搜索资产"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜名称、标签、项目（#标签，-排除）…"
              variant="pill" className="pl-9"
            />
          </div>
          <button
            type="button"
            aria-label="筛选：分类"
            aria-expanded={showFilters}
            title="筛选"
            onClick={() => setShowFilters((v) => !v)}
            className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)] ${showFilters ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
          >
            <SlidersHorizontal size={16} />
            {category !== "全部" && (
              <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
            )}
          </button>
        </div>
        {showFilters && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`只看${c}资产`}
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                category === c
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "bg-[var(--surface-2)] text-[var(--dim)] hover:text-[var(--text)]"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2.5">
        {library.isPending ? (
          <p className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--dim)]">
            <Spinner size={16} /> 正在汇总各项目资产…
          </p>
        ) : library.isError ? (
          <div className="py-8 text-center">
            <p className="text-sm text-[var(--dim)]">资产库没打开，可能是网络问题。</p>
            <button
              type="button"
              aria-label="重新加载资产库"
              onClick={() => void library.refetch()}
              className="mt-3 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--on-accent)]"
            >
              重新加载
            </button>
          </div>
        ) : visible.length === 0 ? (
          items.length === 0 ? (
            <EmptyState
              icon={<Library size={24} />}
              title="资产库还是空的"
              hint="在任意项目建人物卡、上传参考图，这里就会自动汇总，之后跨项目一键复用。"
              actionLabel="关闭，去建卡"
              onAction={props.onClose}
            />
          ) : (
            <EmptyState
              icon={<Search size={24} />}
              title="没有符合的资产"
              hint="换个关键词，或者清掉分类筛选再看。"
              actionLabel="清除搜索和分类"
              onAction={() => {
                setQuery("");
                setCategory("全部");
              }}
            />
          )
        ) : (
          <>
          <div className="grid grid-cols-3 gap-1.5">
            {visible.slice(0, visibleLimit).map((item) => (
              <div
                key={item.id}
                draggable={!props.readOnly}
                onDragStart={(e) => {
                  e.dataTransfer.setData(
                    "application/x-canvas-library",
                    String(item.id),
                  );
                  e.dataTransfer.effectAllowed = "copy";
                }}
                className="overflow-hidden rounded-xl bg-[var(--surface-2)]"
                title="拖到画布上放入"
              >
                {item.imageUrl ? (
                  <SafeImage
                    src={item.imageUrl}
                    alt=""
                    className="h-16 w-full bg-[var(--surface)] object-cover"
                  />
                ) : (
                  <div className="flex h-16 items-center justify-center bg-[var(--surface)] text-[var(--dim)]">
                    {KIND_META[item.kind].icon}
                  </div>
                )}
                <div className="p-1.5">
                  <p className="flex items-center gap-1 truncate text-xs font-medium">
                    {item.favorite && (
                      <Star size={12} fill="#f59e0b" color="#f59e0b" className="shrink-0" />
                    )}
                    <span className="truncate">{item.title || "未命名"}</span>
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--dim)]">
                    {item.category} · {item.boardName}
                    {item.boardId === props.activeBoardId ? "（本项目）" : ""}
                  </p>
                  <button
                    type="button"
                    aria-label={`把「${item.title || "未命名"}」放入当前画布`}
                    disabled={props.readOnly}
                    onClick={() => props.onInsert(item.id)}
                    className="mt-1.5 w-full rounded-full bg-[var(--accent)] px-1 py-1 text-[11px] font-medium text-[var(--on-accent)] disabled:opacity-50"
                  >
                    放入画布
                  </button>
                </div>
              </div>
            ))}
          </div>
          {visible.length > visibleLimit && (
            <button
              type="button"
              aria-label="显示更多资产"
              onClick={() => setVisibleLimit((v) => v + 60)}
              className="mt-3 w-full rounded-full bg-[var(--surface-2)] px-3 py-2 text-xs font-medium text-[var(--dim)] hover:text-[var(--text)]"
            >
              显示更多（已显示 {visibleLimit} / 共 {visible.length} 件）
            </button>
          )}
          </>
        )}
      </div>
    </aside>
  );
}

/** Saved viewport bookmarks hanging off the zoom cluster. */
function BookmarkMenu(props: {
  leaving: boolean;
  boardId: number;
  viewport: Viewport;
  onJump: (v: Viewport) => void;
  onClose: () => void;
  showNotice: (t: string) => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const bookmarksQuery = useQuery({
    queryKey: ["bookmarks", props.boardId],
    queryFn: () => api.listBookmarks({ boardId: props.boardId }),
    retry: 1,
  });
  const bookmarks = bookmarksQuery.data?.bookmarks ?? [];
  const invalidate = () =>
    void queryClient.invalidateQueries({
      queryKey: ["bookmarks", props.boardId],
    });
  const create = useMutation({
    mutationFn: () =>
      api.createBookmark({
        boardId: props.boardId,
        name: name.trim(),
        x: props.viewport.x,
        y: props.viewport.y,
        k: props.viewport.k,
      }),
    onSuccess: ({ name: saved }) => {
      setName("");
      invalidate();
      props.showNotice(`视角「${saved}」已保存，点书签一键跳回`);
    },
    onError: () => props.showNotice("保存视角失败，请再试一次"),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteBookmark({ id }),
    onSuccess: invalidate,
    onError: () => props.showNotice("删除书签失败，请再试一次"),
  });
  return (
    <div
      data-popup
      role="menu"
      aria-label="书签视角菜单"
      className={`glass-panel menu-panel absolute bottom-full left-0 z-50 mb-2 ${props.leaving ? "menu-out leaving" : "menu-in"}`}
      style={{ transformOrigin: "0 100%" }}
    >
      <div className="flex items-center gap-1 pb-1 pl-2.5 pr-1 pt-1.5">
        <p className="flex-1 text-sm font-semibold tracking-tight">
          书签视角
        </p>
        <button
          type="button"
          aria-label="关闭书签菜单"
          onClick={props.onClose}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
        >
          <X size={15} />
        </button>
      </div>
      <form
        className="flex gap-1.5 px-1"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <input
          aria-label="书签视角名称"
          value={name}
          {...FIELDS.createBookmark.name}
          onChange={(e) => setName(e.target.value)}
          placeholder={`视角 ${bookmarks.length + 1}（可改名）`}
          className="min-w-0 flex-1 rounded-full border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]"
        />
        <button
          type="submit"
          aria-label="保存当前视角"
          disabled={create.isPending}
          className="shrink-0 rounded-full bg-[var(--accent)] px-3.5 py-2 text-sm font-medium text-[var(--on-accent)] disabled:opacity-50"
        >
          保存当前
        </button>
      </form>
      <div className="mt-2 max-h-56 overflow-y-auto">
        {bookmarksQuery.isPending ? (
          <p className="px-2.5 py-3 text-sm text-[var(--dim)]">加载中…</p>
        ) : bookmarksQuery.isError ? (
          <div className="px-2.5 py-3">
            <p className="text-sm text-[var(--dim)]">书签没读出来。</p>
            <button
              type="button"
              aria-label="重新读取书签视角"
              onClick={() => void bookmarksQuery.refetch()}
              className="mt-2 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium"
            >
              重新读取
            </button>
          </div>
        ) : bookmarks.length === 0 ? (
          <p className="px-2.5 py-3 text-sm leading-relaxed text-[var(--dim)]">
            还没有书签。
          </p>
        ) : (
          bookmarks.map((b) => (
            <div key={b.id} className="flex items-center gap-1">
              <button
                type="button"
                aria-label={`跳到视角「${b.name}」`}
                onClick={() => props.onJump({ x: b.x, y: b.y, k: b.k })}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[var(--surface-2)]"
              >
                <Bookmark size={14} className="shrink-0 text-[var(--accent)]" />
                <span className="min-w-0 flex-1 truncate">{b.name}</span>
                <span className="shrink-0 text-[11px] tabular-nums text-[var(--dim)]">
                  {Math.round(b.k * 100)}%
                </span>
              </button>
              <button
                type="button"
                aria-label={`删除书签「${b.name}」`}
                disabled={remove.isPending}
                onClick={() => remove.mutate(b.id)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--danger)] disabled:opacity-50"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

type SnapshotItem = ApiResponse<typeof api, "listSnapshots">["snapshots"][number];

type SnapshotPreview = ApiResponse<typeof api, "getSnapshotPreview">;

function HistoryPanel(props: {
  snapshots: SnapshotItem[];
  loading: boolean;
  loadError?: boolean;
  onRetryLoad?: () => void;
  saving: boolean;
  restoring: boolean;
  onClose: () => void;
  onSaveManual: (name: string) => void;
  onRestore: (id: number) => void;
  onDelete: (id: number) => void;
  currentNodes: BoardDiffNode[];
}) {
  const [name, setName] = useState("");
  const [confirmRestoreId, setConfirmRestoreId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [preview, setPreview] = useState<SnapshotPreview | null>(null);
  const [previewBusy, setPreviewBusy] = useState<number | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [pairDiff, setPairDiff] = useState<{
    aName: string; bName: string;
    diff: ReturnType<typeof diffBoardStates>;
  } | null>(null);
  const loadPreview = async (id: number) => {
    setPreviewBusy(id);
    setPreviewError("");
    try {
      const data = await api.getSnapshotPreview({ id });
      setPreview(data);
      setPairDiff(null);
    } catch (e) {
      setPreviewError(e instanceof Error ? e.message : "版本预览没读出来");
    } finally {
      setPreviewBusy(null);
    }
  };
  const comparePair = async () => {
    const [aId, bId] = compareIds;
    if (aId == null || bId == null) return;
    setPreviewBusy(-1);
    setPreviewError("");
    try {
      const [a, b] = await Promise.all([
        api.getSnapshotPreview({ id: aId }),
        api.getSnapshotPreview({ id: bId }),
      ]);
      const [older, newer] = a.snapshot.createdAt <= b.snapshot.createdAt ? [a, b] : [b, a];
      setPairDiff({
        aName: older.snapshot.name || "旧版本",
        bName: newer.snapshot.name || "新版本",
        diff: diffBoardStates(older.nodes, newer.nodes),
      });
      setPreview(null);
    } catch (e) {
      setPreviewError(e instanceof Error ? e.message : "版本对比没读出来");
    } finally {
      setPreviewBusy(null);
    }
  };
  const diffLines = (diff: ReturnType<typeof diffBoardStates>, labels: {
    added: string; removed: string;
  }) => (
    <div className="mt-2 space-y-1.5 text-[13px] leading-relaxed">
      <p className="flex flex-wrap gap-1.5">
        <span className="rounded-full bg-[var(--success-soft)] px-2 py-0.5 text-xs font-medium text-[var(--success)]">{labels.added} {diff.added.length}</span>
        <span className="rounded-full bg-[var(--danger-soft)] px-2 py-0.5 text-xs font-medium text-[var(--danger)]">{labels.removed} {diff.removed.length}</span>
        <span className="rounded-full bg-[var(--warning-soft)] px-2 py-0.5 text-xs font-medium text-[var(--warning)]">内容改动 {diff.changed.length}</span>
        <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-xs font-medium text-[var(--dim)]">仅移动/缩放 {diff.moved.length}</span>
        <span className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-xs font-medium text-[var(--dim)]">没变 {diff.unchanged}</span>
      </p>
      {diff.added.length > 0 && <p className="text-[var(--dim)]">{labels.added}：{diff.added.slice(0, 8).map((n) => n.title || KIND_META[n.kind as Kind]?.label || "卡").join("、")}{diff.added.length > 8 ? ` 等 ${diff.added.length} 张` : ""}</p>}
      {diff.removed.length > 0 && <p className="text-[var(--dim)]">{labels.removed}：{diff.removed.slice(0, 8).map((n) => n.title || KIND_META[n.kind as Kind]?.label || "卡").join("、")}{diff.removed.length > 8 ? ` 等 ${diff.removed.length} 张` : ""}</p>}
      {diff.changed.length > 0 && <p className="text-[var(--dim)]">改过内容：{diff.changed.slice(0, 8).map((c) => c.after.title || c.before.title || "卡").join("、")}{diff.changed.length > 8 ? ` 等 ${diff.changed.length} 张` : ""}</p>}
      {diff.added.length === 0 && diff.removed.length === 0 && diff.changed.length === 0 && diff.moved.length === 0 && (
        <p className="text-[var(--dim)]">两个状态完全一样。</p>
      )}
    </div>
  );
  const kindLabel = (k: SnapshotItem["kind"]) =>
    k === "manual" ? "手动版本" : k === "before-restore" ? "恢复前备份" : "自动快照";
  return (
    <aside
      aria-label="版本历史"
      className="glass-panel list-in absolute inset-x-3 top-[72px] z-40 flex max-h-[80%] flex-col rounded-[24px] sm:inset-x-auto sm:right-4 sm:top-[72px] sm:w-[380px]"
    >
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-3">
        <History size={17} className="text-[var(--accent)]" />
        <h2 className="flex-1 text-[15px] font-semibold tracking-tight">
          版本历史
        </h2>
        <button
          type="button"
          aria-label="关闭版本历史"
          onClick={props.onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
        >
          <X size={17} />
        </button>
      </div>
      <form
        className="flex gap-2 px-4 pt-3"
        onSubmit={(e) => {
          e.preventDefault();
          props.onSaveManual(name.trim() || "手动保存的版本");
          setName("");
        }}
      >
        <input
          aria-label="新版本名称"
          value={name}
          {...FIELDS.createSnapshot.name}
          onChange={(e) => setName(e.target.value)}
          placeholder="版本名，如：定稿前备份"
          className="min-w-0 flex-1 rounded-full border border-transparent bg-[var(--surface-2)] px-3.5 py-2 text-sm outline-none focus:border-[var(--accent)] focus:bg-[var(--surface)]"
        />
        <button
          type="submit"
          disabled={props.saving}
          className="shrink-0 rounded-full bg-[var(--accent)] px-3.5 py-2 text-sm font-medium text-[var(--on-accent)] disabled:opacity-50"
        >
          {props.saving ? "保存中…" : "保存版本"}
        </button>
      </form>
      {compareIds.length === 2 && (
        <div className="px-4 pt-2.5">
          <button type="button" aria-label="对比所选两个版本" disabled={previewBusy != null}
            onClick={() => void comparePair()}
            className="flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50">
            <GitCompare size={15} /> {previewBusy === -1 ? "对比中…" : "对比所选两个版本"}
          </button>
        </div>
      )}
      {previewError && <p className="px-4 pt-2 text-[13px] text-[var(--danger)]">{previewError}</p>}
      {(preview || pairDiff) && (
        <div aria-label="版本对比结果" className="mx-3 mt-2.5 shrink-0 overflow-y-auto rounded-2xl bg-[var(--surface-2)] p-3" style={{ maxHeight: "42%" }}>
          {pairDiff ? (
            <>
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <GitCompare size={15} className="text-[var(--accent)]" />
                「{pairDiff.aName}」→「{pairDiff.bName}」
              </p>
              {diffLines(pairDiff.diff, { added: "新增", removed: "删除" })}
            </>
          ) : preview ? (
            <>
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Eye size={15} className="text-[var(--accent)]" />
                预览「{preview.snapshot.name || kindLabel(preview.snapshot.kind)}」
                <span className="text-xs font-normal text-[var(--dim)]">{preview.nodes.length} 张卡 · {preview.edgeCount} 条连线</span>
              </p>
              {preview.nodes.some((n) => (n.thumbUrl || n.imageUrl) && n.kind !== "audio" && n.kind !== "lottie") && (
                <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1" aria-label="该版本图片预览">
                  {preview.nodes.filter((n) => (n.thumbUrl || n.imageUrl) && n.kind !== "audio" && n.kind !== "lottie").slice(0, 24).map((n) => (
                    <img key={n.id} src={n.thumbUrl ?? n.imageUrl ?? ""} alt={n.title || "版本图片"}
                      loading="lazy" decoding="async"
                      className="h-14 w-14 shrink-0 rounded-xl bg-[var(--surface)] object-cover" />
                  ))}
                </div>
              )}
              <p className="mt-1 text-xs font-medium text-[var(--dim)]">和当前画布对比（恢复到这个版本会发生）：</p>
              {diffLines(diffBoardStates(preview.nodes, props.currentNodes), {
                added: "恢复后消失（当前新增）", removed: "恢复后回来",
              })}
              <button type="button" aria-label={`恢复到预览的版本 ${preview.snapshot.name || preview.snapshot.id}`}
                disabled={props.restoring}
                onClick={() => props.onRestore(preview.snapshot.id)}
                className="mt-2.5 w-full rounded-full bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50">
                {props.restoring ? "恢复中…" : "恢复到这个版本（先自动备份当前）"}
              </button>
            </>
          ) : null}
          <button type="button" aria-label="关闭版本对比结果"
            onClick={() => { setPreview(null); setPairDiff(null); }}
            className="mt-1.5 w-full rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--dim)]">
            关闭对比
          </button>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {props.loading && (
          <p className="flex items-center justify-center gap-2 px-2 py-6 text-sm text-[var(--dim)]">
            <Spinner size={16} /> 读取版本中…
          </p>
        )}
        {!props.loading && props.loadError && (
          <div className="px-2 py-6 text-center">
            <p className="text-sm text-[var(--dim)]">版本没读出来，版本还在。</p>
            <Button
              type="button"
              aria-label="重新读取版本历史"
              onClick={props.onRetryLoad}
              variant="ghost" className="mt-3"
            >
              重新读取
            </Button>
          </div>
        )}
        {!props.loading && !props.loadError && props.snapshots.length === 0 && (
          <p className="px-2 py-6 text-center text-sm text-[var(--dim)]">
            还没有版本。
          </p>
        )}
        {props.snapshots.map((snap, i) => (
          <div
            key={snap.id}
            className="stagger-in rounded-2xl px-2.5 py-2.5 hover:bg-[var(--surface-2)]"
            style={{ animationDelay: `${Math.min(i * 25, 200)}ms` }}
          >
            <div className="flex items-center gap-2">
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  snap.kind === "manual"
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "bg-[var(--surface-2)] text-[var(--dim)]"
                }`}
              >
                {kindLabel(snap.kind)}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">
                {snap.name || kindLabel(snap.kind)}
              </span>
            </div>
            <p className="mt-1 text-xs text-[var(--dim)]">
              {new Date(snap.createdAt).toLocaleString("zh-CN", {
                hour12: false,
              })}{" "}
              · {snap.nodeCount} 张卡 · {snap.edgeCount} 条连线
            </p>
            <div className="mt-2 flex gap-1.5">
              <button
                type="button"
                aria-label={`预览对比版本 ${snap.name || snap.id}`}
                disabled={previewBusy != null}
                onClick={() => void loadPreview(snap.id)}
                className="flex items-center gap-1 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-medium disabled:opacity-50"
              >
                {previewBusy === snap.id ? <Spinner size={12} /> : <Eye size={12} />}
                预览对比
              </button>
              <button
                type="button"
                aria-label={`${compareIds.includes(snap.id) ? "取消选入" : "选入"}版本对比 ${snap.name || snap.id}`}
                aria-pressed={compareIds.includes(snap.id)}
                onClick={() => setCompareIds((prev) =>
                  prev.includes(snap.id) ? prev.filter((x) => x !== snap.id) : [...prev.slice(-1), snap.id],
                )}
                className={`rounded-full px-3 py-1.5 text-xs font-medium ${compareIds.includes(snap.id) ? "bg-[var(--selection)] text-white" : "bg-[var(--surface)] text-[var(--dim)]"}`}
              >
                {compareIds.includes(snap.id) ? "已选入对比" : "选入对比"}
              </button>
            </div>
            <div className="mt-1.5 flex gap-2">
              {confirmRestoreId === snap.id ? (
                <button
                  type="button"
                  aria-label={`确认恢复到版本 ${snap.name || snap.id}`}
                  disabled={props.restoring}
                  onClick={() => {
                    props.onRestore(snap.id);
                    setConfirmRestoreId(null);
                  }}
                  className="flex-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--on-accent)] disabled:opacity-50"
                >
                  {props.restoring ? "恢复中…" : "确认恢复（先自动备份）"}
                </button>
              ) : (
                <button
                  type="button"
                  aria-label={`恢复到版本 ${snap.name || snap.id}`}
                  onClick={() => setConfirmRestoreId(snap.id)}
                  className="flex-1 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-medium"
                >
                  恢复到这个版本
                </button>
              )}
              {confirmDeleteId === snap.id ? (
                <button
                  type="button"
                  aria-label={`确认删除版本 ${snap.name || snap.id}`}
                  onClick={() => {
                    props.onDelete(snap.id);
                    setConfirmDeleteId(null);
                  }}
                  className="rounded-full bg-[var(--danger)] px-3 py-1.5 text-xs font-medium text-white"
                >
                  确认删
                </button>
              ) : (
                <button
                  type="button"
                  aria-label={`删除版本 ${snap.name || snap.id}`}
                  onClick={() => setConfirmDeleteId(snap.id)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--danger)]"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </aside>
  );
}

function ImagePreview(props: {
  nodes: CanvasNode[];
  currentId: number;
  onSelect: (id: number) => void;
  onClose: () => void;
  onCopy: (n: CanvasNode) => void;
  onFocus: (n: CanvasNode) => void;
  onEdit?: (n: CanvasNode) => void;
  onExportPng?: (n: CanvasNode) => void;
  onNotice?: (text: string) => void;
}) {
  const sorted = [...props.nodes].sort(
    (a, b) => a.y - b.y || a.x - b.x || a.z - b.z,
  );
  const index = Math.max(
    0,
    sorted.findIndex((n) => n.id === props.currentId),
  );
  const node = sorted[index] ?? null;
  const step = useCallback(
    (delta: number) => {
      if (sorted.length === 0) return;
      const next = sorted[(index + delta + sorted.length) % sorted.length];
      if (next) props.onSelect(next.id);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, sorted.length, props.onSelect],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);
  if (!node) return null;
  const promptText =
    node.data.prompt || node.data.caption || summaryLines(node).join("\n");
  return (
    <div
      role="dialog"
      aria-label={`图片预览：${node.title || "未命名"}`}
      className="backdrop-in absolute inset-0 z-50 flex flex-col backdrop-blur-sm"
      style={{ background: "rgba(10,10,14,0.88)" }}
      onClick={props.onClose}
    >
      <div
        className="flex items-center gap-2 px-4 pb-2 pt-safe-offset-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold tracking-tight">
            {node.title || "未命名"}
          </p>
          <p className="text-xs text-white/60">
            {KIND_META[node.kind].label} · {index + 1} / {sorted.length}
            {tagsOf(node).length > 0 ? ` · ${tagsOf(node).join(" ")}` : ""}
          </p>
        </div>
        <button
          type="button"
          aria-label="复制这张卡的提示词"
          onClick={() => props.onCopy(node)}
          className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-sm font-medium hover:bg-white/20"
        >
          <Copy size={15} /> <span className="hidden sm:inline">复制提示词</span>
        </button>
        {props.onEdit && (
          <button
            type="button"
            aria-label="编辑这张图片"
            onClick={() => props.onEdit?.(node)}
            className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-sm font-medium hover:bg-white/20"
          >
            <SquarePen size={15} /> 编辑
          </button>
        )}
        {props.onExportPng && (
          <button
            type="button"
            aria-label="导出这张图片为 PNG"
            onClick={() => props.onExportPng?.(node)}
            className="flex items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-white hover:opacity-90"
          >
            <ScissorsLineDashed size={15} /> 导出 PNG
          </button>
        )}
        <button
          type="button"
          aria-label="在画布上定位这张卡"
          onClick={() => props.onFocus(node)}
          className="hidden items-center gap-1 rounded-full bg-white/10 px-3 py-2 text-sm font-medium hover:bg-white/20 sm:flex"
        >
          <Maximize size={15} /> 定位
        </button>
        <button
          type="button"
          aria-label="下载这张图片"
          onClick={() => {
            void (async () => {
              try {
                const res = await fetch(node.imageUrl ?? "");
                if (!res.ok) throw new Error("fetch failed");
                const blob = await res.blob();
                const ext = imageExt(
                  res.headers.get("content-type") ?? "",
                  node.imageUrl ?? "",
                );
                const result = await saveBlob(
                  blob,
                  `${sanitizeFileBase(node.title || "图片", "图片")}.${ext}`,
                );
                props.onNotice?.(saveNoticeText(result));
              } catch {
                props.onNotice?.("下载这张图片失败，请再试一次");
              }
            })();
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
        >
          <Download size={17} />
        </button>
        <button
          type="button"
          aria-label="关闭图片预览"
          onClick={props.onClose}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
        >
          <X size={18} />
        </button>
      </div>
      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-2 sm:px-16"
        onClick={(e) => e.stopPropagation()}
      >
        <SafeImage
          priority
          src={node.imageUrl ?? ""}
          placeholderSrc={node.thumbUrl ?? undefined}
          alt={`${node.title || KIND_META[node.kind].label}大图预览`}
          className="dialog-in max-h-full max-w-full rounded-2xl object-contain shadow-2xl"
        />
        {sorted.length > 1 && (
          <>
            <button
              type="button"
              aria-label="上一张图片"
              onClick={() => step(-1)}
              className="absolute left-2 top-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:left-4"
              style={{ transform: "translateY(-50%)" }}
            >
              <ChevronLeft size={22} />
            </button>
            <button
              type="button"
              aria-label="下一张图片"
              onClick={() => step(1)}
              className="absolute right-2 top-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:right-4"
              style={{ transform: "translateY(-50%)" }}
            >
              <ChevronRight size={22} />
            </button>
          </>
        )}
      </div>
      {promptText.trim() && (
        <div
          className="mx-auto w-full max-w-3xl px-4 pb-safe-offset-4"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="max-h-24 overflow-y-auto whitespace-pre-wrap break-words rounded-2xl bg-white/10 p-3 text-[13px] leading-relaxed text-white/85">
            {promptText}
          </p>
        </div>
      )}
    </div>
  );
}

// ---- Round 4 components: AI story project / variant picker /
// image editor / trash-activity-backup panel ----

function StoryProjectDialog(props: {
  onClose: () => void;
  showNotice: (t: string) => void;
  onCreated: (id: number, name: string, nodeCount: number) => void;
}) {
  const [story, setStory] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const create = useMutation({
    mutationFn: () =>
      api.createProjectFromStory({ story: story.trim(), name: name.trim() }),
    onSuccess: ({ id, name: createdName, nodeCount }) =>
      props.onCreated(id, createdName, nodeCount),
    onError: (e) =>
      setError(
        e instanceof Error ? e.message : "AI 建项目失败，请再试一次",
      ),
  });
  const examples = [
    "一只怕黑的小鹿在雨夜给迷路的小女孩送伞，最后发现星星一直陪着它",
    "外卖员在除夕夜送最后一单，意外帮一家人团聚",
    "机器人管家学会做奶奶的拿手菜，家里人从嫌弃到感动",
  ];
  return (
    <DialogShell onClose={props.onClose}>
      <div
        role="dialog"
        aria-label="一句话 AI 建项目"
        className="glass-panel dialog-in max-h-[88%] w-full max-w-lg overflow-y-auto rounded-t-[24px] px-6 pb-safe-offset-6 pt-6 sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <Bot size={19} className="text-[var(--accent)]" />
              一句话 AI 建项目
            </h2>
          </div>
          <IconButton
            type="button"
            aria-label="关闭一句话建项目"
            onClick={props.onClose}
            variant="plain"
          >
            <X size={18} />
          </IconButton>
        </div>
        <label
          className="mt-4 block text-xs font-medium text-[var(--dim)]"
          htmlFor="story-input"
        >
          剧情梗概
        </label>
        <textarea
          id="story-input"
          aria-label="剧情梗概"
          className="mt-1 w-full rounded-2xl border border-transparent bg-[var(--surface-2)] px-3.5 py-3 text-sm leading-relaxed outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]"
          rows={4}
          {...FIELDS.createProjectFromStory.story}
          value={story}
          onChange={(e) => {
            setStory(e.target.value);
            setError("");
          }}
          placeholder="如：一只怕黑的小鹿在雨夜给迷路的小女孩送伞，最后发现星星一直陪着它"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {examples.map((ex) => (
            <button
              key={ex}
              type="button"
              aria-label={`用示例梗概：${ex}`}
              onClick={() => setStory(ex)}
              className="rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs text-[var(--dim)] hover:text-[var(--text)]"
            >
              {ex.slice(0, 18)}…
            </button>
          ))}
        </div>
        <label
          className="mt-3 block text-xs font-medium text-[var(--dim)]"
          htmlFor="story-name"
        >
          项目名（可选）
        </label>
        <Input
          id="story-name"
          aria-label="项目名可选"
          className="mt-1"
          {...FIELDS.createProjectFromStory.name}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="如：小鹿雨夜送伞"
        />
        {error && <p className="mt-2 text-sm text-[var(--danger)]">{error}</p>}
        <button
          type="button"
          aria-label="AI 生成项目"
          disabled={create.isPending || story.trim().length < 4}
          onClick={() => {
            if (story.trim().length < 4) {
              setError("梗概太短了，多写一点剧情再生成");
              return;
            }
            create.mutate();
          }}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          {create.isPending ? (
            <>
              <Spinner size={16} />
              AI 正在拆人物和分镜，稍等…
            </>
          ) : (
            <>
              <Sparkles size={16} /> 生成人物与分镜项目
            </>
          )}
        </button>
      </div>
    </DialogShell>
  );
}

interface VariantSlot {
  status: "waiting" | "loading" | "done" | "error";
  generationId?: number;
  imageUrl?: string;
  placed?: boolean;
}


function BatchEditDialog(props: {
  mode: "rename" | "tags";
  nodes: CanvasNode[];
  onClose: () => void;
  onApply: (updates: { id: number; title?: string; data?: Record<string, string> }[]) => void;
}) {
  const [prefix, setPrefix] = useState("");
  const [start, setStart] = useState(1);
  const [find, setFind] = useState("");
  const [replace, setReplace] = useState("");
  const [addTags, setAddTags] = useState("");
  const [removeTags, setRemoveTags] = useState("");
  const titles = batchRenameTitles(props.nodes.map((n) => n.title), { prefix, start, find, replace });
  const inputCls = "w-full rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]";
  const apply = () => {
    if (props.mode === "rename") {
      props.onApply(props.nodes.map((n, i) => ({ id: n.id, title: titles[i] ?? n.title })));
    } else {
      const add = parseTags(addTags);
      const remove = parseTags(removeTags);
      props.onApply(props.nodes.map((n) => ({
        id: n.id,
        data: { ...n.data, tags: batchTags(tagsOf(n), add, remove).join(" ") },
      })));
    }
    props.onClose();
  };
  return (
    <DialogShell onClose={props.onClose}>
      <div role="dialog" aria-label={props.mode === "rename" ? "批量重命名" : "批量打标签"} className="glass-panel dialog-in w-full max-w-md rounded-t-[24px] px-5 pb-safe-offset-5 pt-5 sm:rounded-[24px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">{props.mode === "rename" ? "批量重命名" : "批量打标签"}</h2>
            <p className="mt-0.5 text-xs text-[var(--dim)]">已选 {props.nodes.length} 张卡</p>
          </div>
          <IconButton type="button" aria-label="关闭批量编辑" onClick={props.onClose} variant="plain"><X size={18} /></IconButton>
        </div>
        {props.mode === "rename" ? (
          <div className="mt-4 space-y-2.5">
            <div className="flex gap-2">
              <input aria-label="新名前缀" value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="前缀，如：小鹿表情" className={`${inputCls} min-w-0 flex-1`} />
              <input aria-label="起始编号" type="number" min={0} max={999} value={start} onChange={(e) => setStart(Number(e.target.value) || 0)} className={`${inputCls} w-24 shrink-0`} />
            </div>
            <p className="text-xs text-[var(--dim)]">按前缀加编号命名；或者用查找替换（填了查找就按替换走）：</p>
            <div className="flex gap-2">
              <input aria-label="查找文字" value={find} onChange={(e) => setFind(e.target.value)} placeholder="查找" className={`${inputCls} min-w-0 flex-1`} />
              <input aria-label="替换文字" value={replace} onChange={(e) => setReplace(e.target.value)} placeholder="替换为" className={`${inputCls} min-w-0 flex-1`} />
            </div>
            <ul className="max-h-36 space-y-1 overflow-y-auto rounded-2xl bg-[var(--surface-2)] p-3 text-[13px]">
              {props.nodes.slice(0, 8).map((n, i) => (
                <li key={n.id} className="truncate"><span className="text-[var(--dim)]">{n.title || "未命名"}</span> → {titles[i]}</li>
              ))}
              {props.nodes.length > 8 && <li className="text-[var(--dim)]">…共 {props.nodes.length} 张</li>}
            </ul>
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            <input aria-label="要添加的标签，空格分隔" value={addTags} onChange={(e) => setAddTags(e.target.value)} placeholder="添加标签，空格分隔，如：定稿 表情包" className={inputCls} />
            <input aria-label="要移除的标签，空格分隔" value={removeTags} onChange={(e) => setRemoveTags(e.target.value)} placeholder="移除标签（可选），空格分隔" className={inputCls} />
            <p className="text-xs leading-relaxed text-[var(--dim)]">现有标签：{[...new Set(props.nodes.flatMap((n) => tagsOf(n)))].join("、") || "无"}。添加会去重，每张最多 12 个标签。</p>
          </div>
        )}
        <button type="button" aria-label={props.mode === "rename" ? "应用批量重命名" : "应用批量标签"}
          disabled={props.mode === "rename" ? !prefix.trim() && !find : !addTags.trim() && !removeTags.trim()}
          onClick={apply}
          className="mt-4 w-full rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50">
          应用到 {props.nodes.length} 张卡
        </button>
      </div>
    </DialogShell>
  );
}

function MultiAngleDialog(props: {
  node: CanvasNode;
  referenceNode: CanvasNode | null;
  onClose: () => void;
  onCreateSlots: () => void;
  onRun: (angleKeys: string[]) => void;
}) {
  const [picked, setPicked] = useState<string[]>(["front", "side", "back"]);
  const toggle = (key: string) =>
    setPicked((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  return (
    <DialogShell onClose={props.onClose}>
      <div role="dialog" aria-label={`多角度生成：${props.node.title || "主体"}`} className="glass-panel dialog-in w-full max-w-md rounded-t-[24px] px-5 pb-safe-offset-5 pt-5 sm:rounded-[24px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold tracking-tight">多角度生成</h2>
            <p className="mt-0.5 truncate text-xs text-[var(--dim)]">
              {props.node.title || "主体"}{props.referenceNode ? ` · 带参考图「${props.referenceNode.title || "定稿图"}」` : " · 还没有参考图，建议先放定稿图"}
            </p>
          </div>
          <IconButton type="button" aria-label="关闭多角度生成" onClick={props.onClose} variant="plain"><X size={18} /></IconButton>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="选择要生成的角度">
          {ANGLE_DEFS.map((def) => (
            <button key={def.key} type="button" aria-label={`生成${def.label}角度`} aria-pressed={picked.includes(def.key)} onClick={() => toggle(def.key)}
              className={`rounded-2xl px-3 py-3 text-sm font-medium ${picked.includes(def.key) ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}>
              {def.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">每个角度单独生成一张卡落到画布，正面/侧面/背面/表情集会自动填进资产槽。生成中可在顶部进度条取消。</p>
        <div className="mt-4 flex gap-2">
          <button type="button" aria-label="开始多角度生成" disabled={picked.length === 0}
            onClick={() => { props.onClose(); props.onRun(picked); }}
            className="flex-1 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50">
            生成 {picked.length} 个角度
          </button>
          {(props.node.kind === "character" || props.node.kind === "subject") && (
            <button type="button" aria-label="只建多角度资产槽不生成" onClick={() => { props.onClose(); props.onCreateSlots(); }}
              className="flex-1 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium">
              只建资产槽
            </button>
          )}
        </div>
      </div>
    </DialogShell>
  );
}

function VariantPicker(props: {
  node: CanvasNode;
  referenceNode: CanvasNode | null;
  initialInstruction: string;
  locked: boolean;
  onClose: () => void;
  showNotice: (t: string) => void;
  invalidate: () => void;
  onPlaced: (id: number) => void;
}) {
  const { node } = props;
  const [instruction, setInstruction] = useState(props.initialInstruction);
  const [count, setCount] = useState<4 | 9>(9);
  const [slots, setSlots] = useState<VariantSlot[]>([]);
  const [running, setRunning] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [busyAction, setBusyAction] = useState(false);
  const cancelRef = useRef(false);
  const doneCount = slots.filter((s) => s.status === "done").length;

  const runOne = useCallback(
    async (index: number) => {
      setSlots((prev) =>
        prev.map((s, i) => (i === index ? { ...s, status: "loading" } : s)),
      );
      try {
        const r = await api.generateVariant({
          sourceNodeId: node.id,
          instruction: instruction.trim(),
          variantIndex: index,
          reference: await referencePayloadFor(props.referenceNode),
        });
        setSlots((prev) =>
          prev.map((s, i) =>
            i === index
              ? {
                  status: "done",
                  generationId: r.generationId,
                  imageUrl: r.imageUrl,
                }
              : s,
          ),
        );
        setSelected((cur) => cur ?? index);
        return true;
      } catch {
        setSlots((prev) =>
          prev.map((s, i) => (i === index ? { status: "error" } : s)),
        );
        return false;
      }
    },
    [node.id, instruction, props.referenceNode],
  );

  const start = async () => {
    if (running) return;
    cancelRef.current = false;
    setSelected(null);
    setCompareIds([]);
    setSlots(
      Array.from({ length: count }, () => ({ status: "waiting" as const })),
    );
    setRunning(true);
    let ok = 0;
    for (let i = 0; i < count; i++) {
      if (cancelRef.current) break;
      if (await runOne(i)) ok += 1;
    }
    setRunning(false);
    props.invalidate();
    props.showNotice(
      cancelRef.current
        ? `已取消，生成了 ${ok} 版候选`
        : `生成了 ${ok}/${count} 版，点一张选中再放回画布`,
    );
  };

  const placeSlot = async (index: number, gridIndex: number) => {
    const slot = slots[index];
    if (!slot?.generationId || slot.placed) return;
    const col = gridIndex % 3;
    const row = Math.floor(gridIndex / 3);
    const { node: placed } = await api.placeGeneration({
      generationId: slot.generationId,
      x: Math.round(node.x + node.w + 64 + col * 300),
      y: Math.round(node.y + row * 370),
    });
    setSlots((prev) =>
      prev.map((s, i) => (i === index ? { ...s, placed: true } : s)),
    );
    return placed;
  };

  const placeSelected = async () => {
    if (selected == null || busyAction) return;
    setBusyAction(true);
    try {
      const placedCount = slots.filter((s) => s.placed).length;
      const placed = await placeSlot(selected, placedCount);
      props.invalidate();
      if (placed) {
        props.onPlaced(placed.id);
        props.showNotice("选中的版本已放回画布");
      }
    } catch {
      props.showNotice("放回画布失败，请再试一次");
    } finally {
      setBusyAction(false);
    }
  };

  const placeAll = async () => {
    if (busyAction) return;
    setBusyAction(true);
    try {
      let grid = slots.filter((s) => s.placed).length;
      let lastId: number | null = null;
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        if (slot?.status === "done" && !slot.placed) {
          const placed = await placeSlot(i, grid);
          grid += 1;
          if (placed) lastId = placed.id;
        }
      }
      props.invalidate();
      if (lastId != null) props.onPlaced(lastId);
      props.showNotice("候选版本已全部排到画布上，慢慢挑");
      props.onClose();
    } catch {
      props.showNotice("放回画布失败，请再试一次");
    } finally {
      setBusyAction(false);
    }
  };

  const applySelected = async () => {
    if (selected == null || busyAction) return;
    const slot = slots[selected];
    if (!slot?.generationId) return;
    setBusyAction(true);
    try {
      await api.applyGeneration({
        generationId: slot.generationId,
        nodeId: node.id,
      });
      props.invalidate();
      props.showNotice("已设为这张卡的参考图");
      props.onClose();
    } catch {
      props.showNotice("设置失败，请再试一次");
    } finally {
      setBusyAction(false);
    }
  };

  const canApply = node.kind === "character" || node.kind === "image";

  return (
    <DialogShell onClose={props.onClose}>
      <div
        role="dialog"
        aria-label={`多版本生成挑选：${node.title || "未命名"}`}
        className="glass-panel dialog-in max-h-[90%] w-full max-w-xl overflow-y-auto rounded-t-[24px] px-5 pb-safe-offset-5 pt-5 sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <LayoutGrid size={19} className="text-[var(--accent)]" />
              多版本挑选
            </h2>
            <p className="mt-0.5 truncate text-xs text-[var(--dim)]">
              {node.title || "未命名"}
            </p>
          </div>
          <IconButton
            type="button"
            aria-label="关闭多版本挑选"
            onClick={props.onClose}
            variant="plain"
          >
            <X size={18} />
          </IconButton>
        </div>

        <label
          className="mt-3 block text-xs font-medium text-[var(--dim)]"
          htmlFor="variant-instruction"
        >
          {node.kind === "character" ? "想要的表情 / 动作" : "补充要求（可选）"}
        </label>
        <Input
          id="variant-instruction"
          aria-label="多版本生成补充要求"
          className="mt-1"
          {...FIELDS.generateVariant.instruction}
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder={
            node.kind === "character"
              ? "如：挥手打招呼，开心跳起来"
              : "如：夜景，暖色灯光"
          }
        />
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--dim)]">版本数</span>
          {([4, 9] as const).map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`生成 ${n} 版`}
              aria-pressed={count === n}
              disabled={running}
              onClick={() => setCount(n)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium disabled:opacity-50 ${
                count === n
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "bg-[var(--surface-2)]"
              }`}
            >
              {n} 版
            </button>
          ))}
          <span className="flex-1" />
          {running ? (
            <button
              type="button"
              aria-label="取消多版本生成"
              onClick={() => {
                cancelRef.current = true;
              }}
              className="flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-3.5 py-2 text-sm font-medium"
            >
              <Square size={13} /> 取消
            </button>
          ) : (
            <button
              type="button"
              aria-label="开始多版本生成"
              onClick={() => void start()}
              className="flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)]"
            >
              <Play size={14} />
              {slots.length > 0 ? "重新生成" : `生成 ${count} 版`}
            </button>
          )}
        </div>

        {slots.length > 0 && (
          <>
            <p className="mt-3 text-xs text-[var(--dim)]" role="status">
              {running
                ? `生成中 ${doneCount}/${slots.length}，逐张排队…`
                : `已生成 ${doneCount}/${slots.length} 版，点一张选中`}
            </p>
            <p className="mt-1 text-xs text-[var(--dim)]">点候选图右下角「对比」选两版并排看，再选优放回。</p>
            {compareIds.length === 2 && (
              <div aria-label="两版候选并排对比" className="mt-2 grid grid-cols-2 gap-2 rounded-2xl bg-[var(--surface-2)] p-2">
                {compareIds.map((ci) => {
                  const slot = slots[ci];
                  if (!slot?.imageUrl) return null;
                  return (
                    <figure key={ci} className="min-w-0">
                      <img src={slot.imageUrl} alt={`第 ${ci + 1} 版对比大图`} className="aspect-[4/5] w-full rounded-xl object-cover" loading="lazy" decoding="async" />
                      <figcaption className="mt-1.5 flex items-center gap-1.5">
                        <span className="flex-1 text-center text-xs font-medium">第 {ci + 1} 版{selected === ci ? " · 已选" : ""}</span>
                        <button type="button" aria-label={`对比后选第 ${ci + 1} 版`}
                          aria-pressed={selected === ci}
                          onClick={() => setSelected(ci)}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold ${selected === ci ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)]"}`}>
                          选这版
                        </button>
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            )}
            <div className="mt-2 grid grid-cols-3 gap-2">
              {slots.map((slot, i) => (
                <div key={i} className="relative">
                  <button
                    type="button"
                    aria-label={
                      slot.status === "done"
                        ? `选中第 ${i + 1} 版${slot.placed ? "（已放回画布）" : ""}`
                        : slot.status === "error"
                          ? `第 ${i + 1} 版生成失败，点击重试`
                          : `第 ${i + 1} 版生成中`
                    }
                    aria-pressed={selected === i}
                    disabled={slot.status === "waiting" || slot.status === "loading"}
                    onClick={() => {
                      if (slot.status === "error") {
                        void runOne(i);
                      } else {
                        setSelected(i);
                      }
                    }}
                    className="block aspect-[4/5] w-full overflow-hidden rounded-2xl bg-[var(--surface-2)] disabled:opacity-70"
                    style={{
                      boxShadow:
                        selected === i
                          ? "0 0 0 2.5px var(--accent)"
                          : undefined,
                    }}
                  >
                    {slot.status === "done" && slot.imageUrl ? (
                      <img
                        src={slot.imageUrl}
                        alt={`第 ${i + 1} 版候选图`}
                        className="h-full w-full object-cover"
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <span className="flex h-full flex-col items-center justify-center gap-1.5 text-xs text-[var(--dim)]">
                        {slot.status === "error" ? (
                          <>
                            <RefreshCw size={16} className="text-[var(--danger)]" />
                            失败，点重试
                          </>
                        ) : (
                          <>
                            {slot.status === "loading" ? (
                              <Spinner size={16} className="text-[var(--accent)]" />
                            ) : (
                              <Loader2 size={16} />
                            )}
                            {slot.status === "loading" ? "生成中…" : "排队中"}
                          </>
                        )}
                      </span>
                    )}
                  </button>
                  <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[11px] font-medium text-white">
                    {i + 1}
                    {slot.placed ? " · 已放回" : ""}
                  </span>
                  {selected === i && slot.status === "done" && (
                    <span className="pointer-events-none absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]">
                      <Check size={14} />
                    </span>
                  )}
                  {slot.status === "done" && (
                    <button
                      type="button"
                      aria-label={`${compareIds.includes(i) ? "取消对比" : "加入对比"}第 ${i + 1} 版`}
                      aria-pressed={compareIds.includes(i)}
                      onClick={() => setCompareIds((prev) =>
                        prev.includes(i) ? prev.filter((x) => x !== i) : [...prev.slice(-1), i],
                      )}
                      className={`absolute bottom-1.5 right-1.5 rounded-full px-2 py-1 text-[11px] font-semibold ${compareIds.includes(i) ? "bg-[var(--selection)] text-white" : "bg-black/55 text-white"}`}
                      style={{ minHeight: 0 }}
                    >
                      对比
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                aria-label="把选中版本放回画布"
                disabled={selected == null || busyAction || running}
                onClick={() => void placeSelected()}
                className="flex-1 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
              >
                选中版放回画布
              </button>
              {canApply && (
                <button
                  type="button"
                  aria-label="把选中版本设为本卡参考图"
                  disabled={selected == null || busyAction || running || props.locked}
                  title={props.locked ? "已锁定，先解锁" : undefined}
                  onClick={() => void applySelected()}
                  className="flex-1 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium disabled:opacity-50"
                >
                  {props.locked ? "已锁定" : "设为本卡参考图"}
                </button>
              )}
              <button
                type="button"
                aria-label="把全部候选版本放到画布"
                disabled={doneCount === 0 || busyAction || running}
                onClick={() => void placeAll()}
                className="flex-1 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium disabled:opacity-50"
              >
                全部放到画布
              </button>
            </div>
          </>
        )}
      </div>
    </DialogShell>
  );
}

type BrushStroke = { color: string; size: number; erase: boolean; points: { x: number; y: number }[] };

function ImageEditor(props: {
  node: CanvasNode;
  locked: boolean;
  initialTab?: "crop" | "upscale" | "annotate" | "text" | "paint" | "inpaint";
  onClose: () => void;
  showNotice: (t: string) => void;
  invalidate: () => void;
  onSelectNode: (id: number) => void;
}) {
  const { node } = props;
  const [tab, setTab] = useState<"crop" | "upscale" | "annotate" | "text" | "paint" | "inpaint">(
    props.initialTab ?? "crop",
  );
  // Opened from the top bar's 超清 icon: single-tool dialog, no tabs.
  const upscaleOnly = props.initialTab === "upscale";
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [stageSize, setStageSize] = useState({ w: 320, h: 320 });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [crop, setCrop] = useState({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  const [aspect, setAspect] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [annotations, setAnnotations] = useState<Annotation[]>(() =>
    parseAnnotations(node.data),
  );
  const [draft, setDraft] = useState<Annotation | null>(null);
  const [strokes, setStrokes] = useState<BrushStroke[]>([]);
  const [brushColor, setBrushColor] = useState("#f96302");
  const [brushSize, setBrushSize] = useState(0.035);
  const [brushErase, setBrushErase] = useState(false);
  const [maskStrokes, setMaskStrokes] = useState<BrushStroke[]>([]);
  const [inpaintText, setInpaintText] = useState("");
  const [inpaintError, setInpaintError] = useState("");
  const paintingRef = useRef<BrushStroke | null>(null);
  const [textLayers, setTextLayers] = useState<ImageTextLayer[]>(() =>
    parseOverlayLayers(node.data)
      .filter((l) => l.type === "text")
      .map((l, i) => ({
        id: i + 1,
        overlayId: l.id,
        name: l.name,
        opacity: l.opacity,
        hidden: l.hidden,
        locked: l.locked,
        text: l.text,
        x: l.x,
        y: l.y,
        size: l.size,
        color: l.color,
        bold: l.bold,
        align: l.align,
        bg: l.bg,
        stroke: l.textStroke,
        font: l.font,
        curve: l.curve,
        blend: l.blend,
        shadow: l.shadow,
        strokeTextColor: l.strokeTextColor,
        strokeTextWidth: l.strokeTextWidth,
      })),
  );
  const [shapeLayers, setShapeLayers] = useState<OverlayLayer[]>(() =>
    parseOverlayLayers(node.data).filter((l) => l.type === "shape"),
  );
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);
  const shapeDragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const [selectedLayerId, setSelectedLayerId] = useState<number | null>(null);
  const layerSeqRef = useRef(100);
  const layerDragRef = useRef<{ id: number; dx: number; dy: number } | null>(
    null,
  );
  const selectedLayer =
    textLayers.find((l) => l.id === selectedLayerId) ?? null;
  const patchLayer = (id: number, patch: Partial<ImageTextLayer>) =>
    setTextLayers((prev) =>
      prev.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    );
  const dragRef = useRef<{
    mode: "move" | "resize" | "new" | "annotate";
    startFx: number;
    startFy: number;
    startBox: { x: number; y: number; w: number; h: number };
  } | null>(null);

  useEffect(() => {
    let objectUrl = "";
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(node.imageUrl ?? "");
        if (!res.ok) throw new Error("fetch failed");
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        const el = await loadImageElement(objectUrl);
        if (!cancelled) setImg(el);
      } catch {
        if (!cancelled) setLoadError(true);
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [node.imageUrl]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () =>
      setStageSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const iw = img?.naturalWidth ?? 0;
  const ih = img?.naturalHeight ?? 0;
  const scale = iw > 0 && ih > 0 ? Math.min(stageSize.w / iw, stageSize.h / ih) : 1;
  const rect = {
    x: (stageSize.w - iw * scale) / 2,
    y: (stageSize.h - ih * scale) / 2,
    w: iw * scale,
    h: ih * scale,
  };

  const toFraction = (e: ReactPointerEvent<HTMLDivElement>) => {
    const bounds = stageRef.current?.getBoundingClientRect();
    if (!bounds || rect.w === 0 || rect.h === 0) return { fx: 0, fy: 0 };
    return {
      fx: clamp((e.clientX - bounds.left - rect.x) / rect.w, 0, 1),
      fy: clamp((e.clientY - bounds.top - rect.y) / rect.h, 0, 1),
    };
  };

  const applyAspect = (box: { x: number; y: number; w: number; h: number }) => {
    if (!aspect || iw === 0 || ih === 0) return box;
    const h = (box.w * iw) / (aspect * ih);
    return { ...box, h: clamp(h, 0.03, 1 - box.y) };
  };

  const onStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!img || busy) return;
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    const { fx, fy } = toFraction(e);
    if (tab === "text") {
      layerSeqRef.current += 1;
      const layer: ImageTextLayer = {
        id: layerSeqRef.current,
        text: "输入文字",
        x: fx,
        y: fy,
        size: 0.07,
        color: "#ffffff",
        bold: true,
        align: "center",
        bg: "#000000",
        stroke: true,
      };
      setTextLayers((prev) => [...prev, layer]);
      setSelectedLayerId(layer.id);
      setSelectedShapeId(null);
      return;
    }
    if (tab === "paint" || tab === "inpaint") {
      const stroke: BrushStroke = {
        color: tab === "inpaint" ? "#f96302" : brushColor,
        size: brushSize,
        erase: tab === "paint" && brushErase,
        points: [{ x: fx, y: fy }],
      };
      paintingRef.current = stroke;
      if (tab === "paint") setStrokes((prev) => [...prev, stroke]);
      else setMaskStrokes((prev) => [...prev, stroke]);
      return;
    }
    if (tab === "annotate") {
      dragRef.current = {
        mode: "annotate",
        startFx: fx,
        startFy: fy,
        startBox: { x: fx, y: fy, w: 0, h: 0 },
      };
      setDraft({ x: fx, y: fy, w: 0, h: 0, note: "" });
      return;
    }
    if (tab !== "crop") return;
    const nearCorner =
      Math.abs(fx - (crop.x + crop.w)) < 0.07 &&
      Math.abs(fy - (crop.y + crop.h)) < 0.07;
    const inside =
      fx >= crop.x && fx <= crop.x + crop.w && fy >= crop.y && fy <= crop.y + crop.h;
    dragRef.current = {
      mode: nearCorner ? "resize" : inside ? "move" : "new",
      startFx: fx,
      startFy: fy,
      startBox: inside || nearCorner ? crop : { x: fx, y: fy, w: 0.01, h: 0.01 },
    };
    if (!inside && !nearCorner) {
      setCrop(applyAspect({ x: fx, y: fy, w: 0.01, h: 0.01 }));
    }
  };

  const onStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (paintingRef.current && (tab === "paint" || tab === "inpaint")) {
      const { fx, fy } = toFraction(e);
      paintingRef.current.points.push({ x: fx, y: fy });
      if (tab === "paint") setStrokes((prev) => [...prev]);
      else setMaskStrokes((prev) => [...prev]);
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    const { fx, fy } = toFraction(e);
    const dx = fx - drag.startFx;
    const dy = fy - drag.startFy;
    if (drag.mode === "annotate") {
      setDraft({
        x: Math.min(drag.startFx, fx),
        y: Math.min(drag.startFy, fy),
        w: Math.abs(dx),
        h: Math.abs(dy),
        note: "",
      });
    } else if (drag.mode === "move") {
      setCrop({
        ...drag.startBox,
        x: clamp(drag.startBox.x + dx, 0, 1 - drag.startBox.w),
        y: clamp(drag.startBox.y + dy, 0, 1 - drag.startBox.h),
      });
    } else if (drag.mode === "resize") {
      setCrop(
        applyAspect({
          ...drag.startBox,
          w: clamp(drag.startBox.w + dx, 0.04, 1 - drag.startBox.x),
          h: clamp(drag.startBox.h + dy, 0.04, 1 - drag.startBox.y),
        }),
      );
    } else {
      setCrop(
        applyAspect({
          x: Math.min(drag.startFx, fx),
          y: Math.min(drag.startFy, fy),
          w: Math.max(0.02, Math.abs(dx)),
          h: Math.max(0.02, Math.abs(dy)),
        }),
      );
    }
  };

  const onStagePointerUp = () => {
    paintingRef.current = null;
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.mode === "annotate" && draft) {
      if (draft.w > 0.02 && draft.h > 0.02) {
        setAnnotations((prev) => [...prev, draft]);
      }
      setDraft(null);
    }
  };

  const paintStrokes = (ctx: CanvasRenderingContext2D, w: number, h: number, list: BrushStroke[], maskOnly = false) => {
    for (const stroke of list) {
      ctx.save();
      ctx.globalCompositeOperation = stroke.erase && !maskOnly ? "destination-out" : "source-over";
      ctx.strokeStyle = maskOnly ? "#ffffff" : stroke.color;
      ctx.fillStyle = maskOnly ? "#ffffff" : stroke.color;
      ctx.lineWidth = Math.max(2, stroke.size * w);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      stroke.points.forEach((pt, i) => {
        const x = pt.x * w; const y = pt.y * h;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      if (stroke.points.length === 1) {
        const pt = stroke.points[0];
        if (pt) { ctx.beginPath(); ctx.arc(pt.x * w, pt.y * h, Math.max(1, stroke.size * w / 2), 0, Math.PI * 2); ctx.fill(); }
      } else ctx.stroke();
      ctx.restore();
    }
  };

  const buildCanvas = (): HTMLCanvasElement | null => {
    if (!img) return null;
    if (tab === "upscale") return upscaleCanvas(img, 2);
    if (tab === "paint") {
      const canvas = document.createElement("canvas");
      canvas.width = iw; canvas.height = ih;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0);
      paintStrokes(ctx, iw, ih, strokes);
      return canvas;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(crop.w * iw));
    canvas.height = Math.max(1, Math.round(crop.h * ih));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(
      img,
      crop.x * iw,
      crop.y * ih,
      crop.w * iw,
      crop.h * ih,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    return canvas;
  };

  const tabLabel =
    tab === "crop"
      ? "裁剪"
      : tab === "upscale"
        ? "超清"
        : tab === "text"
          ? "文字"
          : tab === "paint"
            ? "涂抹"
            : tab === "inpaint"
              ? "局部重绘"
              : "标注";

  /** Text/shape tab: save independent card layers. The stored image
   *  is untouched; PNG export merges the layers at download time. */
  const saveEditorLayers = async (mode: "self" | "new") => {
    if (busy) return;
    const overlays: OverlayLayer[] = [
      ...shapeLayers,
      ...textLayers.map((l, i) => ({
        ...overlayDefaults("text"),
        id: l.overlayId ?? `ov-${Date.now().toString(36)}-${i}`,
        type: "text" as const,
        name: l.name ?? `文字 ${i + 1}`,
        text: l.text,
        x: l.x,
        y: l.y,
        size: l.size,
        color: l.color,
        bold: l.bold,
        align: l.align,
        bg: l.bg,
        textStroke: l.stroke,
        font: l.font ?? "sans",
        curve: l.curve ?? 0,
        blend: l.blend ?? "normal",
        shadow: l.shadow ?? 0,
        strokeTextColor: l.strokeTextColor ?? "",
        strokeTextWidth: l.strokeTextWidth ?? 0,
        opacity: l.opacity ?? 1,
        hidden: l.hidden ?? false,
        locked: l.locked ?? false,
      })),
    ];
    if (overlays.length > MAX_OVERLAY_LAYERS) {
      props.showNotice(`一张卡最多 ${MAX_OVERLAY_LAYERS} 个添加图层，先删掉不用的`);
      return;
    }
    const serialized = serializeOverlayLayers(overlays);
    if (serialized.length > 3900) {
      props.showNotice("图层内容太多了，先删掉一层或缩短文字再保存");
      return;
    }
    const existingOrder = cardLayersOf(node).map((l) => l.id);
    const kept = existingOrder.filter(
      (id) => !id.startsWith("ov-") || overlays.some((o) => o.id === id),
    );
    const order = [
      ...kept,
      ...overlays.map((o) => o.id).filter((id) => !kept.includes(id)),
    ];
    setBusy(true);
    try {
      if (mode === "self") {
        await api.updateNode({
          id: node.id,
          data: { ...node.data, layers: serialized, layerOrder: JSON.stringify(order) },
        });
        props.invalidate();
        props.showNotice("已保存为独立图层，不烧进原图；在图层面板可再改，导出时自动合并");
      } else {
        const res = await fetch(node.imageUrl ?? "");
        if (!res.ok) throw new Error("fetch failed");
        const blob = await res.blob();
        const { node: created } = await api.createNode({
          boardId: node.boardId,
          kind: "image",
          title: `${node.title || "图片"} · 图层版`.slice(0, 80),
          x: Math.round(node.x + node.w + 48),
          y: Math.round(node.y),
          w: 264,
          h: 330,
          color: "violet",
          data: {
            caption: `由「${node.title || "图片"}」加图层得到`,
            prompt: node.data.prompt ?? "",
            layers: serialized,
            layerOrder: JSON.stringify(order),
          },
        });
        await api.uploadImage({
          nodeId: created.id,
          dataBase64: await blobToBase64(blob),
          mimeType: blob.type || "image/png",
        });
        await api
          .createEdge({ boardId: node.boardId, fromId: node.id, toId: created.id, label: "编辑自" })
          .catch(() => undefined);
        props.invalidate();
        props.onSelectNode(created.id);
        props.showNotice(`已存为新卡「${created.title}」，图层可继续改`);
      }
      props.onClose();
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "保存图层失败，请再试一次");
    } finally {
      setBusy(false);
    }
  };

  const applyImage = async (mode: "self" | "new") => {
    if (busy) return;
    if (tab === "text") {
      await saveEditorLayers(mode);
      return;
    }
    if (tab === "inpaint") {
      if (!img) { props.showNotice("图片还没加载好，稍等一下"); return; }
      if (maskStrokes.length === 0) { props.showNotice("先在图上涂抹要重绘的区域"); return; }
      if (!inpaintText.trim()) { setInpaintError("先写一句这块区域要变成什么，再点应用"); return; }
      setBusy(true);
      try {
        props.showNotice("局部重绘生成中，只替换涂抹区域…");
        const gen = await api.generateFromCard({
          sourceNodeId: node.id,
          instruction: `局部重绘：${inpaintText.trim()}，其余部分与原图完全一致`,
          orientation: iw >= ih ? "landscape" : "portrait",
          reference: await referencePayloadFor(node),
          titleOverride: `${node.title || "图片"} · 局部重绘候选`,
        });
        const genUrl = gen.node.imageUrl;
        if (!genUrl) throw new Error("生成图还没回来");
        const res = await fetch(genUrl);
        if (!res.ok) throw new Error("生成图加载失败");
        const genBlob = await res.blob();
        const genObjUrl = URL.createObjectURL(genBlob);
        try {
          const genImg = await loadImageElement(genObjUrl);
          const canvas = document.createElement("canvas");
          canvas.width = iw; canvas.height = ih;
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("画布处理失败");
          ctx.drawImage(img, 0, 0);
          // Generated layer clipped to the painted mask (feathered).
          const layer = document.createElement("canvas");
          layer.width = iw; layer.height = ih;
          const lctx = layer.getContext("2d");
          if (!lctx) throw new Error("画布处理失败");
          lctx.drawImage(genImg, 0, 0, iw, ih);
          const mask = document.createElement("canvas");
          mask.width = iw; mask.height = ih;
          const mctx = mask.getContext("2d");
          if (!mctx) throw new Error("画布处理失败");
          paintStrokes(mctx, iw, ih, maskStrokes, true);
          lctx.globalCompositeOperation = "destination-in";
          try { lctx.filter = "blur(6px)"; } catch { /* older WebView: hard edge */ }
          lctx.drawImage(mask, 0, 0);
          ctx.drawImage(layer, 0, 0);
          const upload = await canvasToUpload(canvas);
          if (mode === "self") {
            await api.uploadImage({ nodeId: node.id, ...upload });
            props.invalidate();
            props.showNotice("局部重绘好了，只换了涂抹区域");
          } else {
            const { node: created } = await api.createNode({
              boardId: node.boardId, kind: "image",
              title: `${node.title || "图片"} · 局部重绘版`.slice(0, 80),
              x: Math.round(node.x + node.w + 48), y: Math.round(node.y),
              w: 264, h: 330, color: "violet",
              data: { caption: `由「${node.title || "图片"}」局部重绘得到：${inpaintText.trim()}`, prompt: node.data.prompt ?? "" },
            });
            await api.uploadImage({ nodeId: created.id, ...upload });
            await api.createEdge({ boardId: node.boardId, fromId: node.id, toId: created.id, label: "编辑自" }).catch(() => undefined);
            props.invalidate();
            props.onSelectNode(created.id);
            props.showNotice(`局部重绘好了，已存为新卡「${created.title}」`);
          }
          props.onClose();
        } finally {
          URL.revokeObjectURL(genObjUrl);
        }
      } catch (e) {
        props.showNotice(e instanceof Error ? e.message : "局部重绘失败，请再试一次");
      } finally {
        setBusy(false);
      }
      return;
    }
    const canvas = buildCanvas();
    if (!canvas) {
      props.showNotice("图片还没加载好，稍等一下");
      return;
    }
    setBusy(true);
    try {
      const upload = await canvasToUpload(canvas);
      if (mode === "self") {
        await api.uploadImage({ nodeId: node.id, ...upload });
        props.invalidate();
        props.showNotice(tab === "upscale" ? "已超清并应用到本卡" : `已${tabLabel}并应用到本卡`);
      } else {
        const { node: created } = await api.createNode({
          boardId: node.boardId,
          kind: "image",
          title: `${node.title || "图片"} · ${tabLabel}版`.slice(0, 80),
          x: Math.round(node.x + node.w + 48),
          y: Math.round(node.y),
          w: 264,
          h: 330,
          color: "violet",
          data: {
            caption: `由「${node.title || "图片"}」${tabLabel}得到`,
            prompt: node.data.prompt ?? "",
          },
        });
        await api.uploadImage({ nodeId: created.id, ...upload });
        await api
          .createEdge({
            boardId: node.boardId,
            fromId: node.id,
            toId: created.id,
            label: "编辑自",
          })
          .catch(() => undefined);
        props.invalidate();
        props.onSelectNode(created.id);
        props.showNotice(`已存为新卡「${created.title}」`);
      }
      props.onClose();
    } catch (e) {
      props.showNotice(
        e instanceof Error ? e.message : "保存图片失败，请再试一次",
      );
    } finally {
      setBusy(false);
    }
  };

  const saveAnnotations = async (makeComment: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      await api.updateNode({
        id: node.id,
        data: { ...node.data, annotations: JSON.stringify(annotations) },
      });
      if (makeComment && annotations.length > 0) {
        const text = annotations
          .map(
            (a, i) =>
              `${i + 1}. ${a.note.trim() || "圈住的地方要改（位置见图片标注）"}`,
          )
          .join("\n");
        const { node: created } = await api.createNode({
          boardId: node.boardId,
          kind: "comment",
          title: `图片标注：${node.title || "未命名"}`.slice(0, 80),
          x: Math.round(node.x + node.w + 48),
          y: Math.round(node.y),
          w: 256,
          h: 210,
          color: "rose",
          data: { status: "open", text },
        });
        await api
          .createEdge({
            boardId: node.boardId,
            fromId: created.id,
            toId: node.id,
            label: "批注",
          })
          .catch(() => undefined);
      }
      props.invalidate();
      props.showNotice(
        annotations.length > 0
          ? `已保存 ${annotations.length} 处标注${makeComment ? "，批注卡已连上" : ""}`
          : "标注已清除",
      );
      props.onClose();
    } catch {
      props.showNotice("保存标注失败，请再试一次");
    } finally {
      setBusy(false);
    }
  };

  const tabs = [
    ["crop", "裁剪", Crop],
    ["text", "文字", Type],
    ["paint", "涂抹", Paintbrush],
    ["inpaint", "重绘", Sparkles],
    ["annotate", "圈注", PenLine],
  ] as const;

  return (
    <DialogShell onClose={props.onClose}>
      <div
        role="dialog"
        aria-label={`${upscaleOnly ? "超清" : "编辑图片"}：${node.title || "未命名"}`}
        className="glass-panel dialog-in max-h-[92%] w-full max-w-xl overflow-y-auto rounded-t-[24px] px-5 pb-safe-offset-5 pt-5 sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold tracking-tight">
              {upscaleOnly ? "超清" : "编辑图片"} · {node.title || "未命名"}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--dim)]">
              {img
                ? `${iw} × ${ih}${upscaleOnly ? ` → ${Math.min(4096, iw * 2)} × ${Math.min(4096, ih * 2)}` : ""}`
                : loadError
                  ? "图片加载失败，关掉重试"
                  : "图片加载中…"}
              {props.locked ? " · 已锁定，只能存为新卡" : ""}
            </p>
          </div>
          <IconButton
            type="button"
            aria-label={upscaleOnly ? "关闭超清" : "关闭图片编辑"}
            onClick={props.onClose}
            variant="plain"
          >
            <X size={18} />
          </IconButton>
        </div>

        {!upscaleOnly && (
        <div className="mt-3 flex gap-1.5" role="tablist" aria-label="图片编辑工具">
          {tabs.map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              aria-label={label}
              onClick={() => setTab(key)}
              className={`flex flex-1 items-center justify-center gap-1 rounded-full px-2 py-2 text-[13px] font-medium ${
                tab === key
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "bg-[var(--surface-2)]"
              }`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
        )}

        <div
          ref={stageRef}
          className="relative mt-3 h-[50vh] overflow-hidden rounded-2xl sm:h-[54vh]"
          style={{
            background:
              "repeating-conic-gradient(var(--surface-2) 0% 25%, var(--surface) 0% 50%) 0 0 / 20px 20px",
          }}
        >
          {img && (
            <>
              <img
                src={img.src}
                alt={`${node.title || "图片"}编辑预览`}
                draggable={false}
                className="absolute"
                style={{
                  left: rect.x,
                  top: rect.y,
                  width: rect.w,
                  height: rect.h,
                }}
              />
              <div
                aria-label={
                  tab === "crop"
                    ? "裁剪区域，拖动移动，拖右下角缩放"
                    : tab === "annotate"
                      ? "在图片上拖动画圈标注"
                      : tab === "text"
                        ? "点图片任意位置加文字，拖动文字移动"
                        : tab === "paint"
                          ? "在图片上涂抹画笔"
                          : tab === "inpaint"
                            ? "涂抹要局部重绘的区域"
                            : "图片预览"
                }
                className="no-touch-action absolute"
                style={{
                  left: rect.x,
                  top: rect.y,
                  width: rect.w,
                  height: rect.h,
                  cursor:
                    tab === "crop" || tab === "annotate" || tab === "text" || tab === "paint" || tab === "inpaint"
                      ? "crosshair"
                      : "default",
                }}
                onPointerDown={onStagePointerDown}
                onPointerMove={onStagePointerMove}
                onPointerUp={onStagePointerUp}
                onPointerCancel={onStagePointerUp}
              >
        
        {(tab === "paint" || tab === "inpaint") && (
          <div className="mt-3 space-y-2.5">
            {tab === "inpaint" && (
              <input
                aria-label="局部重绘要求"
                value={inpaintText}
                onChange={(e) => { setInpaintText(e.target.value); setInpaintError(""); }}
                placeholder="涂抹区域要变成什么，如：换成一顶红色帽子"
                className="w-full rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]"
              />
            )}
            {tab === "inpaint" && inpaintError && (
              <p role="alert" className="text-xs font-medium text-[var(--danger)]">{inpaintError}</p>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              {tab === "paint" && TEXT_COLORS.map((hex) => (
                <button key={hex} type="button" aria-label={`画笔颜色 ${hex}`} aria-pressed={brushColor === hex && !brushErase}
                  onClick={() => { setBrushColor(hex); setBrushErase(false); }}
                  className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                  style={{ background: hex, borderColor: brushColor === hex && !brushErase ? "var(--text)" : "var(--border)" }} />
              ))}
              {tab === "paint" && (
                <button type="button" aria-label="橡皮擦涂抹" aria-pressed={brushErase} onClick={() => setBrushErase((v) => !v)}
                  className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px] font-medium ${brushErase ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}>
                  <Eraser size={14} /> 橡皮
                </button>
              )}
              <button type="button" aria-label="撤销最后一笔" disabled={(tab === "paint" ? strokes : maskStrokes).length === 0}
                onClick={() => tab === "paint" ? setStrokes((prev) => prev.slice(0, -1)) : setMaskStrokes((prev) => prev.slice(0, -1))}
                className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] font-medium disabled:opacity-40">撤销一笔</button>
              <button type="button" aria-label="清空全部涂抹" disabled={(tab === "paint" ? strokes : maskStrokes).length === 0}
                onClick={() => tab === "paint" ? setStrokes([]) : setMaskStrokes([])}
                className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] font-medium disabled:opacity-40">清空</button>
            </div>
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
              <span className="w-14 shrink-0">笔粗细</span>
              <input type="range" aria-label="画笔粗细" min={0.008} max={0.12} step={0.004} value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))} className="min-w-0 flex-1" />
            </label>
            <p className="text-xs leading-relaxed text-[var(--dim)]">
              {tab === "paint" ? "在图上直接涂抹，应用后烧进图片（原图留在生成历史/回收站可找回时请先存新卡）。" : "先涂抹要改的区域，再写要求点应用：AI 带原图参考生成，只把涂抹区域换掉，其余像素不动。"}
            </p>
          </div>
        )}

        {tab === "crop" && (
                  <div
                    aria-hidden="true"
                    className="absolute border-2 border-[var(--accent)]"
                    style={{
                      left: `${crop.x * 100}%`,
                      top: `${crop.y * 100}%`,
                      width: `${crop.w * 100}%`,
                      height: `${crop.h * 100}%`,
                      boxShadow: "0 0 0 9999px rgba(0,0,0,0.45)",
                    }}
                  >
                    <span className="absolute -bottom-2 -right-2 h-5 w-5 rounded-full border-2 border-white bg-[var(--accent)]" />
                  </div>
                )}
                {tab === "text" &&
                  shapeLayers
                    .filter((l) => !l.hidden)
                    .map((layer) => (
                      <div
                        key={layer.id}
                        role="button"
                        aria-label={`图形层「${layer.name}」，拖动移动`}
                        tabIndex={0}
                        className="no-touch-action absolute cursor-move"
                        style={{
                          left: `${layer.x * 100}%`,
                          top: `${layer.y * 100}%`,
                          width: `${layer.w * 100}%`,
                          height: `${layer.h * 100}%`,
                          transform: "translate(-50%, -50%)",
                          opacity: layer.opacity,
                          outline:
                            layer.id === selectedShapeId
                              ? "1.5px dashed var(--accent)"
                              : "none",
                          outlineOffset: 3,
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedShapeId(layer.id);
                          setSelectedLayerId(null);
                          const { fx, fy } = toFraction(e);
                          shapeDragRef.current = {
                            id: layer.id,
                            dx: layer.x - fx,
                            dy: layer.y - fy,
                          };
                          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                        }}
                        onPointerMove={(e) => {
                          const drag = shapeDragRef.current;
                          if (!drag || drag.id !== layer.id) return;
                          const { fx, fy } = toFraction(e);
                          setShapeLayers((prev) =>
                            prev.map((l) =>
                              l.id === layer.id
                                ? { ...l, x: clamp(fx + drag.dx, 0, 1), y: clamp(fy + drag.dy, 0, 1) }
                                : l,
                            ),
                          );
                        }}
                        onPointerUp={() => { shapeDragRef.current = null; }}
                        onPointerCancel={() => { shapeDragRef.current = null; }}
                      >
                        <OverlayShapeSvg layer={layer} wPx={layer.w * rect.w} hPx={layer.h * rect.h} />
                      </div>
                    ))}
                {tab === "text" &&
                  textLayers.map((layer) => {
                    const fontPx = Math.max(10, layer.size * rect.w);
                    return (
                      <div
                        key={layer.id}
                        role="button"
                        aria-label={`文字「${layer.text || "空"}」，拖动移动`}
                        tabIndex={0}
                        className="no-touch-action absolute cursor-move whitespace-pre-wrap break-words"
                        style={{
                          left: `${layer.x * 100}%`,
                          top: `${layer.y * 100}%`,
                          transform:
                            layer.align === "left"
                              ? "translate(0, -50%)"
                              : layer.align === "right"
                                ? "translate(-100%, -50%)"
                                : "translate(-50%, -50%)",
                          maxWidth: "92%",
                          padding: layer.bg
                            ? `${fontPx * 0.28}px ${fontPx * 0.45}px`
                            : 0,
                          borderRadius: fontPx * 0.32,
                          background: layer.bg
                            ? hexToRgba(
                                layer.bg,
                                layer.bg === "#f96302" ? 0.92 : 0.55,
                              )
                            : "transparent",
                          color: layer.color,
                          fontSize: fontPx,
                          fontFamily: fontPresetOf(layer.font).family,
                          fontWeight: layer.bold ? 700 : 400,
                          lineHeight: TEXT_LINE_HEIGHT,
                          textAlign: layer.align,
                          textShadow: layer.stroke
                            ? textStrokeShadow(layer.color, fontPx)
                            : undefined,
                          outline:
                            layer.id === selectedLayerId
                              ? "1.5px dashed var(--accent)"
                              : "none",
                          outlineOffset: 3,
                        }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedLayerId(layer.id);
                          const { fx, fy } = toFraction(e);
                          layerDragRef.current = {
                            id: layer.id,
                            dx: layer.x - fx,
                            dy: layer.y - fy,
                          };
                          (e.currentTarget as HTMLDivElement).setPointerCapture(
                            e.pointerId,
                          );
                        }}
                        onPointerMove={(e) => {
                          const drag = layerDragRef.current;
                          if (!drag || drag.id !== layer.id) return;
                          const { fx, fy } = toFraction(e);
                          patchLayer(layer.id, {
                            x: clamp(fx + drag.dx, 0, 1),
                            y: clamp(fy + drag.dy, 0, 1),
                          });
                        }}
                        onPointerUp={() => {
                          layerDragRef.current = null;
                        }}
                        onPointerCancel={() => {
                          layerDragRef.current = null;
                        }}
                      >
                        {layer.text || "输入文字"}
                      </div>
                    );
                  })}
                {(tab === "paint" || tab === "inpaint") && (
                  <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                    {(tab === "paint" ? strokes : maskStrokes).map((stroke, i) => (
                      <polyline
                        key={i}
                        points={stroke.points.map((pt) => `${pt.x * 100},${pt.y * 100}`).join(" ")}
                        fill="none"
                        stroke={tab === "inpaint" ? "rgba(249,99,2,0.55)" : stroke.erase ? "rgba(255,255,255,0.6)" : stroke.color}
                        strokeWidth={Math.max(0.6, stroke.size * 100)}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                        style={{ strokeWidth: Math.max(2, stroke.size * rect.w) }}
                      />
                    ))}
                  </svg>
                )}
                {tab === "annotate" &&
                  [...annotations, ...(draft ? [draft] : [])].map((a, i) => (
                    <div
                      key={i}
                      aria-hidden="true"
                      className="absolute rounded-[50%] border-2 border-rose-500"
                      style={{
                        left: `${a.x * 100}%`,
                        top: `${a.y * 100}%`,
                        width: `${a.w * 100}%`,
                        height: `${a.h * 100}%`,
                        boxShadow: "0 0 0 1.5px rgba(255,255,255,0.85)",
                      }}
                    >
                      <span className="absolute -left-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[11px] font-semibold text-white">
                        {i + 1}
                      </span>
                    </div>
                  ))}
              </div>
            </>
          )}
          {!img && (
            <p className="flex h-full items-center justify-center gap-2 text-sm text-[var(--dim)]">
              {loadError ? (
                "图片加载失败"
              ) : (
                <>
                  <Spinner size={16} /> 加载图片中…
                </>
              )}
            </p>
          )}
        </div>

        {tab === "text" && (
          <div className="mt-3">
            <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-[var(--dim)]">添加图形层</span>
              {SHAPE_TYPES.slice(0, 4).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  aria-label={`添加${t.label}图形层`}
                  onClick={() => {
                    if (shapeLayers.length + textLayers.length >= MAX_OVERLAY_LAYERS) {
                      props.showNotice(`一张卡最多 ${MAX_OVERLAY_LAYERS} 个添加图层`);
                      return;
                    }
                    const layer = {
                      ...newOverlayLayer("shape", shapeLayers.length + textLayers.length),
                      shapeType: t.key,
                    };
                    setShapeLayers((prev) => [...prev, layer]);
                    setSelectedShapeId(layer.id);
                    setSelectedLayerId(null);
                  }}
                  className="flex h-8 items-center rounded-full bg-[var(--surface-2)] px-2.5 text-xs font-medium"
                >
                  {t.label}
                </button>
              ))}
            </div>
            {selectedShapeId && shapeLayers.some((l) => l.id === selectedShapeId) && (
              <div className="mb-2.5 space-y-2">
                <p className="text-xs font-medium text-[var(--dim)]">图形填充颜色（拖动图形移动位置）</p>
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <LayerSwatches
                      label="图形层填充颜色"
                      value={shapeLayers.find((l) => l.id === selectedShapeId)?.fill ?? ""}
                      noneLabel="无填充"
                      onPick={(color) =>
                        setShapeLayers((prev) =>
                          prev.map((l) => (l.id === selectedShapeId ? { ...l, fill: color } : l)),
                        )
                      }
                    />
                  </div>
                  <button
                    type="button"
                    aria-label="删除这个图形层"
                    onClick={() => {
                      setShapeLayers((prev) => prev.filter((l) => l.id !== selectedShapeId));
                      setSelectedShapeId(null);
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--danger)] hover:bg-[var(--surface-2)]"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            )}
            {!selectedLayer ? (
              <p className="text-xs text-[var(--dim)]">
                点图片任意位置加字，拖动文字或图形移动位置。保存后是独立图层，不烧进原图，导出时自动合并。
              </p>
            ) : (
              <>
                <div className="flex items-start gap-1.5">
                  <textarea
                    aria-label="图片文字内容"
                    rows={2}
                    value={selectedLayer.text}
                    placeholder="输入文字，支持换行"
                    onChange={(e) =>
                      patchLayer(selectedLayer.id, { text: e.target.value })
                    }
                    className="min-w-0 flex-1 resize-none rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]"
                  />
                  <button
                    type="button"
                    aria-label="删除这段文字"
                    onClick={() => {
                      setTextLayers((prev) =>
                        prev.filter((l) => l.id !== selectedLayer.id),
                      );
                      setSelectedLayerId(null);
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--danger)] hover:bg-[var(--surface-2)]"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {IMAGE_TEXT_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      aria-label={`套用${preset.label}预设`}
                      onClick={() =>
                        patchLayer(selectedLayer.id, { ...preset.style })
                      }
                      className="rounded-full bg-[var(--surface-2)] px-3.5 py-1.5 text-[13px] font-medium"
                    >
                      {preset.label}
                    </button>
                  ))}
                  <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[var(--border)]" />
                  <button
                    type="button"
                    aria-label={selectedLayer.bold ? "取消加粗" : "加粗"}
                    aria-pressed={selectedLayer.bold}
                    onClick={() =>
                      patchLayer(selectedLayer.id, {
                        bold: !selectedLayer.bold,
                      })
                    }
                    className={`flex h-9 w-9 items-center justify-center rounded-full ${
                      selectedLayer.bold
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface-2)]"
                    }`}
                  >
                    <Bold size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={selectedLayer.stroke ? "关闭描边" : "开启描边"}
                    aria-pressed={selectedLayer.stroke}
                    onClick={() =>
                      patchLayer(selectedLayer.id, {
                        stroke: !selectedLayer.stroke,
                      })
                    }
                    className={`rounded-full px-3.5 py-2 text-[13px] font-medium ${
                      selectedLayer.stroke
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface-2)]"
                    }`}
                  >
                    描边
                  </button>
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    大小
                  </span>
                  <input
                    type="range"
                    aria-label="文字大小"
                    min={0.02}
                    max={0.18}
                    step={0.002}
                    value={selectedLayer.size}
                    onChange={(e) =>
                      patchLayer(selectedLayer.id, {
                        size: Number(e.target.value),
                      })
                    }
                    className="min-w-0 flex-1"
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="文字字体">
                  {FONT_PRESETS.map((f) => (
                    <button key={f.key} type="button" aria-label={`字体：${f.label}`} aria-pressed={(selectedLayer.font ?? "sans") === f.key}
                      onClick={() => patchLayer(selectedLayer.id, { font: f.key })}
                      className={`rounded-full px-3 py-1.5 text-[13px] font-medium ${(selectedLayer.font ?? "sans") === f.key ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                      style={{ fontFamily: f.family }}>{f.label}</button>
                  ))}
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">弯曲</span>
                  <input type="range" aria-label="文字弯曲程度" min={-100} max={100} step={5} value={selectedLayer.curve ?? 0}
                    onChange={(e) => patchLayer(selectedLayer.id, { curve: Number(e.target.value) })} className="min-w-0 flex-1" />
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    颜色
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {TEXT_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`文字颜色 ${hex}`}
                        aria-pressed={selectedLayer.color === hex}
                        onClick={() =>
                          patchLayer(selectedLayer.id, { color: hex })
                        }
                        className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                        style={{
                          background: hex,
                          borderColor:
                            selectedLayer.color === hex
                              ? "var(--text)"
                              : "var(--border)",
                        }}
                      />
                    ))}
                    <label
                      className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border)] text-[11px] text-white"
                      title="自定义文字颜色"
                      style={{
                        background:
                          "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)",
                      }}
                    >
                      +
                      <input
                        type="color"
                        aria-label="自定义文字颜色"
                        className="absolute inset-0 cursor-pointer opacity-0"
                        value={selectedLayer.color}
                        onChange={(e) =>
                          patchLayer(selectedLayer.id, {
                            color: e.target.value,
                          })
                        }
                      />
                    </label>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                    背景
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="无背景"
                      aria-pressed={!selectedLayer.bg}
                      onClick={() =>
                        patchLayer(selectedLayer.id, { bg: "" })
                      }
                      className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                      style={{
                        background:
                          "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)",
                        borderColor: !selectedLayer.bg
                          ? "var(--text)"
                          : "var(--border)",
                      }}
                    />
                    {TEXT_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`背景色 ${hex}`}
                        aria-pressed={selectedLayer.bg === hex}
                        onClick={() =>
                          patchLayer(selectedLayer.id, { bg: hex })
                        }
                        className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                        style={{
                          background: hex,
                          borderColor:
                            selectedLayer.bg === hex
                              ? "var(--text)"
                              : "var(--border)",
                        }}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {tab === "crop" && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-[var(--dim)]">比例</span>
            {(
              [
                [null, "自由"],
                [1, "1:1"],
                [0.75, "3:4"],
                [4 / 3, "4:3"],
                [16 / 9, "16:9"],
              ] as [number | null, string][]
            ).map(([value, label]) => (
              <button
                key={label}
                type="button"
                aria-label={`裁剪比例 ${label}`}
                aria-pressed={aspect === value}
                onClick={() => {
                  setAspect(value);
                  if (value && iw > 0 && ih > 0) {
                    setCrop((c) => ({
                      ...c,
                      h: clamp((c.w * iw) / (value * ih), 0.03, 1 - c.y),
                    }));
                  }
                }}
                className={`rounded-full px-3 py-1.5 text-[13px] font-medium ${
                  aspect === value
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "bg-[var(--surface-2)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}


        {tab === "annotate" && (
          <div className="mt-3">
            {annotations.length === 0 ? (
              <p className="text-xs text-[var(--dim)]">
                在图上拖一圈，再写意见。
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5">
                {annotations.map((a, i) => (
                  <li key={i} className="flex items-center gap-1.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-rose-500 text-[11px] font-semibold text-white">
                      {i + 1}
                    </span>
                    <input
                      aria-label={`标注 ${i + 1} 的意见`}
                      className="min-w-0 flex-1 rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]"
                      value={a.note}
                      placeholder="这里要改什么，如：手太长了，改短"
                      onChange={(e) =>
                        setAnnotations((prev) =>
                          prev.map((x, j) =>
                            j === i ? { ...x, note: e.target.value } : x,
                          ),
                        )
                      }
                    />
                    <button
                      type="button"
                      aria-label={`删除标注 ${i + 1}`}
                      onClick={() =>
                        setAnnotations((prev) =>
                          prev.filter((_, j) => j !== i),
                        )
                      }
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--danger)] hover:bg-[var(--surface-2)]"
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {tab === "annotate" ? (
            <>
              <button
                type="button"
                aria-label="应用标注"
                disabled={busy || !img}
                onClick={() => void saveAnnotations(false)}
                className="flex-1 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
              >
                {busy ? "保存中…" : "应用"}
              </button>
              <button
                type="button"
                aria-label="保存标注并生成批注卡"
                disabled={busy || !img || annotations.length === 0}
                onClick={() => void saveAnnotations(true)}
                className="flex-1 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium disabled:opacity-50"
              >
                生成批注卡
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                aria-label={tab === "text" ? "保存文字和图形图层到本卡" : `应用${tabLabel}到本卡`}
                disabled={!img || busy || props.locked}
                title={props.locked ? "已锁定，先解锁或存为新卡" : undefined}
                onClick={() => void applyImage("self")}
                className="flex-1 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
              >
                {busy ? "保存中…" : props.locked ? "已锁定" : tab === "text" ? "保存图层" : "应用"}
              </button>
              <button
                type="button"
                aria-label="把编辑结果存为新卡"
                disabled={!img || busy}
                onClick={() => void applyImage("new")}
                className="flex-1 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium disabled:opacity-50"
              >
                存为新卡
              </button>
            </>
          )}
        </div>
      </div>
    </DialogShell>
  );
}

// ---- Single-image PNG export with fine cutout ----
// One card -> one PNG: original (with background) or transparent
// (fine cutout). The transparent mode previews the edge on checker /
// dark / light backgrounds before download, with feather / shrink /
// decontamination sliders and an erase/restore brush for local
// repair. Brush edits live in an override layer, so moving a slider
// recomputes the cutout without losing the repair work.

function CutoutSlider(props: {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-xs font-medium text-[var(--dim)]">
      <span className="w-[76px] shrink-0">
        {props.label} {props.valueLabel}
      </span>
      <input
        aria-label={props.label}
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="min-w-0 flex-1"
      />
    </label>
  );
}

function PngExportDialog(props: {
  node: CanvasNode;
  canSave: boolean;
  initialMode?: "transparent" | "original";
  onClose: () => void;
  showNotice: (t: string) => void;
  invalidate: () => void;
  onSelectNode: (id: number) => void;
  onLog: (action: string, detail: string) => void;
}) {
  const { node } = props;
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [mode, setMode] = useState<"transparent" | "original">(
    props.initialMode ?? "transparent",
  );
  const [size, setSize] = useState<number | null>(null);
  const [tolerance, setTolerance] = useState<number | null>(null);
  const [feather, setFeather] = useState(CUTOUT_DEFAULTS.feather);
  const [shrink, setShrink] = useState(CUTOUT_DEFAULTS.shrink);
  const [decontam, setDecontam] = useState(100);
  const [stripOutline, setStripOutline] = useState(
    CUTOUT_DEFAULTS.stripOutline,
  );
  const [trim, setTrim] = useState(true);
  const [brushTool, setBrushTool] = useState<"none" | "erase" | "restore">(
    "none",
  );
  const [brushSize, setBrushSize] = useState(56);
  // Dark preview by default: a leftover white ring is obvious on it.
  const [previewBg, setPreviewBg] = useState<"checker" | "dark" | "light">(
    "dark",
  );
  const [zoom, setZoom] = useState<"fit" | 1 | 2>("fit");
  const [computing, setComputing] = useState(false);
  const [busy, setBusy] = useState<"download" | "save" | null>(null);
  const [result, setResult] = useState<CutoutResult | null>(null);
  const [hasPaint, setHasPaint] = useState(false);
  const [cursor, setCursor] = useState<{
    x: number;
    y: number;
    d: number;
  } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageDataRef = useRef<ImageData | null>(null);
  const overrideRef = useRef<Float32Array | null>(null);
  const paintingRef = useRef<{ x: number; y: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let objectUrl = "";
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(node.imageUrl ?? "");
        if (!res.ok) throw new Error("fetch failed");
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        const el = await loadImageElement(objectUrl);
        if (!cancelled) setImg(el);
      } catch {
        if (!cancelled) setLoadError(true);
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [node.imageUrl]);

  useEffect(() => {
    if (!img || mode !== "transparent") return;
    setComputing(true);
    const timer = window.setTimeout(() => {
      const res = computeCutout(img, {
        tolerance: tolerance ?? -1,
        feather,
        shrink,
        decontaminate: decontam / 100,
        stripOutline,
      });
      if (
        !overrideRef.current ||
        overrideRef.current.length !== res.width * res.height
      ) {
        overrideRef.current = new Float32Array(res.width * res.height).fill(
          -1,
        );
        setHasPaint(false);
      }
      setResult(res);
      setComputing(false);
    }, 160);
    return () => window.clearTimeout(timer);
  }, [img, mode, tolerance, feather, shrink, decontam, stripOutline]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!result || !canvas || mode !== "transparent") return;
    canvas.width = result.width;
    canvas.height = result.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const imageData = ctx.createImageData(result.width, result.height);
    writeCutoutPixels(
      imageData.data,
      result,
      overrideRef.current,
      0,
      0,
      result.width,
      result.height,
    );
    ctx.putImageData(imageData, 0, 0);
    imageDataRef.current = imageData;
  }, [result, mode]);

  const paintAt = (cx: number, cy: number) => {
    const res = result;
    const override = overrideRef.current;
    const canvas = canvasRef.current;
    const imageData = imageDataRef.current;
    if (!res || !override || !canvas || !imageData) return;
    const target = brushTool === "erase" ? 0 : 1;
    const radius = brushSize / 2;
    const x0 = Math.max(0, Math.floor(cx - radius - 1));
    const y0 = Math.max(0, Math.floor(cy - radius - 1));
    const x1 = Math.min(res.width, Math.ceil(cx + radius + 1));
    const y1 = Math.min(res.height, Math.ceil(cy + radius + 1));
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > radius) continue;
        let falloff =
          d <= radius * 0.55
            ? 1
            : 1 - (d - radius * 0.55) / Math.max(1, radius * 0.45);
        falloff = falloff * falloff * (3 - 2 * falloff);
        const idx = y * res.width + x;
        const painted = override[idx] ?? -1;
        const current = painted >= 0 ? painted : (res.alpha[idx] ?? 0);
        override[idx] = current + (target - current) * falloff;
      }
    }
    writeCutoutPixels(imageData.data, res, override, x0, y0, x1, y1);
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.putImageData(imageData, 0, 0, x0, y0, x1 - x0, y1 - y0);
    if (!hasPaint) setHasPaint(true);
  };

  const paintTo = (x: number, y: number) => {
    const last = paintingRef.current;
    if (!last) {
      paintAt(x, y);
    } else {
      const distance = Math.hypot(x - last.x, y - last.y);
      const steps = Math.max(1, Math.ceil(distance / Math.max(4, brushSize / 5)));
      for (let i = 1; i <= steps; i++) {
        paintAt(last.x + ((x - last.x) * i) / steps, last.y + ((y - last.y) * i) / steps);
      }
    }
    paintingRef.current = { x, y };
  };

  const pointerInfo = (e: ReactPointerEvent<HTMLDivElement>) => {
    const wrap = wrapRef.current;
    if (!wrap || !result) return null;
    const rect = wrap.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      imageX: ((e.clientX - rect.left) / rect.width) * result.width,
      imageY: ((e.clientY - rect.top) / rect.height) * result.height,
      cssX: e.clientX - rect.left,
      cssY: e.clientY - rect.top,
      brushCss: (brushSize / result.width) * rect.width,
    };
  };

  const brushActive = mode === "transparent" && brushTool !== "none" && !!result;

  const buildExportCanvas = (ignoreSize = false): HTMLCanvasElement | null => {
    if (!img) return null;
    const longEdge = ignoreSize ? null : size;
    if (mode === "original") {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      if (!cardLayerOf(node, "image")?.hidden) {
        ctx.globalAlpha = cardLayerOf(node, "image")?.opacity ?? 1;
        ctx.drawImage(img, 0, 0);
        ctx.globalAlpha = 1;
      }
      // Added text/shape layers merge here, at export only.
      drawOverlaysOnCanvas(ctx, node, 0, 0, canvas.width, canvas.height);
      return resizeCanvasToLongEdge(canvas, longEdge);
    }
    if (!result) return null;
    let canvas = cutoutToCanvas(result, overrideRef.current);
    const octx = canvas.getContext("2d");
    if (octx) drawOverlaysOnCanvas(octx, node, 0, 0, canvas.width, canvas.height);
    if (trim) {
      const bbox = cutoutBBox(result, overrideRef.current);
      if (bbox) canvas = cropCanvas(canvas, bbox, 8);
    }
    return resizeCanvasToLongEdge(canvas, longEdge);
  };

  const filename = `${sanitizeFileBase(node.title || KIND_META[node.kind].label, "图片")}${mode === "transparent" ? "-透明" : ""}${size ? `-${size}` : ""}.png`;

  const download = async () => {
    if (busy) return;
    const canvas = buildExportCanvas();
    if (!canvas) {
      props.showNotice("图片还没处理好，稍等一下");
      return;
    }
    const target = await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      props.showNotice(saveNoticeText({ status: "cancelled", filename }));
      return;
    }
    setBusy("download");
    try {
      const blob = await canvasToPngBlob(canvas);
      if (!blob) throw new Error("png failed");
      const result = await saveBlob(blob, filename, target);
      props.onLog("导出单张PNG", result.filename);
      props.showNotice(
        saveNoticeText(result, `${canvas.width} × ${canvas.height}`),
      );
    } catch {
      props.showNotice("导出 PNG 失败，请再试一次");
    } finally {
      setBusy(null);
    }
  };

  const saveAsCard = async () => {
    if (busy) return;
    const canvas = buildExportCanvas(true);
    if (!canvas) {
      props.showNotice("图片还没处理好，稍等一下");
      return;
    }
    setBusy("save");
    try {
      const upload = await canvasToUpload(canvas);
      const { node: created } = await api.createNode({
        boardId: node.boardId,
        kind: "image",
        title: `${node.title || "图片"} · 透明版`.slice(0, 80),
        x: Math.round(node.x + node.w + 48),
        y: Math.round(node.y),
        w: 264,
        h: 330,
        color: "violet",
        data: {
          caption: `由「${node.title || "图片"}」精细抠图得到，透明背景`,
          prompt: node.data.prompt ?? "",
        },
      });
      await api.uploadImage({ nodeId: created.id, ...upload });
      await api
        .createEdge({
          boardId: node.boardId,
          fromId: node.id,
          toId: created.id,
          label: "抠图自",
        })
        .catch(() => undefined);
      props.invalidate();
      props.onSelectNode(created.id);
      props.onLog("抠图存为新卡", created.title);
      props.showNotice(`透明版已存为新卡「${created.title}」，原图不动`);
      props.onClose();
    } catch (e) {
      props.showNotice(
        e instanceof Error ? e.message : "保存透明版失败，请再试一次",
      );
    } finally {
      setBusy(null);
    }
  };

  const clearPaint = () => {
    const res = result;
    if (!res) return;
    overrideRef.current = new Float32Array(res.width * res.height).fill(-1);
    setHasPaint(false);
    const canvas = canvasRef.current;
    const imageData = imageDataRef.current;
    if (canvas && imageData) {
      writeCutoutPixels(
        imageData.data,
        res,
        overrideRef.current,
        0,
        0,
        res.width,
        res.height,
      );
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.putImageData(imageData, 0, 0);
    }
  };

  const aspect =
    result && mode === "transparent"
      ? result.width / result.height
      : img
        ? img.naturalWidth / Math.max(1, img.naturalHeight)
        : 1;
  const previewWidth =
    zoom === "fit"
      ? `min(100%, calc(44vh * ${aspect.toFixed(4)}))`
      : `${Math.round((result?.width ?? img?.naturalWidth ?? 320) * zoom)}px`;
  const previewBgStyle =
    previewBg === "checker"
      ? {
          background:
            "repeating-conic-gradient(#d6d6dc 0% 25%, #ffffff 0% 50%) 0 0 / 16px 16px",
        }
      : previewBg === "dark"
        ? { background: "#17171c" }
        : { background: "#ffffff" };

  const segBtn = (active: boolean) =>
    `flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium ${
      active
        ? "bg-[var(--accent)] text-[var(--on-accent)]"
        : "bg-[var(--surface-2)]"
    }`;
  const chipBtn = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-[13px] font-medium ${
      active
        ? "bg-[var(--accent)] text-[var(--on-accent)]"
        : "bg-[var(--surface-2)]"
    }`;

  return (
    <DialogShell onClose={props.onClose}>
      <div
        role="dialog"
        aria-label={`导出 PNG：${node.title || "未命名"}`}
        className="glass-panel dialog-in max-h-[94%] w-full max-w-xl overflow-y-auto rounded-t-[24px] px-5 pb-safe-offset-5 pt-5 sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold tracking-tight">
              导出 PNG · {node.title || "未命名"}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--dim)]">
              {img
                ? `原图 ${img.naturalWidth} × ${img.naturalHeight}`
                : loadError
                  ? "图片加载失败，关掉重试"
                  : "图片加载中…"}
            </p>
          </div>
          <IconButton
            type="button"
            aria-label="关闭导出 PNG"
            onClick={props.onClose}
            variant="plain"
          >
            <X size={18} />
          </IconButton>
        </div>

        <div className="mt-3 flex gap-1.5" role="tablist" aria-label="导出模式">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "transparent"}
            aria-label="透明 PNG 精细抠图"
            onClick={() => setMode("transparent")}
            className={segBtn(mode === "transparent")}
          >
            <ScissorsLineDashed size={15} /> 透明 PNG
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "original"}
            aria-label="原图 PNG 带背景"
            onClick={() => setMode("original")}
            className={segBtn(mode === "original")}
          >
            <ImageIcon size={15} /> 原图 PNG
          </button>
        </div>

        <div
          className="relative mt-3 max-h-[44vh] overflow-auto rounded-2xl"
          style={previewBgStyle}
        >
          <div
            ref={wrapRef}
            className="relative mx-auto"
            style={{ width: previewWidth }}
          >
            {mode === "transparent" ? (
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={`${node.title || "图片"}抠图预览`}
                className="block h-auto w-full"
              />
            ) : img ? (
              <img
                src={img.src}
                alt={`${node.title || "图片"}原图预览`}
                draggable={false}
                className="block h-auto w-full"
              />
            ) : null}
            {brushActive && (
              <div
                role="application"
                aria-label={
                  brushTool === "erase"
                    ? "擦除笔刷，在图上涂抹擦掉残留背景"
                    : "补回笔刷，在图上涂抹补回被误删的主体"
                }
                className="no-touch-action absolute inset-0 cursor-crosshair"
                onPointerDown={(e) => {
                  const info = pointerInfo(e);
                  if (!info) return;
                  (e.currentTarget as HTMLDivElement).setPointerCapture(
                    e.pointerId,
                  );
                  paintingRef.current = null;
                  paintTo(info.imageX, info.imageY);
                }}
                onPointerMove={(e) => {
                  const info = pointerInfo(e);
                  if (!info) return;
                  setCursor({ x: info.cssX, y: info.cssY, d: info.brushCss });
                  if (paintingRef.current) paintTo(info.imageX, info.imageY);
                }}
                onPointerUp={() => {
                  paintingRef.current = null;
                }}
                onPointerCancel={() => {
                  paintingRef.current = null;
                }}
                onPointerLeave={() => setCursor(null)}
              >
                {cursor && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute rounded-full border-2 border-[var(--accent)] bg-[var(--accent-soft)]"
                    style={{
                      left: cursor.x - cursor.d / 2,
                      top: cursor.y - cursor.d / 2,
                      width: cursor.d,
                      height: cursor.d,
                    }}
                  />
                )}
              </div>
            )}
          </div>
          {!img && (
            <p className="flex h-48 items-center justify-center gap-2 text-sm text-[var(--dim)]">
              {loadError ? (
                "图片加载失败"
              ) : (
                <>
                  <Spinner size={16} /> 加载图片中…
                </>
              )}
            </p>
          )}
          {computing && (
            <p className="absolute right-2 top-2 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white">
              <Spinner size={13} /> 精细抠图中…
            </p>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-[var(--dim)]">预览底</span>
          {(
            [
              ["checker", "棋盘格"],
              ["dark", "深色"],
              ["light", "浅色"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-label={`预览背景 ${label}`}
              aria-pressed={previewBg === key}
              onClick={() => setPreviewBg(key)}
              className={chipBtn(previewBg === key)}
            >
              {label}
            </button>
          ))}
          <span className="ml-1 text-xs font-medium text-[var(--dim)]">放大</span>
          {(
            [
              ["fit", "适应"],
              [1, "100%"],
              [2, "200%"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={label}
              type="button"
              aria-label={`预览放大 ${label}`}
              aria-pressed={zoom === key}
              onClick={() => setZoom(key)}
              className={chipBtn(zoom === key)}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "transparent" && result?.alreadyTransparent && (
          <p className="mt-2 text-xs text-[var(--dim)]">
            原图已透明，只去掉残留的白色描边
          </p>
        )}
        {mode === "transparent" &&
          result &&
          !result.alreadyTransparent &&
          result.coverage > 0.97 && (
            <p className="mt-1.5 text-xs leading-relaxed text-amber-600 dark:text-amber-400">
              背景几乎没去掉：展开高级设置调高「去除强度」，或用擦除笔刷。
            </p>
          )}
        {mode === "transparent" && result && result.coverage < 0.03 && (
          <p className="mt-1.5 text-xs leading-relaxed text-amber-600 dark:text-amber-400">
            主体快被去没了：展开高级设置调低「去除强度」，或用补回笔刷。
          </p>
        )}

        {mode === "transparent" && (
          <AdvancedFold hint="滑杆 · 描边 · 修补笔刷">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="flex items-center gap-1.5">
                <div className="min-w-0 flex-1">
                  <CutoutSlider
                    label="去除强度"
                    valueLabel={String(
                      tolerance ?? result?.toleranceUsed ?? 36,
                    )}
                    min={10}
                    max={90}
                    step={1}
                    value={tolerance ?? result?.toleranceUsed ?? 36}
                    onChange={(v) => setTolerance(v)}
                  />
                </div>
                {tolerance != null && (
                  <button
                    type="button"
                    aria-label="去除强度恢复自动"
                    onClick={() => setTolerance(null)}
                    className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium"
                  >
                    自动
                  </button>
                )}
              </div>
              <CutoutSlider
                label="边缘羽化"
                valueLabel={`${feather}px`}
                min={0}
                max={3}
                step={0.5}
                value={feather}
                onChange={setFeather}
              />
              <CutoutSlider
                label="收边去白圈"
                valueLabel={`${shrink}px`}
                min={0}
                max={4}
                step={0.5}
                value={shrink}
                onChange={setShrink}
              />
              <CutoutSlider
                label="去白边强度"
                valueLabel={`${decontam}%`}
                min={0}
                max={100}
                step={5}
                value={decontam}
                onChange={setDecontam}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-label="去贴纸描边：去掉白色描边和灰色阴影圈"
                aria-pressed={stripOutline}
                onClick={() => setStripOutline((v) => !v)}
                className={chipBtn(stripOutline)}
              >
                去贴纸描边{stripOutline ? "（开）" : "（关）"}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-[var(--dim)]">
                局部修补
              </span>
              <button
                type="button"
                aria-label="不用笔刷"
                aria-pressed={brushTool === "none"}
                onClick={() => setBrushTool("none")}
                className={chipBtn(brushTool === "none")}
              >
                不修补
              </button>
              <button
                type="button"
                aria-label="擦除残留背景笔刷"
                aria-pressed={brushTool === "erase"}
                onClick={() => setBrushTool("erase")}
                className={`${chipBtn(brushTool === "erase")} flex items-center gap-1`}
              >
                <Eraser size={13} /> 擦除残留
              </button>
              <button
                type="button"
                aria-label="补回主体笔刷"
                aria-pressed={brushTool === "restore"}
                onClick={() => setBrushTool("restore")}
                className={`${chipBtn(brushTool === "restore")} flex items-center gap-1`}
              >
                <Paintbrush size={13} /> 补回主体
              </button>
              {hasPaint && (
                <button
                  type="button"
                  aria-label="清除全部涂抹修补"
                  onClick={clearPaint}
                  className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] font-medium text-[var(--danger)]"
                >
                  清除涂抹
                </button>
              )}
            </div>
            {brushTool !== "none" && (
              <div className="mt-2">
                <CutoutSlider
                  label="笔刷大小"
                  valueLabel={`${brushSize}px`}
                  min={12}
                  max={160}
                  step={4}
                  value={brushSize}
                  onChange={setBrushSize}
                />
              </div>
            )}
          </AdvancedFold>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-[var(--dim)]">导出尺寸</span>
          {(
            [
              [null, "原尺寸"],
              [1024, "长边 1024"],
              [512, "长边 512"],
            ] as [number | null, string][]
          ).map(([value, label]) => (
            <button
              key={label}
              type="button"
              aria-label={`导出尺寸 ${label}`}
              aria-pressed={size === value}
              onClick={() => setSize(value)}
              className={chipBtn(size === value)}
            >
              {label}
            </button>
          ))}
          {mode === "transparent" && (
            <label className="ml-1 flex items-center gap-1.5 text-[13px] font-medium">
              <input
                type="checkbox"
                aria-label="裁掉透明边距"
                checked={trim}
                onChange={(e) => setTrim(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              裁掉透明边距
            </label>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            aria-label="下载这张 PNG"
            disabled={!img || busy != null || (mode === "transparent" && !result)}
            onClick={() => void download()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
          >
            {busy === "download" ? (
              <Spinner size={15} />
            ) : (
              <Download size={15} />
            )}
            {busy === "download"
              ? "导出中…"
              : mode === "transparent"
                ? "下载透明 PNG"
                : "下载原图 PNG"}
          </button>
          {mode === "transparent" && props.canSave && (
            <button
              type="button"
              aria-label="把透明版存为新卡"
              disabled={!img || busy != null || !result}
              onClick={() => void saveAsCard()}
              className="flex-1 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium disabled:opacity-50"
            >
              {busy === "save" ? "保存中…" : "存为新卡"}
            </button>
          )}
        </div>
      </div>
    </DialogShell>
  );
}

function DataPanel(props: {
  tab: "trash" | "activity" | "backup" | "ops";
  onTab: (tab: "trash" | "activity" | "backup" | "ops") => void;
  onClose: () => void;
  activeBoardId: number | null;
  activeBoardName: string;
  showNotice: (t: string) => void;
  invalidate: () => void;
  onSwitchBoard: (id: number) => void;
  autoBackup: { enabled: boolean; intervalMin: number; lastAt: number };
  onAutoBackupChange: (patch: { enabled?: boolean; intervalMin?: number }) => void;
  onBackupNow: () => void;
  backupBusy: boolean;
  offlineQueueCount: number;
  onSyncNow: () => void;
  perf: {
    openMs: number | null;
    nodeCount: number;
    imageCount: number;
    visibleCount: number;
    smoothMode: boolean;
  };
  onToggleSmoothMode: (on: boolean) => void;
  onDetectDuplicates: () => void;
}) {
  const [confirmPurgeId, setConfirmPurgeId] = useState<number | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [activityScope, setActivityScope] = useState<"board" | "all">("board");

  const trashQuery = useQuery({
    queryKey: ["trash"],
    queryFn: () => api.listTrash({}),
    enabled: props.tab === "trash",
    retry: 1,
  });
  const activityQuery = useQuery({
    queryKey: ["activity", activityScope, props.activeBoardId],
    queryFn: () =>
      api.listActivity({
        boardId: activityScope === "board" ? props.activeBoardId : null,
      }),
    enabled: props.tab === "activity",
    retry: 1,
  });

  const opsQuery = useQuery({
    queryKey: ["ops"],
    queryFn: () => api.listOps({ limit: 80 }),
    enabled: props.tab === "ops",
    retry: 1,
  });
  const healthQuery = useQuery({
    queryKey: ["health"],
    queryFn: () => api.getHealth({}),
    enabled: props.tab === "ops",
    retry: 1,
  });
  const localOps = (() => {
    try {
      return parseOpsLog(window.localStorage.getItem("canvas-ops-log-v1"));
    } catch {
      return [];
    }
  })();
  const localSummary = summarizeOps(localOps);

  const restore = useMutation({
    mutationFn: (id: number) => api.restoreTrash({ id }),
    onSuccess: ({ boardId, nodeCount, kind }) => {
      setConfirmPurgeId(null);
      void trashQuery.refetch();
      props.invalidate();
      if (boardId !== props.activeBoardId) props.onSwitchBoard(boardId);
      props.showNotice(
        kind === "board"
          ? `项目已恢复（${nodeCount} 张卡），已切过去`
          : `已恢复 ${nodeCount} 张卡，图片和连线一起回来了`,
      );
    },
    onError: (e) =>
      props.showNotice(e instanceof Error ? e.message : "恢复失败，请再试一次"),
  });
  const purge = useMutation({
    mutationFn: (id: number) => api.purgeTrash({ id }),
    onSuccess: () => {
      setConfirmPurgeId(null);
      void trashQuery.refetch();
      props.showNotice("已彻底删除，图片一并清理");
    },
    onError: () => props.showNotice("彻底删除失败，请再试一次"),
  });
  const empty = useMutation({
    mutationFn: () => api.emptyTrash({}),
    onSuccess: ({ purged }) => {
      setConfirmEmpty(false);
      void trashQuery.refetch();
      props.showNotice(`回收站已清空，彻底删除 ${purged} 项`);
    },
    onError: () => props.showNotice("清空失败，请再试一次"),
  });

  const trashItems = trashQuery.data?.items ?? [];
  const entries = activityQuery.data?.entries ?? [];
  const tabs = [
    ["trash", "回收站", "回收站", Trash2],
    ["activity", "记录", "操作记录", Activity],
    ["backup", "备份", "自动备份", ShieldCheck],
    ["ops", "状态", "运行状态", Activity],
  ] as const;

  return (
    <DialogShell onClose={props.onClose}>
      <div
        role="dialog"
        aria-label="回收站、操作记录、自动备份与运行状态"
        className="glass-panel dialog-in flex max-h-[88%] w-full max-w-lg flex-col rounded-t-[24px] px-5 pb-safe-offset-5 pt-5 sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-1 gap-1.5" role="tablist" aria-label="数据">
            {tabs.map(([key, label, ariaLabel, Icon]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={props.tab === key}
                aria-label={ariaLabel}
                onClick={() => props.onTab(key)}
                className={`flex flex-1 items-center justify-center gap-1 rounded-full px-2 py-2 text-[13px] font-medium ${
                  props.tab === key
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "bg-[var(--surface-2)]"
                }`}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
          <IconButton
            type="button"
            aria-label="关闭数据面板"
            onClick={props.onClose}
            variant="plain"
          >
            <X size={18} />
          </IconButton>
        </div>

        <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
          {props.tab === "trash" && (
            <>
              {trashQuery.isPending && (
                <p className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--dim)]">
                  <Spinner size={16} /> 读取回收站…
                </p>
              )}
              {trashQuery.isError && (
                <div className="py-8 text-center">
                  <p className="text-sm text-[var(--dim)]">
                    回收站没读出来，里面的卡还在。
                  </p>
                  <Button
                    type="button"
                    aria-label="重新读取回收站"
                    onClick={() => void trashQuery.refetch()}
                    variant="ghost" className="mt-3"
                  >
                    重新读取
                  </Button>
                </div>
              )}
              {!trashQuery.isPending && !trashQuery.isError && trashItems.length === 0 && (
                <p className="py-8 text-center text-sm text-[var(--dim)]">
                  回收站是空的。
                </p>
              )}
              <ul className="mt-2 space-y-2">
                {trashItems.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-2xl bg-[var(--surface-2)] p-3"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          item.kind === "board"
                            ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                            : "bg-[var(--surface)] text-[var(--dim)]"
                        }`}
                      >
                        {item.kind === "board" ? "整个项目" : "卡片"}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {item.title || "未命名"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--dim)]">
                      {item.nodeCount} 张卡
                      {item.boardName ? ` · 来自「${item.boardName}」` : ""} ·{" "}
                      {new Date(item.createdAt).toLocaleString("zh-CN", {
                        hour12: false,
                      })}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        aria-label={`恢复${item.title || "这一项"}`}
                        disabled={restore.isPending}
                        onClick={() => restore.mutate(item.id)}
                        className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[var(--accent)] px-3 py-2 text-[13px] font-medium text-[var(--on-accent)] disabled:opacity-50"
                      >
                        <RotateCcw size={14} /> 恢复
                      </button>
                      {confirmPurgeId === item.id ? (
                        <button
                          type="button"
                          aria-label={`确认彻底删除${item.title || "这一项"}`}
                          disabled={purge.isPending}
                          onClick={() => purge.mutate(item.id)}
                          className="flex-1 rounded-full bg-[var(--danger)] px-3 py-2 text-[13px] font-medium text-white disabled:opacity-50"
                        >
                          确认彻底删除？
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`彻底删除${item.title || "这一项"}`}
                          onClick={() => setConfirmPurgeId(item.id)}
                          className="flex-1 rounded-full bg-[var(--surface)] px-3 py-2 text-[13px] font-medium text-[var(--danger)]"
                        >
                          彻底删除
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {trashItems.length > 0 &&
                (confirmEmpty ? (
                  <button
                    type="button"
                    aria-label="确认清空回收站"
                    disabled={empty.isPending}
                    onClick={() => empty.mutate()}
                    className="mt-3 w-full rounded-full bg-[var(--danger)] px-3 py-2.5 text-sm font-medium text-white disabled:opacity-50"
                  >
                    确认清空回收站（{trashItems.length} 项全部彻底删除）？
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label="清空回收站"
                    onClick={() => setConfirmEmpty(true)}
                    className="mt-3 w-full rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium text-[var(--danger)]"
                  >
                    清空回收站
                  </button>
                ))}
            </>
          )}

          {props.tab === "activity" && (
            <>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    ["board", `当前项目${props.activeBoardName ? `「${props.activeBoardName}」` : ""}`],
                    ["all", "全部项目"],
                  ] as const
                ).map(([scope, label]) => (
                  <button
                    key={scope}
                    type="button"
                    aria-label={scope === "board" ? "只看当前项目记录" : "看全部项目记录"}
                    aria-pressed={activityScope === scope}
                    onClick={() => setActivityScope(scope)}
                    className={`max-w-[60%] truncate rounded-full px-3 py-1.5 text-[13px] font-medium ${
                      activityScope === scope
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface-2)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {activityQuery.isPending && (
                <p className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--dim)]">
                  <Spinner size={16} /> 读取记录…
                </p>
              )}
              {activityQuery.isError && (
                <div className="py-8 text-center">
                  <p className="text-sm text-[var(--dim)]">
                    操作记录没读出来。
                  </p>
                  <Button
                    type="button"
                    aria-label="重新读取操作记录"
                    onClick={() => void activityQuery.refetch()}
                    variant="ghost" className="mt-3"
                  >
                    重新读取
                  </Button>
                </div>
              )}
              {!activityQuery.isPending && !activityQuery.isError && entries.length === 0 && (
                <p className="py-8 text-center text-sm text-[var(--dim)]">
                  还没有操作记录。
                </p>
              )}
              <ul className="mt-2 divide-y divide-[var(--border)]">
                {entries.map((entry) => (
                  <li key={entry.id} className="py-2.5">
                    <p className="text-sm">
                      <span className="font-medium">{entry.action}</span>
                      {entry.detail && (
                        <span className="text-[var(--dim)]">
                          {" "}
                          · {entry.detail}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--dim)]">
                      {new Date(entry.createdAt).toLocaleString("zh-CN", {
                        hour12: false,
                      })}
                      {activityScope === "all" && entry.boardName
                        ? ` · 「${entry.boardName}」`
                        : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}

          {props.tab === "ops" && (
            <>
              {(() => {
                const mem = (performance as unknown as {
                  memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
                }).memory;
                const heapUsedMb = mem ? mem.usedJSHeapSize / 1048576 : null;
                const heapLimitMb = mem ? mem.jsHeapSizeLimit / 1048576 : null;
                const deviceMemoryGb =
                  (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? null;
                const assessment = perfAssessment({
                  nodeCount: props.perf.nodeCount,
                  imageCount: props.perf.imageCount,
                  visibleCount: props.perf.visibleCount,
                  heapUsedMb, heapLimitMb, deviceMemoryGb,
                });
                return (
                  <div aria-label="画布性能" className="mb-2 rounded-2xl bg-[var(--surface-2)] p-3.5">
                    <p className="flex items-center gap-1.5 text-sm font-semibold">
                      <Gauge size={16} className="text-[var(--accent)]" /> 画布性能
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${assessment.level === "high" ? "bg-[var(--danger-soft)] text-[var(--danger)]" : assessment.level === "warn" ? "bg-[var(--warning-soft)] text-[var(--warning)]" : "bg-[var(--success-soft)] text-[var(--success)]"}`}>
                        {assessment.level === "high" ? "偏重" : assessment.level === "warn" ? "略重" : "流畅"}
                      </span>
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-[13px]">
                      <p>打开耗时<br /><span className="font-semibold tabular-nums">{props.perf.openMs != null ? `${props.perf.openMs} ms` : "测量中…"}</span></p>
                      <p>卡片 / 图片卡<br /><span className="font-semibold tabular-nums">{props.perf.nodeCount} / {props.perf.imageCount} 张</span></p>
                      <p>当前渲染<br /><span className="font-semibold tabular-nums">{props.perf.visibleCount} 张</span><span className="text-[var(--dim)]">（画布外不渲染）</span></p>
                      <p>页面内存<br /><span className="font-semibold tabular-nums">{heapUsedMb != null ? `${Math.round(heapUsedMb)} MB` : "浏览器不提供"}</span>{deviceMemoryGb != null && <span className="text-[var(--dim)]"> · 设备约 {deviceMemoryGb}GB</span>}</p>
                    </div>
                    {assessment.reasons.length > 0 && (
                      <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[13px] leading-relaxed text-[var(--dim)]">
                        {assessment.reasons.map((r) => <li key={r}>{r}</li>)}
                      </ul>
                    )}
                    <div className="mt-2.5 flex items-center gap-2">
                      <button type="button" role="switch" aria-checked={props.perf.smoothMode}
                        aria-label="流畅模式开关"
                        onClick={() => props.onToggleSmoothMode(!props.perf.smoothMode)}
                        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${props.perf.smoothMode ? "bg-emerald-500" : "bg-[var(--border)]"}`}>
                        <span className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all"
                          style={{ left: props.perf.smoothMode ? 22 : 2 }} />
                      </button>
                      <p className="min-w-0 flex-1 text-[13px]">
                        流畅模式<span className="block text-xs text-[var(--dim)]">画布外的卡更早卸载、图片渐进加载（先缩略图后大图）</span>
                      </p>
                    </div>
                    {assessment.level !== "ok" && (
                      <button type="button" aria-label="检测重复图片并合并减负"
                        onClick={props.onDetectDuplicates}
                        className="mt-2.5 w-full rounded-full bg-[var(--surface)] px-3 py-2 text-[13px] font-medium">
                        检测重复图片并合并（少加载大图）
                      </button>
                    )}
                  </div>
                );
              })()}
              <div className="grid grid-cols-2 gap-2" role="status" aria-label="运行状态概览">
                <div className="rounded-2xl bg-[var(--surface-2)] p-3">
                  <p className="text-xs text-[var(--dim)]">服务状态</p>
                  <p className="mt-1 text-sm font-semibold">
                    {healthQuery.isPending
                      ? "检查中…"
                      : healthQuery.isError
                        ? "连不上服务"
                        : `正常 · ${healthQuery.data?.boards ?? 0} 个项目 / ${healthQuery.data?.nodes ?? 0} 张卡`}
                  </p>
                  {healthQuery.isError && (
                    <button
                      type="button"
                      aria-label="重新检查服务状态"
                      onClick={() => void healthQuery.refetch()}
                      className="mt-2 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-medium"
                    >
                      重新检查
                    </button>
                  )}
                </div>
                <div className="rounded-2xl bg-[var(--surface-2)] p-3">
                  <p className="text-xs text-[var(--dim)]">待同步离线编辑</p>
                  <p className="mt-1 text-sm font-semibold">
                    {props.offlineQueueCount} 项
                  </p>
                  {props.offlineQueueCount > 0 && (
                    <button
                      type="button"
                      aria-label="立即同步离线编辑"
                      onClick={props.onSyncNow}
                      className="mt-2 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)]"
                    >
                      立即同步
                    </button>
                  )}
                </div>
                <div className="rounded-2xl bg-[var(--surface-2)] p-3">
                  <p className="text-xs text-[var(--dim)]">近 1 小时生成 / AI</p>
                  <p className="mt-1 text-sm font-semibold">
                    {opsQuery.data
                      ? `${opsQuery.data.counts.generateLastHour} 次生成 · ${opsQuery.data.counts.aiLastHour} 次 AI`
                      : "—"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--dim)]">
                    防刷上限：每分钟 60 次
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--surface-2)] p-3">
                  <p className="text-xs text-[var(--dim)]">本机记录</p>
                  <p className="mt-1 text-sm font-semibold">
                    错误 {localSummary.errors} · 慢操作 {localSummary.slow} ·
                    离线排队 {localSummary.offline}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--dim)]">
                    保存冲突 {localSummary.conflicts} 次
                    {localSummary.slowestMs > 0
                      ? ` · 最慢 ${(localSummary.slowestMs / 1000).toFixed(1)} 秒`
                      : ""}
                  </p>
                </div>
              </div>
              {opsQuery.isPending && (
                <p className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--dim)]">
                  <Spinner size={16} /> 读取运行记录…
                </p>
              )}
              {opsQuery.isError && (
                <div className="py-8 text-center">
                  <p className="text-sm text-[var(--dim)]">
                    运行记录没读出来，画布数据不受影响。
                  </p>
                  <Button
                    type="button"
                    aria-label="重新读取运行记录"
                    onClick={() => void opsQuery.refetch()}
                    variant="ghost" className="mt-3"
                  >
                    重新读取
                  </Button>
                </div>
              )}
              {!opsQuery.isPending &&
                !opsQuery.isError &&
                (opsQuery.data?.entries.length ?? 0) === 0 && (
                  <p className="py-8 text-center text-sm text-[var(--dim)]">
                    还没有异常记录：没触发限流、没保存冲突、没慢操作。
                  </p>
                )}
              <ul className="mt-2 divide-y divide-[var(--border)]">
                {(opsQuery.data?.entries ?? []).map((entry) => (
                  <li key={entry.id} className="py-2.5">
                    <p className="text-sm">
                      <span className="font-medium">
                        {entry.kind === "rate-rejected"
                          ? "触发限流"
                          : entry.kind === "conflict"
                            ? "保存冲突"
                            : entry.kind === "slow"
                              ? "慢操作"
                              : "错误"}
                      </span>
                      <span className="text-[var(--dim)]">
                        {" "}
                        · {entry.action}
                        {entry.detail ? ` · ${entry.detail}` : ""}
                        {entry.durationMs > 0
                          ? ` · ${(entry.durationMs / 1000).toFixed(1)} 秒`
                          : ""}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--dim)]">
                      {new Date(entry.createdAt).toLocaleString("zh-CN", {
                        hour12: false,
                      })}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}

          {props.tab === "backup" && (
            <>
              <div className="rounded-2xl bg-[var(--surface-2)] p-3.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={17} className="text-emerald-500" />
                  <p className="flex-1 text-sm font-semibold">
                    自动备份到导出包
                  </p>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={props.autoBackup.enabled}
                    aria-label="自动备份开关"
                    onClick={() =>
                      props.onAutoBackupChange({
                        enabled: !props.autoBackup.enabled,
                      })
                    }
                    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                      props.autoBackup.enabled
                        ? "bg-emerald-500"
                        : "bg-[var(--border)]"
                    }`}
                  >
                    <span
                      className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all"
                      style={{
                        left: props.autoBackup.enabled ? 22 : 2,
                      }}
                    />
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-[var(--dim)]">
                  有改动时自动下载资产包 ZIP（画布打开时）
                </p>
                <div className="mt-3 flex items-center gap-1.5">
                  <span className="text-xs font-medium text-[var(--dim)]">
                    间隔
                  </span>
                  {[15, 30, 60].map((min) => (
                    <button
                      key={min}
                      type="button"
                      aria-label={`自动备份间隔 ${min} 分钟`}
                      aria-pressed={props.autoBackup.intervalMin === min}
                      onClick={() =>
                        props.onAutoBackupChange({ intervalMin: min })
                      }
                      className={`rounded-full px-3 py-1.5 text-[13px] font-medium ${
                        props.autoBackup.intervalMin === min
                          ? "bg-[var(--accent)] text-[var(--on-accent)]"
                          : "bg-[var(--surface)]"
                      }`}
                    >
                      {min} 分钟
                    </button>
                  ))}
                </div>
                <p className="mt-2.5 text-xs text-[var(--dim)]">
                  上次备份：
                  {props.autoBackup.lastAt > 0
                    ? new Date(props.autoBackup.lastAt).toLocaleString(
                        "zh-CN",
                        { hour12: false },
                      )
                    : "还没有"}
                </p>
              </div>
              <button
                type="button"
                aria-label="立即备份资产包 ZIP"
                disabled={props.backupBusy}
                onClick={props.onBackupNow}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
              >
                {props.backupBusy ? (
                  <Spinner size={15} />
                ) : (
                  <Archive size={15} />
                )}
                立即备份（下载资产包 ZIP）
              </button>
            </>
          )}
        </div>
      </div>
    </DialogShell>
  );
}
