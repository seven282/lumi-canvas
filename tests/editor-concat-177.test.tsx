// v1.7.7 editor overhaul: integer ticks, command layer,
// adjustable layout, icon chrome, subtitle words, clip
// animation presets, AI commands sharing validation.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { EditorTimeline } from
  "../client/src/components/editor/EditorTimeline";
import { MediaPool } from "../client/src/components/editor/MediaPool";
import {
  animStyleAt, clipAnimStyle,
} from "../client/src/lib/editor-anim";
import {
  clipDocsOf, findFreeSlot, parseAiCommands, runEditCommand,
} from "../client/src/lib/editor-commands";
import {
  clampLayout, DEFAULT_LAYOUT, parseLayout, presetLayout,
  serializeLayout, switchPanel,
} from "../client/src/lib/editor-layout";
import {
  durationFieldOf, frameTicks, quantizeSec, secToTicks,
  snapSecToFrame, TICKS_PER_SEC, ticksToSec, timecodeSec,
} from "../client/src/lib/editor-tick";
import { editorClips } from "../client/src/lib/studio";
import {
  activeWordIndex, wordTimings, wrapSubtitleLines,
} from "../client/src/lib/subtitle-words";
import type { CanvasNode } from "../client/src/lib/types";

const shot = (id: number, data: Record<string, string> = {}):
  CanvasNode => ({
  id, boardId: 1, kind: "shot", title: `镜${id}`,
  x: 0, y: 0, w: 288, h: 300, z: id, color: "lime",
  data: { seq: String(id), duration: "3 秒", ...data },
  imageUrl: null, thumbUrl: null, genVideoUrl: null,
  imageBlobKey: null, thumbBlobKey: null,
  updatedAt: "",
});
const four = [1, 2, 3, 4].map((i) => shot(i));

describe("整数 tick 精确时间", () => {
  test("每秒 tick 能被常用帧率整除，往返无损", () => {
    for (const fps of [24, 25, 30, 48, 50, 60, 120])
      expect(TICKS_PER_SEC % fps).toBe(0);
    expect(frameTicks(30)).toBe(23520);
    expect(ticksToSec(secToTicks(2.5))).toBe(2.5);
    // Legacy 0.1s grid migrates losslessly (4 shots x 3s).
    expect(quantizeSec(0.1)).toBe(0.1);
    expect(durationFieldOf(3)).toBe("3 秒");
    const docs = clipDocsOf(four);
    expect(docs.map((d) => d.startSec)).toEqual([0, 3, 6, 9]);
    expect(docs.reduce((s, d) => s + d.durSec, 0)).toBe(12);
  });
  test("帧吸附与时间码", () => {
    expect(snapSecToFrame(1.01)).toBeCloseTo(1);
    expect(snapSecToFrame(1.02)).toBeCloseTo(31 / 30);
    expect(timecodeSec(3661.5)).toBe("01:01:01:15");
  });
});

