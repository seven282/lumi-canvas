// Variant matrix batch (v1.6.94): every exported component
// under kind/flipped/vocab/degraded prop variants from
// tests/probe-matrix.ts, handlers fired each time. Assertions:
// no render/handler errors under fixture data. Layout/pixel
// fidelity is not claimed (see probe-harness.ts).
import { describe, expect, test } from "bun:test";
import { autoProps, el, mount } from "./probe-harness";
import { seedQueries } from "./probe-fixtures";
import { overridesFor } from "./probe-variants";
import {
  degradedProps, flippedProps, kindProps, vocabProps,
} from "./probe-matrix";

import { DarkBarDivider, RowButton, TileButton } from "../client/src/components/ui/Button";
import { HelpSection } from "../client/src/components/ui/Controls";
import { DialogHeader } from "../client/src/components/ui/Dialog";
import { Badge, FavoriteStar, SkeletonBlock, Toast } from "../client/src/components/ui/Feedback";
import { Field } from "../client/src/components/ui/Form";
import { Input, Textarea } from "../client/src/components/ui/Input";
import { MenuDivider, MenuPanel } from "../client/src/components/ui/Menu";
import { Radio } from "../client/src/components/ui/Toggles";
import { Tooltip } from "../client/src/components/ui/Tooltip";
import { OverlayShapeSvg } from "../client/src/components/canvas/OverlaySvg";
import { AudioCardBody } from "../client/src/components/canvas/cards/AudioCardBody";
import { CardOverlays } from "../client/src/components/canvas/cards/CardOverlays";
import { CardTopBarTail } from "../client/src/components/canvas/cards/CardTopBarTail";
import { GenericCardBody } from "../client/src/components/canvas/cards/GenericCardBody";
import { ScriptCardBody } from "../client/src/components/canvas/cards/ScriptCardBody";
import { UiCardBody } from "../client/src/components/canvas/cards/UiCardBody";
import { ComposerBar } from "../client/src/components/panels/AiComposerBar";
import { AiModelPicker } from "../client/src/components/panels/AiModelPicker";
import { LottiePlayer } from "../client/src/components/panels/AnimLottieSections";
import { AssetHealth } from "../client/src/components/panels/AssetHealth";
import { AssetList } from "../client/src/components/panels/AssetPanels";
import { AiRenameBlock } from "../client/src/components/panels/BatchEditExtras";
import { BookmarkMenu } from "../client/src/components/panels/BookmarkMenu";
import { CutoutSlider } from "../client/src/components/panels/CutoutSlider";
import { MultiAngleDialog } from "../client/src/components/panels/GenerateDialogs";
import { TemplateVarsField } from "../client/src/components/panels/GenerateExtras";
import { GenerateReference } from "../client/src/components/panels/GenerateReference";
import { GenerationHistoryPanel } from "../client/src/components/panels/GenerationHistoryPanel";
import { ImagePreview } from "../client/src/components/panels/HistoryPanel";
import { ImageTextPanel } from "../client/src/components/panels/ImageTextPanel";
import { LayerSwatches } from "../client/src/components/panels/LayerSwatches";
import { LibraryPanel } from "../client/src/components/panels/LibraryPanel";
import { Minimap } from "../client/src/components/panels/Minimap";
import { PngExportDialog } from "../client/src/components/panels/PngExportDialog";
import { PromptAbTest } from "../client/src/components/panels/PromptAbTest";
import { PromptTranslate } from "../client/src/components/panels/PromptTranslate";
import { SkillPickerDialog } from "../client/src/components/panels/SkillPanel";
import { SubjectPanel } from "../client/src/components/panels/SubjectPanel";
import { TimelineDeps } from "../client/src/components/panels/TimelineDeps";
import { ExportNamingPicker } from "../client/src/components/panels/TimelineInsights";
import { TimelineSmooth } from "../client/src/components/panels/TimelineSmooth";
import { UiDesignEditor } from "../client/src/components/panels/UiDesign";
import { UiExportTab } from "../client/src/components/panels/UiExportTab";
import { UiGenerateDialog } from "../client/src/components/panels/UiGenerate";
import { UiElementView } from "../client/src/components/panels/UiPreview";
import { UiSafeAreaOverlay } from "../client/src/components/panels/UiSafeArea";
import { UiUsageStats } from "../client/src/components/panels/UiUsageStats";
import { AnimInspectorSection } from "../client/src/components/panels/inspector/AnimInspectorSection";
import { ImageQcSection } from "../client/src/components/panels/inspector/ImageQcSection";
import { LottieInspectorSection } from "../client/src/components/panels/inspector/LottieInspectorSection";
import { ShapeStyleSection } from "../client/src/components/panels/inspector/ShapeStyleSection";
import { TextStyleSection } from "../client/src/components/panels/inspector/TextStyleSection";
import { AppOverlays } from "../client/src/components/chrome/AppOverlays";
import { OverlayLayer } from "../client/src/components/chrome/AppShell";
import { BatchWatermarkDialog } from "../client/src/components/chrome/BatchWatermarkDialog";
import { CanvasAppearanceControls } from "../client/src/components/chrome/CanvasAppearanceControls";
import { CanvasEdgeLayer } from "../client/src/components/chrome/CanvasEdgeLayer";
import { ContextMenu } from "../client/src/components/chrome/ContextMenu";
import { EditorWorkspace } from "../client/src/components/chrome/EditorWorkspace";
import { GenerationQueue } from "../client/src/components/chrome/GenerationQueue";
import { LeftRail } from "../client/src/components/chrome/LeftRail";
import { PresentationBar } from "../client/src/components/chrome/PresentationBar";
import { ShortcutPanel } from "../client/src/components/chrome/ShortcutPanel";
import { TopBar } from "../client/src/components/chrome/TopBar";
import { TopBarLanguageMenu } from "../client/src/components/chrome/TopBarLanguageMenu";
import { ZoomBar } from "../client/src/components/chrome/ZoomBar";
import { EditorToolsDialog } from "../client/src/components/editor/EditorToolsDialog";
import { ProgramMonitor } from "../client/src/components/editor/ProgramMonitor";

