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

import { DarkBarButton, Pressable, TextButton } from "../client/src/components/ui/Button";
import { AdvancedFold } from "../client/src/components/ui/Controls";
import { DateField } from "../client/src/components/ui/DateField";
import { DialogShell } from "../client/src/components/ui/Dialog";
import { EmptyState, ProgressBar, Spinner } from "../client/src/components/ui/Feedback";
import { ChipRow } from "../client/src/components/ui/Form";
import { FileInput, SwatchColorInput } from "../client/src/components/ui/Input";
import { ContextMenuItem, MenuItem } from "../client/src/components/ui/Menu";
import { Checkbox, Switch } from "../client/src/components/ui/Toggles";
import { CurvedTextSvg } from "../client/src/components/canvas/OverlaySvg";
import { SafeImage } from "../client/src/components/canvas/SafeImage";
import { CardLabel } from "../client/src/components/canvas/cards/CardLabel";
import { CardTopBar } from "../client/src/components/canvas/cards/CardTopBar";
import { EditorCardBody } from "../client/src/components/canvas/cards/EditorCardBody";
import { MoreCardMenu } from "../client/src/components/canvas/cards/MoreCardMenu";
import { TextCardBody } from "../client/src/components/canvas/cards/TextCardBody";
import { AiChatResult } from "../client/src/components/panels/AiChatResult";
import { RefChips } from "../client/src/components/panels/AiComposerBar";
import { GeneratePanel } from "../client/src/components/panels/AiPanels";
import { ImageAnimSection } from "../client/src/components/panels/AnimSections";
import { TagCloud } from "../client/src/components/panels/AssetInsights";
import { BatchEditDialog } from "../client/src/components/panels/BatchEditDialog";
import { BoardMenu } from "../client/src/components/panels/BoardMenu";
import { CardTemplatesPanel } from "../client/src/components/panels/CardTemplatesPanel";
import { ExportMenuItem } from "../client/src/components/panels/ExportMenuItem";
import { SuffixPresetFolds } from "../client/src/components/panels/GenerateExtras";
import { PromptHistoryFavorites } from "../client/src/components/panels/GenerateFavorites";
import { GenerationHistory } from "../client/src/components/panels/GenerationHistory";
import { HistoryPanel } from "../client/src/components/panels/HistoryPanel";
import { ImageRefineDialog } from "../client/src/components/panels/ImageRefineDialog";
import { LayerEditor } from "../client/src/components/panels/LayerEditor";
import { LayersPanel } from "../client/src/components/panels/LayersPanel";
import { MentionPicker } from "../client/src/components/panels/MentionPicker";
import { OpsTab } from "../client/src/components/panels/OpsTab";
import { WatermarkFold } from "../client/src/components/panels/PngExportExtras";
import { PromptStructured } from "../client/src/components/panels/PromptStructured";
import { SidePanelHeader } from "../client/src/components/panels/SidePanelHeader";
import { StoryProjectDialog } from "../client/src/components/panels/StoryProjectDialog";
import { TimelineCheck } from "../client/src/components/panels/TimelineCheck";
import { EmotionCurve } from "../client/src/components/panels/TimelineInsights";
import { TimelineShotControls } from "../client/src/components/panels/TimelineShotControls";
import { UiChecklistPanel } from "../client/src/components/panels/UiChecklist";
import { UiDesignLeftPanel } from "../client/src/components/panels/UiDesignLeftPanel";
import { PrototypePreview } from "../client/src/components/panels/UiGenerate";
import { UiDesignPreview } from "../client/src/components/panels/UiPreview";
import { UiSafeAreaControls } from "../client/src/components/panels/UiSafeArea";
import { UiTokensTab } from "../client/src/components/panels/UiTokensTab";
import { VideoGenDialog } from "../client/src/components/panels/VideoGenDialog";
import { FieldRow } from "../client/src/components/panels/inspector/FieldRow";
import { LockSection } from "../client/src/components/panels/inspector/LockSection";
import { PropsSection } from "../client/src/components/panels/inspector/PropsSection";
import { ShotQcSection } from "../client/src/components/panels/inspector/ShotQcSection";
import { AiChatCapsule } from "../client/src/components/chrome/AiChatCapsule";
import { CanvasStage } from "../client/src/components/chrome/AppShell";
import { BatchCompressDialog } from "../client/src/components/chrome/BatchCompressDialog";
import { CalendarBoard } from "../client/src/components/chrome/CalendarBoard";
import { CanvasDialogs } from "../client/src/components/chrome/CanvasDialogs";
import { CanvasWorld } from "../client/src/components/chrome/CanvasWorld";
import { DuplicateCleanup } from "../client/src/components/chrome/DuplicateCleanup";
import { GanttBoard } from "../client/src/components/chrome/GanttBoard";
import { KanbanBoard } from "../client/src/components/chrome/KanbanBoard";
import { MultiSelectBatchGroups } from "../client/src/components/chrome/MultiSelectBatchGroups";
import { SearchNavCapsule } from "../client/src/components/chrome/SearchNavCapsule";
import { TimelineDock } from "../client/src/components/chrome/TimelineDock";
import { TopBarExportMenu } from "../client/src/components/chrome/TopBarExportMenu";
import { TopBarViewMenu } from "../client/src/components/chrome/TopBarViewMenu";
import { EditorTimeline } from "../client/src/components/editor/EditorTimeline";
import { MediaPool } from "../client/src/components/editor/MediaPool";

