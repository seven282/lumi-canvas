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

});
}