describe("命令层", () => {
  const docs = clipDocsOf(four);
  test("trim 一条命令一次提交，字幕跟随钳制", () => {
    const withSub = clipDocsOf([shot(1,
      { subtitleEndSec: "2.8", subtitleStartSec: "2.5" })]);
    const r = runEditCommand(withSub,
      { type: "trim", clipId: 1, durSec: 2 });
    expect(r.ok).toBe(true);
    expect(r.updates[0]?.patch.duration).toBe("2 秒");
    expect(r.updates[0]?.patch.subtitleEndSec).toBe("2");
  });
  test("违规整笔拒绝不改文档，无变化不记步", () => {
    const bad = runEditCommand(docs,
      { type: "trim", clipId: 1, durSec: 0.1 });
    expect(bad.ok).toBe(false);
    expect(bad.updates).toEqual([]);
    expect(bad.reason).toContain("Duration");
    const noop = runEditCommand(docs,
      { type: "trim", clipId: 1, durSec: 3 });
    expect(noop.ok).toBe(true);
    expect(noop.noop).toBe(true);
    expect(runEditCommand(docs,
      { type: "speed", clipId: 99, speed: 1 }).ok).toBe(false);
    expect(runEditCommand(docs,
      { type: "roll", clipId: 1, deltaSec: 1 }).ok).toBe(false);
  });
  test("roll 总时长不变，move 重排 seq", () => {
    const roll = runEditCommand(docs,
      { type: "roll", clipId: 2, deltaSec: 0.5 });
    expect(roll.updates.map((u) => u.patch.duration))
      .toEqual(["3.5 秒", "2.5 秒"]);
    const move = runEditCommand(docs,
      { type: "move", clipId: 4, toIndex: 0 });
    expect(move.updates.find((u) => u.id === 4)?.patch.seq)
      .toBe("1");
  });
  test("重叠放置自动找空位不报错", () => {
    const slot = findFreeSlot(
      [{ startSec: 0, durSec: 3 }, { startSec: 3, durSec: 3 }],
      1, 2);
    expect(slot.startSec).toBe(6);
    expect(findFreeSlot([], 2, 2).startSec).toBe(2);
  });
  test("AI 命令同校验同拒绝，带来源标记", () => {
    const cmds = parseAiCommands(
      '```json\n[{"type":"trim","clipId":1,"durSec":2},' +
      '{"type":"trim","clipId":2,"durSec":0.1}]\n```');
    expect(cmds.length).toBe(2);
    const [a, b] = cmds.map((c) => runEditCommand(docs, c, "ai"));
    expect(a?.ok).toBe(true);
    expect(a?.source).toBe("ai");
    expect(b?.ok).toBe(false);
    expect(parseAiCommands("没有命令")).toEqual([]);
  });
});

describe("可调布局", () => {
  test("预设/切换/换位/钳制/记忆往返", () => {
    expect(presetLayout("subtitle").right).toBe("script");
    expect(presetLayout("keyframe").timelineH)
      .toBeGreaterThan(DEFAULT_LAYOUT.timelineH);
    const swapped = switchPanel(DEFAULT_LAYOUT, "left",
      "inspector");
    expect(swapped.left).toBe("inspector");
    expect(swapped.right).toBe("pool");
    expect(clampLayout({ ...DEFAULT_LAYOUT, poolW: 9999 }).poolW)
      .toBe(360);
    const round = parseLayout(serializeLayout(
      presetLayout("subtitle")));
    expect(round.preset).toBe("subtitle");
    expect(parseLayout("坏数据")).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout(null)).toEqual(DEFAULT_LAYOUT);
  });
});

describe("字幕分词与动画预设", () => {
  test("中文分词、逐词时间、断行不拆词", () => {
    const words = wordTimings("大家好，我是小鹿 lumi", 0, 3);
    expect(words.map((w) => w.text).join("")).toContain("大家好");
    const timings = wordTimings("大家好我是小鹿", 0.2, 2.2);
    expect(timings[0]?.start).toBe(0.2);
    expect(activeWordIndex(timings, 0.25)).toBe(0);
    expect(activeWordIndex(timings, 99)).toBe(-1);
    for (const line of wrapSubtitleLines(
      "周末愉快小鹿先去玩啦大家一起", 6))
      expect(line.length).toBeLessThanOrEqual(8);
  });
  test("动画预设采样：入场淡入、循环呼吸、无动画恒等", () => {
    expect(animStyleAt("fade-in", 0).opacity).toBe(0);
    expect(animStyleAt("fade-in", 1).opacity).toBe(1);
    expect(animStyleAt("", 0.5)).toEqual(
      { transform: "none", opacity: 1 });
    const style = clipAnimStyle({ clipAnimIn: "rise-in" },
      0.1, 3);
    expect(style.opacity).toBeGreaterThan(0);
    expect(style.opacity).toBeLessThan(1);
  });
});

