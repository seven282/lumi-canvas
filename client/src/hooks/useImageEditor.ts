// Image-editor state + canvas ops (docs/COMPONENTS.md).
import { api } from "../api";
import { fetchRequired } from "../lib/export-fetch";
import { upscaleCanvas, upscaleCanvasAsync } from "../lib/anim-export";
import { CONTENT_BLACK, CONTENT_BRAND, CONTENT_PAPER } from "../lib/tokens";
import { MAX_OVERLAY_LAYERS, type OverlayLayer, cardLayersOf, parseOverlayLayers, serializeOverlayLayers, overlayDefaults } from "../lib/card-layers";
import { clamp } from "../lib/primitives";
import { LINK_FAILED_SUFFIX } from "../lib/constants";
import { capturePointer, observeResize } from "../lib/compat";
import { blobToBase64, canvasToUpload, referencePayloadFor } from "../lib/image-tools";
import { type Annotation, type ImageTextLayer, loadImageElement, parseAnnotations } from "../lib/image-hash-annotations";

import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import type { ImageEditorProps } from "../components/panels/ImageEditorProps";
import { paintBrushStrokes, type BrushStroke } from "../lib/brush-paint";

import { patchOrRefetch } from "../lib/board-patch";
import { makeEditorPatchers, saveEditorAnnotations } from "./useImageEditorSave";

export type { BrushStroke } from "../lib/brush-paint";