const CASES: [string, unknown][] = [
  ["DarkBarDivider", DarkBarDivider],
  ["RowButton", RowButton],
  ["TileButton", TileButton],
  ["HelpSection", HelpSection],
  ["DialogHeader", DialogHeader],
  ["Badge", Badge],
  ["FavoriteStar", FavoriteStar],
  ["SkeletonBlock", SkeletonBlock],
  ["Toast", Toast],
  ["Field", Field],
  ["Input", Input],
  ["Textarea", Textarea],
  ["MenuDivider", MenuDivider],
  ["MenuPanel", MenuPanel],
  ["Radio", Radio],
  ["Tooltip", Tooltip],
  ["OverlayShapeSvg", OverlayShapeSvg],
  ["AudioCardBody", AudioCardBody],
  ["CardOverlays", CardOverlays],
  ["CardTopBarTail", CardTopBarTail],
  ["GenericCardBody", GenericCardBody],
  ["ScriptCardBody", ScriptCardBody],
  ["UiCardBody", UiCardBody],
  ["ComposerBar", ComposerBar],
  ["AiModelPicker", AiModelPicker],
  ["LottiePlayer", LottiePlayer],
  ["AssetHealth", AssetHealth],
  ["AssetList", AssetList],
  ["AiRenameBlock", AiRenameBlock],
  ["BookmarkMenu", BookmarkMenu],
  ["CutoutSlider", CutoutSlider],
  ["MultiAngleDialog", MultiAngleDialog],
  ["TemplateVarsField", TemplateVarsField],
  ["GenerateReference", GenerateReference],
  ["GenerationHistoryPanel", GenerationHistoryPanel],
  ["ImagePreview", ImagePreview],
  ["ImageTextPanel", ImageTextPanel],
  ["LayerSwatches", LayerSwatches],
  ["LibraryPanel", LibraryPanel],
  ["Minimap", Minimap],
  ["PngExportDialog", PngExportDialog],
  ["PromptAbTest", PromptAbTest],
  ["PromptTranslate", PromptTranslate],
  ["SkillPickerDialog", SkillPickerDialog],
  ["SubjectPanel", SubjectPanel],
  ["TimelineDeps", TimelineDeps],
  ["ExportNamingPicker", ExportNamingPicker],
  ["TimelineSmooth", TimelineSmooth],
  ["UiDesignEditor", UiDesignEditor],
  ["UiExportTab", UiExportTab],
  ["UiGenerateDialog", UiGenerateDialog],
  ["UiElementView", UiElementView],
  ["UiSafeAreaOverlay", UiSafeAreaOverlay],
  ["UiUsageStats", UiUsageStats],
  ["AnimInspectorSection", AnimInspectorSection],
  ["ImageQcSection", ImageQcSection],
  ["LottieInspectorSection", LottieInspectorSection],
  ["ShapeStyleSection", ShapeStyleSection],
  ["TextStyleSection", TextStyleSection],
  ["AppOverlays", AppOverlays],
  ["OverlayLayer", OverlayLayer],
  ["BatchWatermarkDialog", BatchWatermarkDialog],
  ["CanvasAppearanceControls", CanvasAppearanceControls],
  ["CanvasEdgeLayer", CanvasEdgeLayer],
  ["ContextMenu", ContextMenu],
  ["EditorWorkspace", EditorWorkspace],
  ["GenerationQueue", GenerationQueue],
  ["LeftRail", LeftRail],
  ["PresentationBar", PresentationBar],
  ["ShortcutPanel", ShortcutPanel],
  ["TopBar", TopBar],
  ["TopBarLanguageMenu", TopBarLanguageMenu],
  ["ZoomBar", ZoomBar],
  ["EditorToolsDialog", EditorToolsDialog],
  ["ProgramMonitor", ProgramMonitor],
];

