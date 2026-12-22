// Whole-board document exports. Review18 #583: every export
// here awaits the whole board (paged pull when truncated) and
// REFUSES on an incomplete pull — a partial backup that looks
// complete is worse than no file. #600: the save target is
// requested first, inside the click gesture, so Windows keeps
// the folder picker after the (possibly slow) pull/pack.
import { copyText, type ExportScope } from "../lib/app-shared";
import { buildComfyWorkflow } from "../lib/comfy-workflow";
import { clipSeconds } from "../lib/primitives";
import { buildMarkdownPack, buildCsv, buildStoryboardCsv, buildShotPromptPack, buildProjectData } from "../lib/export-pack";
import { buildJsonCanvas } from "../lib/json-canvas";
import { linkedOfKind, sortedShots } from "../lib/node-utils";
import { linkedIn, nodePackText } from "../lib/export-linked";
import { buildStoryboardBatchZip } from "../lib/storyboard-export";
import { editShotsOf } from "../lib/prompt-pack";
import { exportFileName, requestSaveTarget, saveTextFile, saveNoticeText, saveBlob, type SaveTarget } from "../lib/save-file";
import type { CanvasNode } from "../lib/types";
import { shotTimeRanges, buildSrt, buildEditList, buildEdl, buildFcpxml, buildOtio, buildXmeml, buildQcReport, qcSummary } from "../lib/video";
import { buildAss, subtitleCuesOf, subtitleFontSize, subtitleStyleOf, translationCoverage } from "../lib/timeline-keyframes";
import { useCallback } from "react";
import type { ExportsProps } from "./useExportsProps";
import { useWholeBoard, WHOLE_BOARD_INCOMPLETE, type WholeBoard } from "./useWholeBoard";
export function useExportDocs(props: ExportsProps) {
  const {
    activeBoard, edges, logClient, nodes, showNotice,
  } = props;
  const ensureWholeBoard = useWholeBoard(props);
  const linkedCharactersOf = useCallback(
    (shotId: number): CanvasNode[] =>
      linkedIn(nodes, edges, shotId, ["character", "subject"]),
    [nodes, edges],
  );
  const linkedAudioOf = useCallback(
    (shotId: number): CanvasNode[] => linkedOfKind(nodes, edges, shotId, ["audio"]),
    [nodes, edges],
  );
  const linkedPromptsOf = useCallback(
    (shotId: number): CanvasNode[] =>
      linkedIn(nodes, edges, shotId, ["prompt"]),
    [nodes, edges],
  );
  /** Save target first (gesture), then whole board; null = stop
   *  (cancelled picker or incomplete pull, already noticed). */
  const prepare = useCallback(async (
    filename: string, scope?: ExportScope,
  ): Promise<{ whole: WholeBoard; target: SaveTarget } | null> => {
    const target = await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      showNotice(saveNoticeText({ status: "cancelled", filename }));
      return null;
    }
    const whole = await ensureWholeBoard(scope);
    if (!whole.complete) {
      showNotice(WHOLE_BOARD_INCOMPLETE);
      return null;
    }
    return { whole, target };
  }, [ensureWholeBoard, showNotice]);
  const copyNodePack = useCallback(
    async (node: CanvasNode) => {
      const text = nodePackText(node, nodes, edges);
      if (!text.trim()) {
        showNotice("这张卡还是空的，先填点内容");
        return;
      }
      showNotice((await copyText(text)) ? "已复制，去粘贴到生成工具吧" : "复制失败，请手动选中文字复制");
    },
    [nodes, edges, showNotice],
  );
  const exportMarkdown = useCallback(
    async (scope?: ExportScope) => {
      if (!activeBoard) return;
      if ((scope?.nodes.length ?? activeBoard.nodeCount) === 0) {
        showNotice("画布还是空的，先建一张卡再导出");
        return;
      }
      const baseName = scope
        ? `${activeBoard.name}-${scope.label}`
        : activeBoard.name;
      const filename = exportFileName(baseName, "人物资产包", "md");
      const prep = await prepare(filename, scope);
      if (!prep) return;
      const useNodes = prep.whole.nodes; const useEdges = prep.whole.edges;
      const result = await saveTextFile(
        buildMarkdownPack(baseName, useNodes,
          (id) => linkedIn(useNodes, useEdges, id, ["character", "subject"]),
          undefined, useEdges),
        filename,
        "text/markdown;charset=utf-8",
        prep.target,
      );
      showNotice(saveNoticeText(result));
    },
    [activeBoard, prepare, showNotice],
  );
  const exportWorkflow = useCallback(async (scope?: ExportScope) => {
    if (!activeBoard) return;
    const baseName = scope ? `${activeBoard.name}-${scope.label}` : activeBoard.name;
    const filename = exportFileName(baseName, "ComfyUI工作流", "json");
    const prep = await prepare(filename, scope);
    if (!prep) return;
    const useNodes = prep.whole.nodes;
    const workflow = buildComfyWorkflow(baseName, useNodes, prep.whole.edges);
    const result = await saveTextFile(
      JSON.stringify(workflow, null, 2),
      filename,
      "application/json;charset=utf-8",
      prep.target,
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
  }, [activeBoard, prepare, showNotice]);
  const exportCsv = useCallback(async (scope?: ExportScope) => {
    if (!activeBoard) return;
    if ((scope?.nodes.length ?? activeBoard.nodeCount) === 0) {
      showNotice("画布还是空的，先建一张卡再导出");
      return;
    }
    const baseName = scope ? `${activeBoard.name}-${scope.label}` : activeBoard.name;
    const filename = exportFileName(baseName, "资产清单", "csv");
    const prep = await prepare(filename, scope);
    if (!prep) return;
    const useNodes = prep.whole.nodes;
    const result = await saveTextFile(
      buildCsv(useNodes,
        (id) => linkedIn(useNodes, prep.whole.edges, id, ["character", "subject"])),
      filename, "text/csv;charset=utf-8", prep.target);
    showNotice(saveNoticeText(result, `共 ${useNodes.length} 张卡`));
  }, [activeBoard, prepare, showNotice]);
  const exportStoryboard = useCallback(async () => {
    if (!activeBoard) return;
    const filename = exportFileName(activeBoard.name, "分镜表", "csv");
    const prep = await prepare(filename);
    if (!prep) return;
    const useNodes = prep.whole.nodes; const useEdges = prep.whole.edges;
    const shots = sortedShots(useNodes);
    if (shots.length === 0) {
      showNotice("还没有镜头卡，先建镜头再导出分镜表");
      return;
    }
    const result = await saveTextFile(
      buildStoryboardCsv(useNodes,
        (id) => linkedIn(useNodes, useEdges, id, ["character", "subject"]),
        (id) => linkedIn(useNodes, useEdges, id, ["prompt"]),
        useEdges),
      filename,
      "text/csv;charset=utf-8",
      prep.target,
    );
    const totalSec = shots.reduce((sum, s) => sum + clipSeconds(s.data), 0,);
    showNotice(
      saveNoticeText(
        result,
        `${shots.length} 镜${totalSec > 0 ? `，总时长约 ${totalSec} 秒` : ""}`,
      ),
    );
  }, [activeBoard, prepare, showNotice]);
  const exportShotPack = useCallback(async () => {
    if (!activeBoard) return;
    const filename = exportFileName(activeBoard.name, "逐镜提示词包", "txt");
    const prep = await prepare(filename);
    if (!prep) return;
    const useNodes = prep.whole.nodes; const useEdges = prep.whole.edges;
    const shots = sortedShots(useNodes);
    if (shots.length === 0) {
      showNotice("还没有镜头卡，先建镜头再导出逐镜提示词包");
      return;
    }
    const result = await saveTextFile(
      buildShotPromptPack(activeBoard.name, useNodes,
        (id) => linkedIn(useNodes, useEdges, id, ["character", "subject"]),
        (id) => linkedIn(useNodes, useEdges, id, ["prompt"]),
        useEdges),
      filename,
      "text/plain;charset=utf-8",
      prep.target,
    );
    showNotice(saveNoticeText(result, "按镜号逐段粘贴到视频工具"));
  }, [activeBoard, prepare, showNotice]);
  /** 分镜批量导出: one ZIP, built in lib/storyboard-export. */
  const exportStoryboardBatch = useCallback(async () => {
    if (!activeBoard) return;
    const filename = exportFileName(activeBoard.name, "分镜批量导出", "zip");
    const prep = await prepare(filename);
    if (!prep) return;
    const useNodes = prep.whole.nodes; const useEdges = prep.whole.edges;
    const pack = await buildStoryboardBatchZip({
      boardName: activeBoard.name,
      nodes: useNodes,
      edges: useEdges,
      linkedCharactersOf: (id) =>
        linkedIn(useNodes, useEdges, id, ["character", "subject"]),
      linkedPromptsOf: (id) => linkedIn(useNodes, useEdges, id, ["prompt"]),
    });
    if (!pack) {
      showNotice("还没有镜头卡，先建镜头再批量导出分镜");
      return;
    }
    const result = await saveBlob(pack.blob, filename, prep.target);
    logClient("分镜批量导出", `${pack.shotCount} 镜 · ${pack.imageCount} 张分镜图`);
    showNotice(saveNoticeText(result, `${pack.shotCount} 镜 · 分镜表+提示词包+说明${pack.imageCount ? `+${pack.imageCount} 张分镜图` : "（还没有分镜图）"}`));
  }, [activeBoard, prepare, logClient, showNotice]);
  /** Edit-shot exports share: whole board + target, then build. */
  const withShots = useCallback(async (
    filename: string,
    build: (shots: ReturnType<typeof editShotsOf>,
      target: SaveTarget) => Promise<void>,
    emptyNotice: string,
  ) => {
    const prep = await prepare(filename);
    if (!prep) return;
    const useNodes = prep.whole.nodes; const useEdges = prep.whole.edges;
    const shots = editShotsOf(useNodes, useEdges,
      (id) => linkedIn(useNodes, useEdges, id, ["character", "subject"]));
    if (shots.length === 0) {
      showNotice(emptyNotice);
      return;
    }
    await build(shots, prep.target);
  }, [prepare, showNotice]);
  const exportSubtitles = useCallback(async () => {
    if (!activeBoard) return;
    const filename = exportFileName(activeBoard.name, "字幕", "srt");
    await withShots(filename, async (shots, target) => {
      const cues = subtitleCuesOf(shots, shotTimeRanges(shots.map((x) => x.durationSec)));
      if (cues.length === 0) {
        showNotice("还没有带台词的镜头，先给镜头填台词再导出字幕");
        return;
      }
      const result = await saveTextFile(buildSrt(cues), filename, "text/plain;charset=utf-8", target);
      const cov = translationCoverage(shots);
      showNotice(saveNoticeText(result, `${cues.length} 条字幕，按镜头时长对齐${cov.translated ? `，${cov.translated}/${cov.total} 条带英文双语` : ""}`));
    }, "还没有带台词的镜头，先给镜头填台词再导出字幕");
  }, [activeBoard, withShots, showNotice]);
  const exportSubtitlesAss = useCallback(async () => {
    if (!activeBoard) return;
    const filename = exportFileName(activeBoard.name, "字幕", "ass");
    await withShots(filename, async (shots, target) => {
      const cues = subtitleCuesOf(shots, shotTimeRanges(shots.map((x) => x.durationSec)));
      if (cues.length === 0) {
        showNotice("还没有带台词的镜头，先给镜头填台词再导出字幕");
        return;
      }
      const baseStyle = subtitleStyleOf(shots[0]?.data.subtitleStyle);
      const style = { ...baseStyle, fontSize: subtitleFontSize(shots[0]?.data.subtitleSize, baseStyle.fontSize) };
      const result = await saveTextFile(buildAss(cues, style), filename, "text/plain;charset=utf-8", target);
      const cov = translationCoverage(shots);
      showNotice(saveNoticeText(result, `${cues.length} 条字幕 · ${style.label}，导入剪辑软件即带样式${cov.translated ? `，${cov.translated}/${cov.total} 条带英文双语` : ""}`));
    }, "还没有带台词的镜头，先给镜头填台词再导出字幕");
  }, [activeBoard, withShots, showNotice]);
  const exportEditList = useCallback(async () => {
    if (!activeBoard) return;
    const filename = exportFileName(activeBoard.name, "剪辑清单", "txt");
    await withShots(filename, async (shots, target) => {
      const result = await saveTextFile(buildEditList(activeBoard.name, shots), filename, "text/plain;charset=utf-8", target);
      showNotice(saveNoticeText(result, "视频/字幕/音频三轨，按时间码在剪映里对齐"));
    }, "还没有镜头卡，先建镜头再导出剪辑清单");
  }, [activeBoard, withShots, showNotice]);
  /** 剪辑交接导出共用：EDL / FCPXML / OTIO / FCP7 XML。 */
  const exportEditDoc = useCallback(
    async (label: string, ext: string, mime: string,
      build: typeof buildEdl, notice: string) => {
      if (!activeBoard) return;
      const filename = exportFileName(activeBoard.name, `剪辑${label}`, ext);
      await withShots(filename, async (shots, target) => {
        const result = await saveTextFile(build(activeBoard.name, shots), filename, mime, target);
        showNotice(saveNoticeText(result, notice));
      }, `还没有镜头卡，先建镜头再导出 ${label}`);
    },
    [activeBoard, withShots, showNotice],
  );
  const exportEdl = useCallback(() => exportEditDoc("EDL", "edl",
    "text/plain;charset=utf-8", buildEdl, "可导入 DaVinci Resolve / Premiere 对齐镜头"), [exportEditDoc]);
  const exportFcpxml = useCallback(() => exportEditDoc("FCPXML", "fcpxml",
    "application/xml;charset=utf-8", buildFcpxml, "可导入 Final Cut Pro / DaVinci Resolve 对齐镜头"), [exportEditDoc]);
  const exportOtio = useCallback(() => exportEditDoc("OTIO", "otio", "application/json;charset=utf-8", buildOtio, "可导入 Resolve / Premiere 对齐镜头"), [exportEditDoc]);
  const exportXmeml = useCallback(() => exportEditDoc("FCP7 XML", "xml", "application/xml;charset=utf-8", buildXmeml, "可导入 Premiere / Resolve 对齐镜头"), [exportEditDoc]);
  const exportQcReport = useCallback(async () => {
    if (!activeBoard) return;
    const filename = exportFileName(activeBoard.name, "质检报告", "md");
    await withShots(filename, async (shots, target) => {
      const result = await saveTextFile(
        buildQcReport(activeBoard.name, shots),
        filename,
        "text/markdown;charset=utf-8",
        target,
      );
      const missing = shots.reduce((sum, x) => sum + qcSummary(x.checks).missing, 0);
      showNotice(
        saveNoticeText(result, missing > 0 ? `还有 ${missing} 项缺失要补` : "核心检查都齐了"),
      );
    }, "还没有镜头卡，先建镜头再导出质检报告");
  }, [activeBoard, withShots, showNotice]);
  const exportProjectJson = useCallback(async (scope?: ExportScope) => {
    if (!activeBoard) return;
    if ((scope?.nodes.length ?? activeBoard.nodeCount) === 0) {
      showNotice("画布还是空的，先建一张卡再导出");
      return;
    }
    const baseName = scope ? `${activeBoard.name}-${scope.label}` : activeBoard.name;
    const filename = exportFileName(baseName, "项目数据", "json");
    const prep = await prepare(filename, scope);
    if (!prep) return;
    const result = await saveTextFile(
      JSON.stringify(buildProjectData(baseName, prep.whole.nodes, prep.whole.edges), null, 2),
      filename,
      "application/json;charset=utf-8",
      prep.target,
    );
    showNotice(saveNoticeText(result, "在导出菜单里选「导入项目 / .canvas」可恢复"),);
  }, [activeBoard, prepare, showNotice]);
  const exportJsonCanvas = useCallback(async () => {
    if (!activeBoard) return;
    if (activeBoard.nodeCount === 0) { showNotice("画布还是空的，先建一张卡再导出"); return; }
    const filename = exportFileName(activeBoard.name, "JSONCanvas", "canvas", "project-label");
    const prep = await prepare(filename);
    if (!prep) return;
    const result = await saveTextFile(JSON.stringify(buildJsonCanvas(prep.whole.nodes, prep.whole.edges), null, 2), filename, "application/json;charset=utf-8", prep.target);
    showNotice(saveNoticeText(result, "可在 Obsidian 打开；媒体卡只引用文件名"));
  }, [activeBoard, prepare, showNotice]);
  return { linkedCharactersOf, linkedAudioOf, linkedPromptsOf, copyNodePack, exportMarkdown, exportWorkflow, exportCsv, exportStoryboard, exportShotPack, exportStoryboardBatch, exportSubtitles, exportSubtitlesAss, exportEditList, exportEdl, exportFcpxml, exportOtio, exportXmeml, exportQcReport, exportProjectJson, exportJsonCanvas };
}
