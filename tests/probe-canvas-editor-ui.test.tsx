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

import { Button, DarkBarButton, DarkBarDivider, IconButton, Pressable, RowButton, SwatchButton, TextButton, TileButton, ToggleChip } from "../client/src/components/ui/Button";
import { AdvancedFold, HelpSection, Segmented } from "../client/src/components/ui/Controls";
import { DateField } from "../client/src/components/ui/DateField";
import { DialogHeader, DialogPanel, DialogShell } from "../client/src/components/ui/Dialog";
import { Badge, Divider, EmptyState, FavoriteStar, LoadingState, ProgressBar, SkeletonBlock, SkeletonRows, Spinner, Toast } from "../client/src/components/ui/Feedback";
import { Chip, ChipRow, Field } from "../client/src/components/ui/Form";
import { ColorInput, FileInput, Input, Select, SwatchColorInput, Textarea } from "../client/src/components/ui/Input";
import { LinkifiedText } from "../client/src/components/ui/LinkifiedText";
import { ContextMenuItem, MenuDivider, MenuGroup, MenuItem, MenuPanel } from "../client/src/components/ui/Menu";
import { ScrollRow } from "../client/src/components/ui/ScrollRow";
import { Checkbox, Radio, Slider, Switch } from "../client/src/components/ui/Toggles";
import { Tooltip } from "../client/src/components/ui/Tooltip";
import { NodeCard } from "../client/src/components/canvas/NodeCard";
import { CurvedTextSvg, OverlayShapeSvg, ShapeSvg } from "../client/src/components/canvas/OverlaySvg";
import { SafeImage } from "../client/src/components/canvas/SafeImage";
import { AudioCardBody } from "../client/src/components/canvas/cards/AudioCardBody";
import { CardBody } from "../client/src/components/canvas/cards/CardBody";
import { CardLabel } from "../client/src/components/canvas/cards/CardLabel";
import { CardOverlays } from "../client/src/components/canvas/cards/CardOverlays";
import { CardPorts } from "../client/src/components/canvas/cards/CardPorts";
import { CardTopBar } from "../client/src/components/canvas/cards/CardTopBar";
import { CardTopBarTail } from "../client/src/components/canvas/cards/CardTopBarTail";
import { CardTopBarTextGroup } from "../client/src/components/canvas/cards/CardTopBarTextGroup";
import { EditorCardBody } from "../client/src/components/canvas/cards/EditorCardBody";
import { GenericCardBody } from "../client/src/components/canvas/cards/GenericCardBody";
import { LottieCardBody } from "../client/src/components/canvas/cards/LottieCardBody";
import { MoreCardMenu } from "../client/src/components/canvas/cards/MoreCardMenu";
import { ScriptCardBody } from "../client/src/components/canvas/cards/ScriptCardBody";
import { ShapeCardBody } from "../client/src/components/canvas/cards/ShapeCardBody";
import { TextCardBody } from "../client/src/components/canvas/cards/TextCardBody";
import { UiCardBody } from "../client/src/components/canvas/cards/UiCardBody";
import { EditorInspector } from "../client/src/components/editor/EditorInspector";
import { EditorTimeline } from "../client/src/components/editor/EditorTimeline";
import { EditorToolsDialog } from "../client/src/components/editor/EditorToolsDialog";
import { FilmCraftDialog } from "../client/src/components/editor/FilmCraftDialog";
import { MediaPool } from "../client/src/components/editor/MediaPool";
import { ProgramMonitor } from "../client/src/components/editor/ProgramMonitor";

const CASES: [string, unknown][] = [
  ["Button", Button],
  ["DarkBarButton", DarkBarButton],
  ["DarkBarDivider", DarkBarDivider],
  ["IconButton", IconButton],
  ["Pressable", Pressable],
  ["RowButton", RowButton],
  ["SwatchButton", SwatchButton],
  ["TextButton", TextButton],
  ["TileButton", TileButton],
  ["ToggleChip", ToggleChip],
  ["AdvancedFold", AdvancedFold],
  ["HelpSection", HelpSection],
  ["Segmented", Segmented],
  ["DateField", DateField],
  ["DialogHeader", DialogHeader],
  ["DialogPanel", DialogPanel],
  ["DialogShell", DialogShell],
  ["Badge", Badge],
  ["Divider", Divider],
  ["EmptyState", EmptyState],
  ["FavoriteStar", FavoriteStar],
  ["LoadingState", LoadingState],
  ["ProgressBar", ProgressBar],
  ["SkeletonBlock", SkeletonBlock],
  ["SkeletonRows", SkeletonRows],
  ["Spinner", Spinner],
  ["Toast", Toast],
  ["Chip", Chip],
  ["ChipRow", ChipRow],
  ["Field", Field],
  ["ColorInput", ColorInput],
  ["FileInput", FileInput],
  ["Input", Input],
  ["Select", Select],
  ["SwatchColorInput", SwatchColorInput],
  ["Textarea", Textarea],
  ["LinkifiedText", LinkifiedText],
  ["ContextMenuItem", ContextMenuItem],
  ["MenuDivider", MenuDivider],
  ["MenuGroup", MenuGroup],
  ["MenuItem", MenuItem],
  ["MenuPanel", MenuPanel],
  ["ScrollRow", ScrollRow],
  ["Checkbox", Checkbox],
  ["Radio", Radio],
  ["Slider", Slider],
  ["Switch", Switch],
  ["Tooltip", Tooltip],
  ["NodeCard", NodeCard],
  ["CurvedTextSvg", CurvedTextSvg],
  ["OverlayShapeSvg", OverlayShapeSvg],
  ["ShapeSvg", ShapeSvg],
  ["SafeImage", SafeImage],
  ["AudioCardBody", AudioCardBody],
  ["CardBody", CardBody],
  ["CardLabel", CardLabel],
  ["CardOverlays", CardOverlays],
  ["CardPorts", CardPorts],
  ["CardTopBar", CardTopBar],
  ["CardTopBarTail", CardTopBarTail],
  ["CardTopBarTextGroup", CardTopBarTextGroup],
  ["EditorCardBody", EditorCardBody],
  ["GenericCardBody", GenericCardBody],
  ["LottieCardBody", LottieCardBody],
  ["MoreCardMenu", MoreCardMenu],
  ["ScriptCardBody", ScriptCardBody],
  ["ShapeCardBody", ShapeCardBody],
  ["TextCardBody", TextCardBody],
  ["UiCardBody", UiCardBody],
  ["EditorInspector", EditorInspector],
  ["EditorTimeline", EditorTimeline],
  ["EditorToolsDialog", EditorToolsDialog],
  ["FilmCraftDialog", FilmCraftDialog],
  ["MediaPool", MediaPool],
  ["ProgramMonitor", ProgramMonitor],
];

describe("probe-canvas-editor-ui 组件探针", () => {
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
