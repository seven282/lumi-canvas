// v1.7.14: editor + storyboard preview deleted; card-face
// playback/download is the only video surface. Covers the
// card-face download helper, the bottom dock (minimap +
// per-shot video dialog) and the boot crash boundary.
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { flush, installFakeDom, mount, runTimers } from "./probe-harness";
import { makeNode } from "./probe-fixtures";
import { downloadShotVideo } from "../client/src/lib/video-download";
import { CanvasDock } from "../client/src/components/chrome/CanvasDock";
import { BootErrorBoundary } from "../client/src/components/chrome/BootErrorBoundary";

function withDom<T>(fn: () => Promise<T>): Promise<T> {
  const restore = installFakeDom();
  return fn().finally(() => {
    runTimers();
    restore();
  });
}

describe("卡面下载 downloadShotVideo (v1.7.14)", () => {
  test("成片卡与分镜卡下载、取消、读取失败", async () => {
    await withDom(async () => {
      const notices: string[] = [];
      const notice = (t: string) => notices.push(t);
      const realFetch = globalThis.fetch;
      globalThis.fetch = (async () =>
        new Response(new Blob(["mp4"]), { status: 200 })) as unknown as typeof fetch;
      try {
        const final = makeNode({
          kind: "shot", title: "圣诞成片",
          data: { finalFilm: "1" } as never,
        });
        await downloadShotVideo(final, "https://x.test/f.mp4", notice);
        const shot = makeNode({
          kind: "shot", title: "镜头1",
          data: { shotRole: "timeline" } as never,
        });
        await downloadShotVideo(shot, "https://x.test/s.mp4", notice);
        const legacyFinal = makeNode({
          kind: "shot", title: "",
          data: { shotRole: "final" } as never,
        });
        await downloadShotVideo(legacyFinal, "https://x.test/l.mp4", notice);
        globalThis.fetch = (async () =>
          new Response("no", { status: 404 })) as unknown as typeof fetch;
        await downloadShotVideo(shot, "https://x.test/s.mp4", notice);
        globalThis.fetch = (async () => {
          throw "boom";
        }) as unknown as unknown as typeof fetch;
        await downloadShotVideo(shot, "https://x.test/s.mp4", notice);
        const w = window as unknown as Record<string, unknown>;
        w.showSaveFilePicker = async () => {
          throw new DOMException("cancel", "AbortError");
        };
        await downloadShotVideo(final, "https://x.test/f.mp4", notice);
        delete w.showSaveFilePicker;
      } finally {
        globalThis.fetch = realFetch;
      }
      expect(notices.length).toBe(6);
      expect(notices.some((n) => n.includes("完整成片"))).toBe(true);
      expect(notices.some((n) => n.includes("单镜真视频"))).toBe(true);
      expect(notices.some((n) => n.includes("404"))).toBe(true);
      expect(notices.some((n) => n.includes("再试一次"))).toBe(true);
    });
  }, 60000);
});

describe("CanvasDock (v1.7.14)", () => {
  test("小地图跳转与图生视频对话框开关", async () => {
    const shot = makeNode({
      id: 7, kind: "shot", title: "镜头1",
      data: { shotRole: "timeline", shotNo: "1" } as never,
    });
    const jumps: unknown[] = [];
    const base = {
      animateViewport: (v: unknown) => jumps.push(v),
      canvasRef: { current: { clientWidth: 800, clientHeight: 600 } },
      canvasSize: { w: 800, h: 600 },
      edges: [],
      showNotice: () => {},
      nodes: [shot],
      selectedId: 7,
      selectedIds: [7],
      showMinimap: true,
      toggleMinimap: () => {},
      zoomStep: () => {},
      viewport: { x: 0, y: 0, k: 1 },
      videoFocus: null,
    };
    const { probe, dispose } = mount(createElement(CanvasDock, base as never));
    try {
      await flush();
      expect(probe.renderErrors).toEqual([]);
      probe.fireAll();
      await flush();
      // Focus a shot: the video dialog opens.
      const again = mount(createElement(CanvasDock, {
        ...base, videoFocus: { shotId: 7, nonce: 1 },
      } as never));
      try {
        await flush();
        expect(again.probe.renderErrors).toEqual([]);
        expect(again.probe.texts.join(" ")).toContain("图生视频");
        again.probe.fireAll();
        await flush();
      } finally {
        again.dispose();
      }
    } finally {
      dispose();
    }
  }, 60000);
});

describe("BootErrorBoundary (v1.7.14)", () => {
  test("正常渲染子级；崩溃显示重载与清缓存", async () => {
    const child = createElement("div", null, "画布内容");
    const okBoundary = new BootErrorBoundary({ children: child });
    expect(okBoundary.render()).toBe(child);
    const badBoundary = new BootErrorBoundary({ children: child });
    badBoundary.state = BootErrorBoundary.getDerivedStateFromError();
    expect(badBoundary.state).toEqual({ failed: true });
    const bad = mount(badBoundary.render());
    try {
      await flush();
      const text = bad.probe.texts.join(" ");
      expect(text).toContain("画布没打开");
      expect(text).toContain("重新加载");
      expect(text).toContain("清除本地缓存并重载");
      bad.probe.fireAll();
      await flush();
    } finally {
      bad.dispose();
    }
  }, 60000);
});
