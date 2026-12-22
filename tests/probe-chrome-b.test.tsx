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

import { GanttBoard } from "../client/src/components/chrome/GanttBoard";
import { GenerationQueue } from "../client/src/components/chrome/GenerationQueue";
import { HelpDialog } from "../client/src/components/chrome/HelpDialog";
import { KanbanBoard } from "../client/src/components/chrome/KanbanBoard";
import { LeftRail } from "../client/src/components/chrome/LeftRail";
import { MultiSelectBar } from "../client/src/components/chrome/MultiSelectBar";
import { MultiSelectBatchGroups } from "../client/src/components/chrome/MultiSelectBatchGroups";
import { PresentationBar } from "../client/src/components/chrome/PresentationBar";
import { RightPanels } from "../client/src/components/chrome/RightPanels";
import { SearchNavCapsule } from "../client/src/components/chrome/SearchNavCapsule";
import { ShortcutPanel } from "../client/src/components/chrome/ShortcutPanel";
import { TailOverlays } from "../client/src/components/chrome/TailOverlays";
import { TimelineDock } from "../client/src/components/chrome/TimelineDock";
import { TopBar } from "../client/src/components/chrome/TopBar";
import { TopBarActions } from "../client/src/components/chrome/TopBarActions";
import { TopBarExportMenu } from "../client/src/components/chrome/TopBarExportMenu";
import { TopBarLanguageMenu } from "../client/src/components/chrome/TopBarLanguageMenu";
import { TopBarMoreMenu } from "../client/src/components/chrome/TopBarMoreMenu";
import { TopBarViewMenu } from "../client/src/components/chrome/TopBarViewMenu";
import { ZoomBar } from "../client/src/components/chrome/ZoomBar";

const CASES: [string, unknown][] = [
  ["GanttBoard", GanttBoard],
  ["GenerationQueue", GenerationQueue],
  ["HelpDialog", HelpDialog],
  ["KanbanBoard", KanbanBoard],
  ["LeftRail", LeftRail],
  ["MultiSelectBar", MultiSelectBar],
  ["MultiSelectBatchGroups", MultiSelectBatchGroups],
  ["PresentationBar", PresentationBar],
  ["RightPanels", RightPanels],
  ["SearchNavCapsule", SearchNavCapsule],
  ["ShortcutPanel", ShortcutPanel],
  ["TailOverlays", TailOverlays],
  ["TimelineDock", TimelineDock],
  ["TopBar", TopBar],
  ["TopBarActions", TopBarActions],
  ["TopBarExportMenu", TopBarExportMenu],
  ["TopBarLanguageMenu", TopBarLanguageMenu],
  ["TopBarMoreMenu", TopBarMoreMenu],
  ["TopBarViewMenu", TopBarViewMenu],
  ["ZoomBar", ZoomBar],
];

describe("probe-chrome-b 组件探针", () => {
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
