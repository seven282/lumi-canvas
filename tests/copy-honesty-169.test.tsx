// v1.6.9 copy honesty, behaviour form (review11): the banned
// misleading phrases are swept by scripts/lint-copy.mjs on
// every lint run; here the honest copy itself is asserted on
// rendered output and help data, not source strings.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { GenerateReference } from "../client/src/components/panels/GenerateReference";
import { HELP_GROUPS } from "../client/src/lib/help-content";
import type { CanvasNode } from "../client/src/lib/types";

const node = {
  id: 1, boardId: 1, kind: "subject", title: "小鹿定稿",
  x: 0, y: 0, w: 100, h: 100, z: 1, color: "orange", data: {},
  imageUrl: "blob:x", thumbUrl: null,
  createdAt: "", updatedAt: "",
} as unknown as CanvasNode;

describe("生成文案与真实通道一致（行为）", () => {
  test("无参考图时明说转文字描述、不能锁脸", () => {
    const html = renderToString(
      <GenerateReference referenceNode={null} useReference={false} onToggle={() => {}} />,
    );
    expect(html).toContain("参考图转文字描述");
    expect(html).toContain("不能锁脸");
  });

  test("有参考图时开关文案仍是转文字描述", () => {
    const html = renderToString(
      <GenerateReference referenceNode={node} useReference onToggle={() => {}} />,
    );
    expect(html).toContain("参考图转文字描述已开");
    expect(html).toContain("小鹿定稿");
  });

  test("帮助数据写明出图模型不直接收图", () => {
    const all = HELP_GROUPS.flatMap((g) => g.items.map((i) => `${i.title} ${i.body}`)).join("\n");
    expect(all).toContain("出图模型不直接收图、不能锁脸");
    expect(all).toContain("画布内生成不走这两个节点");
  });
});
