// unchanged.
import { copyText, type ExportScope } from "../lib/app-shared";
import { buildComfyWorkflow } from "../lib/comfy-workflow";
import { stripLeadingTitle, clipSeconds } from "../lib/primitives";
import { buildMarkdownPack, buildCsv, buildStoryboardCsv, buildShotPromptPack, buildProjectData } from "../lib/export-pack";
import { buildJsonCanvas } from "../lib/json-canvas";
import { KIND_META } from "../lib/kind-meta";
import { linkedOfKind, audioLabel, frameMembers, summaryLines, sortedShots } from "../lib/node-utils";
import { buildStoryboardBatchZip } from "../lib/storyboard-export";
import { characterPack, shotVideoPrompt, frameTitlesOf, adapterPack, editShotsOf } from "../lib/prompt-pack";
import { exportFileName, saveTextFile, saveNoticeText, saveBlob } from "../lib/save-file";
import type { CanvasNode } from "../lib/types";
import { shotTimeRanges, buildSrt, buildEditList, buildEdl, buildFcpxml, buildOtio, buildXmeml, buildQcReport, qcSummary } from "../lib/video";
import { buildAss, subtitleCuesOf, subtitleFontSize, subtitleStyleOf, translationCoverage } from "../lib/timeline-keyframes";
import { useCallback } from "react";
import type { ExportsProps } from "./useExportsProps";

export function useExportDocs(props: ExportsProps) {
  const {
    activeBoard, edges, logClient, nodeById, nodes, showNotice,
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
    const adapterCount = useNodes.filter((n) => n.kind === "ipadapter" || n.kind === "instantid",).length;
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
    const result = await saveTextFile(buildCsv(useNodes, linkedCharactersOf), filename, "text/csv;charset=utf-8",);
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
    const totalSec = shots.reduce((sum, s) => sum + clipSeconds(s.data), 0,);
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
      buildShotPromptPack(activeBoard.name, nodes, linkedCharactersOf, linkedPromptsOf, edges,),
      filename,
      "text/plain;charset=utf-8",
    );
    showNotice(saveNoticeText(result, "按镜号逐段粘贴到视频工具"));
  }, [activeBoard, nodes, linkedCharactersOf, linkedPromptsOf, showNotice]);

  /** 分镜批量导出: one ZIP, built in lib/storyboard-export. */
  const exportStoryboardBatch = useCallback(async () => {
    if (!activeBoard) return;
    const pack = await buildStoryboardBatchZip({
      boardName: activeBoard.name,
      nodes,
      edges,
      linkedCharactersOf,
      linkedPromptsOf,
    });
    if (!pack) {
      showNotice("还没有镜头卡，先建镜头再批量导出分镜");
      return;
    }
    const filename = exportFileName(activeBoard.name, "分镜批量导出", "zip");
    const result = await saveBlob(pack.blob, filename);
    logClient("分镜批量导出", `${pack.shotCount} 镜 · ${pack.imageCount} 张分镜图`);
    showNotice(saveNoticeText(result, `${pack.shotCount} 镜 · 分镜表+提示词包+说明${pack.imageCount ? `+${pack.imageCount} 张分镜图` : "（还没有分镜图）"}`));
  }, [activeBoard, nodes, edges, linkedCharactersOf, linkedPromptsOf, logClient, showNotice]);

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
    const cov = translationCoverage(shots);
    showNotice(saveNoticeText(result, `${cues.length} 条字幕，按镜头时长对齐${cov.translated ? `，${cov.translated}/${cov.total} 条带英文双语` : ""}`));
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
    const cov = translationCoverage(shots);
    showNotice(saveNoticeText(result, `${cues.length} 条字幕 · ${style.label}，导入剪辑软件即带样式${cov.translated ? `，${cov.translated}/${cov.total} 条带英文双语` : ""}`));
  }, [activeBoard, nodes, edges, linkedCharactersOf, showNotice]);

  const exportEditList = useCallback(async () => {
    if (!activeBoard) return;
    const shots = editShotsOf(nodes, edges, linkedCharactersOf);
    if (shots.length === 0) {
      showNotice("还没有镜头卡，先建镜头再导出剪辑清单");
      return;
    }
    const filename = exportFileName(activeBoard.name, "剪辑清单", "txt");
    const result = await saveTextFile(buildEditList(activeBoard.name, shots), filename, "text/plain;charset=utf-8",);
    showNotice(saveNoticeText(result, "视频/字幕/音频三轨，按时间码在剪映里对齐"));
  }, [activeBoard, nodes, edges, linkedCharactersOf, showNotice]);

  /** 剪辑交接导出共用：EDL / FCPXML / OTIO / FCP7 XML。 */
  const exportEditDoc = useCallback(
    async (label: string, ext: string, mime: string,
      build: typeof buildEdl, notice: string) => {
      if (!activeBoard) return;
      const shots = editShotsOf(nodes, edges, linkedCharactersOf);
      if (shots.length === 0) {
        showNotice(`还没有镜头卡，先建镜头再导出 ${label}`);
        return;
      }
      const filename = exportFileName(activeBoard.name, `剪辑${label}`, ext);
      const result = await saveTextFile(build(activeBoard.name, shots), filename, mime);
      showNotice(saveNoticeText(result, notice));
    },
    [activeBoard, nodes, edges, linkedCharactersOf, showNotice],
  );
  const exportEdl = useCallback(() => exportEditDoc("EDL", "edl",
    "text/plain;charset=utf-8", buildEdl, "可导入 DaVinci Resolve / Premiere 对齐镜头"), [exportEditDoc]);
  const exportFcpxml = useCallback(() => exportEditDoc("FCPXML", "fcpxml",
    "application/xml;charset=utf-8", buildFcpxml, "可导入 Final Cut Pro / DaVinci Resolve 对齐镜头"), [exportEditDoc]);
  const exportOtio = useCallback(() => exportEditDoc("OTIO", "otio", "application/json;charset=utf-8", buildOtio, "可导入 Resolve / Premiere 对齐镜头"), [exportEditDoc]);
  const exportXmeml = useCallback(() => exportEditDoc("FCP7 XML", "xml", "application/xml;charset=utf-8", buildXmeml, "可导入 Premiere / Resolve 对齐镜头"), [exportEditDoc]);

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
    showNotice(saveNoticeText(result, "在导出菜单里选「导入项目 / .canvas」可恢复"),);
  }, [activeBoard, nodes, edges, showNotice]);
  const exportJsonCanvas = useCallback(async () => {
    if (!activeBoard) return;
    if (nodes.length === 0) { showNotice("画布还是空的，先建一张卡再导出"); return; } const filename = exportFileName(activeBoard.name, "JSONCanvas", "canvas", "project-label");
    const result = await saveTextFile(JSON.stringify(buildJsonCanvas(nodes, edges), null, 2), filename, "application/json;charset=utf-8");
    showNotice(saveNoticeText(result, "可在 Obsidian 打开；媒体卡只引用文件名"));
  }, [activeBoard, nodes, edges, showNotice]);
  return { linkedCharactersOf, linkedAudioOf, linkedPromptsOf, copyNodePack, exportMarkdown, exportWorkflow, exportCsv, exportStoryboard, exportShotPack, exportStoryboardBatch, exportSubtitles, exportSubtitlesAss, exportEditList, exportEdl, exportFcpxml, exportOtio, exportXmeml, exportQcReport, exportProjectJson, exportJsonCanvas };
}
