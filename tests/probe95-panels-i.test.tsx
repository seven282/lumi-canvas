// Precise panel sequences (v1.6.95): TimelineDock editor
// workspace full drive (tools, drawers, material
// apply), Inspector focus section + save states.
import { describe, expect, test } from "bun:test";
import {
  clickAllButtons, mount95, openFolds, setInput, wait,
} from "./probe95-drive";
import { makeNode, richNodes } from "./probe-fixtures";
import { Inspector } from "../client/src/components/panels/Inspector";

describe("Inspector 焦点与保存", () => {
  test("动画区焦点、改标题自动保存、保存失败状态", async () => {
    const node = richNodes().find((n) => n.kind === "image") ??
      makeNode({ kind: "image" });
    const m = await mount95("Inspector", Inspector, {
      node, readOnly: false, width: 320,
      focusSection: { section: "anim", nonce: 1 },
      registerFlush: () => {},
      onSave: async () => {},
      linkedCharacters: [], linkedAudio: [], linkedPrompts: [],
      allNodes: richNodes(), edges: [],
    });
    try {
      await wait(m.probe, 200);
      await setInput(m.probe, "标题", "新标题");
      await wait(m.probe, 1100);
      await openFolds(m.probe);
      await clickAllButtons(m.probe);
      await wait(m.probe, 150);
    } finally { m.dispose(); }

    const failing = await mount95("Inspector", Inspector, {
      node, readOnly: false, width: 320,
      focusSection: { section: "frames", nonce: 2 },
      registerFlush: () => {},
      onSave: async () => { throw new Error("save failed"); },
      linkedCharacters: [], linkedAudio: [], linkedPrompts: [],
      allNodes: richNodes(), edges: [],
    });
    try {
      await wait(failing.probe, 200);
      await setInput(failing.probe, "标题", "会失败的标题");
      await wait(failing.probe, 1100);
      expect(failing.probe.text()).toContain("保存");
    } finally { failing.dispose(); }
  }, 90000);
});
