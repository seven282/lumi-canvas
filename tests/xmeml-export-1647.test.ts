// v1.6.47 FCP7 XML (xmeml) export: Premiere / Resolve
// handoff beside the EDL, FCPXML and OTIO, reachable only
// from the export menu （更多格式 → 剪辑 FCP7 XML, right after
// 剪辑 OTIO). Shots become named clipitems referencing a
// path-less <file> offline placeholder — no invented media
// paths, and the timeline slot is never dropped.
import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { read, root } from "./source-read";
import { buildXmeml, type XmemlShot } from "../client/src/lib/video-xmeml";
import { translateText } from "../client/src/lib/i18n";

const shot = (over: Partial<XmemlShot> = {}): XmemlShot => ({
  seqLabel: "01",
  title: "开场",
  durationSec: 4,
  data: {},
  ...over,
});

/** All <clipitem> blocks in document order. */
function clipitems(xml: string): string[] {
  return [...xml.matchAll(/<clipitem id="clipitem-\d+">[\s\S]*?<\/clipitem>/g)]
    .map((m) => m[0]);
}

const tag = (block: string, name: string) =>
  block.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1];

describe("剪辑 FCP7 XML 导出 v1.6.47", () => {
  test("空镜头列表返回空字符串，由调用方拦截提示", () => {
    expect(buildXmeml("项目", [])).toBe("");
  });

  test("xmeml version 5 结构：sequence/media/video/track/clipitem 与帧数", () => {
    const xml = buildXmeml("小鹿lumi", [
      shot(),
      shot({ seqLabel: "02", title: "追逐", durationSec: 2.5 }),
      shot({ seqLabel: "03", title: "收尾", durationSec: 1 }),
    ]);
    expect(xml.startsWith(
      `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n`,
    )).toBe(true);
    expect(xml).toContain(`<xmeml version="5">`);
    expect(xml).toContain(`<sequence id="sequence-1">`);
    expect(xml).toContain(`<name>小鹿lumi</name>`);
    // 4s + 2.5s + 1s at 25fps = 100 + 63 + 25 frames.
    expect(tag(xml, "duration")).toBe("188");
    expect(xml).toContain("<timebase>25</timebase>");
    expect(xml).toContain("<displayformat>NDF</displayformat>");
    expect(xml.indexOf("<media>")).toBeLessThan(xml.indexOf("<video>"));
    expect(xml.indexOf("<video>")).toBeLessThan(xml.indexOf("<track>"));
    expect(xml.indexOf("<track>")).toBeLessThan(xml.indexOf("<clipitem"));
    const clips = clipitems(xml);
    expect(clips).toHaveLength(3);
    expect(clips.map((c) => tag(c, "name"))).toEqual([
      "01 开场",
      "02 追逐",
      "03 收尾",
    ]);
    // start/end accumulate on the timeline, in/out from zero.
    expect(clips.map((c) => [tag(c, "start"), tag(c, "end")])).toEqual([
      ["0", "100"],
      ["100", "163"],
      ["163", "188"],
    ]);
    expect(clips.map((c) => [tag(c, "in"), tag(c, "out")])).toEqual([
      ["0", "100"],
      ["0", "63"],
      ["0", "25"],
    ]);
    // Offline placeholder: named <file>, never an invented path.
    expect(xml).not.toContain("<pathurl>");
    expect(clips[0]).toContain(`<file id="file-1">`);
    expect(xml.trimEnd().endsWith("</xmeml>")).toBe(true);
  });

  test("无时长按 3 秒兜底，与 EDL/FCPXML/OTIO 一致；极短时长至少一帧", () => {
    const xml = buildXmeml("项目", [
      shot({ durationSec: 0 }),
      shot({ seqLabel: "02", durationSec: Number.NaN }),
      shot({ seqLabel: "03", durationSec: 0.01 }),
    ]);
    const clips = clipitems(xml);
    expect(clips.map((c) => tag(c, "end"))).toEqual(["75", "150", "151"]);
  });

  test("空镜头占位不丢位：无标题无序号仍占满时长", () => {
    const xml = buildXmeml("  ", [
      shot(),
      shot({ seqLabel: "", title: "  ", durationSec: 2 }),
      shot({ seqLabel: "03", title: "收尾", durationSec: 1 }),
    ]);
    expect(xml).toContain("<name>UNTITLED</name>");
    const clips = clipitems(xml);
    expect(clips).toHaveLength(3);
    expect(tag(clips[1] ?? "", "name")).toBe("未命名镜头");
    expect([tag(clips[1] ?? "", "start"), tag(clips[1] ?? "", "end")])
      .toEqual(["100", "150"]);
    expect(tag(clips[2] ?? "", "start")).toBe("150");
  });

  test("备注与对白进 marker，覆盖全镜头；无备注无对白不加 marker", () => {
    const xml = buildXmeml("项目", [
      shot({ data: { note: "逆光", dialogue: "你好呀", transition: "硬切" } }),
      shot({ seqLabel: "02", data: { dialogue: "只有对白" } }),
      shot({ seqLabel: "03" }),
    ]);
    const clips = clipitems(xml);
    expect(clips[0]).toContain("<marker>");
    expect(tag(clips[0] ?? "", "comment")).toBe(
      "逆光\n转场→硬切\n对白：你好呀",
    );
    expect(clips[0]).toContain("<in>0</in>");
    expect(tag(clips[1] ?? "", "comment")).toBe("对白：只有对白");
    expect(clips[2]).not.toContain("<marker>");
    // Hard cut: no transitionitem is invented.
    expect(xml).not.toContain("<transitionitem>");
  });

  test("叠化生成 Cross Dissolve transitionitem，居中切点", () => {
    const xml = buildXmeml("项目", [
      shot({ data: { transition: "叠化" } }),
      shot({ seqLabel: "02", durationSec: 4 }),
    ]);
    expect(xml).toContain("<transitionitem>");
    expect(xml).toContain("<alignment>center</alignment>");
    expect(xml).toContain("<effectid>Cross Dissolve</effectid>");
    expect(xml).toContain("<effecttype>transition</effecttype>");
    // 12 frames centered on the cut at 100.
    const block = xml.match(
      /<transitionitem>[\s\S]*?<\/transitionitem>/,
    )?.[0] ?? "";
    expect([tag(block, "start"), tag(block, "end")]).toEqual(["94", "106"]);
    // Sits between the two clipitems in the track.
    expect(xml.indexOf("</clipitem>")).toBeLessThan(
      xml.indexOf("<transitionitem>"),
    );
    expect(xml.indexOf("</transitionitem>")).toBeLessThan(
      xml.indexOf(`<clipitem id="clipitem-2">`),
    );
  });

  test("叠化钳制在相邻镜头内；末镜叠化不生成转场", () => {
    const xml = buildXmeml("项目", [
      shot({ durationSec: 0.08, data: { transition: "淡入淡出" } }),
      shot({ seqLabel: "02", durationSec: 4, data: { transition: "dissolve" } }),
    ]);
    const block = xml.match(
      /<transitionitem>[\s\S]*?<\/transitionitem>/,
    )?.[0] ?? "";
    // Previous shot is 2 frames, so the dissolve clamps to 2,
    // centered on the cut at 2 and never before the timeline.
    expect([tag(block, "start"), tag(block, "end")]).toEqual(["1", "3"]);
    expect(xml.match(/<transitionitem>/g)).toHaveLength(1);
  });

  test("XML 特殊字符转义，非法控制字符剔除", () => {
    const xml = buildXmeml(`A & <B> "C"`, [
      shot({
        title: `他说"你好" & <走>`,
        data: { note: "a<b>&'c'\u0001", dialogue: "5 > 3" },
      }),
    ]);
    expect(xml).toContain("<name>A &amp; &lt;B&gt; &quot;C&quot;</name>");
    expect(xml).toContain("01 他说&quot;你好&quot; &amp; &lt;走&gt;");
    expect(xml).toContain("a&lt;b&gt;&amp;&apos;c&apos;");
    expect(xml).toContain("对白：5 &gt; 3");
    expect(xml).not.toContain("\u0001");
    expect(xml).not.toContain("<走>");
  });

  test("菜单唯一入口：紧挨剪辑 OTIO 之后，时间线不重复加", () => {
    const menu = read("client/src/components/chrome/TopBarExportMenu.tsx");
    expect(menu).toContain('title="剪辑 FCP7 XML"');
    expect(menu).toContain('ext=".xml"');
    expect(menu).toContain("void exportXmeml()");
    expect(menu.indexOf("更多格式")).toBeLessThan(
      menu.indexOf("剪辑 FCP7 XML"),
    );
    expect(menu.indexOf("剪辑 OTIO")).toBeLessThan(
      menu.indexOf("剪辑 FCP7 XML"),
    );
    expect(menu.indexOf("剪辑 FCP7 XML")).toBeLessThan(
      menu.indexOf("镜头质检报告"),
    );
    const docs = read("client/src/hooks/useExportDocs.ts");
    expect(docs).toContain('exportEditDoc("FCP7 XML", "xml"');
    expect(docs).toContain('"application/xml;charset=utf-8", buildXmeml');
    expect(read("client/src/lib/video.ts")).toContain(
      'export * from "./video-xmeml"',
    );
    const walk = (dir: string): string[] =>
      readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
      );
    const labelled = walk("client/src/components").filter((f) =>
      read(f).includes('title="剪辑 FCP7 XML"'),
    );
    expect(labelled).toEqual([
      "client/src/components/chrome/TopBarExportMenu.tsx",
    ]);
    const timeline = read("client/src/components/editor/EditorToolsDialog.tsx");
    expect(timeline).not.toContain("exportXmeml");
  });

  test("新文案双语齐全", () => {
    for (const zh of [
      "剪辑 FCP7 XML",
      "还没有镜头卡，先建镜头再导出 FCP7 XML",
      "可导入 Premiere / Resolve 对齐镜头",
      "更多格式导出，Premiere/Resolve 对齐镜头。",
    ]) {
      expect(translateText(zh, "en")).not.toMatch(/[\u4e00-\u9fff]/);
      expect(translateText(zh, "zh")).toBe(zh);
    }
    expect(translateText("剪辑 FCP7 XML", "en")).toBe("Edit FCP7 XML");
  });
});
