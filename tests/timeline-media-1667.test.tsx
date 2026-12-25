// v1.6.67: shot roles + unified media resolution. The
// regression: a 12s 分镜参考 card counted as shot 5.
import { describe, expect, test } from "bun:test";
import { isTimelineShot, resolveShotMedia, shotGenStatusOf, shotRoleOf } from "../client/src/lib/shot-media";
import { sortedShots } from "../client/src/lib/node-utils";
import type { CanvasNode } from "../client/src/lib/types";
import { FakeElement, dispatchWindowEvent, el, mount, triggerMutations } from "./probe-harness";
import { useMenuArrowKeys } from "../client/src/hooks/useMenuArrowKeys";

function node(partial: Partial<CanvasNode>): CanvasNode {
  return {
    id: 1, boardId: 1, kind: "shot", title: "镜", x: 0, y: 0,
    w: 288, h: 330, z: 1, color: "lime", data: {},
    imageUrl: null, thumbUrl: null, genVideoUrl: null,
    createdAt: "", updatedAt: "", ...partial,
  } as CanvasNode;
}

describe("镜头角色 (v1.6.67)", () => {
  test("explicit role wins; legacy reference/final recognised", () => {
    expect(shotRoleOf(node({ data: { shotRole: "reference" } })))
      .toBe("reference");
    expect(shotRoleOf(node({ data: { shotRole: "cover" } }))).toBe("cover");
    expect(shotRoleOf(node({ data: { finalFilm: "1" } }))).toBe("final");
    expect(shotRoleOf(node({
      title: "周末短片 · 分镜参考",
      data: { importKey: "lumi-weekend-shot", duration: "12" },
    }))).toBe("reference");
    expect(shotRoleOf(node({ title: "分镜参考图" }))).toBe("reference");
    expect(shotRoleOf(node({ data: {} }))).toBe("timeline");
    // Explicit timeline beats a legacy-looking title.
    expect(shotRoleOf(node({
      title: "分镜参考", data: { shotRole: "timeline" },
    }))).toBe("timeline");
  });

  test("sortedShots: 4 real shots, 12s — reference/final excluded", () => {
    const shots = [1, 2, 3, 4].map((i) => node({
      id: i, title: `周末短片 0${i}`,
      data: { seq: String(i), duration: "3", shotRole: "timeline" },
    }));
    const ref = node({
      id: 55, title: "周末短片 · 分镜参考",
      data: { importKey: "lumi-weekend-shot", duration: "12" },
    });
    const final = node({
      id: 63, title: "周末短片 · 成片",
      data: { finalFilm: "1", shotRole: "final", duration: "12" },
    });
    const cover = node({ id: 64, data: { shotRole: "cover" } });
    const sorted = sortedShots([...shots, ref, final, cover]);
    expect(sorted.map((s) => s.id)).toEqual([1, 2, 3, 4]);
    expect(isTimelineShot(ref)).toBe(false);
    expect(isTimelineShot(final)).toBe(false);
  });
});

describe("统一媒体解析 (v1.6.67)", () => {
  test("priority: generated > imported > image > missing", () => {
    const gen = resolveShotMedia(node({
      genVideoUrl: "blob:clip",
      data: { genVideoKey: "gen-video/1.mp4", genStatus: "已生成验收",
        importedVideoUrl: "https://x/v.mp4", duration: "3" },
    }), "img.png");
    expect(gen).toMatchObject({
      kind: "video", source: "generated", label: "已验收",
      hasVideo: true, url: "blob:clip", poster: "img.png",
    });
    const imported = resolveShotMedia(node({
      data: { importedVideoUrl: "https://x/v.mp4", duration: "3" },
    }), "img.png");
    expect(imported).toMatchObject({
      kind: "video", source: "imported", label: "真视频",
    });
    const image = resolveShotMedia(node({ data: { duration: "3" } }), "i.png");
    expect(image).toMatchObject({ kind: "image", label: "图片动画" });
    const missing = resolveShotMedia(node({ data: {} }), null);
    expect(missing).toMatchObject({ kind: "missing", label: "待生成" });
  });

  test("persisted generation states surface as badges", () => {
    expect(shotGenStatusOf({ genStatus: "生成中" })).toBe("running");
    expect(shotGenStatusOf({ genStatus: "生成失败" })).toBe("failed");
    expect(shotGenStatusOf({ genVideoKey: "gen-video/a.mp4" })).toBe("ready");
    const running = resolveShotMedia(
      node({ data: { genStatus: "生成中", duration: "3" } }), "i.png");
    expect(running.label).toBe("生成中");
    expect(running.hasVideo).toBe(false);
    const failed = resolveShotMedia(
      node({ data: { genStatus: "生成失败", genError: "超时" } }), null);
    expect(failed.label).toBe("失败");
  });

});

