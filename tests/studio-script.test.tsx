import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { parseScriptAssets, publishCheck, scriptDoctor, splitScriptShots } from "../client/src/lib/script";
import { ScriptCardBody } from "../client/src/components/canvas/cards/ScriptCardBody";
import { roundRectPath } from "../client/src/lib/image-canvas";

const body = "角色：小鹿、阿婆\n场景：清晨村口\n道具：竹篮\n小鹿：阿婆，我想去集市，秘密不能说\n阿婆：路上小心";
describe("剧本到成片", () => {
  test("解析角色场景道具", () => {
    const a = parseScriptAssets(body);
    expect(a.characters).toContain("小鹿");
    expect(a.scenes).toEqual(["清晨村口"]);
    expect(a.props).toEqual(["竹篮"]);
  });
  test("剧本医生三项", () => {
    const rows = scriptDoctor(body);
    expect(rows.map((r) => r.area)).toEqual(["冲突", "人物一致性", "台词"]);
    expect(rows.every((r) => r.ok)).toBe(true);
  });
  test("拆分镜与发布检查", () => {
    expect(splitScriptShots(body).length).toBeGreaterThan(2);
    const rows = publishCheck([]);
    expect(rows.map((r) => r.area)).toEqual(["真视频", "字幕", "音量", "安全区", "版权风险"]);
  });
  test("剧本卡渲染五动作", () => {
    const node = { id: 1, boardId: 1, kind: "text", title: "剧本", x: 0, y: 0, w: 520, h: 560, z: 1, color: "lime",
      data: { cardType: "script", scriptSetting: "设定", scriptOutline: "大纲", scriptBody: body },
      imageUrl: null, thumbUrl: null, createdAt: "", updatedAt: "" } as never;
    const html = renderToString(<ScriptCardBody node={node} shots={[]} onStudioAction={() => {}} />);
    for (const label of ["故事设定", "分集大纲", "剧本医生", "解析资产", "拆分镜", "低成本预演", "发布检查"])
      expect(html).toContain(label);
  });
  test("roundRect 旧 WebView 回退不依赖原生 roundRect (#480)", () => {
    const calls: string[] = [];
    const ctx = new Proxy({}, { get: (_t, k) => () => calls.push(String(k)) }) as never;
    roundRectPath(ctx, 0, 0, 100, 50, 10);
    expect(calls).toContain("arcTo");
    expect(calls).not.toContain("roundRect");
  });
});
