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

import { TimelineDeps } from "../client/src/components/panels/TimelineDeps";
import { TimelineDialogue } from "../client/src/components/panels/TimelineDialogue";
import { EmotionCurve, ExportNamingPicker } from "../client/src/components/panels/TimelineInsights";
import { TimelinePreview } from "../client/src/components/panels/TimelinePreview";
import { TimelineShotControls } from "../client/src/components/panels/TimelineShotControls";
import { TimelineSmooth } from "../client/src/components/panels/TimelineSmooth";
import { TimelineVoice } from "../client/src/components/panels/TimelineVoice";
import { UiChecklistPanel } from "../client/src/components/panels/UiChecklist";
import { UiDesignEditor } from "../client/src/components/panels/UiDesign";
import { UiDesignAiTab } from "../client/src/components/panels/UiDesignAiTab";
import { UiDesignLeftPanel } from "../client/src/components/panels/UiDesignLeftPanel";
import { UiExportTab } from "../client/src/components/panels/UiExportTab";
import { UiFlowCheck } from "../client/src/components/panels/UiFlowCheck";
import { PrototypePreview, UiGenerateDialog } from "../client/src/components/panels/UiGenerate";
import { UiPreflight } from "../client/src/components/panels/UiPreflight";
import { UiDesignPreview, UiElementView } from "../client/src/components/panels/UiPreview";
import { UiReviewBar } from "../client/src/components/panels/UiReviewBar";
import { UiSafeAreaControls, UiSafeAreaOverlay } from "../client/src/components/panels/UiSafeArea";
import { UiStateMatrix } from "../client/src/components/panels/UiStateMatrix";
import { UiTokensTab } from "../client/src/components/panels/UiTokensTab";
import { UiUsageStats } from "../client/src/components/panels/UiUsageStats";
import { UiVariantMatrix } from "../client/src/components/panels/UiVariantMatrix";
import { VideoGenDialog } from "../client/src/components/panels/VideoGenDialog";
import { AnimInspectorSection } from "../client/src/components/panels/inspector/AnimInspectorSection";
import { AudioMixSection } from "../client/src/components/panels/inspector/AudioMixSection";
import { FieldRow } from "../client/src/components/panels/inspector/FieldRow";
import { ImageQcSection } from "../client/src/components/panels/inspector/ImageQcSection";
import { InspectorSection } from "../client/src/components/panels/inspector/InspectorSection";
import { LockSection } from "../client/src/components/panels/inspector/LockSection";
import { LottieInspectorSection } from "../client/src/components/panels/inspector/LottieInspectorSection";
import { MoreFieldsSection } from "../client/src/components/panels/inspector/MoreFieldsSection";
import { PropsSection } from "../client/src/components/panels/inspector/PropsSection";
import { ShapeStyleSection } from "../client/src/components/panels/inspector/ShapeStyleSection";
import { ShotFramesSection } from "../client/src/components/panels/inspector/ShotFramesSection";
import { ShotQcSection } from "../client/src/components/panels/inspector/ShotQcSection";
import { TextStyleSection } from "../client/src/components/panels/inspector/TextStyleSection";
import { ExportPreflight } from "../client/src/components/panels/timeline/ExportPreflight";

const CASES: [string, unknown][] = [
  ["TimelineDeps", TimelineDeps],
  ["TimelineDialogue", TimelineDialogue],
  ["EmotionCurve", EmotionCurve],
  ["ExportNamingPicker", ExportNamingPicker],
  ["TimelinePreview", TimelinePreview],
  ["TimelineShotControls", TimelineShotControls],
  ["TimelineSmooth", TimelineSmooth],
  ["TimelineVoice", TimelineVoice],
  ["UiChecklistPanel", UiChecklistPanel],
  ["UiDesignEditor", UiDesignEditor],
  ["UiDesignAiTab", UiDesignAiTab],
  ["UiDesignLeftPanel", UiDesignLeftPanel],
  ["UiExportTab", UiExportTab],
  ["UiFlowCheck", UiFlowCheck],
  ["PrototypePreview", PrototypePreview],
  ["UiGenerateDialog", UiGenerateDialog],
  ["UiPreflight", UiPreflight],
  ["UiDesignPreview", UiDesignPreview],
  ["UiElementView", UiElementView],
  ["UiReviewBar", UiReviewBar],
  ["UiSafeAreaControls", UiSafeAreaControls],
  ["UiSafeAreaOverlay", UiSafeAreaOverlay],
  ["UiStateMatrix", UiStateMatrix],
  ["UiTokensTab", UiTokensTab],
  ["UiUsageStats", UiUsageStats],
  ["UiVariantMatrix", UiVariantMatrix],
  ["VideoGenDialog", VideoGenDialog],
  ["AnimInspectorSection", AnimInspectorSection],
  ["AudioMixSection", AudioMixSection],
  ["FieldRow", FieldRow],
  ["ImageQcSection", ImageQcSection],
  ["InspectorSection", InspectorSection],
  ["LockSection", LockSection],
  ["LottieInspectorSection", LottieInspectorSection],
  ["MoreFieldsSection", MoreFieldsSection],
  ["PropsSection", PropsSection],
  ["ShapeStyleSection", ShapeStyleSection],
  ["ShotFramesSection", ShotFramesSection],
  ["ShotQcSection", ShotQcSection],
  ["TextStyleSection", TextStyleSection],
  ["ExportPreflight", ExportPreflight],
];

describe("probe-panels-c 组件探针", () => {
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