describe("图标化 chrome", () => {
  test("时间线工具条只有图标+tooltip+aria，无文字标签", () => {
    const shots = [shot(1, { dialogue: "大家好",
        importedVideoUrl: "blob:clip" }),
      ...four.slice(1)];
    const clips = editorClips(shots, shots);
    const html = renderToString(
      <EditorTimeline clips={clips} nodes={four} total={12}
        time={0} selId={1} selType="video" readOnly={false}
        px={56} onPx={() => {}} snap onSnap={() => {}}
        link onLink={() => {}} onSeek={() => {}}
        onPick={() => {}} onReorder={() => {}} shots={four}
        onUpdateShotData={() => {}} onBatchShotData={() => {}}
        onSplit={() => {}} onDeleteClip={() => {}}
        onDropNode={() => {}} onTransition={() => {}}
        canUndo canRedo onUndo={() => {}} onRedo={() => {}}
        onAddClip={() => {}} />);
    for (const label of ["添加片段", "撤销", "重做",
      "在播放头分割", "吸附片段边界", "联动字幕音频",
      "吸附播放头", "适应全部时间线"])
      expect(html).toContain(`aria-label="${label}"`);
    expect(html).toContain('data-tooltip-text="撤销 Ctrl+Z"');
    expect(html).not.toContain(">吸附<");
    expect(html).not.toContain(">适应全部<");
    // Type colours + transition segment at the cut.
    expect(html).toContain("bg-ed-video-soft");
    expect(html).toContain("bg-ed-subtitle-soft");
    expect(html).toContain("bg-ed-audio-soft");
    expect(html).toContain("切点转场");
  });
  test("素材页签图标+计数徽标", () => {
    const shots = [shot(1, { dialogue: "大家好",
        importedVideoUrl: "blob:clip" }),
      ...four.slice(1)];
    const clips = editorClips(shots, shots);
    const html = renderToString(
      <MediaPool nodes={four} sel={clips[0]!} clips={clips}
        readOnly={false} onPreviewNode={() => {}}
        onApply={() => {}} onPickClip={() => {}}
        onUpdateShotData={() => {}} />);
    for (const label of ["分镜", "音频", "文本", "转场",
      "动画", "特效/滤镜", "调节"])
      expect(html).toContain(`aria-label="素材分类 ${label}"`);
    expect(html).toContain('data-tooltip-text="动画"');
  });
});

import { el, flush, mount, setProbeFetch } from "./probe-harness";
import { useEditorAi } from "../client/src/hooks/useEditorAi";

describe("AI 剪辑与语音钩子", () => {
  test("无 Key 诚实不可用；有 Key 走 TTS/ASR；AI 命令同分发", async () => {
    const shots = [shot(1, { dialogue: "大家好",
        importedVideoUrl: "blob:clip" }),
      ...four.slice(1)];
    const clips = editorClips(shots, shots);
    const notices: string[] = [];
    const patches: Record<string, string>[] = [];
    const dispatched: unknown[] = [];
    let captured: ReturnType<typeof useEditorAi> | null = null;
    function Probe() {
      captured = useEditorAi({
        shots, sel: clips[0] ?? null,
        editorNode: shots[0] ?? null, readOnly: false,
        dispatch: (cmd, source) => {
          dispatched.push([cmd, source]); return true;
        },
        updateShot: (_s, patch) => patches.push(patch),
        showNotice: (m) => notices.push(m),
      });
      return el("div", {});
    }
    const model = { id: 1, name: "m", provider: "openai",
      baseUrl: "https://api.openai.com/v1", model: "whisper-1",
      keyHint: "sk-…1234", version: 1 };
    let withKey = false;
    let throwFetch = false;
    let aiReply = '[{"type":"trim","clipId":1,"durSec":2}]';
    setProbeFetch(async (url: string) => {
      if (throwFetch) throw new Error("network down");
      if (url.includes("blob") || url.startsWith("blob:"))
        return "clip-bytes";
      return { data: {
        models: withKey ? [model] : [],
        text: aiReply,
        audioUrl: "blob://tts-1.mp3", engine: "m",
        fellBack: false, fellBackReason: null, shots: [],
      } };
    });
    const { probe, dispose } = mount(el(Probe, {}));
    try {
      await flush(); probe.render();
      const ai = () => captured as NonNullable<typeof captured>;
      await ai().onSpeech("tts");
      expect(notices.join()).toContain("不可用");
      await ai().onSpeech("asr");
      expect(notices.join()).toContain("自动字幕不可用");
      withKey = true;
      await ai().onSpeech("tts");
      expect(JSON.stringify(patches)).toContain("ttsAudioUrl");
      expect(notices.join()).toContain("配音已合成");
      await ai().onSpeech("asr");
      expect(JSON.stringify(patches)).toContain("subtitleText");
      expect(notices.join()).toContain("自动字幕已写入");
      ai().setAiText("第 1 镜缩到 2 秒");
      await flush(); probe.render();
      await ai().runAiEdit();
      expect(dispatched).toHaveLength(1);
      expect(notices.join()).toContain("AI 剪辑已执行 1/1");
      aiReply = "没有命令";
      ai().setAiText("随便改改");
      await flush(); probe.render();
      await ai().runAiEdit();
      expect(notices.join()).toContain("没有给出可执行");
      throwFetch = true;
      ai().setAiText("改一下");
      await flush(); probe.render();
      await ai().runAiEdit();
      expect(notices.join()).toContain("AI 剪辑失败");
      await ai().onSpeech("tts");
      expect(notices.join()).toContain("network down");
      throwFetch = false;
      ai().setAiText("   ");
      await flush(); probe.render();
      await ai().runAiEdit();
      await flush(); probe.render();
      expect(ai().aiError).toContain("先写 AI 剪辑要求");
    } finally {
      dispose();
    }
    // Blank subtitle/dialogue: TTS stops honestly with a key.
    const emptyClips = editorClips(four, four);
    let captured2: ReturnType<typeof useEditorAi> | null = null;
    function Probe2() {
      captured2 = useEditorAi({
        shots: four, sel: emptyClips[0] ?? null,
        editorNode: four[0] ?? null, readOnly: false,
        dispatch: () => true, updateShot: () => {},
        showNotice: (m) => notices.push(m),
      });
      return el("div", {});
    }
    setProbeFetch(async () => ({ data: {
      models: [model], text: "", audioUrl: "", engine: "m",
      fellBack: false, fellBackReason: null, shots: [],
    } }));
    const second = mount(el(Probe2, {}));
    try {
      await flush(); second.probe.render();
      const ai2 = captured2 as unknown as
        ReturnType<typeof useEditorAi>;
      await ai2.onSpeech("tts");
      expect(notices.join()).toContain("先写字幕或台词");
      await ai2.onSpeech("asr");
      expect(notices.join()).toContain("还没有真视频");
    } finally {
      second.dispose();
      setProbeFetch(null);
    }
  });
});

