import { api } from "../api";
import { renderAnimatedBlob } from "../lib/anim-export";
import { animSettingsOf, STICKER_SETTINGS, animPresetOf } from "../lib/animation";
import type { ExportScope } from "../lib/app-shared";
import { renderCanvasPng } from "../lib/canvas-png";
import { flipStateOf, flippedCanvas } from "../lib/card-flip";
import { buildComfyWorkflow } from "../lib/comfy-workflow";
import { sanitizeFileBase } from "../lib/primitives";
import type { ZipEntry } from "../lib/zip";
import { makeZipBlobAsync, type ZipPartEntry } from "../lib/zip-async"; import { hasCardImage } from "../lib/card-layers";
import { CUTOUT_DEFAULTS } from "../lib/cutout";
import { buildMarkdownPack, buildCsv, buildStoryboardCsv, buildShotPromptPack, buildProjectData, buildPromptsText } from "../lib/export-pack";
import { imageExt } from "../lib/image-canvas";
import { fetchExportBlob, makeThrottledProgress } from "../lib/export-fetch";
import { computeCutoutAsync, cutoutToCanvas, cutoutBBox, cropCanvas, canvasToPngBlob } from "../lib/image-tools";
import { sharedExportImages } from "../lib/image-hash-annotations";
import { KIND_META } from "../lib/kind-meta";
import { exportVideoPackFile } from "../lib/video-pack";
import { editShotsOf } from "../lib/prompt-pack";
import { exportFileName, saveNoticeText, requestSaveTarget, exportStamp, saveBlob, type SaveTarget } from "../lib/save-file";
import type { CanvasNode } from "../lib/types";
import { shotTimeRanges, buildSrt, buildEditList, buildQcReport } from "../lib/video";
import { resolveShotMedia } from "../lib/shot-media";
import { useCallback } from "react";
import { useExportDocs } from "./useExportDocs";
import { useExportCode } from "./useExportCode";
import { useAutoBackup } from "./useAutoBackup";
import { useImportFile } from "./useImportFile";
import type { ExportsProps } from "./useExportsProps";
export type { ExportsProps } from "./useExportsProps";
import { mapWithConcurrency } from "../lib/canvas-png-scale";
import { fetchBoardPaged, wholePullPlan } from "../lib/viewport-merge";
import type { CanvasEdge } from "../lib/types";

