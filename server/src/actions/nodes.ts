// Component engineering (v1.0.0): nodes actions, split verbatim
// from server/src/actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { defineAction, z } from "@hatch/space-sdk";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { type BatchItem } from "drizzle-orm/batch";
import * as schema from "../schema";
import { clampCoord, clampDataJson, clampTitle, coordSchema, dataInSchema, parseData, batchTitleSchema, zOrderSchema, optimisticLockConflict, nextUpdatedAt, expectedUpdatedAtSchema, lockedPromptChange, payloadWithinBudget, preserveServerOwnedData, stripInternalData, stripServerOwnedData } from "../core";
import { assertBoardExists, kindSchema, nodeOut, nodeToOut, touchBoardStatement, touchBoardsStatement, getNodeRow, getNodeRowOrNull, okResponse, KIND_LABELS, logActivity, recordOps, prepareTrashNodes, MAX_BOARD_NODES, assertBoardCapacity, batchWithBoardCapacity, pruneRetention } from "../shared";
import { idSchema, optionalIdSchema, cardWidthSchema, cardHeightSchema, titleDefaultSchema } from "../validation";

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
      await assertBoardExists(ctx, args.boardId);
      const db = ctx.db<typeof schema>();
      const siblings = await db
        .select({ z: schema.nodes.z })
        .from(schema.nodes)
        .where(eq(schema.nodes.boardId, args.boardId));
      // v1.6.11: refuse past the whole-board cap instead of
      // creating a board undo/snapshot/trash can no longer hold.
      if (siblings.length >= MAX_BOARD_NODES) {
        throw new Error(`这个项目已达 ${MAX_BOARD_NODES} 张卡上限，先删掉一些或拆到新项目再新建。`);
      }
      const zTop =
        args.z ?? siblings.reduce((m, s) => Math.max(m, s.z), 0) + 1;
      // Card insert + rev bump in ONE batch (fix 267), behind
      // the atomic capacity guard (fix 275).
      const [[row]] = await batchWithBoardCapacity(
        ctx, args.boardId, 1, 0, [
        db.insert(schema.nodes)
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
            data: JSON.stringify(stripServerOwnedData(args.data)),
          })
          .returning() as BatchItem<"sqlite">,
        touchBoardStatement(ctx, args.boardId) as BatchItem<"sqlite">,
      ]) as [[typeof schema.nodes.$inferSelect]];
      if (!row) throw new Error("新建卡片失败，请再试一次。");
      await logActivity(
        ctx,
        args.boardId,
        "新建卡片",
        `${KIND_LABELS[args.kind] ?? "卡片"}「${args.title || "未命名"}」`,
      );
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["trash"], ["activity"]] });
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
      // Review11 P0: content edits (title/data) must carry the
      // version stamp — omitting it used to bypass CAS and
      // silently overwrite a newer edit. Geometry/color only
      // may omit it (drags never conflict). The client injects
      // the stamp centrally in useBoardMutations.
      if ((args.title !== undefined || data) && !expectedUpdatedAt) {
        throw new Error("保存缺少版本信息，为避免覆盖其他设备的修改已暂停。刷新画布看最新版再编辑。");
      }
      const beforeRow = await getNodeRowOrNull(ctx, id);
      // v1.6.12: saving a deleted card used to update zero rows
      // and still return ok — the edit vanished silently.
      if (!beforeRow) {
        throw new Error("这张卡不存在了，可能已在其他设备删除。刷新画布看最新版。");
      }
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
        const existing = await getNodeRowOrNull(ctx, id);
        if (existing && (existing.kind === "character" || existing.kind === "subject") && lockedPromptChange(parseData(existing.data), data)) {
          throw new Error("这张卡已锁定一致性提示词，先在面板里解锁再修改。");
        }
      }
      // Strictly increasing updatedAt: a save in the same
      // millisecond as the previous one still moves the version.
      const now = nextUpdatedAt(beforeRow.updatedAt);
      // v1.6.12: compare-and-swap — the expected updatedAt rides
      // in the WHERE clause, so a
      // write landing between check and update cannot be
      // silently overwritten. Zero rows back = lost the race.
      const expectedMs = expectedUpdatedAt
        ? Date.parse(expectedUpdatedAt)
        : NaN;
      // Node write + board rev bump in ONE batch (review 132):
      // the rev bump used to be missing here, so a stale device's
      // undo base rev still matched after this edit. A zero-row
      // CAS still bumps rev — conservative: it only invalidates
      // stale undo bases, never overwrites anything.
      const db = ctx.db<typeof schema>();
      const [updated] = await db.batch([
        db.update(schema.nodes)
          .set({
            ...rest,
            ...(data ? { data: JSON.stringify(preserveServerOwnedData(parseData(beforeRow.data), data)) } : {}),
            updatedAt: now,
          })
          .where(
            Number.isFinite(expectedMs)
              ? and(
                  eq(schema.nodes.id, id),
                  eq(schema.nodes.updatedAt, new Date(expectedMs)),
                )
              : eq(schema.nodes.id, id),
          )
          .returning({ id: schema.nodes.id }),
        touchBoardStatement(ctx, beforeRow.boardId),
      ]);
      if (updated.length === 0) {
        await recordOps(
          ctx,
          "conflict",
          "",
          "updateNode",
          beforeRow.boardId,
          `「${beforeRow.title || "未命名"}」保存瞬间被其他设备修改，旧版本被拒绝`,
        );
        throw new Error(
          "这张卡刚在其他设备修改，为避免覆盖已暂停保存。请刷新画布看最新版，再重新编辑（你刚输入的内容还在面板里）。",
        );
      }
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
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["trash"], ["activity"]] });
      return { ok: true, updatedAt: now.toISOString() };
    },
  }),
  duplicateNode: defineAction({
    description: "复制一张卡片（图片引用同一份，不重复占空间）。",
    request: z.object({ id: idSchema }),
    response: z.object({ node: nodeOut }),
    async handler(ctx, args) {
      const src = await getNodeRow(ctx, args.id);
      await assertBoardCapacity(ctx, src.boardId, 1);
      // Card insert + rev bump in ONE batch (fix 267), behind
      // the atomic capacity guard (fix 275).
      const db = ctx.db<typeof schema>();
      const [[row]] = await batchWithBoardCapacity(
        ctx, src.boardId, 1, 0, [
        db.insert(schema.nodes).values({
          boardId: src.boardId,
          kind: src.kind,
          // Clamped: repeated duplication must not push the
          // title/coords past the payload schema (fix 3).
          title: src.title ? clampTitle(`${src.title} 副本`) : "",
          x: clampCoord(src.x + 36),
          y: clampCoord(src.y + 36),
          w: src.w,
          h: src.h,
          z: src.kind === "frame" ? Math.min(src.z, 1) : src.z + 1,
          color: src.color.slice(0, 20),
          data: JSON.stringify(stripInternalData(JSON.parse(clampDataJson(src.data)) as Record<string, string>)),
          imageBlobKey: src.imageBlobKey,
          thumbBlobKey: src.thumbBlobKey,
        }).returning() as BatchItem<"sqlite">,
        touchBoardStatement(ctx, src.boardId) as BatchItem<"sqlite">,
      ]) as [[typeof schema.nodes.$inferSelect]];
      if (!row) throw new Error("复制失败，请再试一次。");
      await logActivity(
        ctx,
        src.boardId,
        "复制卡片",
        `${KIND_LABELS[src.kind] ?? "卡片"}「${src.title || "未命名"}」`,
      );
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["trash"], ["activity"]] });
      return { node: await nodeToOut(ctx, row) };
    },
  }),
  deleteNode: defineAction({
    description: "删除一张卡片和它身上的连线；卡片先进回收站，可恢复。",
    request: z.object({ id: idSchema }),
    response: z.object({ ok: z.literal(true), deleted: z.boolean() }),
    async handler(ctx, args): Promise<{ ok: true; deleted: boolean }> {
      const db = ctx.db<typeof schema>();
      const trashed = await prepareTrashNodes(ctx, [args.id]);
      // Fix 268: every statement is conditional on the source
      // card still existing when the batch lands (trash insert
      // via prepareTrashNodes, touch/edges via EXISTS, the card
      // delete via its own returning count). A concurrent delete
      // that won the race makes this whole batch a no-op and
      // reports deleted:false — no duplicate trash entry.
      const sourceExists = sql`EXISTS (SELECT 1 FROM nodes WHERE id = ${args.id})`;
      const statements: BatchItem<"sqlite">[] = [
        ...(trashed.statement ? [trashed.statement] : []),
        ...(trashed.boardId != null
          ? [db.update(schema.boards)
              .set({ updatedAt: new Date(), rev: sql`${schema.boards.rev} + 1` })
              .where(and(eq(schema.boards.id, trashed.boardId), sourceExists))]
          : []),
        db.delete(schema.edges).where(and(
          or(eq(schema.edges.fromId, args.id), eq(schema.edges.toId, args.id)),
          sourceExists,
        )),
        db.delete(schema.nodes).where(eq(schema.nodes.id, args.id))
          .returning({ id: schema.nodes.id }),
      ];
      const [firstStmt, ...restStmts] = statements;
      const results = firstStmt ? await db.batch([firstStmt, ...restStmts]) : [];
      const gone = Array.isArray(results) ? results[results.length - 1] : null;
      const deleted = Array.isArray(gone) && gone.length > 0;
      if (deleted) {
        await pruneRetention(ctx, "trashItems");
        await logActivity(
          ctx,
          trashed.boardId,
          "删除卡片",
          `「${trashed.title}」已移入回收站`,
        );
      }
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["trash"], ["activity"]] });
      return { ok: true, deleted };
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
    // Whole-payload byte budget (fix 270), same 16MB refine as
    // replace/clone: 5000 updates x 64KB+ data each used to have
    // no aggregate cap at the schema boundary.
    }).refine((v) => payloadWithinBudget({ updates: v.updates }), {
      message: "批量保存数据太大了（超过 16MB），先减少要保存的卡片再操作。",
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      // Dedupe by id (last wins): a repeated id used to run two
      // CAS updates where the second could never match.
      const updates = [...new Map(args.updates.map((u) => [u.id, u])).values()];
      // Reject garbage timestamps even if a caller bypassed the
      // request schema: NaN would poison the whole batch.
      for (const u of updates) {
        // Review11 P0 (batch twin): title/data updates need a stamp.
        if ((u.title !== undefined || u.data) && !u.expectedUpdatedAt) {
          throw new Error("批量保存缺少版本信息，为避免覆盖其他设备的修改已暂停。刷新画布看最新版再操作。");
        }
        if (u.expectedUpdatedAt && !Number.isFinite(Date.parse(u.expectedUpdatedAt))) {
          throw new Error("版本时间戳不合法，请刷新画布再保存。");
        }
      }
      // Pre-read every target (review 132/135): board ids for the
      // rev bump, and existence so a no-version-stamp update of a
      // deleted card is refused up front instead of false-ok.
      const targetRows = await db
        .select({ id: schema.nodes.id, boardId: schema.nodes.boardId })
        .from(schema.nodes)
        .where(inArray(schema.nodes.id, updates.map((u) => u.id)));
      if (targetRows.length !== updates.length) {
        await recordOps(ctx, "conflict", "", "batchUpdateNodes",
          targetRows[0]?.boardId ?? null,
          "批量保存里有卡片不存在（可能已在其他设备删除），整批未保存");
        throw new Error("有卡片不存在了，可能已在其他设备删除。刷新画布看最新版再操作。");
      }
      const guarded = updates.filter((u) => u.expectedUpdatedAt);
      if (guarded.length > 0) {
        const rows = await db
          .select()
          .from(schema.nodes)
          .where(inArray(schema.nodes.id, guarded.map((u) => u.id)));
        for (const u of guarded) {
          const row = rows.find((r) => r.id === u.id);
          if (!row) {
            throw new Error("有卡片不存在了，可能已在其他设备删除。刷新画布看最新版再操作。");
          }
          if (optimisticLockConflict(u.expectedUpdatedAt, row.updatedAt.getTime())) {
            await recordOps(ctx, "conflict", "", "batchUpdateNodes", row.boardId,
              `批量保存时「${row.title || "未命名"}」已在其他设备修改，整批未覆盖`);
            throw new Error("有卡片已在其他设备修改，为避免覆盖，批量保存已暂停。请刷新画布看最新版再操作。");
          }
        }
      }
      // Batch path shares the lock guard (v1.6.3).
      const dataUpdates = updates.filter((u) => u.data);
      const existingById = new Map<number, Record<string, string>>();
      if (dataUpdates.length > 0) {
        const rows = await db.select().from(schema.nodes).where(inArray(schema.nodes.id, dataUpdates.map((u) => u.id)));
        for (const row of rows) existingById.set(row.id, parseData(row.data));
        for (const u of dataUpdates) {
          const row = rows.find((r) => r.id === u.id);
          if (row && (row.kind === "character" || row.kind === "subject") && lockedPromptChange(parseData(row.data), u.data)) {
            throw new Error(`「${row.title || "未命名"}」已锁定一致性提示词，先解锁再批量修改。`);
          }
        }
      }
      const batchNow = new Date(Math.max(Date.now(),
        ...guarded.map((u) => Date.parse(u.expectedUpdatedAt ?? "") + 1)));
      // Batch guard (items 41/101): an INSERT..SELECT that only
      // produces a row when fewer guarded cards still match their
      // expected updatedAt than were pre-checked — changed AND
      // race-deleted cards both shrink the match count. The row
      // collides with the board's own PK, aborting the whole
      // batch before any update lands, so a conflict can never
      // commit the rest of the batch and then report failure.
      // Guard covers EVERY row (review 135): existence for
      // no-stamp rows, version match for guarded rows — a card
      // deleted between pre-read and batch aborts everything.
      const guard = db.insert(schema.boards).select(
        db.select({
            id: schema.boards.id, name: schema.boards.name,
            rev: schema.boards.rev, createdAt: schema.boards.createdAt,
            updatedAt: schema.boards.updatedAt,
          })
          .from(schema.boards)
          .where(sql`(SELECT COUNT(*) FROM nodes WHERE id IN (${sql.join(
            updates.map((u) => sql`${u.id}`), sql`, `,
          )})) < ${updates.length}${guarded.length > 0
            ? sql` OR (SELECT COUNT(*) FROM nodes WHERE ${sql.join(
                guarded.map((u) => sql`(id = ${u.id} AND updated_at = ${Date.parse(u.expectedUpdatedAt ?? "")})`),
                sql` OR `,
              )}) < ${guarded.length}`
            : sql``}`)
          .limit(1),
      );
      const statements = updates.map((u) =>
        db.update(schema.nodes).set({
            ...(u.x != null ? { x: u.x } : {}),
            ...(u.y != null ? { y: u.y } : {}),
            ...(u.w != null ? { w: u.w } : {}),
            ...(u.h != null ? { h: u.h } : {}),
            ...(u.z != null ? { z: u.z } : {}),
            ...(u.title != null ? { title: u.title } : {}),
            ...(u.color != null ? { color: u.color } : {}),
            ...(u.data ? { data: JSON.stringify(preserveServerOwnedData(existingById.get(u.id) ?? {}, u.data)) } : {}),
            updatedAt: batchNow,
          }).where(u.expectedUpdatedAt
            ? and(eq(schema.nodes.id, u.id),
                eq(schema.nodes.updatedAt, new Date(Date.parse(u.expectedUpdatedAt))))
            : eq(schema.nodes.id, u.id))
          .returning({ id: schema.nodes.id }),
      );
      const touch = touchBoardsStatement(ctx, targetRows.map((r) => r.boardId));
      const allStatements = [guard, ...statements, touch];
      const [first, ...rest] = allStatements;
      let results: unknown;
      try {
        results = first ? await db.batch([first, ...rest]) : [];
      } catch {
        await recordOps(ctx, "conflict", "", "batchUpdateNodes", null,
          "批量保存瞬间有卡片被其他设备修改，整批已回滚");
        throw new Error("有卡片刚在其他设备修改，为避免覆盖，批量保存已暂停（整批未保存）。请刷新画布看最新版再操作。");
      }
      if (Array.isArray(results)) {
        results = results.slice(1, -1);
      }
      // CAS must be verified per row: a guarded update matching
      // 0 rows lost a race between pre-check and batch — report
      // the conflict instead of logging a false success (fix 1).
      if (Array.isArray(results)) {
        for (const [i, u] of updates.entries()) {
          const hit = results[i];
          // ANY zero-row hit is a lost race (review 135), with
          // or without a version stamp.
          if (Array.isArray(hit) && hit.length === 0) {
            const [row] = await db.select({ boardId: schema.nodes.boardId, title: schema.nodes.title })
              .from(schema.nodes).where(eq(schema.nodes.id, u.id)).limit(1);
            await recordOps(ctx, "conflict", "", "batchUpdateNodes", row?.boardId ?? null,
              `批量保存瞬间「${row?.title || "未命名"}」被其他设备修改，旧版本被拒绝`);
            throw new Error("有卡片刚被其他设备删除，批量保存已暂停（整批未保存）。请刷新画布看最新版再操作。");
          }
        }
      }
      const contentEdits = updates.filter((u) => u.title != null || u.data != null || u.color != null);
      if (contentEdits.length > 0) {
        await logActivity(ctx, targetRows[0]?.boardId ?? null, "批量编辑",
          `${contentEdits.length} 张卡${contentEdits.some((u) => u.title != null) ? "改名" : ""}${contentEdits.some((u) => u.data != null) ? "更新字段/标签" : ""}`);
      }
      ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["trash"], ["activity"]] });
      return { ok: true };
    },
  }),
  deleteNodes: defineAction({
    description: "批量删除多张卡片和它们身上的连线；先进回收站，可恢复。",
    request: z.object({
      ids: z.array(idSchema).min(1).max(MAX_BOARD_NODES),
      // Optional for backward compatibility; when sent, every
      // card must belong to this board (fix 5).
      boardId: optionalIdSchema,
    }),
    response: z.object({ deleted: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const ids = [...new Set(args.ids)];
      // Fix 268: the whole batch (per-board trash inserts, edge
      // deletes, rev bumps, card deletes) is conditional on the
      // ENTIRE pre-read set still existing when the batch lands.
      // A concurrent delete of any one card turns this batch
      // into a no-op — never a duplicate trash entry, never the
      // remaining cards deleted untrashed. On that no-op we
      // re-read the surviving set and retry (bounded), so a
      // racing double-delete reports only what IT deleted.
      for (let attempt = 0; attempt < 3; attempt++) {
        const rows = await db.select({ id: schema.nodes.id, boardId: schema.nodes.boardId })
          .from(schema.nodes).where(inArray(schema.nodes.id, ids));
        if (args.boardId != null && rows.some((r) => r.boardId !== args.boardId)) {
          throw new Error("所选卡片不全在这个项目里，已暂停删除。刷新画布看最新版再操作。");
        }
        if (rows.length === 0) {
          ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["trash"], ["activity"]] });
          return { deleted: 0 };
        }
        const allIds = rows.map((r) => r.id);
        const guard = sql`(SELECT COUNT(*) FROM nodes WHERE id IN (${sql.join(
          allIds.map((id) => sql`${id}`), sql`, `,
        )})) = ${allIds.length}`;
        // Group by board: each board gets its own trash record and
        // only its own edges are deleted — cross-project ids can
        // no longer contaminate another project's recycle bin.
        const byBoard = new Map<number, number[]>();
        for (const r of rows) byBoard.set(r.boardId, [...(byBoard.get(r.boardId) ?? []), r.id]);
        const statements: BatchItem<"sqlite">[] = [];
        const titles: string[] = [];
        for (const [boardId, boardIds] of byBoard) {
          const trashed = await prepareTrashNodes(ctx, boardIds, boardId, allIds);
          if (trashed.statement) statements.push(trashed.statement);
          titles.push(trashed.title);
          // Review #443: one IN-list edge delete per board, not
          // one statement per card (5000-card batches stay small).
          statements.push(db.delete(schema.edges).where(and(
            eq(schema.edges.boardId, boardId),
            or(
              inArray(schema.edges.fromId, boardIds),
              inArray(schema.edges.toId, boardIds),
            ),
            guard)));
        }
        statements.push(db.update(schema.boards)
          .set({ updatedAt: new Date(), rev: sql`${schema.boards.rev} + 1` })
          .where(and(inArray(schema.boards.id, [...byBoard.keys()]), guard)));
        statements.push(db.delete(schema.nodes)
          .where(and(inArray(schema.nodes.id, allIds), guard))
          .returning({ id: schema.nodes.id }));
        const [first, ...rest] = statements;
        const results = first ? await db.batch([first, ...rest]) : [];
        const gone = Array.isArray(results) ? results[results.length - 1] : null;
        if (Array.isArray(gone) && gone.length === rows.length) {
          await pruneRetention(ctx, "trashItems");
          for (const boardId of byBoard.keys()) {
            await logActivity(ctx, boardId, "批量删除", `${titles.join("；")}已移入回收站`);
          }
          ctx.invalidateQueries({ queryKeys: [["board"], ["workspace"], ["sync"], ["trash"], ["activity"]] });
          return { deleted: rows.length };
        }
        // Lost a race: nothing landed. Loop re-reads survivors.
      }
      throw new Error("这些卡片刚在其他设备被修改或删除，批量删除已暂停。刷新画布看最新版再操作。");
    },
  }),
};
