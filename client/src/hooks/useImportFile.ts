// Project JSON import: validate + recreate as a new board.
import { useCallback, type Dispatch, type SetStateAction } from "react";
import { api } from "../api";
import { clamp } from "../lib/primitives";
import type { Kind } from "../lib/types";
// Import caps mirror the server (MAX_BOARD_NODES/EDGES in shared-blobs.ts).
const IMPORT_MAX_NODES = 5000, IMPORT_MAX_EDGES = 10000, IMPORT_MAX_BYTES = 20 * 1024 * 1024;

export function useImportFile(props: {
  exportBusy: string | null;
  invalidateWorkspace: () => void;
  setExportBusy: Dispatch<SetStateAction<string | null>>;
  setBoardId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setConnectFromId: Dispatch<SetStateAction<number | null>>;
  showNotice: (text: string) => void;
}) {
  const {
    exportBusy, invalidateWorkspace, setExportBusy, setBoardId,
    setSelectedId, setSelectedEdgeId, setConnectFromId, showNotice,
  } = props;
  const onImportFile = useCallback(
    async (file: File) => {
      if (exportBusy) return;
      setExportBusy("import");
      try {
        if (file.size > IMPORT_MAX_BYTES) {
          throw new Error(`项目 JSON 太大（${(file.size / 1048576).toFixed(1)}MB），上限 20MB，已拒绝导入`);
        }
        const parsed: unknown = JSON.parse(await file.text());
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          throw new Error("这个文件不是导出的项目 JSON");
        }
        const root = parsed as Record<string, unknown>;
        if (root.format !== "infinite-canvas-project" || !Array.isArray(root.nodes)) {
          throw new Error("这个文件不是导出的项目 JSON");
        }
        const kinds: Kind[] = ["text", "character", "image", "prompt", "shot", "note", "ipadapter",
          "instantid", "frame", "comment", "shape", "audio", "subject", "ui", "lottie"];
        const str = (v: unknown, max: number) =>
          typeof v === "string" ? v.slice(0, max) : "";
        const num = (v: unknown, fallback: number) =>
          typeof v === "number" && Number.isFinite(v) ? v : fallback;
        const rawEdges = Array.isArray(root.edges) ? root.edges : [];
        // Over-limit imports are refused outright (never silently
        // truncated): say exactly how much would have been dropped.
        if (root.nodes.length > IMPORT_MAX_NODES || rawEdges.length > IMPORT_MAX_EDGES) {
          throw new Error(
            `项目超出导入上限：${root.nodes.length} 张卡（上限 ${IMPORT_MAX_NODES}，多 ${Math.max(0, root.nodes.length - IMPORT_MAX_NODES)} 张）、` +
            `${rawEdges.length} 条连线（上限 ${IMPORT_MAX_EDGES}，多 ${Math.max(0, rawEdges.length - IMPORT_MAX_EDGES)} 条），已拒绝导入，未丢弃任何数据`,
          );
        }
        // Review11: count dropped cards/fields/edges for the notice.
        let droppedNodes = 0, droppedFields = 0, droppedRawEdges = 0;
        const importNodes = (root.nodes as unknown[])
          .flatMap((raw) => {
            if (!raw || typeof raw !== "object") { droppedNodes++; return []; }
            const n = raw as Record<string, unknown>;
            const kind = kinds.find((k) => k === n.kind);
            if (!kind || typeof n.id !== "number") { droppedNodes++; return []; }
            const data: Record<string, string> = {};
            if (n.data && typeof n.data === "object" && !Array.isArray(n.data)) {
              for (const [k, v] of Object.entries(
                n.data as Record<string, unknown>,
              )) {
                if (typeof v === "string") data[k] = v.slice(0, k === "uiDesign" ? 120000 : 4000);
                else droppedFields++;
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
        const importEdges = rawEdges
          .flatMap((raw) => {
            if (!raw || typeof raw !== "object") { droppedRawEdges++; return []; }
            const e = raw as Record<string, unknown>;
            if (typeof e.fromId !== "number" || typeof e.toId !== "number") {
              droppedRawEdges++;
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
        const { id, nodeCount, droppedEdges } = await api.importBoard({
          name,
          nodes: importNodes,
          edges: importEdges,
        });
        setBoardId(id);
        setSelectedId(null);
        setSelectedEdgeId(null);
        setConnectFromId(null);
        // Import lands as a NEW board (151): only the project
        // list is stale; switching boards fetches the new one.
        invalidateWorkspace();
        showNotice(
          `已导入项目「${name}」（${nodeCount} 张卡），图片请按资产包 images 文件夹重新上传` +
            (droppedNodes > 0 ? `；${droppedNodes} 张无效卡已跳过` : "") +
            (droppedFields > 0 ? `；${droppedFields} 个非文本字段已跳过` : "") +
            (droppedEdges + droppedRawEdges > 0 ? `；${droppedEdges + droppedRawEdges} 条无效连线已跳过` : ""),
        );
      } catch (e) {
        showNotice(
          e instanceof Error ? e.message : "导入失败，请确认是导出的项目 JSON",
        );
      } finally {
        setExportBusy(null);
      }
    },
    [exportBusy, invalidateWorkspace, showNotice],
  );
  return onImportFile;
}
