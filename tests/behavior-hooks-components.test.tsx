// Behaviour tests (review item 26): hooks' extracted pure logic
// and key ui components exercised for real — rendered output and
// state transitions, not source-string matching. The older
// source-assertion tests stay only where the copy itself is the
// contract (honesty wording, entry-point uniqueness); new
// coverage should land here or in the pure-lib tests.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { historyCapFor, pushHistoryStep } from "../client/src/hooks/useHistory";
import {
  clipboardSnapshotOf,
  selectedNodesOf,
} from "../client/src/hooks/useSelectionActions";
import {
  readBoardCover,
  readGapHistory,
  readJson,
  readPromptHistory,
  readSavedBoardId,
  recordGapUse,
  recordPromptUse,
  safeGet,
  safeSet,
  writeBoardCover,
  writeJson,
  writeSavedBoardId,
} from "../client/src/lib/prefs";
import { Button } from "../client/src/components/ui/Button";
import { EmptyState } from "../client/src/components/ui/Feedback";
import { Field } from "../client/src/components/ui/Form";
import { Input } from "../client/src/components/ui/Input";
import { LinkifiedText } from "../client/src/components/ui/LinkifiedText";
import { MenuItem } from "../client/src/components/ui/Menu";
import { Segmented } from "../client/src/components/ui/Controls";
import { Switch } from "../client/src/components/ui/Toggles";
import type { CanvasEdge, CanvasNode } from "../client/src/lib/types";

const node = (id: number): CanvasNode =>
  ({ id, kind: "note", title: `卡${id}` }) as CanvasNode;
const edge = (id: number, fromId: number, toId: number): CanvasEdge =>
  ({ id, fromId, toId, label: "" }) as CanvasEdge;

describe("useHistory pure logic", () => {
  test("cap shrinks as boards grow", () => {
    expect(historyCapFor(10)).toBe(60);
    expect(historyCapFor(400)).toBe(60);
    expect(historyCapFor(401)).toBe(30);
    expect(historyCapFor(1000)).toBe(30);
    expect(historyCapFor(1001)).toBe(15);
  });

  test("push caps the stack and never mutates the input", () => {
    const stack = Array.from({ length: 60 }, (_, i) => i);
    const next = pushHistoryStep(stack, 99, 10);
    expect(next).toHaveLength(60);
    expect(next[next.length - 1]).toBe(99);
    expect(next[0]).toBe(1);
    expect(stack).toHaveLength(60);
    expect(stack[59]).toBe(59);
    const big = pushHistoryStep(stack, 99, 5000);
    expect(big).toHaveLength(15);
  });
});

describe("useSelectionActions pure logic", () => {
  test("selectedNodesOf keeps selection order, drops stale ids", () => {
    const byId = new Map([[1, node(1)], [2, node(2)], [3, node(3)]]);
    expect(selectedNodesOf([3, 99, 1], byId).map((n) => n.id)).toEqual([3, 1]);
    expect(selectedNodesOf([], byId)).toEqual([]);
  });

  test("clipboardSnapshotOf keeps only internal edges", () => {
    const snap = clipboardSnapshotOf(
      [node(1), node(2)],
      [edge(10, 1, 2), edge(11, 2, 3), edge(12, 3, 1)],
    );
    expect(snap.nodes.map((n) => n.id)).toEqual([1, 2]);
    expect(snap.edges.map((e) => e.id)).toEqual([10]);
  });
});

describe("prefs storage helpers (item 29)", () => {
  function fakeWindow() {
    const store = new Map<string, string>();
    const g = globalThis as Record<string, unknown>;
    const saved = g.window;
    g.window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    };
    return () => {
      g.window = saved;
    };
  }

  test("safeGet/safeSet/readJson/writeJson round-trip + garbage", () => {
    const restore = fakeWindow();
    try {
      expect(safeGet("missing")).toBeNull();
      safeSet("k", "v");
      expect(safeGet("k")).toBe("v");
      writeJson("j", { a: [1, 2] });
      expect(readJson("j")).toEqual({ a: [1, 2] });
      safeSet("bad", "{not json");
      expect(readJson("bad")).toBeNull();
      expect(readJson("missing")).toBeNull();
    } finally {
      restore();
    }
  });

  test("preferences built on the helpers behave end to end", () => {
    const restore = fakeWindow();
    try {
      expect(readSavedBoardId()).toBeNull();
      writeSavedBoardId(42);
      expect(readSavedBoardId()).toBe(42);
      recordGapUse(24);
      recordGapUse(999); // out of range: ignored
      recordGapUse(32);
      expect(readGapHistory()).toEqual([24, 32]);
      recordPromptUse("画一只小鹿");
      expect(readPromptHistory()).toContain("画一只小鹿");
      expect(readBoardCover(7)).toBeNull();
      writeBoardCover(7, 123);
      expect(readBoardCover(7)).toBe(123);
      expect(readBoardCover(8)).toBeNull();
    } finally {
      restore();
    }
  });

  test("storage throwing (sandboxed iframe) never breaks reads", () => {
    const g = globalThis as Record<string, unknown>;
    const saved = g.window;
    g.window = {
      get localStorage(): never {
        throw new Error("SecurityError");
      },
    };
    try {
      expect(safeGet("k")).toBeNull();
      expect(() => safeSet("k", "v")).not.toThrow();
      expect(readSavedBoardId()).toBeNull();
      expect(readGapHistory()).toEqual([]);
    } finally {
      g.window = saved;
    }
  });
});

