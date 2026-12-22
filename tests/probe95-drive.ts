// Targeted probe drives (v1.6.95 coverage batch): open every
// fold, then click each rendered button once in tree order
// (skipping fold toggles so panels stay open and disabled
// buttons), waiting between rounds so async success branches
// land and reveal follow-up surfaces. Buttons are addressed
// by accessible label + occurrence, because probe host paths
// collide for unkeyed siblings. Unlike fireAll this never
// re-clicks toggles closed or overwrites inputs with variant
// values mid-sequence, so stateful flows (compare two
// snapshots, confirm restore, save a model) complete.
// Assertions stay on observable output: notices, spy calls,
// rendered text, render/handler error freedom.
import { expect } from "bun:test";
import type { QueryClient } from "@tanstack/react-query";
import {
  autoProps, el, fakeEvent, flush, mount, runTimers,
  type Probe, type Rec,
} from "./probe-harness";
import { commonProps, seedQueries } from "./probe-fixtures";
import { overridesFor } from "./probe-variants";

export async function wait(probe: Probe, ms = 40): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
  await flush(8);
  runTimers();
  await flush(4);
  probe.render();
}

type Host = { type: string; props: Rec; path: string };

/** Hook return bag with the callbacks probe95 sequences call
 *  (explicit keys: index signatures are possibly-undefined
 *  under noUncheckedIndexedAccess). */
export type HookFn = (...a: never[]) => unknown;
export type HookFns = Record<
  | "addCommentFor" | "addNode" | "alignSelection"
  | "applySubjectAsset" | "cancelLongPress" | "commitTextEdit"
  | "createAngleSlots" | "createFrameAround" | "ensureEdgeScroll"
  | "exportLottieCard" | "fitAll" | "flipSelection"
  | "groupScopeOf" | "importFiles" | "insertFromLibrary"
  | "insertOnEdge" | "insertSubjectAndLink" | "invalidateBoard"
  | "invalidateWorkspace" | "markFreshNode" | "numberShots"
  | "onLottieChosen" | "pickLottieFor" | "replayQueue"
  | "runBatchOutpaint" | "runBatchStyleUnify" | "runEdit"
  | "runMultiAngle" | "runPromptAb" | "startLongPress"
  | "stopEdgeScroll" | "tidyLayout" | "updateTextStyle"
  | "zoomToSelection",
  HookFn
> & {
  connectPreview: unknown; edgePath: unknown;
  perfNow: unknown; visibleNodes: unknown[];
};
const labelOf = (h: Host): string =>
  String(
    h.props["aria-label"] ?? h.props.title ??
    (typeof h.props.children === "string" ? h.props.children : "") ??
    h.type,
  ) || h.type;

/** Fire the occ-th host (0-based) whose label equals `label`. */
async function fireNth(
  probe: Probe, label: string, occ: number, prop = "onClick",
): Promise<boolean> {
  let seen = -1;
  return probe.fire((h) => {
    if (labelOf(h as Host) !== label) return false;
    seen++;
    return seen === occ;
  }, prop);
}

export async function clickLabel(
  probe: Probe, part: string, occ = 0,
): Promise<boolean> {
  let seen = -1;
  const ok = await probe.fire((h) => {
    if (!labelOf(h as Host).includes(part) || h.props.disabled) {
      return false;
    }
    seen++;
    return seen === occ;
  }, "onClick");
  await wait(probe, 30);
  return ok;
}

export async function setInput(
  probe: Probe, part: string, value: string,
): Promise<boolean> {
  const host = probe.hosts.find(
    (h) => labelOf(h as Host).includes(part) &&
      typeof h.props.onChange === "function",
  );
  if (!host) return false;
  const ev = fakeEvent(host as never);
  (ev.target as Rec).value = value;
  let seen = -1;
  const label = labelOf(host as Host);
  const occ = probe.hosts
    .filter((h) => labelOf(h as Host) === label)
    .indexOf(host);
  const ok = await probe.fire((h) => {
    if (labelOf(h as Host) !== label) return false;
    seen++;
    return seen === occ;
  }, "onChange", ev);
  await wait(probe, 20);
  return ok;
}

/** Click every collapsed fold toggle until none remain. */
export async function openFolds(probe: Probe): Promise<void> {
  for (let round = 0; round < 8; round++) {
    const toggles = probe.hosts.filter(
      (h) => h.props["aria-expanded"] === false &&
        typeof h.props.onClick === "function",
    );
    if (toggles.length === 0) return;
    const counts = new Map<string, number>();
    const targets = toggles.map((h) => {
      const label = labelOf(h as Host);
      const occ = counts.get(label) ?? 0;
      counts.set(label, occ + 1);
      return { label, occ };
    });
    for (const t of targets) {
      await fireNth(probe, t.label, t.occ);
      await flush(2);
    }
    probe.render();
    await flush(4);
    probe.render();
  }
}