import {
  AiEditDialog, KeyframePanel, ScriptPanel,
} from "../client/src/components/editor/EditorPanels";

describe("编辑器面板渲染", () => {
  test("字幕稿/关键帧/AI 弹窗图标与文字保留规则", () => {
    const clips = editorClips(four, four);
    const script = renderToString(
      <ScriptPanel clips={clips} readOnly={false}
        onUpdateShotData={() => {}} />);
    expect(script).toContain("字幕稿");
    const key = renderToString(
      <KeyframePanel sel={clips[0] ?? null} readOnly={false}
        onUpdateShotData={() => {}} />);
    expect(key).toContain("变速");
    const ai = renderToString(
      <AiEditDialog text="" busy={false} error="先写 AI 剪辑要求"
        onText={() => {}} onClose={() => {}}
        onRun={() => {}} onOpenAi={() => {}} />);
    expect(ai).toContain("AI 剪辑");
    expect(ai).toContain("先写 AI 剪辑要求");
    expect(ai).toContain("执行");
  });
});

import { useStudioActions } from
  "../client/src/hooks/useStudioActions";

describe("演播室动作", () => {
  test("智能字幕/样式/移动/打开时间线走真实回调", () => {
    const notices: string[] = [];
    const batches: unknown[] = [];
    let timeline = false;
    let act: ReturnType<typeof useStudioActions> | null = null;
    const shots = [shot(1, { dialogue: "大家好。大家好" }),
      ...four.slice(1)];
    function Probe() {
      act = useStudioActions({
        nodes: shots, readOnly: false,
        batchUpdateNodes: { mutate: (a) => batches.push(a) },
        updateNode: { mutate: (a) => batches.push(a) },
        invalidateBoard: () => {},
        patchBoard: (() => {}) as never,
        pickImageFor: () => {},
        setSelectedId: () => {},
        setShowTimeline: (v) => { timeline = v; },
        setVideoFocus: () => {},
        showNotice: (m) => notices.push(m),
      });
      return el("div", {});
    }
    const { probe, dispose } = mount(el(Probe, {}));
    try {
      probe.render();
      const run = act as unknown as
        ReturnType<typeof useStudioActions>;
      const node = shots[0]!;
      run("open-timeline", node);
      expect(timeline).toBe(true);
      run("smart-subtitles", node);
      run("subtitle-style", node);
      run("move-right", node, shots[0]);
      run("move-left", node, shots[1]);
      run("publish-check", node);
      expect(batches.length).toBeGreaterThan(0);
      expect(notices.length).toBeGreaterThan(0);
    } finally {
      dispose();
    }
  });
});

