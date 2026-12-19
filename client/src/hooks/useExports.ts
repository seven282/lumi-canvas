// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../api";
import { parseDesign } from "../components/panels/UiDesign";
import { renderAnimatedBlob } from "../lib/anim-export";
import { animSettingsOf, STICKER_SETTINGS, animPresetOf } from "../lib/animation";
import { copyText, type ExportScope, boardStateKey } from "../lib/app-shared";
import { renderCanvasPng } from "../lib/canvas-png";
import { buildComfyWorkflow } from "../lib/comfy-workflow";
import { stripLeadingTitle, parseDurationSeconds, resolveCodeExportTarget, sanitizeFileBase, buildImagePageHtml, type ZipEntry, makeZipBlob, clamp, hasCardImage, CUTOUT_DEFAULTS } from "../lib/core";
import { buildMarkdownPack, buildCsv, buildStoryboardCsv, buildShotPromptPack, buildProjectData, buildPromptsText } from "../lib/export-pack";
import { imageExt } from "../lib/image-canvas";
import { blobToBase64, loadImageElement, computeCutout, cutoutToCanvas, cutoutBBox, cropCanvas, canvasToPngBlob, referencePayloadFor, referenceNodeFor } from "../lib/image-tools";
import { KIND_META } from "../lib/kind-meta";
import { linkedOfKind, audioLabel, frameMembers, summaryLines, sortedShots } from "../lib/node-utils";
import { characterPack, shotVideoPrompt, frameTitlesOf, adapterPack, editShotsOf } from "../lib/prompt-pack";
import { exportFileName, saveTextFile, saveNoticeText, requestSaveTarget, exportStamp, saveBlob, type SaveTarget } from "../lib/save-file";
import { type CanvasEdge, type CanvasNode, type Kind } from "../lib/types";
import { toSkillDesignJson } from "../lib/ui-design";
import { exportHtml as exportUiHtml, exportReact as exportUiReact, exportTokens as exportUiTokens, codeExportFiles } from "../lib/ui-design-export";
import { shotTimeRanges, buildSrt, buildEditList, buildQcReport, qcSummary, videoModelOf } from "../lib/video";
import { buildAss, subtitleCuesOf, subtitleFontSize, subtitleStyleOf } from "../lib/timeline-keyframes";
import { useCallback, useMemo, useRef, useEffect, type Dispatch, type SetStateAction } from "react";
export function useExports(props: {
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
}) {
  const {
    activeBoard, activeBoardId, autoBackup, edges, exportBusy, invalidateBoard,
    logClient, nodeById, nodes, readOnly, saveAutoBackup, selectedIds,
    serverNodes, setBoardId, setConnectFromId, setExportBusy, setSelectedEdgeId, setSelectedId,
    showNotice,
  } = props;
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
    const cues = subtitleCuesOf(shots, shotTimeRanges(shots.map((x) => x.durationSec)));
    if (cues.length === 0) {
      showNotice("还没有带台词的镜头，先给镜头填台词再导出字幕");
      return;
    }
    const filename = exportFileName(activeBoard.name, "字幕", "srt");
    const result = await saveTextFile(buildSrt(cues), filename, "text/plain;charset=utf-8");
    showNotice(saveNoticeText(result, `${cues.length} 条字幕，按镜头时长对齐`));
  }, [activeBoard, nodes, edges, linkedCharactersOf, showNotice]);

  const exportSubtitlesAss = useCallback(async () => {
    if (!activeBoard) return;
    const shots = editShotsOf(nodes, edges, linkedCharactersOf);
    const cues = subtitleCuesOf(shots, shotTimeRanges(shots.map((x) => x.durationSec)));
    if (cues.length === 0) {
      showNotice("还没有带台词的镜头，先给镜头填台词再导出字幕");
      return;
    }
    const baseStyle = subtitleStyleOf(shots[0]?.data.subtitleStyle);
    const style = { ...baseStyle, fontSize: subtitleFontSize(shots[0]?.data.subtitleSize, baseStyle.fontSize) };
    const filename = exportFileName(activeBoard.name, "字幕", "ass");
    const result = await saveTextFile(buildAss(cues, style), filename, "text/plain;charset=utf-8");
    showNotice(saveNoticeText(result, `${cues.length} 条字幕 · ${style.label}，导入剪辑软件即带样式`));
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

  return { linkedCharactersOf, linkedAudioOf, linkedPromptsOf, copyNodePack, exportMarkdown, exportWorkflow, exportCsv, exportStoryboard, exportShotPack, exportSubtitles, exportSubtitlesAss, exportEditList, exportQcReport, exportProjectJson, uiFrameNodes, exportSelection, codeTarget, selectedUiFrame, exportSelectedImageHtml, exportUiCode, exportCanvasPng, exportZip, onImportFile, exportTransparentZip, exportAnimatedZip, exportVideoPack }; }
