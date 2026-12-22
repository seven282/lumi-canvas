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

import { Button, IconButton, SwatchButton, ToggleChip } from "../client/src/components/ui/Button";
import { Segmented } from "../client/src/components/ui/Controls";
import { DialogPanel } from "../client/src/components/ui/Dialog";
import { Divider, LoadingState, SkeletonRows } from "../client/src/components/ui/Feedback";
import { Chip } from "../client/src/components/ui/Form";
import { ColorInput, Select } from "../client/src/components/ui/Input";
import { LinkifiedText } from "../client/src/components/ui/LinkifiedText";
import { MenuGroup } from "../client/src/components/ui/Menu";
import { ScrollRow } from "../client/src/components/ui/ScrollRow";
import { Slider } from "../client/src/components/ui/Toggles";
import { NodeCard } from "../client/src/components/canvas/NodeCard";
import { ShapeSvg } from "../client/src/components/canvas/OverlaySvg";
import { CardBody } from "../client/src/components/canvas/cards/CardBody";
import { CardPorts } from "../client/src/components/canvas/cards/CardPorts";
import { CardTopBarTextGroup } from "../client/src/components/canvas/cards/CardTopBarTextGroup";
import { LottieCardBody } from "../client/src/components/canvas/cards/LottieCardBody";
import { ShapeCardBody } from "../client/src/components/canvas/cards/ShapeCardBody";
import { AiChatComposer } from "../client/src/components/panels/AiChatComposer";
import { ComposerChips } from "../client/src/components/panels/AiComposerBar";
import { AiModelSettings } from "../client/src/components/panels/AiModelSettings";
import { LottieSection } from "../client/src/components/panels/AnimLottieSections";
import { CleanupSuggestions } from "../client/src/components/panels/AssetInsights";
import { AssetRow } from "../client/src/components/panels/AssetRow";
import { ExtendSection } from "../client/src/components/panels/BatchEditExtras";
import { AssetsHeader } from "../client/src/components/panels/CardTemplatesPanel";
import { DataPanel } from "../client/src/components/panels/DataPanel";
import { VariantPicker } from "../client/src/components/panels/GenerateDialogs";
import { PresetCompare } from "../client/src/components/panels/GenerateFavorites";
import { StrengthSliders } from "../client/src/components/panels/GenerateStrength";
import { GlobalSearch } from "../client/src/components/panels/GlobalSearch";
import { ImageEditor } from "../client/src/components/panels/ImageEditor";
import { Inspector } from "../client/src/components/panels/Inspector";
import { LayersCardRow } from "../client/src/components/panels/LayersCardRow";
import { MentionChips } from "../client/src/components/panels/MentionPicker";
import { OnboardingGuide } from "../client/src/components/panels/OnboardingGuide";
import { FormatPicker } from "../client/src/components/panels/PngExportExtras";
import { PromptScore } from "../client/src/components/panels/PromptScore";
import { PromptVersionCompare } from "../client/src/components/panels/PromptVersionCompare";
import { SmartAlbumGrid } from "../client/src/components/panels/SmartAlbumGrid";
import { TextToFilmDialog } from "../client/src/components/panels/TextToFilmDialog";
import { TimelineDialogue } from "../client/src/components/panels/TimelineDialogue";
import { TimelinePreview } from "../client/src/components/panels/TimelinePreview";
import { TimelineVoice } from "../client/src/components/panels/TimelineVoice";
import { UiDesignAiTab } from "../client/src/components/panels/UiDesignAiTab";
import { UiFlowCheck } from "../client/src/components/panels/UiFlowCheck";
import { UiPreflight } from "../client/src/components/panels/UiPreflight";
import { UiReviewBar } from "../client/src/components/panels/UiReviewBar";
import { UiStateMatrix } from "../client/src/components/panels/UiStateMatrix";
import { UiVariantMatrix } from "../client/src/components/panels/UiVariantMatrix";
import { AudioMixSection } from "../client/src/components/panels/inspector/AudioMixSection";
import { InspectorSection } from "../client/src/components/panels/inspector/InspectorSection";
import { MoreFieldsSection } from "../client/src/components/panels/inspector/MoreFieldsSection";
import { ShotFramesSection } from "../client/src/components/panels/inspector/ShotFramesSection";
import { ExportPreflight } from "../client/src/components/panels/timeline/ExportPreflight";
import { AppShell } from "../client/src/components/chrome/AppShell";
import { AssetColumn } from "../client/src/components/chrome/AssetColumn";
import { BoardDialogs } from "../client/src/components/chrome/BoardDialogs";
import { CanvasBanners } from "../client/src/components/chrome/CanvasBanners";
import { CanvasEmptyState } from "../client/src/components/chrome/CanvasEmptyState";
import { DotGridLayer } from "../client/src/components/chrome/DotGridLayer";
import { FileInputs } from "../client/src/components/chrome/FileInputs";
import { HelpDialog } from "../client/src/components/chrome/HelpDialog";
import { MultiSelectBar } from "../client/src/components/chrome/MultiSelectBar";
import { RightPanels } from "../client/src/components/chrome/RightPanels";
import { TailOverlays } from "../client/src/components/chrome/TailOverlays";
import { TopBarActions } from "../client/src/components/chrome/TopBarActions";
import { TopBarMoreMenu } from "../client/src/components/chrome/TopBarMoreMenu";
import { EditorInspector } from "../client/src/components/editor/EditorInspector";
import { FilmCraftDialog } from "../client/src/components/editor/FilmCraftDialog";

