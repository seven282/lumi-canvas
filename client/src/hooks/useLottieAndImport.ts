import { api } from "../api";
import { fetchLottieText } from "../components/panels/AnimSections";
import { planImportBatch, importGridSpot, isDotLottieFile, IMPORT_LOTTIE_MAX_BYTES } from "../lib/import-files";
import { t } from "../lib/i18n";
import { sanitizeFileBase } from "../lib/primitives";
import { blobText } from "../lib/compat";
import { KIND_META } from "../lib/kind-meta";
import { parseLottieJson, buildLottieHtmlPage, lottieSettingsOf } from "../lib/lottie";
import { requestSaveTarget, saveNoticeText, saveTextFile } from "../lib/save-file";
import type { CanvasNode } from "../lib/types";
import { applyNodeEdgePatch, type PatchBoard } from "../lib/board-patch";
import { fileToBase64 } from "@hatch/space-sdk/client";
import { useCallback, type RefObject } from "react";
import type { ShowNotice, SetSelectedId, InvalidateBoard, LogClient, RevealSpot } from "../lib/app-shared";

export function useLottieAndImport(props: {
  activeBoardId: number | null;
  audioTargetRef: RefObject<number | null>;
  centerWorld: () => { x: number; y: number; };
  findFreeSpot: (w: number, h: number, center: { x: number; y: number; }) => { x: number; y: number; };
  importingRef: RefObject<boolean>;
  invalidateBoard: InvalidateBoard;
  patchBoard: PatchBoard;
  logClient: LogClient;
  lottieInputRef: RefObject<HTMLInputElement | null>;
  lottieTargetRef: RefObject<number | null>;
  markFreshNode: (id: number) => void;
  onAudioChosen: (file: File, opts?: { spot?: { x: number; y: number; } | undefined; quiet?: boolean | undefined; } | undefined) => Promise<boolean>;
  onFileChosen: (file: File, opts?: { spot?: { x: number; y: number; } | undefined; quiet?: boolean | undefined; } | undefined) => Promise<boolean>;
  readOnly: boolean;
  revealSpot: RevealSpot;
  setSelectedId: SetSelectedId;
  showNotice: ShowNotice;
  uploadTargetRef: RefObject<number | null>;
}) {
  const {
    activeBoardId, audioTargetRef, centerWorld, findFreeSpot, importingRef, invalidateBoard, patchBoard,
    logClient, lottieInputRef, lottieTargetRef, markFreshNode, onAudioChosen, onFileChosen,
    readOnly, revealSpot, setSelectedId, showNotice, uploadTargetRef,
  } = props;
  // ---- Lottie upload / export ---
  const pickLottieFor = useCallback((nodeId: number | null) => {
    lottieTargetRef.current = nodeId;
    lottieInputRef.current?.click();
  }, []);

  const onLottieChosen = useCallback(
    async (
      file: File,
      opts?: { spot?: { x: number; y: number }; quiet?: boolean },
    ): Promise<boolean> => {
      if (isDotLottieFile(file.name)) {
        if (!opts?.quiet) showNotice(t("dotLottieNotice"), { kind: "error" });
        return false;
      }
      if (!/\.json$/i.test(file.name) && file.type !== "application/json") {
        if (!opts?.quiet) showNotice("请选择 Lottie JSON 文件（AE Bodymovin / LottieFiles 导出的 .json）");
        return false;
      }
      if (file.size > IMPORT_LOTTIE_MAX_BYTES) {
        if (!opts?.quiet) showNotice("Lottie 文件太大了，请选 8MB 以内的 JSON");
        return false;
      }
      try {
        const text = await blobText(file);
        const parsed = parseLottieJson(text);
        if (!parsed.ok) {
          if (!opts?.quiet) showNotice(parsed.error, { kind: "error" });
          return false;
        }
        let target = lottieTargetRef.current;
        let created: CanvasNode | null = null;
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
          created = node;
          setSelectedId(node.id);
          markFreshNode(node.id);
        }
        const { dataBase64 } = await fileToBase64(file);
        const uploaded = await api.uploadLottie({ nodeId: target, dataBase64, fileName: file.name.slice(0, 120), });
        const patched = patchBoard(
          (old) => applyNodeEdgePatch(old, {
            nodes: created ? [created] : [],
            nodePatches: new Map([[target, {
              imageUrl: uploaded.lottieUrl, thumbUrl: null,
              imageBlobKey: uploaded.imageBlobKey, thumbBlobKey: null,
              updatedAt: uploaded.updatedAt, data: uploaded.data,
            }]]),
          }),
          created ? 2 : 1,
        );
        if (!patched) invalidateBoard("no-cache-fallback");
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
    [activeBoardId, centerWorld, findFreeSpot, invalidateBoard, patchBoard, markFreshNode, revealSpot, setSelectedId, showNotice],
  );

  /* Batch / folder import: many files (or a whole dropped folder) land as a grid of cards around the drop point.
     Sequential on purpose — uploads stay ordered and the board never floods; unsupported files are skipped and
     counted, batch capped. */
  const importFiles = useCallback(
    async (files: File[], origin?: { x: number; y: number }) => {
      if (readOnly) { showNotice("只读模式不能导入"); return; }
      if (importingRef.current) { showNotice("正在导入上一批，等它跑完"); return; }
      const plan = planImportBatch(files);
      if (plan.accepted.length === 0) {
        showNotice(plan.dotLottie > 0 ? t("dotLottieNotice") : "没有可导入的文件（支持图片、音频、Lottie JSON）", { kind: "error" });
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
      // No whole-board refetch (151): each file patched its own card into the cache as it landed.
      if (total > 1 || plan.skipped > 0 || plan.overflow > 0 || plan.dotLottie > 0) {
        const extra = [
          plan.dotLottie > 0 ? `${plan.dotLottie} ${t("dotLottieSkipped")}` : "",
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
    [readOnly, centerWorld, onAudioChosen, onLottieChosen, logClient, showNotice],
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

  return { pickLottieFor, onLottieChosen, importFiles, exportLottieCard };
}
