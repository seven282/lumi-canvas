// v1.7.19 dedup regression: shared batch guard/notices and
// single-source copy stay single-source; help keeps one
// edit-format entry naming every format.
import { describe, expect, test } from "bun:test";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { read, root } from "./source-read";
import {
  batchDoneNotice, batchQueue, NO_GENERATABLE_NOTICE, QUEUE_BUSY_NOTICE,
} from "../client/src/lib/generation-queue";
import {
  CONNECT_HINT_NOTICE, EMPTY_CANVAS_EXPORT_NOTICE, IMAGE_READ_FAILED,
} from "../client/src/lib/constants";
import { HELP_GROUPS } from "../client/src/lib/help-content";

const node = (kind: string, data: Record<string, string> = {}) => ({ kind, data });

describe("v1.7.19 去冗余：共享守卫与文案单源", () => {
  test("batchQueue 过滤不可生成类型并按优先级排队", () => {
    const notices: string[] = [];
    const q = batchQueue(
      [node("note"), node("shot"), node("character", { pinned: "1" })],
      ["character", "shot"], false, (t) => notices.push(t),
    );
    expect(q?.map((n) => n.kind)).toEqual(["character", "shot"]);
    expect(notices).toEqual([]);
  });

  test("batchQueue 空队列先于忙碌拒绝，文案为共享常量", () => {
    const notices: string[] = [];
    expect(batchQueue([node("note")], ["shot"], true, (t) => notices.push(t))).toBeNull();
    expect(notices).toEqual([NO_GENERATABLE_NOTICE]);
    const busy: string[] = [];
    expect(batchQueue([node("shot")], ["shot"], true, (t) => busy.push(t))).toBeNull();
    expect(busy).toEqual([QUEUE_BUSY_NOTICE]);
  });

  test("batchQueue extra 谓词与自定义空文案（扩图）", () => {
    const notices: string[] = [];
    const q = batchQueue([node("shot"), node("shot", { img: "1" })], ["shot"], false,
      (t) => notices.push(t), "扩图要选有图的卡", (n) => n.data.img === "1");
    expect(q?.length).toBe(1);
    expect(batchQueue([node("shot")], ["shot"], false,
      (t) => notices.push(t), "扩图要选有图的卡", () => false)).toBeNull();
    expect(notices).toEqual(["扩图要选有图的卡"]);
  });

  test("batchDoneNotice 三态文案与旧版逐字一致", () => {
    expect(batchDoneNotice("批量出图", 3, 3, false, "张", "张新图已落到画布"))
      .toBe("批量出图完成，3 张新图已落到画布");
    expect(batchDoneNotice("批量变体", 4, 3, false, "版", "版新图已落到画布"))
      .toBe("批量变体完成，1 版失败可在队列里重试");
    expect(batchDoneNotice("批量扩图", 4, 2, true, "张", "张扩好的图已落到画布"))
      .toBe("批量扩图已取消，完成 2/4");
  });

  test("共享提示文案在 client/src 只出现一处定义", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(join(root, dir))) {
        const rel = `${dir}/${name}`;
        if (statSync(join(root, rel)).isDirectory()) walk(rel);
        else if (/\.(ts|tsx)$/.test(name)) files.push(rel);
      }
    };
    walk("client/src");
    const corpus = files.map((f) => read(f)).join("\n");
    for (const text of [EMPTY_CANVAS_EXPORT_NOTICE, CONNECT_HINT_NOTICE,
      IMAGE_READ_FAILED, QUEUE_BUSY_NOTICE, NO_GENERATABLE_NOTICE]) {
      expect(corpus.split(`"${text}"`).length - 1).toBe(1);
    }
  });

  test("帮助剪辑格式只剩一条且点名四种格式", () => {
    const items = HELP_GROUPS.flatMap((g) => g.items);
    const edit = items.filter((i) => i.title.includes("剪辑"));
    expect(edit.length).toBe(1);
    for (const fmt of ["EDL", "FCPXML", "OTIO", "FCP7"])
      expect(edit[0]?.body).toContain(fmt);
  });
});