import { runTimers } from "./probe-harness";
import { usePresence } from "../client/src/hooks/usePresence";

describe("面板退出动画", () => {
  test("关闭后 leaving，计时结束卸载", async () => {
    let open = true;
    let state = "";
    function Probe() {
      const p = usePresence(open, 10);
      state = `${p.mounted}/${p.leaving}`;
      return el("div", {});
    }
    const { probe, dispose } = mount(el(Probe, {}));
    try {
      await flush(); probe.render();
      expect(state).toBe("true/false");
      open = false;
      probe.render();
      await flush(); probe.render();
      runTimers();
      await flush(); probe.render();
      expect(state).toBe("false/false");
    } finally {
      dispose();
    }
  });
});

import { makeEditorPatchers } from
  "../client/src/hooks/useImageEditorSave";

describe("图片编辑落卡补丁", () => {
  test("link/patchCreated/patchSelf 走真实回调", async () => {
    const patches: unknown[] = [];
    const invalidated: string[] = [];
    const { dispose } = mount(el("div", {}));
    setProbeFetch(async () => ({ data: {
      edge: { id: 9, boardId: 1, fromId: 1, toId: 2, label: "源" },
      created: true,
    } }));
    try {
      const p = makeEditorPatchers({
        node: four[0]!, locked: false,
        onClose: () => {}, showNotice: () => {},
        invalidate: (r) => invalidated.push(r),
        patchBoard: ((fn: (old: unknown) => unknown) => {
          patches.push(fn({
            nodes: four, edges: [], rev: 1, totalNodes: 4,
            totalEdges: 0, truncated: false,
          }));
          return true;
        }) as never,
        onSelectNode: () => {},
      });
      const link = await p.linkNewCard(1, 2, "源");
      expect(link.linked).toBe(true);
      p.patchCreatedCard(four[1]!, null, link);
      p.patchSelfUpload({
        imageUrl: "./blobs/x", thumbUrl: null,
        imageBlobKey: "k", thumbBlobKey: null, updatedAt: "",
      } as never);
      expect(patches.length).toBe(2);
      expect(invalidated).toEqual([]);
    } finally {
      dispose();
      setProbeFetch(null);
    }
  });
});

