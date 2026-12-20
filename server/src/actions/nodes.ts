// Component engineering (v1.0.0): nodes actions, split verbatim
// from server/src/actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { defineAction, z } from "@hatch/space-sdk";
import { eq, inArray, or } from "drizzle-orm";
import { type BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { coordSchema, dataInSchema, defaultEdgeLabel, deltaSchema, parseData, batchTitleSchema, zOrderSchema, optimisticLockConflict, expectedUpdatedAtSchema, stripCardLock, lockedPromptChange } from "../core";
import { kindSchema, nodeOut, type NodeRow, nodeToOut, touchBoard, getNodeRow, okResponse, fullNodeSchema, KIND_LABELS, logActivity, recordOps, moveNodesToTrash, MAX_BOARD_NODES, MAX_BOARD_EDGES, nextNodeId, nextEdgeId } from "../shared";
import { idSchema, cardWidthSchema, cardHeightSchema, titleDefaultSchema } from "../validation";

export const nodeActions = {
  createNode: defineAction({
    description:
      "在画布上新建一张卡片（文字/图形/音频/主体/UI 设计/人物/参考图/提示词/镜头/便签/IP-Adapter/InstantID）。",
    request: z.object({
      boardId: idSchema,
      kind: kindSchema,
      title: titleDefaultSchema,
      x: coordSchema,
      y: coordSchema,
      w: cardWidthSchema,
      h: cardHeightSchema,
      color: z.string().max(20).default("orange"),
      data: dataInSchema.default({}),
      z: zOrderSchema.optional(),
    }),
    response: z.object({ node: nodeOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const zTop =
        args.z ?? siblings.reduce((m, s) => Math.max(m, s.z), 0) + 1;
      const [row] = await db
        .insert(schema.nodes)
        .values({
          boardId: args.boardId,
          kind: args.kind,
          title: args.title,
          x: args.x,
          y: args.y,
          w: args.w,
          h: args.h,
          z: zTop,
          color: args.color,
          data: JSON.stringify(args.data),
        })
        .returning();
      if (!row) throw new Error("新建卡片失败，请再试一次。");
      await logActivity(
        ctx,
        args.boardId,
        "新建卡片",
        `${KIND_LABELS[args.kind] ?? "卡片"}「${args.title || "未命名"}」`,
      );
      await touchBoard(ctx, args.boardId);
      ctx.invalidateQueries();
      return { node: await nodeToOut(ctx, row) };
    },
  }),
  updateNode: defineAction({
    description: "更新卡片的位置、大小、标题、颜色或字段内容。",
    request: z.object({
      id: idSchema,
      title: z.string().max(80).optional(),
      x: coordSchema.optional(),
      y: coordSchema.optional(),
      w: cardWidthSchema.optional(),
      h: cardHeightSchema.optional(),
      z: zOrderSchema.optional(),
      color: z.string().max(20).optional(),
      data: dataInSchema.optional(),
      // Optimistic lock: updatedAt the edit was based on (content
      // edits only; drags omit it so moving cards never conflicts).
      expectedUpdatedAt: expectedUpdatedAtSchema,
    }),
    response: z.object({ ok: z.literal(true), updatedAt: z.string() }),
    async handler(
      ctx,
      args,
    ): Promise<{ ok: true; updatedAt: string }> {
      const { id, data, expectedUpdatedAt, ...rest } = args;
      const beforeRow = await getNodeRow(ctx, id).catch(() => null);
      if (
        beforeRow &&
        optimisticLockConflict(
          expectedUpdatedAt,
          beforeRow.updatedAt.getTime(),
        )
      ) {
        await recordOps(
          ctx,
          "conflict",
          "",
          "updateNode",
          beforeRow.boardId,
          `「${beforeRow.title || "未命名"}」在其他设备被修改，旧版本保存被拒绝`,
        );
        await logActivity(
          ctx,
          beforeRow.boardId,
          "保存冲突",
          `「${beforeRow.title || "未命名"}」已在其他设备修改，旧版本未覆盖`,
        );
        throw new Error(
          "这张卡已在其他设备修改，为避免覆盖已暂停保存。请刷新画布看最新版，再重新编辑（你刚输入的内容还在面板里）。",
        );
      }
      // Locked card refuses prompt changes until unlocked (v1.6.3:
      // omitting/clearing the flag in the payload cannot bypass).
      if (data) {
        const existing = await getNodeRow(ctx, id).catch(() => null);
        if (existing && (existing.kind === "character" || existing.kind === "subject") && lockedPromptChange(parseData(existing.data), data)) {
          throw new Error("这张卡已锁定一致性提示词，先在面板里解锁再修改。");
        }
      }
      const now = new Date();
      await ctx
        .db<typeof schema>()
        .update(schema.nodes)
        .set({
          ...rest,
          ...(data ? { data: JSON.stringify(data) } : {}),
          updatedAt: now,
        })
        .where(eq(schema.nodes.id, id));
      // Audit: title edits and consistency-prompt edits are the
      // meaningful content changes; position/field bursts stay out
      // so the log remains readable.
      if (beforeRow) {
        const beforeData = parseData(beforeRow.data);
        const promptChanged =
          !!data &&
          ((data.prompt ?? "") !== (beforeData.prompt ?? "") ||
            (data.negative ?? "") !== (beforeData.negative ?? ""));
        if (args.title !== undefined || promptChanged) {
          await logActivity(
            ctx,
            beforeRow.boardId,
            "编辑卡片",
            `${KIND_LABELS[beforeRow.kind] ?? "卡片"}「${args.title || beforeRow.title || "未命名"}」${promptChanged ? "（提示词已更新）" : ""}`,
          );
        }
      }
      ctx.invalidateQueries();
      return { ok: true, updatedAt: now.toISOString() };
    },
  }),
  duplicateNode: defineAction({
    description: "复制一张卡片（图片引用同一份，不重复占空间）。",
    request: z.object({ id: idSchema }),
    response: z.object({ node: nodeOut }),
    async handler(ctx, args) {
      const src = await getNodeRow(ctx, args.id);
      const [row] = await ctx
        .db<typeof schema>()
        .insert(schema.nodes)
        .values({
          boardId: src.boardId,
          kind: src.kind,
          title: src.title ? `${src.title} 副本` : "",
          x: src.x + 36,
          y: src.y + 36,
          w: src.w,
          h: src.h,
          z: src.kind === "frame" ? Math.min(src.z, 1) : src.z + 1,
          color: src.color,
          data: src.data,
          imageBlobKey: src.imageBlobKey,
          thumbBlobKey: src.thumbBlobKey,
        })
        .returning();
      if (!row) throw new Error("复制失败，请再试一次。");
      await logActivity(
        ctx,
        src.boardId,
        "复制卡片",
        `${KIND_LABELS[src.kind] ?? "卡片"}「${src.title || "未命名"}」`,
      );
      ctx.invalidateQueries();
      return { node: await nodeToOut(ctx, row) };
    },
  }),
  deleteNode: defineAction({
    description: "删除一张卡片和它身上的连线；卡片先进回收站，可恢复。",
    request: z.object({ id: idSchema }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const trashed = await moveNodesToTrash(ctx, [args.id]);
      await db.batch([
        db
          .delete(schema.edges)
          .where(or(eq(schema.edges.fromId, args.id), eq(schema.edges.toId, args.id))),
        db.delete(schema.nodes).where(eq(schema.nodes.id, args.id)),
      ]);
      await logActivity(
        ctx,
        trashed.boardId,
        "删除卡片",
        `「${trashed.title}」已移入回收站`,
      );
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  createEdge: defineAction({
    description: "在两张卡片之间连一条线（例如人物 → 镜头）。",
    request: z.object({
      boardId: idSchema,
      fromId: idSchema,
      toId: idSchema,
      label: z.string().max(60).optional(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      if (args.fromId === args.toId) throw new Error("不能把卡片连到它自己。");
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.edges)
        .where(eq(schema.edges.boardId, args.boardId));
      const dup = existing.find(
        (e) =>
          (e.fromId === args.fromId && e.toId === args.toId) ||
          (e.fromId === args.toId && e.toId === args.fromId),
      );
      if (dup) return { id: dup.id };
      const from = await getNodeRow(ctx, args.fromId);
      const to = await getNodeRow(ctx, args.toId);
      // Both cards must live on this board (v1.6.3): cross-project
      // edges render nowhere and clean up nowhere.
      if (from.boardId !== args.boardId || to.boardId !== args.boardId) throw new Error("这两张卡不在同一个项目里，不能连线。");
      const label =
        args.label?.trim() || defaultEdgeLabel(from.kind, to.kind);
      const [row] = await db
        .insert(schema.edges)
        .values({
          boardId: args.boardId,
          fromId: args.fromId,
          toId: args.toId,
          label,
        })
        .returning();
      if (!row) throw new Error("连线失败，请再试一次。");
      await logActivity(ctx, args.boardId, "连线", `「${from.title || "未命名"}」→「${to.title || "未命名"}」（${label}）`);
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),
  deleteEdge: defineAction({
    description: "删除一条连线。",
    request: z.object({ id: idSchema }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [edge] = await db.select().from(schema.edges).where(eq(schema.edges.id, args.id)).limit(1);
      await db.delete(schema.edges).where(eq(schema.edges.id, args.id));
      if (edge) await logActivity(ctx, edge.boardId, "删除连线", edge.label || "引用关系");
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  updateEdgeLabel: defineAction({
    description: "修改一条连线的标签文字（说明引用关系）。",
    request: z.object({
      id: idSchema,
      label: z.string().trim().max(60),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [edge] = await db.select().from(schema.edges).where(eq(schema.edges.id, args.id)).limit(1);
      await db.update(schema.edges).set({ label: args.label }).where(eq(schema.edges.id, args.id));
      if (edge) await logActivity(ctx, edge.boardId, "连线标签", `改为「${args.label || "（空）"}」`);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  batchUpdateNodes: defineAction({
    description: "批量更新多张卡片的位置/大小/层级/字段/颜色标记（框选拖动、对齐、图层排序、时间线调序、颜色标记、尺寸批量调整）。",
    request: z.object({
      updates: z
        .array(
          z.object({
            id: idSchema,
            x: coordSchema.optional(),
            y: coordSchema.optional(),
            w: cardWidthSchema.optional(),
            h: cardHeightSchema.optional(),
            z: zOrderSchema.optional(),
            title: batchTitleSchema.optional(),
            color: z.enum(["orange", "lime", "blue", "rose", "violet", "sand", "teal", "indigo"]).optional(),
            data: dataInSchema.optional(),
            expectedUpdatedAt: expectedUpdatedAtSchema,
          }),
        )
        .min(1)
        .max(MAX_BOARD_NODES),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const guarded = args.updates.filter((u) => u.expectedUpdatedAt);
      if (guarded.length > 0) {
        const rows = await db
          .select()
          .from(schema.nodes)
          .where(inArray(schema.nodes.id, guarded.map((u) => u.id)));
        for (const u of guarded) {
          const row = rows.find((r) => r.id === u.id);
          if (
            row &&
            optimisticLockConflict(u.expectedUpdatedAt, row.updatedAt.getTime())
          ) {
            await recordOps(
              ctx,
              "conflict",
              "",
              "batchUpdateNodes",
              row.boardId,
              `批量保存时「${row.title || "未命名"}」已在其他设备修改，整批未覆盖`,
            );
            throw new Error(
              "有卡片已在其他设备修改，为避免覆盖，批量保存已暂停。请刷新画布看最新版再操作。",
            );
          }
        }
      }
      // Batch path shares the lock guard (v1.6.3).
      const dataUpdates = args.updates.filter((u) => u.data);
      if (dataUpdates.length > 0) {
        const rows = await db.select().from(schema.nodes).where(inArray(schema.nodes.id, dataUpdates.map((u) => u.id)));
        for (const u of dataUpdates) {
          const row = rows.find((r) => r.id === u.id);
          if (row && (row.kind === "character" || row.kind === "subject") && lockedPromptChange(parseData(row.data), u.data)) {
            throw new Error(`「${row.title || "未命名"}」已锁定一致性提示词，先解锁再批量修改。`);
          }
        }
      }
      const statements: BatchItem<"sqlite">[] = args.updates.map((u) =>
        db
          .update(schema.nodes)
          .set({
            ...(u.x != null ? { x: u.x } : {}),
            ...(u.y != null ? { y: u.y } : {}),
            ...(u.w != null ? { w: u.w } : {}),
            ...(u.h != null ? { h: u.h } : {}),
            ...(u.z != null ? { z: u.z } : {}),
            ...(u.title != null ? { title: u.title } : {}),
            ...(u.color != null ? { color: u.color } : {}),
            ...(u.data ? { data: JSON.stringify(u.data) } : {}),
            updatedAt: new Date(),
          })
          .where(eq(schema.nodes.id, u.id)),
      );
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      const contentEdits = args.updates.filter(
        (u) => u.title != null || u.data != null || u.color != null,
      );
      if (contentEdits.length > 0) {
        const [anyRow] = await db
          .select({ boardId: schema.nodes.boardId })
          .from(schema.nodes)
          .where(eq(schema.nodes.id, contentEdits[0]?.id ?? 0))
          .limit(1);
        await logActivity(
          ctx,
          anyRow?.boardId ?? null,
          "批量编辑",
          `${contentEdits.length} 张卡${contentEdits.some((u) => u.title != null) ? "改名" : ""}${contentEdits.some((u) => u.data != null) ? "更新字段/标签" : ""}`,
        );
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
  deleteNodes: defineAction({
    description: "批量删除多张卡片和它们身上的连线；先进回收站，可恢复。",
    request: z.object({
      ids: z.array(idSchema).min(1).max(MAX_BOARD_NODES),
    }),
    response: z.object({ deleted: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const trashed = await moveNodesToTrash(ctx, args.ids);
      const statements: BatchItem<"sqlite">[] = [];
      for (const id of args.ids) {
        statements.push(
          db
            .delete(schema.edges)
            .where(
              or(eq(schema.edges.fromId, id), eq(schema.edges.toId, id)),
            ),
        );
      }
      statements.push(
        db.delete(schema.nodes).where(inArray(schema.nodes.id, args.ids)),
      );
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      await logActivity(
        ctx,
        trashed.boardId,
        "批量删除",
        `${trashed.title}已移入回收站`,
      );
      ctx.invalidateQueries();
      return { deleted: args.ids.length };
    },
  }),
  cloneNodes: defineAction({
    description:
      "把一组卡片（含组内连线和图片引用）复制到画布上，带偏移落位（复制粘贴/批量复制）。",
    request: z.object({
      boardId: idSchema,
      nodes: z
        .array(
          fullNodeSchema.extend({ sourceId: idSchema }),
        )
        .min(1)
        .max(MAX_BOARD_NODES),
      edges: z
        .array(
          z.object({
            fromId: idSchema,
            toId: idSchema,
            label: z.string().max(60).default(""),
          }),
        )
        .max(MAX_BOARD_EDGES)
        .default([]),
      dx: deltaSchema.default(36),
      dy: deltaSchema.default(36),
    }),
    response: z.object({ nodes: z.array(nodeOut) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      let zTop = siblings.reduce((m, s) => Math.max(m, s.z), 0);
      // Atomic clone (v1.5.5): pre-assign ids, one batch for cards
      // + edges — no half-copied group on failure.
      let nodeId = await nextNodeId(ctx);
      let edgeId = await nextEdgeId(ctx);
      const idMap = new Map<number, number>();
      const created: NodeRow[] = [];
      const statements: BatchItem<"sqlite">[] = [];
      const now = new Date();
      for (const n of args.nodes) {
        zTop += 1;
        const id = nodeId++;
        const z = n.kind === "frame" ? Math.min(n.z, 1) : zTop;
        const data = JSON.stringify(stripCardLock(n.data));
        idMap.set(n.sourceId, id);
        statements.push(
          db.insert(schema.nodes).values({
            id,
            boardId: args.boardId,
            kind: n.kind,
            title: n.title,
            x: n.x + args.dx,
            y: n.y + args.dy,
            w: n.w,
            h: n.h,
            z,
            color: n.color,
            data,
            imageBlobKey: n.imageBlobKey,
            thumbBlobKey: n.thumbBlobKey ?? null,
          }),
        );
        created.push({
          id, boardId: args.boardId, kind: n.kind, title: n.title,
          x: n.x + args.dx, y: n.y + args.dy, w: n.w, h: n.h, z,
          color: n.color, data, imageBlobKey: n.imageBlobKey,
          thumbBlobKey: n.thumbBlobKey ?? null,
          createdAt: now, updatedAt: now,
        });
      }
      const seen = new Set<string>();
      for (const e of args.edges) {
        const fromId = idMap.get(e.fromId);
        const toId = idMap.get(e.toId);
        if (fromId == null || toId == null || fromId === toId) continue;
        const key = `${Math.min(fromId, toId)}-${Math.max(fromId, toId)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        statements.push(
          db.insert(schema.edges).values({
            id: edgeId++,
            boardId: args.boardId,
            fromId,
            toId,
            label: e.label ?? "",
          }),
        );
      }
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      await touchBoard(ctx, args.boardId);
      await logActivity(ctx, args.boardId, "批量复制", `复制了 ${created.length} 张卡`);
      ctx.invalidateQueries();
      return {
        nodes: await Promise.all(created.map((r) => nodeToOut(ctx, r))),
      };
    },
  }),

  insertNodeOnEdge: defineAction({
    description:
      "在一条连线中间插入新卡片：建卡、删旧线、连两条新线一次完成，不会留下断线。",
    request: z.object({
      boardId: idSchema,
      edgeId: idSchema,
      kind: kindSchema,
      title: titleDefaultSchema,
      x: coordSchema,
      y: coordSchema,
      w: cardWidthSchema,
      h: cardHeightSchema,
      color: z.string().max(20).default("orange"),
      data: dataInSchema.default({}),
    }),
    response: z.object({ node: nodeOut }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [edge] = await db
        .select()
        .from(schema.edges)
        .where(eq(schema.edges.id, args.edgeId))
        .limit(1);
      if (!edge || edge.boardId !== args.boardId) {
        throw new Error("这条连线不存在了，可能已被删除。");
      }
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      const zTop = siblings.reduce((m, s) => Math.max(m, s.z), 0) + 1;
      const nodeId = await nextNodeId(ctx);
      const edgeId = await nextEdgeId(ctx);
      const now = new Date();
      const data = JSON.stringify(args.data);
      await db.batch([
        db.insert(schema.nodes).values({
          id: nodeId,
          boardId: args.boardId,
          kind: args.kind,
          title: args.title,
          x: args.x,
          y: args.y,
          w: args.w,
          h: args.h,
          z: zTop,
          color: args.color,
          data,
        }),
        db.delete(schema.edges).where(eq(schema.edges.id, args.edgeId)),
        db.insert(schema.edges).values({
          id: edgeId,
          boardId: args.boardId,
          fromId: edge.fromId,
          toId: nodeId,
          label: edge.label ?? "",
        }),
        db.insert(schema.edges).values({
          id: edgeId + 1,
          boardId: args.boardId,
          fromId: nodeId,
          toId: edge.toId,
          label: "",
        }),
      ]);
      await touchBoard(ctx, args.boardId);
      await logActivity(
        ctx,
        args.boardId,
        "连线插入",
        `在连线中间插入${KIND_LABELS[args.kind] ?? "卡片"}「${args.title || "未命名"}」`,
      );
      ctx.invalidateQueries();
      return {
        node: await nodeToOut(ctx, {
          id: nodeId, boardId: args.boardId, kind: args.kind,
          title: args.title, x: args.x, y: args.y, w: args.w, h: args.h,
          z: zTop, color: args.color, data,
          imageBlobKey: null, thumbBlobKey: null,
          createdAt: now, updatedAt: now,
        }),
      };
    },
  }),
};
