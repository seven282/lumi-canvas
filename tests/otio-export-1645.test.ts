// v1.6.45 OTIO export: OpenTimelineIO handoff for Resolve /
// Premiere beside the EDL and FCPXML, reachable only from the
// export menu （更多格式 → 剪辑 OTIO, right after 剪辑
// FCPXML). Shots become named clips on MissingReference
// placeholders — no invented media paths, no Gap.
import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { read, root } from "./source-read";
import { buildOtio, type OtioShot } from "../client/src/lib/video-otio";
import { translateText } from "../client/src/lib/i18n";

const shot = (over: Partial<OtioShot> = {}): OtioShot => ({
  seqLabel: "01",
  title: "开场",
  durationSec: 4,
  data: {},
  ...over,
});

type Any = any;

function parse(boardName: string, shots: OtioShot[]): Any {
  return JSON.parse(buildOtio(boardName, shots));
}

function trackChildren(timeline: Any): Any[] {
  return timeline.tracks.children[0].children;
}

describe("剪辑 OTIO 导出 v1.6.45", () => {
  test("空镜头列表返回空字符串，由调用方拦截提示", () => {
    expect(buildOtio("项目", [])).toBe("");
  });

  test("Timeline/Stack/Track/Clip 结构与 0.18 schema 字符串", () => {
    const text = buildOtio("小鹿lumi", [
      shot(),
      shot({ seqLabel: "02", title: "追逐", durationSec: 2.5 }),
      shot({ seqLabel: "03", title: "收尾", durationSec: 1 }),
    ]);
    // 2-space indented JSON.
    expect(text.startsWith('{\n  "OTIO_SCHEMA": "Timeline.1",')).toBe(true);
    const timeline = JSON.parse(text);
    expect(timeline.name).toBe("小鹿lumi");
    expect(timeline.global_start_time).toEqual({
      OTIO_SCHEMA: "RationalTime.1",
      rate: 25,
      value: 0,
    });
    expect(timeline.metadata.lumi_canvas).toEqual({ fps: 25, shots: 3 });
    expect(timeline.tracks.OTIO_SCHEMA).toBe("Stack.1");
    expect(timeline.tracks.name).toBe("tracks");
    const track = timeline.tracks.children[0];
    expect(track.OTIO_SCHEMA).toBe("Track.1");
    expect(track.name).toBe("V1");
    expect(track.kind).toBe("Video");
    const clips = trackChildren(timeline);
    expect(clips.map((c: Any) => c.name)).toEqual([
      "01 开场",
      "02 追逐",
      "03 收尾",
    ]);
    // 4s=100f, 2.5s=63f (rounded), 1s=25f at 25fps, from zero.
    expect(
      clips.map((c: Any) => c.source_range.duration.value),
    ).toEqual([100, 63, 25]);
    for (const clip of clips) {
      expect(clip.OTIO_SCHEMA).toBe("Clip.2");
      expect(clip.source_range.OTIO_SCHEMA).toBe("TimeRange.1");
      expect(clip.source_range.start_time).toEqual({
        OTIO_SCHEMA: "RationalTime.1",
        rate: 25,
        value: 0,
      });
      expect(clip.source_range.duration.rate).toBe(25);
      expect(clip.effects).toEqual([]);
      expect(clip.markers).toEqual([]);
    }
    // No legacy schema spellings.
    expect(text).not.toContain('"media_reference"');
    expect(text).not.toContain("Marker.3");
    expect(text).not.toContain('"parameters"');
    expect(text).not.toContain("Gap.1");
  });

  test("无媒体用 MissingReference 占位，不臆造媒体路径", () => {
    const clip = trackChildren(parse("项目", [shot()]))[0];
    expect(clip.active_media_reference_key).toBe("DEFAULT_MEDIA");
    expect(Object.keys(clip.media_references)).toEqual(["DEFAULT_MEDIA"]);
    expect(clip.media_references.DEFAULT_MEDIA).toEqual({
      OTIO_SCHEMA: "MissingReference.1",
      name: "01 开场",
      available_range: null,
      metadata: {},
    });
    const text = buildOtio("项目", [shot()]);
    expect(text).not.toContain("target_url");
    expect(text).not.toContain("ExternalReference");
  });

  test("无时长按 3 秒兜底，与 EDL/FCPXML 一致；极短时长至少一帧", () => {
    for (const durationSec of [0, -2, Number.NaN]) {
      const clip = trackChildren(parse("项目", [shot({ durationSec })]))[0];
      expect(clip.source_range.duration.value).toBe(75);
    }
    const tiny = trackChildren(
      parse("项目", [shot({ durationSec: 0.01 })]),
    )[0];
    expect(tiny.source_range.duration.value).toBe(1);
  });

  test("备注进 Marker.2 与 metadata，转场行随备注；无备注无 marker", () => {
    const timeline = parse("项目", [
      shot({ data: { note: "雨声渐强", transition: "叠化" } }),
      shot({ seqLabel: "02", title: "中段", data: { transition: "甩镜" } }),
    ]);
    const [first, , second] = trackChildren(timeline);
    expect(first.markers).toHaveLength(1);
    expect(first.markers[0].OTIO_SCHEMA).toBe("Marker.2");
    expect(first.markers[0].name).toBe("备注");
    expect(first.markers[0].color).toBe("YELLOW");
    expect(first.markers[0].comment).toBe("雨声渐强\n转场→叠化");
    expect(first.markers[0].marked_range.start_time.value).toBe(0);
    expect(first.markers[0].marked_range.duration.value).toBe(100);
    expect(first.metadata.lumi_canvas).toEqual({
      note: "雨声渐强",
      transition: "叠化",
    });
    // Transition alone: no marker, still in metadata.
    expect(second.markers).toEqual([]);
    expect(second.metadata.lumi_canvas).toEqual({ transition: "甩镜" });
  });

  test("叠化到下一镜插 Transition.1 对称分帧，其余转场不生成", () => {
    const timeline = parse("项目", [
      shot({ data: { transition: "叠化" } }),
      shot({
        seqLabel: "02",
        title: "中段",
        durationSec: 2,
        data: { transition: "甩镜" },
      }),
      shot({
        seqLabel: "03",
        title: "收尾",
        durationSec: 2,
        data: { transition: "叠化" },
      }),
    ]);
    const children = trackChildren(timeline);
    // Only one real transition: 甩镜 and the last shot's 叠化
    // (no next shot) stay in metadata.
    expect(children.map((c: Any) => c.OTIO_SCHEMA)).toEqual([
      "Clip.2",
      "Transition.1",
      "Clip.2",
      "Clip.2",
    ]);
    const transition = children[1];
    expect(transition.name).toBe("叠化");
    expect(transition.transition_type).toBe("SMPTE_Dissolve");
    // DISSOLVE_FRAMES=12 split symmetrically.
    expect(transition.in_offset).toEqual({
      OTIO_SCHEMA: "RationalTime.1",
      rate: 25,
      value: 6,
    });
    expect(transition.out_offset.value).toBe(6);
    expect(transition.metadata).toEqual({});
    // No dissolve anywhere: no Transition at all.
    const plain = trackChildren(
      parse("项目", [shot(), shot({ seqLabel: "02" })]),
    );
    expect(plain.every((c: Any) => c.OTIO_SCHEMA === "Clip.2")).toBe(true);
    // Dissolve never outruns a short neighbour (0.2s = 5f):
    // clamped to 5, split 2 + 3.
    const short = trackChildren(
      parse("项目", [
        shot({ durationSec: 0.2, data: { transition: "淡入淡出" } }),
        shot({ seqLabel: "02", durationSec: 4 }),
      ]),
    );
    expect(short[1].in_offset.value).toBe(2);
    expect(short[1].out_offset.value).toBe(3);
  });

  test("特殊字符 JSON 转义安全，空标题/空项目名兜底", () => {
    const timeline = parse(`A&B <项目> "x"`, [
      shot({
        seqLabel: "",
        title: "",
        data: { note: `备注 "引号"\n第二行 <b>中文</b>`, transition: "叠化" },
      }),
      shot({ seqLabel: "02", title: `他说"你好"\n换行` }),
    ]);
    expect(timeline.name).toBe(`A&B <项目> "x"`);
    const [first, , second] = trackChildren(timeline);
    expect(first.name).toBe("未命名镜头");
    expect(first.markers[0].comment).toBe(
      `备注 "引号"\n第二行 <b>中文</b>\n转场→叠化`,
    );
    expect(second.name).toBe(`02 他说"你好"\n换行`);
    expect(parse("", [shot()]).name).toBe("UNTITLED");
  });

  test("菜单唯一入口：紧挨剪辑 FCPXML 之后，时间线不重复加", () => {
    const menu = read("client/src/components/chrome/TopBarExportMenu.tsx");
    expect(menu).toContain('title="剪辑 OTIO"');
    expect(menu).toContain('ext=".otio"');
    expect(menu).toContain("void exportOtio()");
    expect(menu.indexOf("更多格式")).toBeLessThan(menu.indexOf("剪辑 OTIO"));
    expect(menu.indexOf("剪辑 FCPXML")).toBeLessThan(
      menu.indexOf("剪辑 OTIO"),
    );
    expect(menu.indexOf("剪辑 OTIO")).toBeLessThan(
      menu.indexOf("镜头质检报告"),
    );
    const docs = read("client/src/hooks/useExportDocs.ts");
    expect(docs).toContain('exportEditDoc("OTIO", "otio"');
    expect(docs).toContain('"application/json;charset=utf-8", buildOtio');
    expect(read("client/src/lib/video.ts")).toContain(
      'export * from "./video-otio"',
    );
    const walk = (dir: string): string[] =>
      readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
      );
    const labelled = walk("client/src/components").filter((f) =>
      read(f).includes('title="剪辑 OTIO"'),
    );
    expect(labelled).toEqual([
      "client/src/components/chrome/TopBarExportMenu.tsx",
    ]);
    const timeline = read("client/src/components/editor/EditorToolsDialog.tsx");
    expect(timeline).not.toContain("exportOtio");
  });

  test("新文案双语齐全", () => {
    for (const zh of [
      "剪辑 OTIO",
      "还没有镜头卡，先建镜头再导出 OTIO",
      "可导入 Resolve / Premiere 对齐镜头",
      "更多格式导出，Resolve/Premiere 对齐镜头。",
    ]) {
      expect(translateText(zh, "en")).not.toMatch(/[\u4e00-\u9fff]/);
      expect(translateText(zh, "zh")).toBe(zh);
    }
    expect(translateText("剪辑 OTIO", "en")).toBe("Edit OTIO");
  });
});
