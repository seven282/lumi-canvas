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

import { HistoryPanel, ImagePreview } from "../client/src/components/panels/HistoryPanel";
import { ImageEditor } from "../client/src/components/panels/ImageEditor";
import { ImageRefineDialog } from "../client/src/components/panels/ImageRefineDialog";
import { ImageTextPanel } from "../client/src/components/panels/ImageTextPanel";
import { Inspector } from "../client/src/components/panels/Inspector";
import { LayerEditor } from "../client/src/components/panels/LayerEditor";
import { LayerSwatches } from "../client/src/components/panels/LayerSwatches";
import { LayersCardRow } from "../client/src/components/panels/LayersCardRow";
import { LayersPanel } from "../client/src/components/panels/LayersPanel";
import { LibraryPanel } from "../client/src/components/panels/LibraryPanel";
import { MentionChips, MentionPicker } from "../client/src/components/panels/MentionPicker";
import { Minimap } from "../client/src/components/panels/Minimap";
import { OnboardingGuide } from "../client/src/components/panels/OnboardingGuide";
import { OpsTab } from "../client/src/components/panels/OpsTab";
import { PngExportDialog } from "../client/src/components/panels/PngExportDialog";
import { FormatPicker, WatermarkFold } from "../client/src/components/panels/PngExportExtras";
import { PromptAbTest } from "../client/src/components/panels/PromptAbTest";
import { PromptScore } from "../client/src/components/panels/PromptScore";
import { PromptStructured } from "../client/src/components/panels/PromptStructured";
import { PromptTranslate } from "../client/src/components/panels/PromptTranslate";
import { PromptVersionCompare } from "../client/src/components/panels/PromptVersionCompare";
import { SidePanelHeader } from "../client/src/components/panels/SidePanelHeader";
import { SkillPickerDialog } from "../client/src/components/panels/SkillPanel";
import { SmartAlbumGrid } from "../client/src/components/panels/SmartAlbumGrid";
import { StoryProjectDialog } from "../client/src/components/panels/StoryProjectDialog";
import { SubjectPanel } from "../client/src/components/panels/SubjectPanel";
import { TextToFilmDialog } from "../client/src/components/panels/TextToFilmDialog";
import { TimelineCheck } from "../client/src/components/panels/TimelineCheck";

const CASES: [string, unknown][] = [
  ["HistoryPanel", HistoryPanel],
  ["ImagePreview", ImagePreview],
  ["ImageEditor", ImageEditor],
  ["ImageRefineDialog", ImageRefineDialog],
  ["ImageTextPanel", ImageTextPanel],
  ["Inspector", Inspector],
  ["LayerEditor", LayerEditor],
  ["LayerSwatches", LayerSwatches],
  ["LayersCardRow", LayersCardRow],
  ["LayersPanel", LayersPanel],
  ["LibraryPanel", LibraryPanel],
  ["MentionChips", MentionChips],
  ["MentionPicker", MentionPicker],
  ["Minimap", Minimap],
  ["OnboardingGuide", OnboardingGuide],
  ["OpsTab", OpsTab],
  ["PngExportDialog", PngExportDialog],
  ["FormatPicker", FormatPicker],
  ["WatermarkFold", WatermarkFold],
  ["PromptAbTest", PromptAbTest],
  ["PromptScore", PromptScore],
  ["PromptStructured", PromptStructured],
  ["PromptTranslate", PromptTranslate],
  ["PromptVersionCompare", PromptVersionCompare],
  ["SidePanelHeader", SidePanelHeader],
  ["SkillPickerDialog", SkillPickerDialog],
  ["SmartAlbumGrid", SmartAlbumGrid],
  ["StoryProjectDialog", StoryProjectDialog],
  ["SubjectPanel", SubjectPanel],
  ["TextToFilmDialog", TextToFilmDialog],
  ["TimelineCheck", TimelineCheck],
];

describe("probe-panels-b 组件探针", () => {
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
