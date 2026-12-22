// Probe behaviour batch (v1.6.94): every exported component
// mounted for real through tests/probe-harness.ts with rich
// fixtures, all host handlers fired round by round, plus
// alt-state and empty-state renders. Assertions: observable
// output exists, no render/handler errors under fixture
// data, and (where interactive) handlers actually fired.
// Specific text/callback assertions for the largest panels
// live in probe-panels-focus.test.tsx.
import { describe, expect, test } from "bun:test";
import { autoProps, el, mount, setProbeFetch } from "./probe-harness";
import { commonProps, seedQueries } from "./probe-fixtures";
import { altProps, emptyProps, overridesFor } from "./probe-variants";

import { AiChatComposer } from "../client/src/components/panels/AiChatComposer";
import { AiChatResult } from "../client/src/components/panels/AiChatResult";
import { ComposerBar, ComposerChips, RefChips } from "../client/src/components/panels/AiComposerBar";
import { AiModelPicker } from "../client/src/components/panels/AiModelPicker";
import { AiModelSettings } from "../client/src/components/panels/AiModelSettings";
import { GeneratePanel } from "../client/src/components/panels/AiPanels";
import { LottiePlayer, LottieSection } from "../client/src/components/panels/AnimLottieSections";
import { ImageAnimSection } from "../client/src/components/panels/AnimSections";
import { AssetHealth } from "../client/src/components/panels/AssetHealth";
import { CleanupSuggestions, TagCloud } from "../client/src/components/panels/AssetInsights";
import { AssetList } from "../client/src/components/panels/AssetPanels";
import { AssetRow } from "../client/src/components/panels/AssetRow";
import { BatchEditDialog } from "../client/src/components/panels/BatchEditDialog";
import { AiRenameBlock, ExtendSection } from "../client/src/components/panels/BatchEditExtras";
import { BoardMenu } from "../client/src/components/panels/BoardMenu";
import { BookmarkMenu } from "../client/src/components/panels/BookmarkMenu";
import { AssetsHeader, CardTemplatesPanel } from "../client/src/components/panels/CardTemplatesPanel";
import { CutoutSlider } from "../client/src/components/panels/CutoutSlider";
import { DataPanel } from "../client/src/components/panels/DataPanel";
import { ExportMenuItem } from "../client/src/components/panels/ExportMenuItem";
import { MultiAngleDialog, VariantPicker } from "../client/src/components/panels/GenerateDialogs";
import { SuffixPresetFolds, TemplateVarsField } from "../client/src/components/panels/GenerateExtras";
import { PresetCompare, PromptHistoryFavorites } from "../client/src/components/panels/GenerateFavorites";
import { GenerateReference } from "../client/src/components/panels/GenerateReference";
import { StrengthSliders } from "../client/src/components/panels/GenerateStrength";
import { GenerationHistory } from "../client/src/components/panels/GenerationHistory";
import { GenerationHistoryPanel } from "../client/src/components/panels/GenerationHistoryPanel";
import { GlobalSearch } from "../client/src/components/panels/GlobalSearch";

const CASES: [string, unknown][] = [
  ["AiChatComposer", AiChatComposer],
  ["AiChatResult", AiChatResult],
  ["ComposerBar", ComposerBar],
  ["ComposerChips", ComposerChips],
  ["RefChips", RefChips],
  ["AiModelPicker", AiModelPicker],
  ["AiModelSettings", AiModelSettings],
  ["GeneratePanel", GeneratePanel],
  ["LottiePlayer", LottiePlayer],
  ["LottieSection", LottieSection],
  ["ImageAnimSection", ImageAnimSection],
  ["AssetHealth", AssetHealth],
  ["CleanupSuggestions", CleanupSuggestions],
  ["TagCloud", TagCloud],
  ["AssetList", AssetList],
  ["AssetRow", AssetRow],
  ["BatchEditDialog", BatchEditDialog],
  ["AiRenameBlock", AiRenameBlock],
  ["ExtendSection", ExtendSection],
  ["BoardMenu", BoardMenu],
  ["BookmarkMenu", BookmarkMenu],
  ["AssetsHeader", AssetsHeader],
  ["CardTemplatesPanel", CardTemplatesPanel],
  ["CutoutSlider", CutoutSlider],
  ["DataPanel", DataPanel],
  ["ExportMenuItem", ExportMenuItem],
  ["MultiAngleDialog", MultiAngleDialog],
  ["VariantPicker", VariantPicker],
  ["SuffixPresetFolds", SuffixPresetFolds],
  ["TemplateVarsField", TemplateVarsField],
  ["PresetCompare", PresetCompare],
  ["PromptHistoryFavorites", PromptHistoryFavorites],
  ["GenerateReference", GenerateReference],
  ["StrengthSliders", StrengthSliders],
  ["GenerationHistory", GenerationHistory],
  ["GenerationHistoryPanel", GenerationHistoryPanel],
  ["GlobalSearch", GlobalSearch],
];

describe("probe-panels-a 组件探针", () => {
  for (const [name, component] of CASES) {
    test(`${name} 富状态渲染并触发全部交互`, async () => {
      const { props } = autoProps({
        ...commonProps(),
        ...overridesFor(name),
      });
      const { probe, dispose } = mount(el(component, props), seedQueries);
      try {
        expect(probe.renderErrors).toEqual([]);
        expect(probe.hosts.length + probe.texts.length).toBeGreaterThan(0);
        await probe.fireAll(4, true);
        expect(probe.handlerErrors).toEqual([]);
        expect(probe.renderErrors).toEqual([]);
      } finally {
        dispose();
      }
    });
    test(`${name} 失败 fetch 错误分支`, async () => {
      setProbeFetch(async () => {
        throw new Error("network down");
      });
      try {
        const { props } = autoProps({
          ...commonProps(),
          ...overridesFor(name),
        });
        const { probe, dispose } = mount(el(component, props), seedQueries);
        try {
          await probe.fireAll(2, true);
          await new Promise((r) => setTimeout(r, 20));
          probe.render();
          expect(probe.renderErrors).toEqual([]);
        } finally {
          dispose();
        }
      } finally {
        setProbeFetch(null);
      }
    });
    test(`${name} alt 状态与空状态渲染`, async () => {
      for (const make of [altProps, emptyProps]) {
        const { props } = autoProps({
          ...make(),
          ...overridesFor(name),
        });
        const { probe, dispose } = mount(el(component, props), seedQueries);
        try {
          expect(probe.renderErrors).toEqual([]);
          await probe.fireAll(3, true);
          expect(probe.handlerErrors).toEqual([]);
        } finally {
          dispose();
        }
      }
    });
  }
});
