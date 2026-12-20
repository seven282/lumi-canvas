// v1.6.39 FCPXML export: Final Cut Pro / Resolve handoff
// beside the EDL, reachable only from the export menu
// （更多格式 → 剪辑 FCPXML). Shots become named gap
// placeholders — no invented media paths.
import { describe, expect, test } from "bun:test";
import { buildFcpxml, escapeXml, type FcpxmlShot } from "../client/src/lib/video-fcpxml";
import { translateText } from "../client/src/lib/i18n";

const shot = (over: Partial<FcpxmlShot> = {}): FcpxmlShot => ({
  seqLabel: "01",
  title: "开场",
  durationSec: 4,
  data: {},
  ...over,
});

/** Minimal well-formedness check: balanced tags, quoted attrs. */
function assertWellFormed(xml: string) {
  const stack: string[] = [];
  const tagRe = /<(\/?)([A-Za-z][\w-]*)((?:\s+[\w-]+="[^"]*")*)\s*(\/?)>/g;
  expect(xml.startsWith(`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE fcpxml>\n`)).toBe(true);
  let consumed = xml.indexOf("<fcpxml");
  for (const m of xml.matchAll(tagRe)) {
    const between = xml.slice(consumed, m.index);
    expect(between).not.toContain("<");
    consumed = (m.index ?? 0) + m[0].length;
    const [, closing, name, , selfClose] = m;
    if (closing) expect(stack.pop()).toBe(name);
    else if (!selfClose) stack.push(name ?? "");
  }
  expect(stack).toEqual([]);
}

describe("剪辑 FCPXML 导出 v1.6.39", () => {
  test("镜头顺序、累计 offset 与总时长，25fps 有理时间", () => {
    const xml = buildFcpxml("小鹿lumi", [
      shot(),
      shot({ seqLabel: "02", title: "追逐", durationSec: 2.5 }),
      shot({ seqLabel: "03", title: "收尾", durationSec: 1 }),
    ]);
    expect(xml).toContain(`<fcpxml version="1.9">`);
    expect(xml).toContain(`<format id="r1" name="FFVideoFormat1080p25" frameDuration="1/25s"`);
    expect(xml).toContain(`<project name="小鹿lumi">`);
    // 4s=100f, 2.5s=63f (rounded), 1s=25f; total 188f.
    expect(xml).toContain(`duration="188/25s"`);
    expect(xml).toContain(`<gap name="01 开场" offset="0/25s" duration="100/25s"/>`);
    expect(xml).toContain(`<gap name="02 追逐" offset="100/25s" duration="63/25s"/>`);
    expect(xml).toContain(`<gap name="03 收尾" offset="163/25s" duration="25/25s"/>`);
    expect(xml.indexOf("开场")).toBeLessThan(xml.indexOf("追逐"));
    // Placeholder only: no media path is invented.
    expect(xml).not.toContain("src=");
    expect(xml).not.toContain("<asset");
    assertWellFormed(xml);
  });

  test("无时长按 3 秒兜底，与 EDL 一致；极短时长至少一帧", () => {
    for (const durationSec of [0, -2, Number.NaN]) {
      expect(buildFcpxml("项目", [shot({ durationSec })])).toContain(
        `duration="75/25s"`,
      );
    }
    expect(buildFcpxml("项目", [shot({ durationSec: 0.01 })])).toContain(
      `<gap name="01 开场" offset="0/25s" duration="1/25s"/>`,
    );
  });

  test("用户文本全转义 &<>\"'，控制字符剔除，XML 不坏", () => {
    const xml = buildFcpxml(`A&B <项目> "x" 'y'`, [
      shot({
        title: `</gap><script>&"'`,
        data: { note: `备注 <b>&"'</b>`, transition: "叠化 & <甩>" },
      }),
      shot({ seqLabel: "02", title: "下一镜" }),
    ]);
    expect(xml).toContain(`name="A&amp;B &lt;项目&gt; &quot;x&quot; &apos;y&apos;"`);
    expect(xml).not.toContain("<script>");
    expect(xml).not.toContain("</b>");
    expect(xml).toContain("&lt;/gap&gt;&lt;script&gt;&amp;&quot;&apos;");
    expect(escapeXml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&apos;");
    assertWellFormed(xml);
  });

  test("空镜头列表返回空字符串，由调用方拦截提示", () => {
    expect(buildFcpxml("项目", [])).toBe("");
  });

  test("叠化到下一镜生成居中 Cross Dissolve，其余转场留 note", () => {
    const xml = buildFcpxml("项目", [
      shot({ data: { transition: "叠化" } }),
      shot({ seqLabel: "02", title: "中段", durationSec: 2, data: { transition: "甩镜" } }),
      shot({ seqLabel: "03", title: "收尾", durationSec: 2, data: { transition: "叠化" } }),
    ]);
    expect(xml).toContain(`<effect id="r2" name="Cross Dissolve"`);
    // Cut at 100f, 12f dissolve centered: offset 94f.
    expect(xml).toContain(
      `<transition name="Cross Dissolve" offset="94/25s" duration="12/25s">`,
    );
    expect(xml).toContain(`<filter-video ref="r2" name="Cross Dissolve"/>`);
    // Only one real transition: 甩镜 and the last shot's 叠化
    // (no next shot) stay in notes.
    expect(xml.match(/<transition /g)).toHaveLength(1);
    expect(xml).toContain("<note>转场→甩镜</note>");
    expect(xml).toContain("<note>转场→叠化</note>");
    assertWellFormed(xml);
    // No dissolve anywhere: no effect resource at all.
    const plain = buildFcpxml("项目", [shot(), shot({ seqLabel: "02" })]);
    expect(plain).not.toContain("<effect");
    expect(plain).not.toContain("<transition");
    // Dissolve never outruns a short neighbour (0.2s = 5f).
    const short = buildFcpxml("项目", [
      shot({ durationSec: 0.2, data: { transition: "淡入淡出" } }),
      shot({ seqLabel: "02", durationSec: 4 }),
    ]);
    expect(short).toContain(`duration="5/25s">`);
  });

  test("备注进 note，空标题回退未命名镜头", () => {
    const xml = buildFcpxml("", [
      shot({ seqLabel: "", title: "", data: { note: "雨声渐强" } }),
    ]);
    expect(xml).toContain(`<project name="UNTITLED">`);
    expect(xml).toContain(`<gap name="未命名镜头"`);
    expect(xml).toContain("<note>雨声渐强</note>");
    assertWellFormed(xml);
  });

  test("新文案双语齐全", () => {
    for (const zh of [
      "剪辑 FCPXML",
      "还没有镜头卡，先建镜头再导出 FCPXML",
      "可导入 Final Cut Pro / DaVinci Resolve 对齐镜头",
      "更多格式导出，FCP/Resolve 对齐镜头。",
    ]) {
      expect(translateText(zh, "en")).not.toMatch(/[\u4e00-\u9fff]/);
      expect(translateText(zh, "zh")).toBe(zh);
    }
    expect(translateText("剪辑 FCPXML", "en")).toBe("Edit FCPXML");
  });
});
