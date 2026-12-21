// Component engineering (v1.3.3): UI code exports split verbatim from
// useExports.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { parseDesign } from "../lib/ui-design-io";
import { fetchRequired } from "../lib/export-fetch";
import { resolveCodeExportTarget, buildImagePageHtml } from "../lib/export-target";
import { makeZipBlobAsync } from "../lib/zip-async";
import { sanitizeFileBase } from "../lib/primitives";
import type { ZipEntry } from "../lib/zip";
import { blobToBase64 } from "../lib/image-tools";
import { exportFileName, saveTextFile, saveNoticeText, requestSaveTarget, exportStamp, saveBlob } from "../lib/save-file";
import { type CanvasNode } from "../lib/types";
import { toSkillDesignJson } from "../lib/ui-design-io";
import { exportHtml as exportUiHtml, exportReact as exportUiReact, exportTokens as exportUiTokens, codeExportFiles } from "../lib/ui-design-export";
import { useCallback, useMemo } from "react";
import type { ExportsProps } from "./useExportsProps";

export function useExportCode(props: ExportsProps) {
  const {
    activeBoard, exportBusy, nodeById, nodes, selectedIds, setExportBusy, showNotice,
  } = props;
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
        const res = await fetchRequired(node.imageUrl);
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
        const result = await saveBlob(await makeZipBlobAsync(entries), filename, target);
        showNotice(saveNoticeText(result, `${frames.length} 个画板，每画板一个文件夹，代码可直接编辑`));
      } catch {
        showNotice("导出代码失败，请再试一次");
      } finally {
        setExportBusy(null);
      }
    },
    [activeBoard, exportBusy, codeTarget, exportSelectedImageHtml, showNotice],
  );
  return { uiFrameNodes, exportSelection, codeTarget, selectedUiFrame, exportSelectedImageHtml, exportUiCode };
}
