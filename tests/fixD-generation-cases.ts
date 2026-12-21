// Generation/AI/BYOK integration cases (fix 280), registered
// from tests/integration.test.ts so the action-coverage counter
// there sees every call in one process. Split out only to keep
// each test file under the 600-line gate. Fakes: ctx.tool
// .generate_media, ctx.inference, ctx.agent.spawnTask and
// setByokFetchForTest — no live model, no network.
import { describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { Actions } from "../server/src/actions";
import * as schema from "../server/src/schema";
import { setByokFetchForTest } from "../server/src/ai-byok";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Deps = { call: any; makeCtx: any; seedBoard: any; PNG_1PX: string };

export function registerGenerationCases({ call, makeCtx, seedBoard, PNG_1PX }: Deps) {
describe("integration: generation/AI/BYOK with fakes (fix 280)", () => {
  // One fake inference dispatching on prompt content, returning
  // schema-shaped values per action (the real inference layer
  // validates against each action's schema; handlers only read
  // the fields asserted below).
  const uiElement = (name: string, y: number) => ({
    type: "text", name, x: 16, y, w: 240, h: 40, text: name,
    fill: "", color: "text", fontSize: 17, weight: 400, align: "left",
    items: [], rows: [], data: [], chartKind: "bar", checked: false, icon: "",
  });
  const fakeInference = {
    complete: async (prompt: string) => {
      if (prompt.includes("剧情梗概")) {
        return {
          name: "小鹿短剧",
          characters: [{
            name: "小鹿", role: "主角", appearance: "圆脸小鹿",
            outfit: "奶油色毛衣", vibe: "治愈", style: "3D",
            prompt: "a small deer", negative: "no text",
          }],
          shots: [{
            title: "镜头 01 · 相遇", scene: "森林", action: "挥手",
            camera: "固定", dialogue: "你好", sound: "鸟鸣",
            duration: "5 秒", shotSize: "中景", angle: "平视",
            lighting: "晨光", beats: "0-5s 挥手", characters: ["小鹿"],
          }],
        };
      }
      if (prompt.includes("reverse-engineering")) {
        return {
          promptEn: "a small round deer, pixar 3d, plain background, no text, no watermark",
          promptZh: "一只圆脸小鹿，皮克斯 3D，纯色背景。",
          negative: "deformed, blurry, watermark",
          styleTags: ["皮克斯3D", "治愈系"],
        };
      }
      if (prompt.includes("评审")) {
        return {
          summary: "层级清楚，主 CTA 唯一。",
          findings: [{ severity: "low", title: "行高", detail: "列表行高提到 44。" }],
        };
      }
      if (prompt.includes("设计师")) {
        return {
          name: "健康首页", primary: "",
          elements: [uiElement("标题", 64), uiElement("步数", 140), uiElement("开始", 700)],
        };
      }
      if (prompt.includes("起一个简短")) {
        const ids = [...prompt.matchAll(/id=(\d+)/g)].map((m) => Number(m[1]));
        return { names: ids.map((id) => ({ id, name: `卡片${id}定稿` })) };
      }
      return {
        text: "a small deer, soft light", shots: [],
        prompt: "a small deer", negative: "no text",
      };
    },
  };

  // ctx with fake media generation. `onGenerate` runs inside
  // generate_media so tests can delete the source card mid-flight
  // exactly like a second device would.
  function fakeCtx(opts: {
    onGenerate?: (ctx: ReturnType<typeof makeCtx>) => Promise<void>;
    failGenerate?: boolean;
    spawnOk?: boolean;
  } = {}) {
    const base = makeCtx();
    let n = 0;
    const deletedBlobs: string[] = [];
    const ctx = {
      ...base,
      blobs: {
        ...base.blobs,
        delete: async (key: string) => {
          deletedBlobs.push(key);
          base.blobStore.delete(key);
        },
      },
      inference: fakeInference,
      tool: {
        generate_media: async (prompt: string) => {
          if (opts.failGenerate) throw new Error("模型暂时不可用");
          n += 1;
          const blobKey = `fake-gen-${n}`;
          base.blobStore.set(blobKey, new Uint8Array([1, 2, 3]));
          if (opts.onGenerate) await opts.onGenerate(base);
          return { blobKey, url: `blob://${blobKey}`, prompt };
        },
      },
      agent: {
        spawnTask: async () => ({ ok: opts.spawnOk !== false }),
      },
      executePrivileged: async () => ({ addresses: ["93.184.216.34"] }),
    };
    return { ctx, deletedBlobs };
  }

  const deleteNodeRow = (ctx: ReturnType<typeof makeCtx>, id: number) =>
    ctx.db().delete(schema.nodes).where(eq(schema.nodes.id, id));

  test("generateImage lands blob + history + seed; failure leaves card untouched", async () => {
    const { ctx } = fakeCtx();
    const { boardId, mk } = await seedBoard(ctx, "生成图");
    const card = await mk("character", "小鹿", 0);
    const out = await call(Actions.generateImage, ctx, {
      nodeId: card.node.id, prompt: "a small deer", seed: "42",
    });
    expect(out.imageBlobKey).toBe("fake-gen-1");
    expect(out.data?.genSeed).toBe("42");
    const board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.nodes[0].imageBlobKey).toBe("fake-gen-1");
    const gens = await call(Actions.listGenerations, ctx, { nodeId: card.node.id });
    expect(gens.total).toBe(1);

    const failing = fakeCtx({ failGenerate: true });
    const seed2 = await seedBoard(failing.ctx, "生成失败");
    const card2 = await seed2.mk("character", "小鹿", 0);
    await expect(call(Actions.generateImage, failing.ctx, {
      nodeId: card2.node.id, prompt: "a small deer",
    })).rejects.toThrow("模型暂时不可用");
    const gens2 = await call(Actions.listGenerations, failing.ctx, {
      nodeId: card2.node.id,
    });
    expect(gens2.total).toBe(0);
    const board2 = await call(Actions.getBoard, failing.ctx, { boardId: seed2.boardId });
    expect(board2.nodes[0].imageBlobKey).toBeNull();
  });

  test("generateImage/generateFromCard/generateVariant clean the blob when the source card is deleted mid-generation", async () => {
    for (const action of ["generateImage", "generateFromCard", "generateVariant"] as const) {
      let sourceId = 0;
      const { ctx, deletedBlobs } = fakeCtx({
        onGenerate: async (base) => { await deleteNodeRow(base, sourceId); },
      });
      const { boardId, mk } = await seedBoard(ctx, `源卡删除-${action}`);
      const card = await mk("character", "小鹿", 0);
      sourceId = card.node.id;
      const args = action === "generateImage"
        ? { nodeId: sourceId, prompt: "a small deer" }
        : { sourceNodeId: sourceId, instruction: "挥手" };
      await expect(call(Actions[action], ctx, args)).rejects.toThrow("删除");
      // The generated blob was discarded, no orphan card/history.
      expect(deletedBlobs).toEqual(["fake-gen-1"]);
      const board = await call(Actions.getBoard, ctx, { boardId });
      expect(board.nodes).toHaveLength(0);
      const stats = await call(Actions.generationStats, ctx, {});
      expect(stats.total).toBe(0);
    }
  });

  test("generateFromCard + generateVariant + place/apply generation round-trip", async () => {
    const { ctx } = fakeCtx();
    const { boardId, mk } = await seedBoard(ctx, "生成落卡");
    const source = await mk("character", "小鹿", 0);
    const made = await call(Actions.generateFromCard, ctx, {
      sourceNodeId: source.node.id, instruction: "挥手",
    });
    expect(made.node.kind).toBe("image");
    expect(made.edge.label).toBe("生成结果");
    expect(made.generationId).toBeGreaterThan(0);
    let board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.nodes).toHaveLength(2);
    expect(board.edges).toHaveLength(1);

    const variant = await call(Actions.generateVariant, ctx, {
      sourceNodeId: source.node.id, instruction: "歪头", variantIndex: 1,
    });
    expect(variant.generationId).toBeGreaterThan(made.generationId);
    board = await call(Actions.getBoard, ctx, { boardId });
    expect(board.nodes).toHaveLength(2); // variant does not land a card

    const placed = await call(Actions.placeGeneration, ctx, {
      generationId: variant.generationId, x: 900, y: 0,
    });
    expect(placed.node.imageBlobKey).toBe("fake-gen-2");
    expect(placed.edge?.fromId).toBe(source.node.id);
    const applied = await call(Actions.applyGeneration, ctx, {
      generationId: variant.generationId, nodeId: source.node.id,
    });
    expect(applied.ok).toBe(true);
    expect(applied.imageBlobKey).toBe("fake-gen-2");
    await expect(call(Actions.placeGeneration, ctx, {
      generationId: 999999, x: 0, y: 0,
    })).rejects.toThrow();
  });

  test("createProjectFromStory / reversePrompt / aiRenameCards via fake inference", async () => {
    const { ctx } = fakeCtx();
    const project = await call(Actions.createProjectFromStory, ctx, {
      story: "小鹿在森林里遇见新朋友，一起去看日出。",
    });
    expect(project.nodeCount).toBe(3); // 1 character + 1 shot + story note
    const board = await call(Actions.getBoard, ctx, { boardId: project.id });
    expect(board.nodes.map((n: { kind: string }) => n.kind).sort())
      .toEqual(["character", "note", "shot"]);
    expect(board.edges).toHaveLength(1);

    const { mk } = await seedBoard(ctx, "反推");
    const img = await mk("image", "参考图", 0);
    await call(Actions.uploadImage, ctx, {
      nodeId: img.node.id, dataBase64: PNG_1PX, mimeType: "image/png",
    });
    const reversed = await call(Actions.reversePrompt, ctx, {
      nodeId: img.node.id,
      image: { dataBase64: "a".repeat(200), mimeType: "image/png" },
    });
    expect(reversed.promptEn).toContain("deer");
    expect(reversed.styleTags).toContain("皮克斯3D");
    // A card without a picture is refused before inference.
    const bare = await mk("image", "空图", 400);
    await expect(call(Actions.reversePrompt, ctx, {
      nodeId: bare.node.id,
      image: { dataBase64: "a".repeat(200), mimeType: "image/png" },
    })).rejects.toThrow("还没有图片");

    const renamed = await call(Actions.aiRenameCards, ctx, {
      ids: [img.node.id, bare.node.id],
    });
    expect(renamed.plan).toHaveLength(2);
    expect(renamed.plan[0].from).toBe("参考图");
  });

  test("generateUiDesign / reviseUiDesign / critiqueUiDesign via fake inference", async () => {
    const { ctx } = fakeCtx();
    const made = await call(Actions.generateUiDesign, ctx, {
      instruction: "做一个健康 App 首页",
    });
    expect(made.elementCount).toBeGreaterThanOrEqual(3);
    expect(JSON.parse(made.designJson).elements.length).toBe(made.elementCount);

    const { mk } = await seedBoard(ctx, "UI 改稿");
    const ui = await mk("ui", "健康首页", 0);
    await call(Actions.updateNode, ctx, {
      id: ui.node.id, data: { uiDesign: made.designJson },
      expectedUpdatedAt: ui.node.updatedAt,
    });
    const revised = await call(Actions.reviseUiDesign, ctx, {
      nodeId: ui.node.id, instruction: "标题改大一点",
    });
    expect(revised.elementCount).toBeGreaterThanOrEqual(3);
    const critique = await call(Actions.critiqueUiDesign, ctx, { nodeId: ui.node.id });
    expect(critique.findings.length).toBeGreaterThanOrEqual(1);
    const notUi = await mk("note", "便签", 400);
    await expect(call(Actions.critiqueUiDesign, ctx, { nodeId: notUi.node.id }))
      .rejects.toThrow("不是 UI 设计卡");
  });

  test("sendToChat spawns the agent task; spawn failure and empty send are refused", async () => {
    const { ctx } = fakeCtx();
    const { boardId, mk } = await seedBoard(ctx, "发到对话");
    const card = await mk("character", "小鹿", 0);
    const sent = await call(Actions.sendToChat, ctx, {
      boardId, instruction: "帮我把这张卡的提示词改好", contextNodeId: card.node.id,
    });
    expect(sent.ok).toBe(true);
    expect(sent.count).toBe(0);
    await expect(call(Actions.sendToChat, ctx, { boardId, instruction: "" }))
      .rejects.toThrow();

    const failing = fakeCtx({ spawnOk: false });
    const seed2 = await seedBoard(failing.ctx, "发送失败");
    await expect(call(Actions.sendToChat, failing.ctx, {
      boardId: seed2.boardId, instruction: "你好",
    })).rejects.toThrow("没能发到对话");
  });

  test("BYOK model config lifecycle + testAiModel via fake fetch", async () => {
    const { ctx } = fakeCtx();
    const saved = await call(Actions.saveAiModel, ctx, {
      name: "日常", provider: "deepseek",
      baseUrl: "https://api.deepseek.com", model: "deepseek-chat",
      apiKey: "sk-test-12345678",
    });
    expect(JSON.stringify(saved)).not.toContain("sk-test");
    const listed = await call(Actions.listAiModels, ctx, {});
    expect(listed.models).toHaveLength(1);
    expect(listed.models[0].keyHint).toContain("5678");

    setByokFetchForTest(async () => ({
      ok: true, status: 200,
      headers: { get: () => "application/json" },
      json: async () => ({ choices: [{ message: { content: "pong" } }] }),
      text: async () => JSON.stringify({ choices: [{ message: { content: "pong" } }] }),
    }) as never);
    try {
      const tested = await call(Actions.testAiModel, ctx, { id: saved.model.id });
      expect(tested.ok).toBe(true);
    } finally {
      setByokFetchForTest(null);
    }

    const cleared = await call(Actions.clearAiModelKeys, ctx, {});
    expect(cleared.cleared).toBe(1);
    await call(Actions.deleteAiModel, ctx, { id: saved.model.id });
    const after = await call(Actions.listAiModels, ctx, {});
    expect(after.models).toHaveLength(0);
  });
});

}