/** Click each currently rendered enabled button once, in
 *  tree order, skipping fold toggles (aria-expanded) so
 *  opened surfaces stay open for later clicks. */
export async function clickAllButtons(
  probe: Probe, skip: string[] = [],
): Promise<number> {
  const hosts = probe.hosts.filter(
    (h) => typeof h.props.onClick === "function" &&
      h.props["aria-expanded"] === undefined &&
      !h.props.disabled &&
      !skip.some((s) => labelOf(h as Host).includes(s)),
  );
  const counts = new Map<string, number>();
  const targets = hosts.map((h) => {
    const label = labelOf(h as Host);
    const occ = counts.get(label) ?? 0;
    counts.set(label, occ + 1);
    return { label, occ };
  });
  let clicked = 0;
  for (const t of targets) {
    if (await fireNth(probe, t.label, t.occ)) clicked++;
    await flush(2);
  }
  await wait(probe, 50);
  return clicked;
}

export interface DriveResult {
  probe: Probe;
  notices: unknown[][];
  text: string;
}

/** Mount a component with rich props + overrides, open folds,
 *  click through buttons for `rounds` rounds (new surfaces
 *  each round), and assert error freedom. */
export async function drive95(
  name: string,
  component: unknown,
  props: Record<string, unknown> = {},
  seed: (qc: QueryClient) => void = seedQueries,
  rounds = 3,
  skip: string[] = [],
): Promise<DriveResult> {
  const notices: unknown[][] = [];
  const { props: p } = autoProps({
    ...commonProps(),
    ...overridesFor(name),
    showNotice: (...args: unknown[]) => { notices.push(args); },
    flushBefore: async () => true,
    ...props,
  });
  const { probe, dispose } = mount(el(component, p), seed);
  try {
    expect(probe.renderErrors, name).toEqual([]);
    await wait(probe, 30);
    for (let round = 0; round < rounds; round++) {
      await openFolds(probe);
      await clickAllButtons(probe, skip);
      await wait(probe, 40);
    }
    expect(probe.renderErrors, name).toEqual([]);
    return { probe, notices, text: probe.text() };
  } finally {
    dispose();
  }
}

/** Mount with rich props for a hand-written label sequence;
 *  caller must dispose. Notices and autoProps spies exposed. */
export function mount95(
  name: string,
  component: unknown,
  props: Record<string, unknown> = {},
  seed: (qc: QueryClient) => void = seedQueries,
): {
  probe: Probe;
  notices: unknown[][];
  spies: Map<string, import("./probe-harness").Spy>;
  dispose: () => void;
} {
  const notices: unknown[][] = [];
  const { props: p, spies } = autoProps({
    ...commonProps(),
    ...overridesFor(name),
    showNotice: (...args: unknown[]) => { notices.push(args); },
    flushBefore: async () => true,
    ...props,
  });
  const { probe, dispose } = mount(el(component, p), seed);
  expect(probe.renderErrors, name).toEqual([]);
  return { probe, notices, spies, dispose };
}

/** Mount a hook with rich props; returns its latest return
 *  value (re-read after render()), notices and spies. */
export async function mountHook95(
  useHook: (props: never) => unknown,
  extra: Record<string, unknown> = {},
  seed: (qc: QueryClient) => void = seedQueries,
): Promise<{
  value: () => Rec;
  notices: unknown[][];
  spies: Map<string, import("./probe-harness").Spy>;
  render: () => void;
  dispose: () => void;
}> {
  const notices: unknown[][] = [];
  let captured: unknown = null;
  const { props, spies } = autoProps({
    ...commonProps(),
    showNotice: (...args: unknown[]) => { notices.push(args); },
    flushBefore: async () => true,
    ...extra,
  });
  function ProbeHook() {
    captured = useHook(props as never);
    return el("div", { children: "hook" });
  }
  const { probe, dispose } = mount(el(ProbeHook, {}), seed);
  await wait(probe, 20);
  expect(probe.renderErrors).toEqual([]);
  return {
    value: () => captured as Rec,
    notices,
    spies,
    render: () => probe.render(),
    dispose: () => { runTimers(); dispose(); },
  };
}