const CASES: [string, unknown][] = [
  ["DarkBarButton", DarkBarButton],
  ["Pressable", Pressable],
  ["TextButton", TextButton],
  ["AdvancedFold", AdvancedFold],
  ["DateField", DateField],
  ["DialogShell", DialogShell],
  ["EmptyState", EmptyState],
  ["ProgressBar", ProgressBar],
  ["Spinner", Spinner],
  ["ChipRow", ChipRow],
  ["FileInput", FileInput],
  ["SwatchColorInput", SwatchColorInput],
  ["ContextMenuItem", ContextMenuItem],
  ["MenuItem", MenuItem],
  ["Checkbox", Checkbox],
  ["Switch", Switch],
  ["CurvedTextSvg", CurvedTextSvg],
  ["SafeImage", SafeImage],
  ["CardLabel", CardLabel],
  ["CardTopBar", CardTopBar],
  ["EditorCardBody", EditorCardBody],
  ["MoreCardMenu", MoreCardMenu],
  ["TextCardBody", TextCardBody],
  ["AiChatResult", AiChatResult],
  ["RefChips", RefChips],
  ["GeneratePanel", GeneratePanel],
  ["ImageAnimSection", ImageAnimSection],
  ["TagCloud", TagCloud],
  ["BatchEditDialog", BatchEditDialog],
  ["BoardMenu", BoardMenu],
  ["CardTemplatesPanel", CardTemplatesPanel],
  ["ExportMenuItem", ExportMenuItem],
  ["SuffixPresetFolds", SuffixPresetFolds],
  ["PromptHistoryFavorites", PromptHistoryFavorites],
  ["GenerationHistory", GenerationHistory],
  ["HistoryPanel", HistoryPanel],
  ["ImageRefineDialog", ImageRefineDialog],
  ["LayerEditor", LayerEditor],
  ["LayersPanel", LayersPanel],
  ["MentionPicker", MentionPicker],
  ["OpsTab", OpsTab],
  ["WatermarkFold", WatermarkFold],
  ["PromptStructured", PromptStructured],
  ["SidePanelHeader", SidePanelHeader],
  ["StoryProjectDialog", StoryProjectDialog],
  ["TimelineCheck", TimelineCheck],
  ["EmotionCurve", EmotionCurve],
  ["TimelineShotControls", TimelineShotControls],
  ["UiChecklistPanel", UiChecklistPanel],
  ["UiDesignLeftPanel", UiDesignLeftPanel],
  ["PrototypePreview", PrototypePreview],
  ["UiDesignPreview", UiDesignPreview],
  ["UiSafeAreaControls", UiSafeAreaControls],
  ["UiTokensTab", UiTokensTab],
  ["VideoGenDialog", VideoGenDialog],
  ["FieldRow", FieldRow],
  ["LockSection", LockSection],
  ["PropsSection", PropsSection],
  ["ShotQcSection", ShotQcSection],
  ["AiChatCapsule", AiChatCapsule],
  ["CanvasStage", CanvasStage],
  ["BatchCompressDialog", BatchCompressDialog],
  ["CalendarBoard", CalendarBoard],
  ["CanvasDialogs", CanvasDialogs],
  ["CanvasWorld", CanvasWorld],
  ["DuplicateCleanup", DuplicateCleanup],
  ["GanttBoard", GanttBoard],
  ["KanbanBoard", KanbanBoard],
  ["MultiSelectBatchGroups", MultiSelectBatchGroups],
  ["SearchNavCapsule", SearchNavCapsule],
  ["TimelineDock", TimelineDock],
  ["TopBarExportMenu", TopBarExportMenu],
  ["TopBarViewMenu", TopBarViewMenu],
  ["EditorTimeline", EditorTimeline],
  ["MediaPool", MediaPool],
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
