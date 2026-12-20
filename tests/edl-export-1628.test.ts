// v1.6.28 EDL export: CMX3600 from the storyboard, one event
// per shot at 25fps, reachable only from the export menu
// （更多格式 → 剪辑 EDL), beside 剪辑清单（三轨）.
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { buildEdl, EDL_FPS, type EdlShot } from "../client/src/lib/video-edl";
import { translateText } from "../client/src/lib/i18n";

const root = new URL("..", import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), "utf8");

const shot = (over: Partial<EdlShot> = {}): EdlShot => ({
  seqLabel: "01",
  title: "开场",
  durationSec: 4,
  data: {},
  ...over,
});

describe("剪辑 EDL 导出 v1.6.28", () => {
  test("事件顺序与累计记录时间码，源时间码从零起", () => {
    const edl = buildEdl("小鹿lumi", [
      shot(),
      shot({ seqLabel: "02", title: "追逐", durationSec: 2.5 }),
      shot({ seqLabel: "03", title: "收尾", durationSec: 1 }),
    ]);
    const lines = edl.split("\n");
    expect(lines[0]).toBe("TITLE: 小鹿lumi");
    expect(lines[1]).toBe("FCM: NON-DROP FRAME");
    expect(EDL_FPS).toBe(25);
    // 4s = 100f, then 2.5s = 63f (rounded), then 1s = 25f.
    expect(edl).toContain(
      "001  SHOT01   V     C        00:00:00:00 00:00:04:00 00:00:00:00 00:00:04:00",
    );
    expect(edl).toContain(
      "002  SHOT02   V     C        00:00:00:00 00:00:02:13 00:00:04:00 00:00:06:13",
    );
    expect(edl).toContain(
      "003  SHOT03   V     C        00:00:00:00 00:00:01:00 00:00:06:13 00:00:07:13",
    );
    expect(edl).toContain("* FROM CLIP NAME: 开场");
    expect(edl).toContain("* FROM CLIP NAME: 追逐");
    expect(edl.indexOf("开场")).toBeLessThan(edl.indexOf("追逐"));
  });

  test("无时长镜头按 3 秒兜底，与 shotTimeRanges 一致", () => {
    for (const durationSec of [0, -2, Number.NaN]) {
      const edl = buildEdl("项目", [shot({ durationSec })]);
      expect(edl).toContain("00:00:00:00 00:00:03:00 00:00:00:00 00:00:03:00");
    }
    // A sub-frame duration still yields a one-frame event.
    const tiny = buildEdl("项目", [shot({ durationSec: 0.01 })]);
    expect(tiny).toContain("00:00:00:00 00:00:00:01");
  });

  test("叠化类转场用 D 并给帧数，其余硬切 C", () => {
    for (const transition of ["叠化", "淡入淡出", "Dissolve", "crossfade 1s"]) {
      const edl = buildEdl("项目", [
        shot({ data: { transition }, durationSec: 4 }),
      ]);
      expect(edl).toContain("V     D    012 ");
    }
    // Dissolve frames never exceed the shot itself (0.2s = 5f).
    const short = buildEdl("项目", [
      shot({ data: { transition: "叠化" }, durationSec: 0.2 }),
    ]);
    expect(short).toContain("V     D    005 ");
    for (const transition of ["硬切", "甩镜", ""]) {
      const edl = buildEdl("项目", [shot({ data: { transition } })]);
      expect(edl).toContain("V     C        ");
      expect(edl).not.toContain(" D    ");
    }
  });

  test("标题清洗换行，reel 安全字符限长、空则 AX", () => {
    const edl = buildEdl("项目\n名\r\n第二行", [
      shot({ seqLabel: "SC 020/开场!", title: "标题\n换行" }),
      shot({ seqLabel: "", title: "纯中文标题" }),
      shot({ seqLabel: "VERYLONGREELNAME", title: "x" }),
    ]);
    expect(edl.split("\n")[0]).toBe("TITLE: 项目 名 第二行");
    expect(edl).toContain("* FROM CLIP NAME: 标题 换行");
    expect(edl).toContain("001  SC020    V");
    expect(edl).toContain("002  AX       V");
    expect(edl).toContain("003  VERYLONG V");
    expect(buildEdl("", [shot()]).split("\n")[0]).toBe("TITLE: UNTITLED");
  });

  test("帧进位边界：59.96 秒不出现非法帧号", () => {
    // 59.96s = 1499f = 00:00:59:24 (legal); 59.98s rounds to
    // 1500f and carries cleanly to 00:01:00:00.
    const edl = buildEdl("项目", [shot({ durationSec: 59.98 })]);
    expect(buildEdl("项目", [shot({ durationSec: 59.96 })])).toContain(
      "00:00:59:24",
    );
    expect(edl).toContain("00:00:00:00 00:01:00:00 00:00:00:00 00:01:00:00");
    expect(edl).not.toContain(":25");
    const long = buildEdl("项目", [
      shot({ durationSec: 3600 }),
      shot({ seqLabel: "02", durationSec: 61 }),
    ]);
    expect(long).toContain("01:00:00:00 01:01:01:00");
  });

  test("空镜头列表返回空字符串，由调用方拦截提示", () => {
    expect(buildEdl("项目", [])).toBe("");
  });

  test("菜单接线：导出菜单一处入口，时间线不重复加", () => {
    const menu = read("client/src/components/chrome/TopBarExportMenu.tsx");
    expect(menu).toContain('title="剪辑 EDL"');
    expect(menu).toContain('ext=".edl"');
    expect(menu).toContain("void exportEdl()");
    // Beside the edit list, inside 更多格式.
    expect(menu.indexOf("剪辑清单（三轨）")).toBeLessThan(
      menu.indexOf("剪辑 EDL"),
    );
    expect(menu.indexOf("更多格式")).toBeLessThan(menu.indexOf("剪辑 EDL"));
    const docs = read("client/src/hooks/useExportDocs.ts");
    expect(docs).toContain("还没有镜头卡，先建镜头再导出 ${label}");
    expect(docs).toContain('exportEditDoc("EDL", "edl"');
    expect(docs).toContain("build(activeBoard.name, shots)");
    expect(read("client/src/lib/video.ts")).toContain(
      'export * from "./video-edl"',
    );
    // Exactly one UI entry: no other component mentions the label.
    const walk = (dir: string): string[] =>
      readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`],
      );
    const labelled = walk("client/src/components").filter((f) =>
      read(f).includes('title="剪辑 EDL"'),
    );
    expect(labelled).toEqual([
      "client/src/components/chrome/TopBarExportMenu.tsx",
    ]);
    const timeline = read("client/src/components/panels/TimelinePanel.tsx");
    expect(timeline).not.toContain("exportEdl");
    // FCPXML (v1.6.39) sits right after the EDL, same menu only.
    expect(menu).toContain('title="剪辑 FCPXML"');
    expect(menu).toContain('ext=".fcpxml"');
    expect(menu).toContain("void exportFcpxml()");
    expect(menu.indexOf("剪辑 EDL")).toBeLessThan(menu.indexOf("剪辑 FCPXML"));
    expect(menu.indexOf("剪辑 FCPXML")).toBeLessThan(menu.indexOf("镜头质检报告"));
    expect(docs).toContain('exportEditDoc("FCPXML", "fcpxml"');
    expect(read("client/src/lib/video.ts")).toContain(
      'export * from "./video-fcpxml"',
    );
    const fcpxmlLabelled = walk("client/src/components").filter((f) =>
      read(f).includes('title="剪辑 FCPXML"'),
    );
    expect(fcpxmlLabelled).toEqual([
      "client/src/components/chrome/TopBarExportMenu.tsx",
    ]);
    expect(timeline).not.toContain("exportFcpxml");
  });

  test("新文案双语齐全", () => {
    for (const zh of [
      "剪辑 EDL",
      "还没有镜头卡，先建镜头再导出 EDL",
      "可导入 DaVinci Resolve / Premiere 对齐镜头",
      "更多格式里导出，导入剪辑软件对齐镜头。",
    ]) {
      expect(translateText(zh, "en")).not.toMatch(/[\u4e00-\u9fff]/);
      expect(translateText(zh, "zh")).toBe(zh);
    }
    expect(translateText("剪辑 EDL", "en")).toBe("Edit EDL");
  });
});
