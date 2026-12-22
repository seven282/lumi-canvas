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

import { AiChatCapsule } from "../client/src/components/chrome/AiChatCapsule";
import { AppOverlays } from "../client/src/components/chrome/AppOverlays";
import { AppShell, CanvasStage, OverlayLayer } from "../client/src/components/chrome/AppShell";
import { AssetColumn } from "../client/src/components/chrome/AssetColumn";
import { BatchCompressDialog } from "../client/src/components/chrome/BatchCompressDialog";
import { BatchWatermarkDialog } from "../client/src/components/chrome/BatchWatermarkDialog";
import { BoardDialogs } from "../client/src/components/chrome/BoardDialogs";
import { CalendarBoard } from "../client/src/components/chrome/CalendarBoard";
import { CanvasAppearanceControls } from "../client/src/components/chrome/CanvasAppearanceControls";
import { CanvasBanners } from "../client/src/components/chrome/CanvasBanners";
import { CanvasDialogs } from "../client/src/components/chrome/CanvasDialogs";
import { CanvasEdgeLayer } from "../client/src/components/chrome/CanvasEdgeLayer";
import { CanvasEmptyState } from "../client/src/components/chrome/CanvasEmptyState";
import { CanvasWorld } from "../client/src/components/chrome/CanvasWorld";
import { ContextMenu } from "../client/src/components/chrome/ContextMenu";
import { DotGridLayer } from "../client/src/components/chrome/DotGridLayer";
import { DuplicateCleanup } from "../client/src/components/chrome/DuplicateCleanup";
import { EditorWorkspace } from "../client/src/components/chrome/EditorWorkspace";
import { FileInputs } from "../client/src/components/chrome/FileInputs";

const CASES: [string, unknown][] = [
  ["AiChatCapsule", AiChatCapsule],
  ["AppOverlays", AppOverlays],
  ["AppShell", AppShell],
  ["CanvasStage", CanvasStage],
  ["OverlayLayer", OverlayLayer],
  ["AssetColumn", AssetColumn],
  ["BatchCompressDialog", BatchCompressDialog],
  ["BatchWatermarkDialog", BatchWatermarkDialog],
  ["BoardDialogs", BoardDialogs],
  ["CalendarBoard", CalendarBoard],
  ["CanvasAppearanceControls", CanvasAppearanceControls],
  ["CanvasBanners", CanvasBanners],
  ["CanvasDialogs", CanvasDialogs],
  ["CanvasEdgeLayer", CanvasEdgeLayer],
  ["CanvasEmptyState", CanvasEmptyState],
  ["CanvasWorld", CanvasWorld],
  ["ContextMenu", ContextMenu],
  ["DotGridLayer", DotGridLayer],
  ["DuplicateCleanup", DuplicateCleanup],
  ["EditorWorkspace", EditorWorkspace],
  ["FileInputs", FileInputs],
];

describe("probe-chrome-a 组件探针", () => {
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
        await probe.fireAll(3);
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
          await probe.fireAll(3);
          expect(probe.handlerErrors).toEqual([]);
        } finally {
          dispose();
        }
      }
    });
  }
});