describe("菜单方向键 useMenuArrowKeys", () => {
  test("方向键在菜单内循环聚焦，Home/End 跳首尾", async () => {
    function Probe() {
      useMenuArrowKeys();
      return el("div", {});
    }
    const { dispose } = mount(el(Probe, {}));
    try {
      const doc = (globalThis as unknown as
        Record<string, unknown>).document as Record<string, unknown>;
      const menu = new FakeElement("div");
      menu.setAttribute("role", "menu");
      const items = [0, 1, 2].map(() => {
        const item = new FakeElement("button");
        item.setAttribute("role", "menuitem");
        item.focus = () => { doc.activeElement = item; };
        menu.appendChild(item);
        return item;
      });
      (menu as unknown as Record<string, unknown>)
        .querySelectorAll = () => items;
      const target = items[0] as FakeElement;
      const key = (k: string, init: Record<string, unknown> = {}) =>
        dispatchWindowEvent("keydown",
          { key: k, target, ...init });
      doc.activeElement = items[0];
      key("ArrowDown");
      expect(doc.activeElement).toBe(items[1]);
      key("ArrowDown");
      expect(doc.activeElement).toBe(items[2]);
      key("ArrowDown"); // wraps
      expect(doc.activeElement).toBe(items[0]);
      key("ArrowUp"); // wraps back
      expect(doc.activeElement).toBe(items[2]);
      key("Home");
      expect(doc.activeElement).toBe(items[0]);
      key("End");
      expect(doc.activeElement).toBe(items[2]);
      // Modifier combos and non-menu targets are left alone.
      key("ArrowDown", { metaKey: true });
      expect(doc.activeElement).toBe(items[2]);
      dispatchWindowEvent("keydown",
        { key: "ArrowDown", target: new FakeElement("div") });
      expect(doc.activeElement).toBe(items[2]);
      // Empty menu: no crash, no focus change.
      const empty = new FakeElement("div");
      empty.setAttribute("role", "menu");
      (empty as unknown as Record<string, unknown>)
        .querySelectorAll = () => [];
      const orphan = new FakeElement("button");
      empty.appendChild(orphan);
      dispatchWindowEvent("keydown",
        { key: "ArrowDown", target: orphan });
      expect(doc.activeElement).toBe(items[2]);
    } finally { dispose(); }
  });

  test("键盘打开菜单自动聚焦首项，关闭后焦点回触发钮", async () => {
    function Probe() {
      useMenuArrowKeys();
      return el("div", {});
    }
    const { dispose } = mount(el(Probe, {}));
    try {
      const doc = (globalThis as unknown as
        Record<string, unknown>).document as Record<string, unknown>;
      const trigger = new FakeElement("button");
      let triggerFocused = 0;
      trigger.focus = () => {
        triggerFocused++;
        doc.activeElement = trigger;
      };
      (trigger as unknown as Record<string, unknown>)
        .isConnected = true;
      const menu = new FakeElement("div");
      menu.setAttribute("role", "menu");
      const items = [0, 1].map(() => {
        const item = new FakeElement("button");
        item.setAttribute("role", "menuitem");
        item.focus = () => { doc.activeElement = item; };
        menu.appendChild(item);
        return item;
      });
      (menu as unknown as Record<string, unknown>)
        .querySelectorAll = () => items;
      // Menu nested inside an added wrapper node.
      const wrapper = new FakeElement("div");
      wrapper.appendChild(menu);
      (wrapper as unknown as Record<string, unknown>)
        .querySelectorAll = () => [menu];
      // Keyboard-opened: first item takes focus, trigger kept.
      dispatchWindowEvent("keydown",
        { key: "Tab", target: trigger });
      doc.activeElement = trigger;
      triggerMutations([{
        addedNodes: [wrapper], removedNodes: [],
      }]);
      expect(doc.activeElement).toBe(items[0]);
      // Close while focus is inside: focus returns to trigger.
      triggerMutations([{
        addedNodes: [], removedNodes: [wrapper],
      }]);
      expect(triggerFocused).toBeGreaterThan(0);
      expect(doc.activeElement).toBe(trigger);
      // Non-element mutation nodes are ignored.
      triggerMutations([{
        addedNodes: [{ nodeType: 3 }],
        removedNodes: [{ nodeType: 3 }],
      }]);
      expect(doc.activeElement).toBe(trigger);
    } finally { dispose(); }
  });
});

