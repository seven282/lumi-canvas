// react-query cache seed for probe tests (v1.6.94).
import type { QueryClient } from "@tanstack/react-query";
import { PNG_DATA, baseData, richBoards, richEdges, richNodes } from "./probe-fixtures";

/** Seed react-query cache so useQuery panels render data
 *  states without network. Shapes mirror server actions. */
export function seedQueries(qc: QueryClient) {
  const nodes = richNodes();
  const boards = richBoards();
  const set = (key: unknown[], data: unknown) =>
    qc.setQueryData(key, data);
  set(["workspace"], { boards, total: boards.length });
  set(["board", 1], {
    board: boards[0], nodes, edges: richEdges(), rev: 7,
    truncated: false, totalNodes: nodes.length,
  });
  set(["sync", 1], {
    rev: 7, nodeCount: nodes.length, edgeCount: 4,
    updatedAt: "2026-12-22T08:00:00.000Z",
  });
  set(["ai-models"], {
    models: [
      "custom", "openai", "deepseek", "qwen", "kimi", "zhipu",
      "openrouter", "kling", "seedance", "vidu", "wanxiang",
      "hailuo", "veo", "custom-video",
    ].map((provider, i) => ({
      id: i + 1, name: `${provider} 模型`, provider,
      baseUrl: "https://api.example.com/v1", model: "gpt-x",
      keyHint: "sk-…abcd", hasKey: i % 2 === 0, version: 1,
      updatedAt: "2026-12-22T08:00:00.000Z",
    })),
  });
  set(["trash", 50], {
    items: [
      {
        id: 1, boardId: 1, boardName: "小鹿lumi", kind: "nodes",
        title: "删掉的卡", nodeCount: 2,
        createdAt: "2026-12-22T07:00:00.000Z",
      },
      {
        id: 2, boardId: 9, boardName: "旧项目", kind: "board",
        title: "旧项目", nodeCount: 8,
        createdAt: "2026-12-21T07:00:00.000Z",
      },
    ],
    total: 2,
  });
  set(["activity", "board", 1], {
    entries: [
      {
        id: 1, boardId: 1, boardName: "小鹿lumi", action: "create",
        detail: "新建卡片", actorRole: "owner", actorKind: "local",
        createdAt: "2026-12-22T08:00:00.000Z",
      },
    ],
    total: 1,
  });
  set(["activity", "all", 1], {
    entries: [
      {
        id: 1, boardId: 1, boardName: "小鹿lumi", action: "create",
        detail: "新建卡片", actorRole: "owner", actorKind: "local",
        createdAt: "2026-12-22T08:00:00.000Z",
      },
    ],
    total: 1,
  });
  set(["bookmarks", 1], {
    bookmarks: [
      { id: 1, boardId: 1, name: "角色区", x: 0, y: 0, k: 1, createdAt: "2026-12-22T08:00:00.000Z" },
    ],
  });
  set(["card-templates", 60], {
    templates: [
      {
        id: 1, name: "分镜模板", kind: "shot", title: "镜头",
        w: 280, h: 320, color: "orange", data: { ...baseData },
        imageUrl: PNG_DATA, thumbUrl: PNG_DATA,
        createdAt: "2026-12-22T08:00:00.000Z",
        updatedAt: "2026-12-22T08:00:00.000Z",
      },
    ],
    total: 1,
  });
  const generations = {
    generations: [
      {
        id: 1, boardId: 1, sourceNodeId: 3, resultNodeId: 5,
        instruction: "换成清晨", prompt: baseData.prompt,
        orientation: "square", imageUrl: PNG_DATA, thumbUrl: PNG_DATA,
        createdAt: "2026-12-22T08:00:00.000Z",
      },
    ],
    total: 1,
  };
  set(["generations", 3], generations);
  set(["generations", 5], generations);
  set(["board-generations", 1, 60], generations);
  set(["generation-stats"], {
    total: 12, today: 3, last7Days: 9, last30Days: 12,
    byDay: [
      { day: "2026-12-21", count: 4 },
      { day: "2026-12-22", count: 3 },
    ],
    byOrientation: [
      { orientation: "square", count: 8 },
      { orientation: "landscape", count: 2 },
    ],
    byBoard: [{ boardId: 1, boardName: "小鹿lumi", count: 12 }],
    truncated: false,
  });
  set(["ops"], {
    counts: { generateLastHour: 2, aiLastHour: 5, errorsLastHour: 0 },
    entries: [
      {
        id: 1, kind: "slow", bucket: "generate", action: "generateImage",
        boardId: 1, detail: "耗时较长", durationMs: 4200,
        createdAt: "2026-12-22T08:00:00.000Z",
      },
    ],
  });
  set(["health"], {
    ok: true, boards: 2, nodes: 18, edges: 5, foreignKeys: true,
    version: "1.6.94", dbBytes: 1048576,
  });
  set(["snapshots", 1], {
    snapshots: [
      {
        id: 1, boardId: 1, name: "手动快照", kind: "manual",
        nodeCount: 13, edgeCount: 4, payloadBytes: 2048,
        createdAt: "2026-12-22T08:00:00.000Z",
      },
    ],
  });
  const library = {
    items: nodes.map((n) => ({
      ...n, boardName: "小鹿lumi",
    })),
    total: nodes.length,
  };
  set(["library", "", "all", 120], library);
  set(["library-search", ""], library);
  set(["library-subjects", ""], {
    items: nodes
      .filter((n) => n.kind === "subject")
      .map((n) => ({
        ...n, boardName: "小鹿lumi", auxCount: 2,
        voice: "治愈女声", alias: "lumi", summary: "治愈小鹿",
      })),
    total: 1,
  });
  set(["subjectAssets"], {
    assets: [
      {
        id: 1, subjectNodeId: 11, role: "main", imageUrl: PNG_DATA,
        thumbUrl: PNG_DATA, name: "小鹿lumi", auxCount: 2,
        voice: "治愈女声", alias: "lumi",
        createdAt: "2026-12-22T08:00:00.000Z",
      },
    ],
    total: 1,
  });
  set(["subjectAssets", 60], {
    assets: [
      {
        id: 1, subjectNodeId: 11, role: "main", imageUrl: PNG_DATA,
        thumbUrl: PNG_DATA, name: "小鹿lumi", auxCount: 2,
        voice: "治愈女声", alias: "lumi",
        createdAt: "2026-12-22T08:00:00.000Z",
      },
    ],
    total: 1,
  });
}

