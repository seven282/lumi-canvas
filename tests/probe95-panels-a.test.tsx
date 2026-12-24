// Targeted panel drives (v1.6.95): fold-open + button-click
// sequences per panel variant (card kinds, tabs, modes), so
// async success branches and confirm flows complete instead
// of being toggled shut mid-sequence. Assertions: notices
// from real handlers + render error freedom (drive95).
import { describe, expect, test } from "bun:test";
import { drive95 } from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { GeneratePanel } from "../client/src/components/panels/AiPanels";
import {
  MultiAngleDialog, VariantPicker,
} from "../client/src/components/panels/GenerateDialogs";
import { PngExportDialog } from "../client/src/components/panels/PngExportDialog";
import { HistoryPanel } from "../client/src/components/panels/HistoryPanel";
import { AiModelSettings } from "../client/src/components/panels/AiModelSettings";
import { ImageAnimSection } from "../client/src/components/panels/AnimSections";
import { LottieSection } from "../client/src/components/panels/AnimLottieSections";
import { AssetList } from "../client/src/components/panels/AssetPanels";
import { BoardMenu } from "../client/src/components/panels/BoardMenu";
import { VideoGenDialog } from "../client/src/components/panels/VideoGenDialog";
import { CardTemplatesPanel } from "../client/src/components/panels/CardTemplatesPanel";
import { Inspector } from "../client/src/components/panels/Inspector";
import { ImageEditor } from "../client/src/components/panels/ImageEditor";
import { ImageRefineDialog } from "../client/src/components/panels/ImageRefineDialog";

const byKind = (kind: string) =>
  richNodes().find((n) => n.kind === kind) ?? makeNode({ kind: kind as never });

describe("GeneratePanel 卡种序列", () => {
  test("character/image/shot/prompt 全按钮序列", async () => {
    for (const kind of ["character", "image", "shot", "prompt"]) {
      const node = byKind(kind);
      const r = await drive95("GeneratePanel", GeneratePanel, {
        node, selected: node, styleCandidates: richNodes(),
        referenceNode: byKind("character"),
      });
      expect(r.text.length).toBeGreaterThan(0);
    }
  }, 120000);

  test("锁定角色卡：生成类按钮走锁定提示", async () => {
    const node = makeNode({
      id: 2, kind: "character", title: "锁定小鹿",
      data: { ...byKind("character").data, locked: "1" },
    });
    const r = await drive95("GeneratePanel", GeneratePanel, {
      node, selected: node, styleCandidates: richNodes(),
    });
    expect(r.notices.flat().join(" ")).toContain("锁定");
  }, 120000);
});

describe("GenerateDialogs 序列", () => {
  test("VariantPicker 生成/挑选/放置", async () => {
    const node = byKind("image");
    const r = await drive95("VariantPicker", VariantPicker, {
      node, variantNodeId: node.id,
      variantInstruction: "换成清晨光线", instruction: "换成清晨光线",
    }, undefined, 4);
    expect(r.text.length).toBeGreaterThan(0);
  }, 120000);

  test("MultiAngleDialog 预设/角度/开始", async () => {
    for (const kind of ["character", "subject", "image"]) {
      const node = byKind(kind);
      await drive95("MultiAngleDialog", MultiAngleDialog, {
        node, angleNodeId: node.id,
        referenceNode: kind === "image" ? null : byKind("character"),
      });
    }
  }, 120000);
});

describe("PngExportDialog 双模式序列", () => {
  test("transparent/original 全按钮", async () => {
    for (const mode of ["transparent", "original"]) {
      const node = byKind("image");
      const r = await drive95("PngExportDialog", PngExportDialog, {
        node, pngExportId: node.id, pngExportMode: mode,
        initialMode: mode, mode,
      }, undefined, 4);
      expect(r.text).toContain("导出");
    }
  }, 120000);
});

describe("HistoryPanel/AiModelSettings 序列", () => {
  test("HistoryPanel 全按钮", async () => {
    const r = await drive95("HistoryPanel", HistoryPanel, {
      showHistory: true, currentNodes: richNodes(),
    }, undefined, 4);
    expect(r.text.length).toBeGreaterThan(0);
  }, 120000);

  test("AiModelSettings 全按钮", async () => {
    const r = await drive95("AiModelSettings", AiModelSettings, {}, undefined, 4);
    expect(r.notices.flat().join(" ")).toContain("模型");
  }, 120000);
});

describe("Anim/Lottie 序列", () => {
  test("ImageAnimSection 导出按钮序列", async () => {
    const node = byKind("image");
    await drive95("ImageAnimSection", ImageAnimSection, {
      node, title: node.title, data: node.data,
    }, undefined, 4);
  }, 120000);

  test("LottieSection 播放/导出序列", async () => {
    const node = byKind("lottie");
    await drive95("LottieSection", LottieSection, {
      node, title: node.title, data: node.data,
    }, undefined, 4);
  }, 120000);
});