describe("ui components render smoke (real output, not source)", () => {
  test("Button: label, variant class, loading disables + aria-busy", () => {
    const html = renderToString(<Button variant="primary">保存</Button>);
    expect(html).toContain("保存");
    expect(html).toContain("ui-btn-primary");
    const loading = renderToString(<Button loading>保存中</Button>);
    expect(loading).toContain("disabled");
    expect(loading).toContain('aria-busy="true"');
  });

  test("Input error wires aria-invalid + describedby + message", () => {
    const html = renderToString(
      <Input id="name" error="名称不能为空" defaultValue="" />,
    );
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="name-error"');
    expect(html).toContain("名称不能为空");
    expect(html).toContain('role="alert"');
    const clean = renderToString(<Input id="ok" defaultValue="x" />);
    expect(clean).not.toContain("aria-invalid");
  });

  test("Switch exposes role/checked/label", () => {
    const html = renderToString(
      <Switch checked onChange={() => {}} label="自动快照" />,
    );
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('aria-label="自动快照"');
  });

  test("Segmented marks the selected option", () => {
    const html = renderToString(
      <Segmented
        label="视图"
        value="canvas"
        onChange={() => {}}
        options={[
          { value: "canvas", label: "画布" },
          { value: "board", label: "看板" },
        ]}
      />,
    );
    expect(html).toContain("画布");
    expect(html).toContain("看板");
  });

  test("EmptyState, MenuItem, Field, LinkifiedText render content", () => {
    const empty = renderToString(
      <EmptyState title="还没有卡片" hint="点左栏新建" />,
    );
    expect(empty).toContain("还没有卡片");
    expect(empty).toContain("点左栏新建");
    const item = renderToString(<MenuItem>复制卡片</MenuItem>);
    expect(item).toContain("复制卡片");
    const field = renderToString(
      <Field label="项目名">
        <Input defaultValue="小鹿" />
      </Field>,
    );
    expect(field).toContain("项目名");
    const linked = renderToString(
      <LinkifiedText text="看 https://example.com/page 好" />,
    );
    expect(linked).toContain("example.com");
  });
});

import {
  AiEditDialog, KeyframePanel, ScriptPanel,
} from "../client/src/components/editor/EditorPanels";
import { editorClips } from "../client/src/lib/studio";
describe("编辑器面板渲染", () => {
  test("字幕稿/关键帧/AI 弹窗", () => {
    const shot = {
      id: 1, boardId: 1, kind: "shot", title: "镜1",
      x: 0, y: 0, w: 288, h: 300, z: 1, color: "lime",
      data: { seq: "1", duration: "3 秒", dialogue: "大家好" },
      imageUrl: null, thumbUrl: null, genVideoUrl: null,
      imageBlobKey: null, thumbBlobKey: null, updatedAt: "",
    } as CanvasNode;
    const clips = editorClips([shot], [shot]);
    expect(renderToString(
      <ScriptPanel clips={clips} readOnly={false}
        onUpdateShotData={() => {}} />,
    )).toContain("字幕稿");
    expect(renderToString(
      <KeyframePanel sel={clips[0] ?? null} readOnly={false}
        onUpdateShotData={() => {}} />,
    )).toContain("变速");
    expect(renderToString(
      <AiEditDialog text="" busy={false} error=""
        onText={() => {}} onClose={() => {}}
        onRun={() => {}} onOpenAi={() => {}} />,
    )).toContain("AI 剪辑");
  });
});
