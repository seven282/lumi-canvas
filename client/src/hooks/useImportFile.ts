import { useCallback } from "react";
import { api } from "../api";
import { clamp } from "../lib/primitives";
import { blobArrayBuffer, blobText } from "../lib/compat";
import { KIND_META } from "../lib/kind-meta";
import { parseStoredZip, backfillZipAssets } from "../lib/zip-import";
import type { Kind, StringMap } from "../lib/types";
import { parseJsonCanvas, JSON_CANVAS_MAX_BYTES } from "../lib/json-canvas";
import { isDotLottieFile } from "../lib/import-files";
import { t } from "../lib/i18n";
import type { SetIdState, ShowNotice, Setter } from "../lib/app-shared";
const IMPORT_MAX_NODES = 5000, IMPORT_MAX_EDGES = 10000, IMPORT_MAX_BYTES = 20 * 1024 * 1024;


export function useImportFile(props: {
  exportBusy: string | null; invalidateWorkspace: () => void;
  setExportBusy: Setter<string | null>; setBoardId: SetIdState;
  setSelectedId: (id: number | null) => void; setSelectedEdgeId: SetIdState;
  setConnectFromId: SetIdState; showNotice: ShowNotice;
}) {
  const { exportBusy, invalidateWorkspace, setExportBusy, setBoardId,
    setSelectedId, setSelectedEdgeId, setConnectFromId, showNotice } = props;
  const onImportFile = useCallback(
    async (file: File) => {
      if (exportBusy) return;
      setExportBusy("import");
      try {
        if (isDotLottieFile(file.name)) throw new Error(t("dotLottieNotice"));
        if (/\.canvas$/i.test(file.name)) {
          if (file.size > JSON_CANVAS_MAX_BYTES) throw new Error(`JSON Canvas 太大（${(file.size / 1048576).toFixed(1)}MB），上限 20MB，已拒绝导入，未新建画布`);
          const doc = parseJsonCanvas(await blobText(file));
          const name = file.name.replace(/\.canvas$/i, "").slice(0, 60) || "导入的 JSON Canvas";
          const { id, nodeCount, droppedEdges } = await api.importBoard({ name, nodes: doc.nodes, edges: doc.edges });
          setBoardId(id); setSelectedId(null); setSelectedEdgeId(null); setConnectFromId(null); invalidateWorkspace();
          showNotice(`已导入 JSON Canvas「${name}」（${nodeCount} 张卡、${doc.edges.length - droppedEdges} 条连线）` +
            (doc.skippedNodes ? `；${doc.skippedNodes} 个无效节点已跳过` : "") +
            (doc.skippedEdges + droppedEdges ? `；${doc.skippedEdges + droppedEdges} 条无效连线已跳过` : ""));
          return;
        }
        let zipEntries: Map<string, Uint8Array> | null = null;
        let projectText: string | null = null;
        if (/\.zip$/i.test(file.name) || file.type === "application/zip") {
          if (file.size > 200 * 1024 * 1024) throw new Error("资产包 ZIP 太大（上限 200MB），已拒绝导入");
          zipEntries = parseStoredZip(await blobArrayBuffer(file));
          const jsonEntry = [...zipEntries].find(([n]) => n.endsWith("项目数据.json"));
          if (!jsonEntry) throw new Error("这个 ZIP 里没有项目数据.json，不是资产包");
          projectText = new TextDecoder().decode(jsonEntry[1]);
        }
        if (!zipEntries && file.size > IMPORT_MAX_BYTES) {
          throw new Error(`项目 JSON 太大（${(file.size / 1048576).toFixed(1)}MB），上限 20MB，已拒绝导入`);
        }
        const parsed: unknown = JSON.parse(projectText ?? (await blobText(file)));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("这个文件不是导出的项目 JSON");
        }
        const root = parsed as Record<string, unknown>;
        if (root.format !== "infinite-canvas-project" || !Array.isArray(root.nodes)) {
          throw new Error("这个文件不是导出的项目 JSON");
        }
        const kinds = Object.keys(KIND_META) as Kind[]; // #501 one kind list
        const str = (v: unknown, max: number) =>
          typeof v === "string" ? v.slice(0, max) : "";
        const num = (v: unknown, fallback: number) =>
          typeof v === "number" && Number.isFinite(v) ? v : fallback;
        const rawEdges = Array.isArray(root.edges) ? root.edges : [];
        if (root.nodes.length > IMPORT_MAX_NODES || rawEdges.length > IMPORT_MAX_EDGES) {
          throw new Error(
            `项目超出导入上限：${root.nodes.length} 张卡（上限 ${IMPORT_MAX_NODES}，多 ${Math.max(0, root.nodes.length - IMPORT_MAX_NODES)} 张）、` +
            `${rawEdges.length} 条连线（上限 ${IMPORT_MAX_EDGES}，多 ${Math.max(0, rawEdges.length - IMPORT_MAX_EDGES)} 条），已拒绝导入，未丢弃任何数据`,
          );
        }
        let droppedNodes = 0, droppedFields = 0, droppedRawEdges = 0;
        const importNodes = (root.nodes as unknown[])
          .flatMap((raw) => {
            if (!raw || typeof raw !== "object") { droppedNodes++; return []; }
            const n = raw as Record<string, unknown>;
            const kind = kinds.find((k) => k === n.kind);
            if (!kind || typeof n.id !== "number") { droppedNodes++; return []; }
            const data: StringMap = {};
            if (n.data && typeof n.data === "object" && !Array.isArray(n.data)) {
              for (const [k, v] of Object.entries(n.data as Record<string, unknown>,)) {
                if (typeof v === "string") data[k] = v.slice(0, k === "uiDesign" ? 120000 : 4000);
                else droppedFields++;
              }
            }
            return [{ id: Math.trunc(n.id), kind, title: str(n.title, 80),
              x: num(n.x, 0), y: num(n.y, 0), w: clamp(num(n.w, 272), 40, 3000),
              h: clamp(num(n.h, 320), 24, 3000), z: Math.trunc(num(n.z, 1)),
              color: str(n.color, 20) || "orange", data,
              imageFile: str(n.imageFile, 200), videoFile: str(n.videoFile, 200) }];
          });
        if (importNodes.length === 0) {
          throw new Error("这个项目 JSON 里没有可导入的卡片");
        }
        const importEdges = rawEdges
          .flatMap((raw) => {
            if (!raw || typeof raw !== "object") { droppedRawEdges++; return []; }
            const e = raw as Record<string, unknown>;
            if (typeof e.fromId !== "number" || typeof e.toId !== "number") {
              droppedRawEdges++;
              return [];
            }
            return [{ fromId: Math.trunc(e.fromId), toId: Math.trunc(e.toId), label: str(e.label, 60), },];
          });
        const boardName = root.board && typeof root.board === "object"
          ? str((root.board as Record<string, unknown>).name, 60) : "";
        const name = boardName || file.name.replace(/\.json$/i, "").slice(0, 60) || "导入的项目";
        const { id, nodeCount, droppedEdges, idMap } = await api.importBoard({ name,
          nodes: importNodes.map(({ imageFile: _i, videoFile: _v, ...rest }) => rest), edges: importEdges });
        let backfilled = 0, backfillFailed = 0;
        if (zipEntries) {
          const r = await backfillZipAssets(zipEntries, importNodes, idMap,
            (nodeId, dataBase64, mimeType) => api.uploadImage({ nodeId, dataBase64, mimeType }),
            (nodeId, dataBase64, mimeType) => api.importNodeVideo({ nodeId, dataBase64, mimeType }),
            (nodeId, dataBase64, mimeType, fileName) => api.uploadAudio({ nodeId, dataBase64, mimeType, fileName }),
            (nodeId, dataBase64, fileName) => api.uploadLottie({ nodeId, dataBase64, fileName }));
          backfilled = r.done; backfillFailed = r.failed;
        }
        setBoardId(id); setSelectedId(null); setSelectedEdgeId(null);
        setConnectFromId(null); invalidateWorkspace();
        showNotice(
          `已导入项目「${name}」（${nodeCount} 张卡）${zipEntries ? `，回填图片/视频/音频/Lottie ${backfilled} 个${backfillFailed ? `，${backfillFailed} 个失败（不支持的格式或文件缺失；项目已建好 id=${id}，修好资产包后重新导入或在卡上手动补图）` : ""}` : "，图片请按资产包 images 文件夹重新上传"}` +
            (droppedNodes > 0 ? `；${droppedNodes} 张无效卡已跳过` : "") +
            (droppedFields > 0 ? `；${droppedFields} 个非文本字段已跳过` : "") +
            (droppedEdges + droppedRawEdges > 0 ? `；${droppedEdges + droppedRawEdges} 条无效连线已跳过` : ""),
        );
      } catch (e) {
        showNotice(e instanceof Error ? e.message : "导入失败，请确认是导出的项目 JSON",);
      } finally {
        setExportBusy(null);
      }
    },
    [exportBusy, invalidateWorkspace, showNotice],
  );
  return onImportFile;
}