const CASES: [string, unknown][] = [
  ["Button", Button],
  ["IconButton", IconButton],
  ["SwatchButton", SwatchButton],
  ["ToggleChip", ToggleChip],
  ["Segmented", Segmented],
  ["DialogPanel", DialogPanel],
  ["Divider", Divider],
  ["LoadingState", LoadingState],
  ["SkeletonRows", SkeletonRows],
  ["Chip", Chip],
  ["ColorInput", ColorInput],
  ["Select", Select],
  ["LinkifiedText", LinkifiedText],
  ["MenuGroup", MenuGroup],
  ["ScrollRow", ScrollRow],
  ["Slider", Slider],
  ["NodeCard", NodeCard],
  ["ShapeSvg", ShapeSvg],
  ["CardBody", CardBody],
  ["CardPorts", CardPorts],
  ["CardTopBarTextGroup", CardTopBarTextGroup],
  ["LottieCardBody", LottieCardBody],
  ["ShapeCardBody", ShapeCardBody],
  ["AiChatComposer", AiChatComposer],
  ["ComposerChips", ComposerChips],
  ["AiModelSettings", AiModelSettings],
  ["LottieSection", LottieSection],
  ["CleanupSuggestions", CleanupSuggestions],
  ["AssetRow", AssetRow],
  ["ExtendSection", ExtendSection],
  ["AssetsHeader", AssetsHeader],
  ["DataPanel", DataPanel],
  ["VariantPicker", VariantPicker],
  ["PresetCompare", PresetCompare],
  ["StrengthSliders", StrengthSliders],
  ["GlobalSearch", GlobalSearch],
  ["ImageEditor", ImageEditor],
  ["Inspector", Inspector],
  ["LayersCardRow", LayersCardRow],
  ["MentionChips", MentionChips],
  ["OnboardingGuide", OnboardingGuide],
  ["FormatPicker", FormatPicker],
  ["PromptScore", PromptScore],
  ["PromptVersionCompare", PromptVersionCompare],
  ["SmartAlbumGrid", SmartAlbumGrid],
  ["TextToFilmDialog", TextToFilmDialog],
  ["TimelineDialogue", TimelineDialogue],
  ["TimelinePreview", TimelinePreview],
  ["TimelineVoice", TimelineVoice],
  ["UiDesignAiTab", UiDesignAiTab],
  ["UiFlowCheck", UiFlowCheck],
  ["UiPreflight", UiPreflight],
  ["UiReviewBar", UiReviewBar],
  ["UiStateMatrix", UiStateMatrix],
  ["UiVariantMatrix", UiVariantMatrix],
  ["AudioMixSection", AudioMixSection],
  ["InspectorSection", InspectorSection],
  ["MoreFieldsSection", MoreFieldsSection],
  ["ShotFramesSection", ShotFramesSection],
  ["ExportPreflight", ExportPreflight],
  ["AppShell", AppShell],
  ["AssetColumn", AssetColumn],
  ["BoardDialogs", BoardDialogs],
  ["CanvasBanners", CanvasBanners],
  ["CanvasEmptyState", CanvasEmptyState],
  ["DotGridLayer", DotGridLayer],
  ["FileInputs", FileInputs],
  ["HelpDialog", HelpDialog],
  ["MultiSelectBar", MultiSelectBar],
  ["RightPanels", RightPanels],
  ["TailOverlays", TailOverlays],
  ["TopBarActions", TopBarActions],
  ["TopBarMoreMenu", TopBarMoreMenu],
  ["EditorInspector", EditorInspector],
  ["FilmCraftDialog", FilmCraftDialog],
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