describe("命令层 speed/subtitle/transition/AI 解析", () => {
  const docs = clipDocsOf([1, 2, 3].map((i) => shot(i)));

  test("roll 滚过头整笔拒绝", () => {
    const r = runEditCommand(docs,
      { type: "roll", clipId: 2, deltaSec: 2.8 });
    expect(r.ok).toBe(false);
    expect(r.updates).toEqual([]);
    expect(r.reason).toContain("too short");
    const back = runEditCommand(docs,
      { type: "roll", clipId: 2, deltaSec: -2.8 });
    expect(back.ok).toBe(false);
  });

  test("speed 区间校验与落值", () => {
    const ok = runEditCommand(docs,
      { type: "speed", clipId: 1, speed: 1.5 });
    expect(ok.ok).toBe(true);
    expect(ok.updates[0]?.patch.clipSpeed).toBe("1.5");
    for (const speed of [0.1, 3.5, Number.NaN]) {
      const bad = runEditCommand(docs,
        { type: "speed", clipId: 1, speed });
      expect(bad.ok).toBe(false);
      expect(bad.reason).toContain("0.25–3");
    }
    expect(runEditCommand(docs,
      { type: "speed", clipId: 1, speed: 0.25 }).ok).toBe(true);
    expect(runEditCommand(docs,
      { type: "speed", clipId: 1, speed: 3 }).ok).toBe(true);
  });

  test("subtitle 时间窗校验（补丁与存量合并判断）", () => {
    const ok = runEditCommand(docs, {
      type: "subtitle", clipId: 1,
      patch: { subtitleStartSec: "0.5", subtitleEndSec: "2.5" },
    });
    expect(ok.ok).toBe(true);
    expect(ok.updates[0]?.patch.subtitleEndSec).toBe("2.5");
    for (const patch of [
      { subtitleStartSec: "-1", subtitleEndSec: "2" },
      { subtitleStartSec: "2", subtitleEndSec: "2" },
      { subtitleStartSec: "0", subtitleEndSec: "99" },
    ]) {
      const bad = runEditCommand(docs,
        { type: "subtitle", clipId: 1, patch });
      expect(bad.ok).toBe(false);
      expect(bad.reason).toContain("Subtitle");
    }
    // Stored window participates when the patch is partial.
    const stored = clipDocsOf([shot(1,
      { subtitleStartSec: "2.5", subtitleEndSec: "2.8" })]);
    expect(runEditCommand(stored, {
      type: "subtitle", clipId: 1,
      patch: { subtitleEndSec: "2" },
    }).ok).toBe(false);
  });

  test("transition 时长校验与 patch 直通", () => {
    const ok = runEditCommand(docs, {
      type: "transition", clipId: 2,
      patch: { transition: "叠化", transitionDurSec: "0.6" },
    });
    expect(ok.ok).toBe(true);
    expect(ok.updates[0]?.patch.transition).toBe("叠化");
    for (const dur of ["0.05", "2.5", "abc"]) {
      expect(runEditCommand(docs, {
        type: "transition", clipId: 2,
        patch: { transitionDurSec: dur },
      }).ok).toBe(false);
    }
    const patch = runEditCommand(docs, {
      type: "patch", clipId: 3, patch: { clipAnimIn: "fade-in" },
    });
    expect(patch.ok).toBe(true);
    expect(patch.updates[0]?.patch.clipAnimIn).toBe("fade-in");
    // Same value again is a noop (no undo step).
    const withAnim = clipDocsOf([shot(1,
      { clipAnimIn: "fade-in" })]);
    expect(runEditCommand(withAnim, {
      type: "patch", clipId: 1, patch: { clipAnimIn: "fade-in" },
    }).noop).toBe(true);
  });

  test("move 同位 noop、越界钳制", () => {
    expect(runEditCommand(docs,
      { type: "move", clipId: 2, toIndex: 1 }).noop).toBe(true);
    const clamped = runEditCommand(docs,
      { type: "move", clipId: 1, toIndex: 99 });
    expect(clamped.updates.find((u) => u.id === 1)?.patch.seq)
      .toBe("3");
    const negative = runEditCommand(docs,
      { type: "move", clipId: 3, toIndex: -5 });
    expect(negative.updates.find((u) => u.id === 3)?.patch.seq)
      .toBe("1");
  });

  test("parseAiCommands 全类型与坏输入", () => {
    const cmds = parseAiCommands(JSON.stringify([
      { type: "speed", clipId: 1, speed: 2 },
      { type: "move", clipId: 2, toIndex: 0 },
      { type: "subtitle", clipId: 1,
        patch: { subtitleText: "你好", subtitleEndSec: 2.5,
          nested: { x: 1 }, flag: true } },
      { type: "transition", clipId: 2,
        patch: { transitionDurSec: "0.6" } },
      { type: "patch", clipId: 3, patch: { clipSpeed: "1.25" } },
      { type: "trim", clipId: "x", durSec: 2 },
      { type: "unknown", clipId: 1 },
      null, "junk", 42,
      { type: "subtitle", clipId: 1, patch: "nope" },
    ]));
    expect(cmds.map((c) => c.type)).toEqual(
      ["speed", "move", "subtitle", "transition", "patch"]);
    const sub = cmds[2];
    expect(sub?.type === "subtitle" && sub.patch)
      .toEqual({ subtitleText: "你好", subtitleEndSec: "2.5" });
    // Parsed commands face the same validation as UI commands.
    for (const c of cmds)
      expect(runEditCommand(docs, c, "ai").source).toBe("ai");
    expect(parseAiCommands("[{\"type\":")).toEqual([]);
    expect(parseAiCommands("```json\n{\"not\":\"array\"}\n```"))
      .toEqual([]);
    expect(parseAiCommands("")).toEqual([]);
    // Cap: at most 24 commands per reply.
    const many = parseAiCommands(JSON.stringify(
      Array.from({ length: 30 }, (_, i) => (
        { type: "trim", clipId: i + 1, durSec: 2 }))));
    expect(many.length).toBe(24);
  });
});

