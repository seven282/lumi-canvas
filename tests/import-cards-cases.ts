// importCards integration cases (v1.6.56), registered from
// tests/integration.test.ts so the action-coverage counter
// there sees the calls in one process (same split pattern as
// fixD-generation-cases; keeps each test file under 600 lines).
import { describe, expect, test } from "bun:test";
import { Actions } from "../server/src/actions";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Deps = { call: any; makeCtx: any; PNG_1PX: string };

export function registerImportCases({ call, makeCtx, PNG_1PX }: Deps) {
describe("integration: importCards row import (v1.6.56)", () => {
  test("row lands above existing cards, idempotent by importKey, bad image rejects all", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "导入" });
    await call(Actions.createNode, ctx, {
      boardId, kind: "note", title: "已有", x: -400, y: 0, w: 240, h: 190,
      color: "sand", data: {},
    });
    const cards = [
      {
        importKey: "t:cover", kind: "image", title: "封面", w: 560, h: 385,
        color: "orange", data: { caption: "封面卡" },
        imageBase64: PNG_1PX, imageMimeType: "image/png",
      },
      {
        importKey: "t:note", kind: "note", title: "清单", w: 440, h: 560,
        color: "sand", data: { text: "- [x] 定稿" },
      },
    ];
    const first = await call(Actions.importCards, ctx, { boardId, cards });
    expect(first.cards.map((c: { created: boolean }) => c.created)).toEqual([true, true]);
    // Whole row above the existing card (minY 0): y = -560-96,
    // x starts at minX -400, second card 48 right of the first.
    expect(first.cards.map((c: { x: number; y: number }) => [c.x, c.y]))
      .toEqual([[-400, -656], [208, -656]]);
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.totalNodes).toBe(3);
    const cover = board.nodes.find((n: { title: string }) => n.title === "封面");
    expect(cover.imageBlobKey).toBeTruthy();
    expect(cover.data.importKey).toBe("t:cover");
    // Re-run: same ids, nothing new.
    const again = await call(Actions.importCards, ctx, { boardId, cards });
    expect(again.cards.map((c: { created: boolean }) => c.created)).toEqual([false, false]);
    expect(again.cards.map((c: { id: number }) => c.id))
      .toEqual(first.cards.map((c: { id: number }) => c.id));
    expect((await call(Actions.getBoard, ctx, { boardId })).totalNodes).toBe(3);
    // Bad image bytes: whole batch refused, no partial row.
    await expect(call(Actions.importCards, ctx, {
      boardId,
      cards: [{
        importKey: "t:bad", kind: "image", title: "坏图", w: 264, h: 330,
        color: "violet", data: {},
        imageBase64: Buffer.from("not an image").toString("base64"),
        imageMimeType: "image/png",
      }],
    })).rejects.toThrow();
    expect((await call(Actions.getBoard, ctx, { boardId })).totalNodes).toBe(3);
    await expect(call(Actions.importCards, ctx, {
      boardId: 999999, cards,
    })).rejects.toThrow();
  });

  test("matchTitle updates in place, borrows image, hangs frames, links subject, audio card", async () => {
    const ctx = makeCtx();
    const { id: boardId } = await call(Actions.createBoard, ctx, { name: "分镜" });
    const subject = await call(Actions.createNode, ctx, {
      boardId, kind: "subject", title: "IP主体", x: 0, y: 0, w: 288, h: 420,
      color: "orange", data: {},
    });
    const frame = await call(Actions.createNode, ctx, {
      boardId, kind: "image", title: "首帧图", x: 400, y: 0, w: 264, h: 330,
      color: "pink", data: {},
    });
    await call(Actions.uploadImage, ctx, {
      nodeId: frame.node.id, dataBase64: PNG_1PX, mimeType: "image/png",
    });
    const shot = await call(Actions.createNode, ctx, {
      boardId, kind: "shot", title: "旧镜头", x: 800, y: 0, w: 320, h: 420,
      color: "pink", data: { duration: "12" },
    });
    // Minimal MP3 frame-sync bytes sniff as audio/mpeg.
    const mp3 = Buffer.from([0xff, 0xfb, 0x90, 0x00, ...new Array(200).fill(0)])
      .toString("base64");
    const res = await call(Actions.importCards, ctx, {
      boardId,
      cards: [
        {
          importKey: "w:shot1", kind: "shot", title: "镜1 · 打招呼",
          w: 320, h: 420, color: "pink", matchTitle: "旧镜头",
          imageFromTitle: "首帧图", firstFrameTitle: "首帧图",
          linkFromTitle: "IP主体", linkLabel: "主体",
          data: { seq: "1", duration: "3", shotSize: "全景", camera: "固定机位" },
        },
        {
          importKey: "w:bgm", kind: "audio", title: "配乐",
          w: 300, h: 190, color: "teal",
          linkFromTitle: "镜1 · 打招呼", linkLabel: "配乐",
          audioBase64: mp3, audioMimeType: "audio/mpeg",
          data: { category: "配乐", durationSec: "12", volume: "-18" },
        },
      ],
    });
    expect(res.cards.map((c: { created: boolean }) => c.created))
      .toEqual([false, true]);
    expect(res.cards[0].id).toBe(shot.node.id);
    expect([res.cards[0].x, res.cards[0].y]).toEqual([800, 0]);
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.totalNodes).toBe(4);
    const updated = board.nodes.find((n: { id: number }) => n.id === shot.node.id);
    expect(updated.title).toBe("镜1 · 打招呼");
    expect(updated.data.seq).toBe("1");
    expect(updated.data.firstFrameId).toBe(String(frame.node.id));
    expect(updated.imageBlobKey).toBeTruthy();
    const bgm = board.nodes.find((n: { title: string }) => n.title === "配乐");
    expect(bgm.kind).toBe("audio");
    expect(bgm.imageBlobKey).toBeTruthy();
    const labels = board.edges.map((e: { label: string }) => e.label).sort();
    expect(labels).toEqual(["主体", "配乐"]);
    expect(board.edges.some((e: { fromId: number; toId: number }) =>
      e.fromId === subject.node.id && e.toId === shot.node.id)).toBe(true);
    // Re-run is a no-op: no duplicates, no duplicate edges.
    await call(Actions.importCards, ctx, {
      boardId,
      cards: [{
        importKey: "w:shot1", kind: "shot", title: "镜1 · 打招呼",
        w: 320, h: 420, color: "pink",
        data: { seq: "9" },
      }],
    });
    const after = await call(Actions.getBoard, ctx, { boardId });
    expect(after.totalNodes).toBe(4);
    expect(after.edges.length).toBe(2);
    expect(after.nodes.find((n: { id: number }) => n.id === shot.node.id)
      .data.seq).toBe("1");
    // Unknown reference title rejects the batch before writes.
    await expect(call(Actions.importCards, ctx, {
      boardId,
      cards: [{
        importKey: "w:bad", kind: "shot", title: "坏镜", w: 320, h: 420,
        color: "pink", firstFrameTitle: "不存在", data: {},
      }],
    })).rejects.toThrow();
    expect((await call(Actions.getBoard, ctx, { boardId })).totalNodes).toBe(4);
  });

});
}