const VARIANTS: [string, () => Record<string, unknown>][] = [
  ["kind-text", () => kindProps("text")],
  ["kind-shot", () => kindProps("shot")],
  ["kind-ui", () => kindProps("ui")],
  ["kind-audio", () => kindProps("audio")],
  ["kind-shape", () => kindProps("shape")],
  ["kind-lottie", () => kindProps("lottie")],
  ["flipped", flippedProps],
  ["vocab-1", () => vocabProps(1)],
  ["vocab-2", () => vocabProps(2)],
  ["vocab-3", () => vocabProps(3)],
  ["vocab-5", () => vocabProps(5)],
  ["degraded-0", () => degradedProps(0)],
  ["degraded-2", () => degradedProps(2)],
  ["kind-character", () => kindProps("character")],
  ["kind-prompt", () => kindProps("prompt")],
  ["kind-frame", () => kindProps("frame")],
  ["vocab-4", () => vocabProps(4)],
  ["degraded-1", () => degradedProps(1)],
];

describe("probe-matrix 变体矩阵", () => {
  for (const [name, component] of CASES) {
    test(`${name} 变体矩阵渲染并触发交互`, async () => {
      for (const [label, make] of VARIANTS) {
        const { props } = autoProps({ ...overridesFor(name), ...make() });
        const { probe, dispose } = mount(el(component, props), seedQueries);
        try {
          expect(probe.renderErrors, `${name}/${label}`).toEqual([]);
          await probe.fireAll(3);
          expect(probe.handlerErrors, `${name}/${label}`).toEqual([]);
          expect(probe.renderErrors, `${name}/${label}`).toEqual([]);
        } finally {
          dispose();
        }
      }
    }, 60000);
  }
});
