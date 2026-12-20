// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../api";
import { renderAnimatedBlob } from "../lib/anim-export";
import { animSettingsOf, STICKER_SETTINGS, animPresetOf } from "../lib/animation";
import { type ExportScope, boardStateKey } from "../lib/app-shared";
import { renderCanvasPng } from "../lib/canvas-png";
import { buildComfyWorkflow } from "../lib/comfy-workflow";
import { sanitizeFileBase, type ZipEntry, makeZipBlob, clamp, hasCardImage, CUTOUT_DEFAULTS } from "../lib/core";
import { buildMarkdownPack, buildCsv, buildStoryboardCsv, buildShotPromptPack, buildProjectData, buildPromptsText } from "../lib/export-pack";
import { imageExt } from "../lib/image-canvas";
import { loadImageElement, computeCutout, cutoutToCanvas, cutoutBBox, cropCanvas, canvasToPngBlob } from "../lib/image-tools";
import { KIND_META } from "../lib/kind-meta";
import { exportVideoPackFile } from "../lib/video-pack";
import { editShotsOf } from "../lib/prompt-pack";
import { exportFileName, saveNoticeText, requestSaveTarget, exportStamp, saveBlob, type SaveTarget } from "../lib/save-file";
import { type CanvasEdge, type CanvasNode, type Kind } from "../lib/types";
import { shotTimeRanges, buildSrt, buildEditList, buildQcReport } from "../lib/video";
import { useCallback, useRef, useEffect, type Dispatch, type SetStateAction } from "react";
import { useExportDocs } from "./useExportDocs";
import { useExportCode } from "./useExportCode";

export interface ExportsProps {
  activeBoard: { id: number; name: string; nodeCount: number; updatedAt: string; } | null;
  activeBoardId: number | null;
  autoBackup: { enabled: boolean; intervalMin: number; lastAt: number; lastKey: string; };
  edges: CanvasEdge[];
  exportBusy: string | null;
  invalidateBoard: () => void;
  logClient: (action: string, detail: string) => void;
  nodeById: Map<number, CanvasNode>;
  nodes: CanvasNode[];
  readOnly: boolean;
  saveAutoBackup: (next: { enabled: boolean; intervalMin: number; lastAt: number; lastKey: string; }) => void;
  selectedIds: number[];
  serverNodes: CanvasNode[];
  setBoardId: Dispatch<SetStateAction<number | null>>;
  setConnectFromId: Dispatch<SetStateAction<number | null>>;
  setExportBusy: Dispatch<SetStateAction<string | null>>;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
}

export function useExports(props: ExportsProps) {
  const {
    activeBoard, activeBoardId, autoBackup, edges, exportBusy, invalidateBoard, logClient, nodes,
    readOnly, saveAutoBackup, serverNodes, setBoardId, setConnectFromId, setExportBusy,
    setSelectedEdgeId, setSelectedId, showNotice,
  } = props;
  const docs = useExportDocs(props);
  const { linkedCharactersOf, linkedPromptsOf } = docs;
  const code = useExportCode(props);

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
  // Latest state for the interval (v1.6.4): the old closure froze
  // at the last nodes.length change and backed up the OLD canvas.
  const backupStateRef = useRef({ activeBoard, activeBoardId, edges, exportBusy, exportZip, nodes, readOnly, serverNodes });
  backupStateRef.current = { activeBoard, activeBoardId, edges, exportBusy, exportZip, nodes, readOnly, serverNodes }; // latest
  useEffect(() => {
    const check = () => {
      const cfg = autoBackupRef.current;
      const s = backupStateRef.current;
      if (!cfg.enabled || s.readOnly || s.exportBusy) return;
      if (s.activeBoardId == null || s.nodes.length === 0) return;
      const key = `${s.activeBoardId}:${boardStateKey({ nodes: s.serverNodes, edges: s.edges })}`;
      if (key === cfg.lastKey) return;
      if (Date.now() - cfg.lastAt < cfg.intervalMin * 60_000) return;
      saveAutoBackup({ ...cfg, lastAt: Date.now(), lastKey: key });
      logClient("自动备份", `「${s.activeBoard?.name ?? "项目"}」资产包 ZIP 已下载到设备`);
      showNotice("自动备份：正在把资产包 ZIP 下载到你的设备（默认下载文件夹）");
      void s.exportZip(undefined, { directDownload: true });
    };
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const exportVideoPack = useCallback(
    (shot: CanvasNode) => exportVideoPackFile({
      shot, nodes, edges, exportBusy, invalidateBoard, logClient, showNotice,
    }),
    [nodes, edges, exportBusy, invalidateBoard, logClient, showNotice],
  );

  // Generation queue (batch 出图 / 多角度 / 失败重试 share one runner):
  // every job is visible with 排队/生成中/完成/失败 state, waiting jobs
  // can be cancelled individually, the whole queue can be cancelled,
  // failures retry in place, and ETA comes from finished items only.

  return { ...docs, ...code, exportCanvasPng, exportZip, onImportFile, exportTransparentZip, exportAnimatedZip, exportVideoPack }; }