export function useImageEditor(props: ImageEditorProps) {
  const { node } = props;
  const { linkNewCard, patchCreatedCard, patchSelfUpload } =
    makeEditorPatchers(props);
  const [tab, setTabState] = useState<"crop" | "upscale" | "annotate" | "text" | "paint" | "inpaint">(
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
  const [annotations, setAnnotations] = useState<Annotation[]>(() => parseAnnotations(node.data),);
  const [draft, setDraft] = useState<Annotation | null>(null);
  const [strokes, setStrokes] = useState<BrushStroke[]>([]);
  const [brushColor, setBrushColor] = useState(CONTENT_BRAND);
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
  const shapeDragRef = useRef<{ id: string; dx: number; dy: number; ox: number; oy: number } | null>(null);
  const [selectedLayerId, setSelectedLayerId] = useState<number | null>(null);
  const layerSeqRef = useRef(100);
  const layerDragRef = useRef<{ id: number; dx: number; dy: number; ox: number; oy: number } | null>(null,);
  const selectedLayer =
    textLayers.find((l) => l.id === selectedLayerId) ?? null;
  const patchLayer = (id: number, patch: Partial<ImageTextLayer>) =>
    setTextLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)),);
  const dragRef = useRef<{
    mode: "move" | "resize" | "new" | "annotate";
    startFx: number;
    startFy: number;
    startBox: { x: number; y: number; w: number; h: number };
    prevCrop: { x: number; y: number; w: number; h: number };
  } | null>(null);
  useEffect(() => {
    let objectUrl = "";
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetchRequired(node.imageUrl ?? "");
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
    if (!el) return;
    const update = () =>
      setStageSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    return observeResize(el, update);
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
    capturePointer(e.currentTarget as HTMLDivElement, e.pointerId);
    const { fx, fy } = toFraction(e);
    if (tab === "text") {
      layerSeqRef.current += 1;
      const layer: ImageTextLayer = {
        id: layerSeqRef.current,
        text: "输入文字",
        x: fx,
        y: fy,
        size: 0.07,
        color: CONTENT_PAPER,
        bold: true,
        align: "center",
        bg: CONTENT_BLACK,
        stroke: true,
      };
      setTextLayers((prev) => [...prev, layer]);
      setSelectedLayerId(layer.id);
      setSelectedShapeId(null);
      return;
    }
    if (tab === "paint" || tab === "inpaint") {
      const stroke: BrushStroke = {
        color: tab === "inpaint" ? CONTENT_BRAND : brushColor,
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
      dragRef.current = { mode: "annotate", startFx: fx, startFy: fy, startBox: { x: fx, y: fy, w: 0, h: 0 }, prevCrop: crop, };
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
      prevCrop: crop,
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

  const onStagePointerCancel = () => {
    const stroke = paintingRef.current;
    paintingRef.current = null;
    if (stroke) {
      setStrokes((prev) => prev.filter((s) => s !== stroke));
      setMaskStrokes((prev) => prev.filter((s) => s !== stroke));
    }
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    if (drag.mode === "annotate") setDraft(null);
    else setCrop(drag.prevCrop);
  };
  // Tool switch mid-gesture rolls it back (v1.7.24), like
  // pointercancel: no drag state leaks into the next tool.
  const setTab = (next: typeof tab) => {
    if (next !== tab) onStagePointerCancel();
    setTabState(next);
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

  const paintStrokes = paintBrushStrokes;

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
    ctx.drawImage(img, crop.x * iw, crop.y * ih, crop.w * iw, crop.h * ih, 0, 0, canvas.width, canvas.height,);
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
    const kept = existingOrder.filter((id) => !id.startsWith("ov-") || overlays.some((o) => o.id === id),);
    const order = [...kept, ...overlays.map((o) => o.id).filter((id) => !kept.includes(id)),];
    setBusy(true);
    try {
      if (mode === "self") {
        const data = { ...node.data, layers: serialized, layerOrder: JSON.stringify(order) };
        const { updatedAt } = await api.updateNode({ id: node.id, data });
        patchOrRefetch(props.patchBoard, props.invalidate, {
            nodePatches: new Map([[node.id, { data, updatedAt }]]),
          });
        props.showNotice("已保存为独立图层，不烧进原图；在图层面板可再改，导出时自动合并");
      } else {
        const res = await fetchRequired(node.imageUrl ?? "");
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
        const uploaded = await api.uploadImage({
          nodeId: created.id,
          dataBase64: await blobToBase64(blob),
          mimeType: blob.type || "image/png",
        });
        const { linked, ...link } = await linkNewCard(node.id, created.id, "编辑自");
        patchCreatedCard(created, uploaded, link);
        props.onSelectNode(created.id);
        props.showNotice(`已存为新卡「${created.title}」，图层可继续改${linked ? "" : LINK_FAILED_SUFFIX}`);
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
        const res = await fetchRequired(genUrl);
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
            const uploaded = await api.uploadImage({ nodeId: node.id, ...upload });
            patchSelfUpload(uploaded, [gen.node], [gen.edge], 1);
            props.showNotice("局部重绘好了，只换了涂抹区域");
          } else {
            const { node: created } = await api.createNode({
              boardId: node.boardId, kind: "image",
              title: `${node.title || "图片"} · 局部重绘版`.slice(0, 80),
              x: Math.round(node.x + node.w + 48), y: Math.round(node.y),
              w: 264, h: 330, color: "violet",
              data: { caption: `由「${node.title || "图片"}」局部重绘得到：${inpaintText.trim()}`, prompt: node.data.prompt ?? "" },
            });
            const uploaded = await api.uploadImage({ nodeId: created.id, ...upload });
            const { linked, ...link } = await linkNewCard(node.id, created.id, "编辑自");
            patchCreatedCard(created, uploaded, link, [gen.node], [gen.edge], 1);
            props.onSelectNode(created.id);
            props.showNotice(`局部重绘好了，已存为新卡「${created.title}」${linked ? "" : LINK_FAILED_SUFFIX}`);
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
    // Fix 273: upscale runs in a worker, never one sync pass.
    let canvas: HTMLCanvasElement | null;
    if (tab === "upscale" && img) {
      setBusy(true);
      try { canvas = await upscaleCanvasAsync(img, 2); }
      catch { setBusy(false); props.showNotice("超清没完成，再试一次"); return; }
    } else canvas = buildCanvas();
    if (!canvas) {
      props.showNotice("图片还没加载好，稍等一下");
      return;
    }
    setBusy(true);
    try {
      const upload = await canvasToUpload(canvas);
      if (mode === "self") {
        const uploaded = await api.uploadImage({ nodeId: node.id, ...upload });
        patchSelfUpload(uploaded);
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
        const uploaded = await api.uploadImage({ nodeId: created.id, ...upload });
        const { linked, ...link } = await linkNewCard(node.id, created.id, "编辑自");
        patchCreatedCard(created, uploaded, link);
        props.onSelectNode(created.id);
        props.showNotice(`已存为新卡「${created.title}」${linked ? "" : LINK_FAILED_SUFFIX}`);
      }
      props.onClose();
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "保存图片失败，请再试一次",);
    } finally {
      setBusy(false);
    }
  };

  const saveAnnotations = (makeComment: boolean) =>
    saveEditorAnnotations({ props, annotations, busy, setBusy, linkNewCard, makeComment, });
  return {
    node,
    tab, setTab, upscaleOnly, img, setImg, loadError, setLoadError, stageSize, setStageSize, stageRef, crop, setCrop, aspect, setAspect, busy, setBusy, annotations, setAnnotations, draft, setDraft, strokes, setStrokes, brushColor, setBrushColor, brushSize, setBrushSize, brushErase, setBrushErase, maskStrokes, setMaskStrokes, inpaintText, setInpaintText, inpaintError, setInpaintError, paintingRef, textLayers, setTextLayers, shapeLayers, setShapeLayers, selectedShapeId, setSelectedShapeId, shapeDragRef, selectedLayerId, setSelectedLayerId, layerSeqRef, layerDragRef, selectedLayer, patchLayer, dragRef, iw, ih, scale, rect, toFraction, applyAspect, onStagePointerDown, onStagePointerMove, onStagePointerUp, onStagePointerCancel, paintStrokes, buildCanvas, tabLabel, saveEditorLayers, applyImage, saveAnnotations,
  };
}