describe("AssetList/BoardMenu/VideoGen 序列", () => {
  test("AssetList 四页签", async () => {
    for (const tab of ["list", "library", "subjects", "history"]) {
      await drive95("AssetList", AssetList, {
        tab, assetsTab: tab, boardId: 1, nodes: richNodes(),
      }, undefined, 2);
    }
  }, 120000);

  test("BoardMenu 全按钮", async () => {
    await drive95("BoardMenu", BoardMenu, {
      showBoards: true, activeId: 1,
    }, undefined, 4);
  }, 120000);

  test("VideoGenDialog 镜头序列", async () => {
    const nodes = richNodes();
    await drive95("VideoGenDialog", VideoGenDialog, {
      node: byKind("shot"), shots: nodes.filter((n) => n.kind === "shot"),
      nodes, focusShotId: byKind("shot").id,
    }, undefined, 4);
  }, 120000);
});

describe("Templates/Inspector/ImageEditor 序列", () => {
  test("CardTemplatesPanel 全按钮", async () => {
    await drive95("CardTemplatesPanel", CardTemplatesPanel, {
      nodes: richNodes(),
    }, undefined, 4);
  }, 120000);

  test("Inspector 卡种序列", async () => {
    for (const kind of ["image", "shot", "character", "audio", "shape", "ui"]) {
      const node = byKind(kind);
      await drive95("Inspector", Inspector, {
        node, inspectorNode: node, selected: node,
        selectedId: node.id, nodes: richNodes(),
      }, undefined, 2);
    }
  }, 180000);

  test("ImageEditor 六页签", async () => {
    for (const tab of ["crop", "upscale", "annotate", "text", "paint", "inpaint"]) {
      const node = byKind("image");
      await drive95("ImageEditor", ImageEditor, {
        node, imageEditId: node.id, imageEditTab: tab, initialTab: tab,
      }, undefined, 2);
    }
  }, 180000);

  test("ImageRefineDialog 全按钮", async () => {
    const node = byKind("image");
    await drive95("ImageRefineDialog", ImageRefineDialog, {
      node, refineNodeId: node.id,
    }, undefined, 4);
  }, 120000);
});

import { renderToString } from "react-dom/server";
import {
  AiEditDialog, KeyframePanel, ScriptPanel,
} from "../client/src/components/editor/EditorPanels";
import { editorClips } from "../client/src/lib/studio";

describe("编辑器面板渲染", () => {
  test("字幕稿/关键帧/AI 弹窗", () => {
    const nodes = richNodes();
    const shots = nodes.filter((n) => n.kind === "shot");
    const clips = editorClips(shots, nodes);
    expect(renderToString(
      <ScriptPanel clips={clips} readOnly={false}
        onUpdateShotData={() => {}} />,
    )).toContain("字幕稿");
    expect(renderToString(
      <KeyframePanel sel={clips[0] ?? null} readOnly={false}
        onUpdateShotData={() => {}} />,
    )).toContain("变速");
    expect(renderToString(
      <AiEditDialog text="" busy={false} error=""
        onText={() => {}} onClose={() => {}}
        onRun={() => {}} onOpenAi={() => {}} />,
    )).toContain("AI 剪辑");
  });
});

import { EditorTimeline } from
  "../client/src/components/editor/EditorTimeline";
import { MediaPool } from
  "../client/src/components/editor/MediaPool";
import { ProgramMonitor } from
  "../client/src/components/editor/ProgramMonitor";
import { EditorInspector } from
  "../client/src/components/editor/EditorInspector";

describe("编辑器四区驱动", () => {
  test("时间线/素材/监视器/检查器按钮真实点击", async () => {
    const nodes = richNodes();
    const shots = nodes.filter((n) => n.kind === "shot");
    const clips = editorClips(shots, nodes);
    const extra = {
      clips, nodes, shots, total: 12, time: 1,
      selId: clips[0]?.shot.id ?? null, selType: "clip",
      sel: clips[0] ?? null, previewNode: shots[0] ?? null,
      readOnly: false, px: 56, snap: true, link: true,
      aspect: { key: "16:9", label: "16:9", w: 16, h: 9 },
      fit: "contain", safe: true, playing: false,
      proxy: "half", anim: null,
    };
    await drive95("EditorTimeline", EditorTimeline, extra,
      undefined, 3);
    await drive95("MediaPool", MediaPool, extra, undefined, 3);
    await drive95("ProgramMonitor", ProgramMonitor, extra,
      undefined, 3);
    await drive95("EditorInspector", EditorInspector, extra,
      undefined, 3);
  }, 120000);
});
