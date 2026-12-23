// Whole-App probe drives (v1.6.95 coverage batch): mount the
// real App with seeded react-query data and drive chrome
// handlers, keyboard shortcuts, window events and timers, so
// hook branches that only exist with real prop wiring
// (workspace sync, history, layout, selection) execute.
// Assertions: no render errors, canvas chrome text present.
// Layout/pixel fidelity stays a device check (probe limits
// disclosed in probe-harness.ts).
import { describe, expect, test } from "bun:test";
import type { QueryClient } from "@tanstack/react-query";
import {
  dispatchWindowEvent, el, flush, mount, runTimers,
} from "./probe-harness";
import {
  richBoards, richEdges, richNodes, seedQueries,
} from "./probe-fixtures";
import { App } from "../client/src/App";

async function driveApp(
  seed: (qc: QueryClient) => void = seedQueries,
  rounds = 3,
) {
  const { probe, dispose } = mount(el(App, {}), seed);
  try {
    expect(probe.renderErrors).toEqual([]);
    await flush(6);
    probe.render();
    await probe.fireAll(rounds, true);
    await new Promise((r) => setTimeout(r, 40));
    await flush(6);
    runTimers();
    probe.render();
    // Keyboard shortcuts through the real window listener.
    for (const init of [
      { key: "k", code: "KeyK", metaKey: true },
      { key: "z", code: "KeyZ", metaKey: true },
      { key: "z", code: "KeyZ", metaKey: true, shiftKey: true },
      { key: "a", code: "KeyA", metaKey: true },
      { key: "c", code: "KeyC", metaKey: true },
      { key: "v", code: "KeyV", metaKey: true },
      { key: "d", code: "KeyD", metaKey: true },
      { key: "Delete", code: "Delete" },
      { key: "Escape", code: "Escape" },
      { key: " ", code: "Space" },
      { key: "t", code: "KeyT" },
      { key: "h", code: "KeyH", shiftKey: true },
      { key: "v", code: "KeyV", shiftKey: true },
      { key: "?", code: "Slash", shiftKey: true },
      { key: "1", code: "Digit1" },
      { key: "ArrowLeft", code: "ArrowLeft" },
      { key: "ArrowRight", code: "ArrowRight" },
      { key: "Enter", code: "Enter" },
      { key: "Tab", code: "Tab" },
      { key: "f", code: "KeyF" },
      { key: "+", code: "Equal" },
      { key: "-", code: "Minus" },
      { key: "0", code: "Digit0", metaKey: true },
    ]) {
      dispatchWindowEvent("keydown", init);
      await flush(2);
      probe.render();
      dispatchWindowEvent("keyup", init);
    }
    for (const type of [
      "resize", "online", "offline", "online", "blur", "focus",
      "visibilitychange", "beforeunload", "pointerup",
      "pointercancel", "wheel", "contextmenu",
    ]) {
      dispatchWindowEvent(type, { deltaY: -120 });
      await flush(2);
      probe.render();
    }
    runTimers();
    await flush(6);
    probe.render();
    await probe.fireAll(1, true);
    await new Promise((r) => setTimeout(r, 30));
    await flush(6);
    probe.render();
    expect(probe.renderErrors).toEqual([]);
    return probe;
  } finally {
    dispose();
  }
}

describe("App 整机探针驱动", () => {
  test("富种子画布全驱动", async () => {
    const probe = await driveApp();
    expect(probe.hosts.length).toBeGreaterThan(50);
    expect(probe.text().length).toBeGreaterThan(0);
  }, 240000); // CI 慢机余量：截断种子本地约 112s，120s 上限在隔离 CI 超时（v1.6.98）

  test("截断大项目 + 同步冲突种子", async () => {
    const nodes = richNodes();
    const seed = (qc: QueryClient) => {
      seedQueries(qc);
      qc.setQueryData(["board", 1], {
        board: richBoards()[0], nodes, edges: richEdges(),
        rev: 9, truncated: true, totalNodes: 5000,
      });
      qc.setQueryData(["sync", 1], {
        rev: 12, nodeCount: 5000, edgeCount: 40,
        updatedAt: "2026-12-22T09:00:00.000Z",
      });
    };
    const probe = await driveApp(seed, 2);
    expect(probe.hosts.length).toBeGreaterThan(50);
  }, 240000); // CI 慢机余量：截断种子本地约 112s，120s 上限在隔离 CI 超时（v1.6.98）

  test("空画布种子", async () => {
    const seed = (qc: QueryClient) => {
      seedQueries(qc);
      qc.setQueryData(["board", 1], {
        board: richBoards()[0], nodes: [], edges: [],
        rev: 1, truncated: false, totalNodes: 0,
      });
      qc.setQueryData(["sync", 1], {
        rev: 1, nodeCount: 0, edgeCount: 0,
        updatedAt: "2026-12-22T08:00:00.000Z",
      });
    };
    const probe = await driveApp(seed, 2);
    expect(probe.hosts.length).toBeGreaterThan(20);
  }, 240000); // CI 慢机余量：截断种子本地约 112s，120s 上限在隔离 CI 超时（v1.6.98）
});