export function useExports(props: ExportsProps) {
  const {
    activeBoard, activeBoardId, autoBackup, edges, exportBusy, invalidateBoard, patchBoard, logClient, nodes,
    readOnly, saveAutoBackup, serverNodes, setExportBusy, showNotice,
  } = props;
  const docs = useExportDocs(props);
  const { linkedCharactersOf, linkedPromptsOf } = docs;
  const code = useExportCode(props);

  // Export pages whole board in; queued deletes keep local view.
  const ensureWholeBoard = useCallback(async (
    scope?: ExportScope,
  ): Promise<{ nodes: CanvasNode[]; edges: CanvasEdge[] }> => {
    if (scope) return { nodes: scope.nodes, edges: scope.edges };
    if (!activeBoard || nodes.length >= activeBoard.nodeCount ||
        serverNodes.length !== nodes.length) {
      return { nodes, edges };
    }
    if (wholePullPlan(activeBoard.nodeCount) === "too-big")
      showNotice(`项目共 ${activeBoard.nodeCount} 张卡，整板导出将分页读取，可能较慢…`);
    else showNotice("项目较大，正在分页读取整板再导出…");
    const { data, complete } = await fetchBoardPaged(
      (offset, excludeEdgeIds) => api.getBoardViewport({ boardId: activeBoard.id,
        minX: -100_000, minY: -100_000, maxX: 100_000, maxY: 100_000,
        limit: 500, offset, excludeEdgeIds }),
    );
    if (complete) return { nodes: data.nodes, edges: data.edges };

    const full = await api.getBoard({ boardId: activeBoard.id });
    return { nodes: full.nodes, edges: full.edges };
  }, [activeBoard, nodes, edges, serverNodes, showNotice]);

  const exportCanvasPng = useCallback(async (scope?: ExportScope) => {
    if (!activeBoard || exportBusy) return;
    const useNodes = scope?.nodes ?? nodes;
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
      const whole = await ensureWholeBoard(scope);
      let downscaledNote = "";
      const blob = await renderCanvasPng(baseName, whole.nodes, whole.edges, {
        onDownscaled: (w, h) => {
          downscaledNote = `（画布太大，图片已缩小到 ${w}×${h}，避免手机内存不足）`;
        },
      });
      const result = await saveBlob(blob, filename, target);
      showNotice(saveNoticeText(result) + downscaledNote);
    } catch (e) {
      showNotice(e instanceof Error ? e.message : "生成图片失败，请再试一次");
    } finally {
      setExportBusy(null);
    }
  }, [activeBoard, nodes, edges, exportBusy, showNotice, ensureWholeBoard]);

  const exportZip = useCallback(
    async (scope?: ExportScope, opts?: { directDownload?: boolean; maxImageBytes?: number }): Promise<boolean> => {
    // Returns success: auto-backup must only record "backed up" after the ZIP actually saved.
    if (!activeBoard || exportBusy) return false;
    let useNodes = scope?.nodes ?? nodes;
    let useEdges = scope?.edges ?? edges;
    const baseName = scope ? `${activeBoard.name}-${scope.label}` : activeBoard.name;
    if (useNodes.length === 0) {
      showNotice("画布还是空的，先建一张卡再导出");
      return false;
    }
    const filename = exportFileName(baseName, "资产包", "zip");
    const target: SaveTarget = opts?.directDownload ? { kind: "download" } : await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      showNotice(saveNoticeText({ status: "cancelled", filename }));
      return false;
    }
    setExportBusy("zip");
    try {
      const whole = await ensureWholeBoard(scope);
      useNodes = whole.nodes;
      useEdges = whole.edges;
      const enc = new TextEncoder();
      const imageNodes = useNodes.filter((n) => n.imageUrl);
      const imageEntries: ZipPartEntry[] = [];
      let imageBytesTotal = 0;
      const imageFileByNodeId = new Map<number, string>();
      const usedNames = new Set<string>();
      let failed = 0;
      // #534 fetch at concurrency 4 (was serial await per asset);
      // naming/entries still process in index order below, so file
      // names and order are unchanged. Progress is throttled.
      // Entries remain Blob parts resident until the zip is built
      // (no streaming writer in save-file yet — see report).
      const fetchOne = fetchExportBlob;
      const reportImages = makeThrottledProgress(showNotice, "图片", imageNodes.length);
      let imagesDone = 0;
      let fetchedBytes = 0;
      let overCap = false;
      const imageResults = await mapWithConcurrency(imageNodes, 4, async (node) => {
        if (overCap) return null;
        const got = await fetchOne(node.imageUrl);
        imagesDone++;
        reportImages(imagesDone);
        if (got && opts?.maxImageBytes != null) {
          fetchedBytes += got.bytes.size;
          if (fetchedBytes > opts.maxImageBytes) overCap = true;
        }
        return got;
      });
      if (overCap) throw new Error("auto-backup-too-large");
      for (let i = 0; i < imageNodes.length; i++) {
        const node = imageNodes[i];
        if (!node) continue;
        const got = imageResults[i];
        if (!got) { failed++; continue; }
        const bytes = got.bytes;
        imageBytesTotal += bytes.size;
        const isAudio = node.kind === "audio";
        const isLottie = node.kind === "lottie";
        const folder = isLottie ? "lottie" : isAudio ? "audio" : "images";
        const ext = isLottie ? "json"
          : isAudio ? ((node.data.fileName ?? "").split(".").pop() || "mp3").toLowerCase().replace(/[^a-z0-9]/g, "") || "mp3"
          : imageExt(got.contentType, node.imageUrl ?? "");
        const base = `${String(i + 1).padStart(2, "0")}-${sanitizeFileBase(node.title || KIND_META[node.kind].label, isLottie ? "Lottie动画" : isAudio ? "音频" : "图片")}`;
        let name = `${folder}/${base}.${ext}`;
        let suffix = 2;
        while (usedNames.has(name)) { name = `${folder}/${base}-${suffix}.${ext}`; suffix++; }
        usedNames.add(name);
        imageEntries.push({ name, data: bytes });
        imageFileByNodeId.set(node.id, name);
      }
      // #493 true videos ride along in videos/ (backup completeness).
      const videoFileByNodeId = new Map<number, string>();
      const videoNodes = useNodes.filter((n) =>
        resolveShotMedia(n).hasVideo);
      const reportVideos = makeThrottledProgress(showNotice, "视频", videoNodes.length);
      let videosDone = 0;
      const videoResults = await mapWithConcurrency(videoNodes, 4, async (node) => {
        const got = await fetchOne(resolveShotMedia(node).url);
        videosDone++;
        reportVideos(videosDone);
        return got;
      });
      for (let i = 0; i < videoNodes.length; i++) {
        const node = videoNodes[i];
        if (!node) continue;
        const got = videoResults[i];
        if (!got) { failed++; continue; }
        const ext = got.contentType.includes("webm") ? "webm" : "mp4";
        const base = `${String(i + 1).padStart(2, "0")}-${sanitizeFileBase(node.title || "镜头", "镜头")}`;
        let name = `videos/${base}.${ext}`;
        let suffix = 2;
        while (usedNames.has(name)) { name = `videos/${base}-${suffix}.${ext}`; suffix++; }
        usedNames.add(name);
        imageEntries.push({ name, data: got.bytes });
        videoFileByNodeId.set(node.id, name);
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
        "恢复项目：回到无限画布工作台，点右上角「导出」→「导入项目 / .canvas」，选项目数据.json。",
        "恢复：导入本资产包 ZIP 即可自动回填图片与真视频；只导入 JSON 时需手动重新上传。",
        ...(failed > 0
          ? ["", `注意：有 ${failed} 张图片打包失败，回到画布确认图片能打开后再导出一次。`]
          : []),
      ].join("\n");
      const textEntries: ZipEntry[] = [
        { name: "说明.txt", data: enc.encode(readme) },
        {
          name: "人物资产包.md",
          data: enc.encode(buildMarkdownPack(baseName, useNodes, linkedCharactersOf, imageFileByNodeId, useEdges,),),
        },
        { name: "提示词.txt", data: enc.encode(buildPromptsText(baseName, useNodes, linkedCharactersOf),), },
        { name: "资产清单.csv", data: enc.encode(buildCsv(useNodes, linkedCharactersOf)), },
        {
          name: "项目数据.json",
          data: enc.encode(
            JSON.stringify(buildProjectData(baseName, useNodes, useEdges, imageFileByNodeId, videoFileByNodeId), null, 2,),
          ),
        },
        ...(useNodes.some((n) => n.kind === "shot")
          ? [
              {
                name: "分镜表.csv",
                data: enc.encode(buildStoryboardCsv(useNodes, linkedCharactersOf, linkedPromptsOf, useEdges),),
              },
              {
                name: "逐镜提示词.txt",
                data: enc.encode(
                  buildShotPromptPack(baseName, useNodes, linkedCharactersOf, linkedPromptsOf, useEdges,),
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
                  ...(cues.length ? [{ name: "字幕.srt", data: enc.encode(buildSrt(cues)) }] : []),
                  { name: "剪辑清单.txt", data: enc.encode(buildEditList(baseName, editShots)), },
                  { name: "质检报告.md", data: enc.encode(buildQcReport(baseName, editShots)), },
                ];
              })(),
            ]
          : []),
        {
          name: "ComfyUI工作流.json",
          data: enc.encode(JSON.stringify(buildComfyWorkflow(baseName, useNodes, useEdges), null, 2),),
        },
      ];
      const result = await saveBlob(await makeZipBlobAsync([...textEntries, ...imageEntries]), filename, target,);
      if (result.status === "cancelled") {
        showNotice(saveNoticeText(result));
        return false;
      }
      void api .logClientActivity({ boardId: activeBoard.id, action: "导出资产包", detail: result.filename, })
        .catch(() => undefined); // log write only; export already succeeded
      showNotice(
        saveNoticeText(
          result,
          failed > 0
            ? `但有 ${failed} 张图片没打包成功`
            : `含 ${imageEntries.length} 张图片`,
        ),
      );
      // A pack missing images is not a successful backup.
      return failed === 0;
    } catch (e) {
      showNotice(
        e instanceof Error && e.message === "auto-backup-too-large"
          ? "自动备份跳过：图片总量超过上限，手动导出资产包不受影响"
          : "打包失败，请再试一次",
      );
      return false;
    } finally {
      setExportBusy(null);
    }
    },
    [activeBoard, nodes, edges, exportBusy, linkedCharactersOf, linkedPromptsOf, showNotice, ensureWholeBoard],
  );

  useAutoBackup({
    activeBoard, activeBoardId, autoBackup, edges, exportBusy,
    exportZip, logClient, nodes, readOnly, saveAutoBackup,
    serverNodes, showNotice,
  });

  const onImportFile = useImportFile(props);

  const exportTransparentZip = useCallback(
    async (targets: CanvasNode[]) => {
      const imageNodes = targets.filter((n) => hasCardImage(n));
      if (imageNodes.length === 0) {
        showNotice("选中的卡里没有图片，先选有图的人物卡或参考图卡");
        return;
      }
      if (exportBusy) return;
      const filename = exportFileName(activeBoard?.name ?? "画布", "透明PNG", "zip");
      const target = await requestSaveTarget(filename);
      if (target.kind === "cancelled") {
        showNotice(saveNoticeText({ status: "cancelled", filename }));
        return;
      }
      setExportBusy("cutout-zip");
      // v1.6.91: cards sharing an image decode it once.
      const shared = sharedExportImages(imageNodes.map((n) => n.imageUrl ?? ""));
      try {
        const entries: ZipPartEntry[] = [];
        const usedNames = new Set<string>();
        let failed = 0;
        for (let i = 0; i < imageNodes.length; i++) {
          const node = imageNodes[i];
          if (!node) continue;
          showNotice(`正在精细抠图 ${i + 1}/${imageNodes.length}：${node.title || "图片"}…`);
          // Let the progress notice paint before the heavy pixel work.
          await new Promise((resolve) => window.setTimeout(resolve, 30));
          try {
            const { img: imgEl } = await shared.load(node.imageUrl ?? "");
            const cutout = await computeCutoutAsync(imgEl, CUTOUT_DEFAULTS);
            let canvas = cutoutToCanvas(cutout);
            const bbox = cutoutBBox(cutout);
            if (bbox) canvas = cropCanvas(canvas, bbox, 8);
            canvas = flippedCanvas(canvas, flipStateOf(node.data));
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
            entries.push({ name, data: png });
          } catch {
            failed++;
          } finally {
            shared.release(node.imageUrl ?? "");
          }
        }
        if (entries.length === 0) {
          showNotice("批量抠图失败，确认图片能打开后再试");
          return;
        }
        const result = await saveBlob(await makeZipBlobAsync(entries), filename, target);
        logClient("批量导出透明PNG", `${entries.length} 张 · ${result.filename}`);
        showNotice(
          saveNoticeText(
            result,
            failed > 0
              ? `${entries.length} 张透明 PNG，${failed} 张失败`
              : `共 ${entries.length} 张透明 PNG`,
          ),
        );
      } finally {
        shared.disposeAll();
        setExportBusy(null);
      }
    },
    [activeBoard, exportBusy, logClient, showNotice],
  );

  // Batch animated-sticker export: every selected picture becomes
  // a looping GIF (sticker bounce when unset), packed into a ZIP.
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
      const shared = sharedExportImages(imageNodes.map((n) => n.imageUrl ?? ""));
      try {
        const entries: ZipPartEntry[] = [];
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
            const { img } = await shared.load(node.imageUrl);
            const { blob } = await renderAnimatedBlob(node.imageUrl, settings, "gif", undefined, flipStateOf(node.data), img);
            const base = `${String(i + 1).padStart(2, "0")}-${sanitizeFileBase(node.title || KIND_META[node.kind].label, "图片")}-${animPresetOf(settings.preset).label}`;
            let name = `${base}.gif`;
            let suffix = 2;
            while (usedNames.has(name)) {
              name = `${base}-${suffix}.gif`;
              suffix++;
            }
            usedNames.add(name);
            entries.push({ name, data: blob });
          } catch {
            failed++;
          } finally {
            shared.release(node.imageUrl);
          }
        }
        if (entries.length === 0) {
          showNotice("批量动图失败，确认图片能打开后再试");
          return;
        }
        const result = await saveBlob(await makeZipBlobAsync(entries), filename, target);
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
        shared.disposeAll();
        setExportBusy(null);
      }
    },
    [activeBoard, exportBusy, logClient, showNotice],
  );

  const exportVideoPack = useCallback(
    (shot: CanvasNode) => exportVideoPackFile({
      shot, nodes, edges, exportBusy, invalidateBoard, patchBoard, logClient, showNotice,
    }),
    [nodes, edges, exportBusy, invalidateBoard, patchBoard, logClient, showNotice],
  );

  return { ...docs, ...code, exportCanvasPng, exportZip, onImportFile, exportTransparentZip, exportAnimatedZip, exportVideoPack }; }
