// UI-design + send-to-chat AI actions (v1.4.0 split from ai.ts).
import { defineAction, z } from "@hatch/space-sdk";
import { eq, inArray } from "drizzle-orm";
import * as schema from "../schema";
import { buildUiDesign, uiDesignPrompt, uiFrameOf, uiPlanSchema, uiThemeKeyOf, uiThemeOf, UI_FRAMES, type UiFrame } from "../ui-design-build";
import { parseData } from "../core";
import { assertBoardExists, type NodeRow, getNodeRow, KIND_LABELS, boardNameOf, logActivity, enforceRateLimit } from "../shared";
import { idSchema, optionalIdSchema } from "../validation";
import { byokChatReply, byokPrivileged } from "../byok-reply";
import { isOwnerViewer } from "../viewer-guard";
export const aiUiActions = {
  generateUiDesign: defineAction({
    description:
      "AI 一句话生成 UI 界面设计稿（默认 iOS 规范 + 去 AI 味：大标题/语义色/安全区/标签栏/字阶，禁紫蓝渐变、emoji 图标、三等分功能卡和虚荣指标，参考 Apple 健康/微信/支付宝/Linear 的真实布局；手机/平板/桌面尺寸、主题令牌），返回 design JSON 供客户端落成 UI 设计卡。",
    request: z.object({
      instruction: z.string().trim().min(2).max(1000),
      preset: z.enum(["phone", "phone-sm", "tablet", "desktop", "desktop-sm", "square"]).default("phone"),
      theme: z.enum(["ios-light", "ios-dark", "dark", "light", "indigo", "mint"]).default("ios-light"),
    }),
    response: z.object({ title: z.string(), designJson: z.string(), elementCount: z.number() }),
    async handler(ctx, args) {
      await enforceRateLimit(ctx, "ai", "generateUiDesign", null);
      const frame: UiFrame = UI_FRAMES[args.preset] ?? { preset: "phone", w: 390, h: 844 };
      const plan = await ctx.inference.complete(uiDesignPrompt(args.instruction, frame, null), {
        schema: uiPlanSchema,
        timeout_secs: 180,
      });
      const design = buildUiDesign(plan, frame, args.theme);
      return { title: design.name, designJson: JSON.stringify(design), elementCount: design.elements.length };
    },
  }),
  reviseUiDesign: defineAction({
    description:
      "AI 改稿：按一句话要求修改选中 UI 设计卡的界面（保留未提及部分），返回新 design JSON 供客户端写回卡片。",
    request: z.object({
      nodeId: idSchema,
      instruction: z.string().trim().min(2).max(1000),
    }),
    response: z.object({ title: z.string(), designJson: z.string(), elementCount: z.number() }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      if (node.kind !== "ui") throw new Error("这张卡不是 UI 设计卡。");
      await enforceRateLimit(ctx, "ai", "reviseUiDesign", node.boardId);
      const current = parseData(node.data).uiDesign ?? "";
      const frame = uiFrameOf(current);
      const plan = await ctx.inference.complete(
        uiDesignPrompt(args.instruction, frame, current.slice(0, 24000)),
        { schema: uiPlanSchema, timeout_secs: 180 },
      );
      const design = buildUiDesign(plan, frame, uiThemeKeyOf(current), uiThemeOf(current));
      await logActivity(ctx, node.boardId, "AI 改 UI 设计", `「${node.title || design.name}」：${args.instruction.slice(0, 80)}`);
      return { title: design.name, designJson: JSON.stringify(design), elementCount: design.elements.length };
    },
  }),
  critiqueUiDesign: defineAction({
    description:
      "AI 品评 UI 设计卡：按 iOS HIG（层级/安全区/字阶/对比度/点击区）+ 去 AI 味（紫蓝配色/emoji 图标/三等分卡/虚荣指标/徽章堆砌）给出 3-6 条可执行建议（不直接改稿）。",
    request: z.object({ nodeId: idSchema }),
    response: z.object({
      summary: z.string(),
      findings: z.array(z.object({
        severity: z.enum(["high", "medium", "low"]),
        title: z.string(),
        detail: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      if (node.kind !== "ui") throw new Error("这张卡不是 UI 设计卡。");
      await enforceRateLimit(ctx, "ai", "critiqueUiDesign", node.boardId);
      const current = (parseData(node.data).uiDesign ?? "").slice(0, 24000);
      const result = await ctx.inference.complete(
        [
          "你是资深 iOS UI 设计评审，按 Apple 人机界面规范（HIG）+ 去 AI 味（anti-slop）评审下面这份界面设计稿（JSON：画板尺寸、主题令牌、元素列表，坐标为画板内像素）：",
          "1 目标与信息层级（首屏能否看出这是什么、主 CTA 是否唯一最重）；2 安全区与布局（顶部 59/底部 34 安全区、16 边距、8pt 网格、标签栏≤5 个）；3 语义色与对比度（正文≥4.5:1，大字或粗体≥3:1，不只靠颜色表状态）；4 iOS 字阶（34/28/22/20/17/16/15/13/12/11，最小 11）；5 组件规范（行高≥44、按钮高 50 圆角 14、搜索栏高 44 圆角 10、分组卡圆角 12、分割线缩进）；6 状态完备性（空/加载/错误/禁用）；7 可访问性（点击区≥44×44）。",
          "8 去 AI 味：靛蓝/紫色主色或渐变感配色、emoji 当图标、三等分等宽等高功能卡、虚荣指标（99.9%/10x/50k+）和空话（赋能/一站式/行业领先）、全大写眉题、同一指标重复出现、徽章/标签堆砌、全居中排版、全屏大圆角——命中就指出，并给真实大厂的替代做法（Apple 健康/微信/支付宝/Linear 的布局密度与层级）。",
          "给 summary 一句话总评，findings 3-6 条覆盖不同维度：severity 为 high/medium/low，title 简短，detail 指出具体元素和可直接执行的最小修复（改哪个值到多少）。不要泛泛而谈，不要编造稿里没有的元素。",
          "",
          `设计稿：${current}`,
        ].join("\n"),
        {
          schema: z.object({
            summary: z.string().min(1),
            findings: z.array(z.object({
              severity: z.enum(["high", "medium", "low"]),
              title: z.string().min(1),
              detail: z.string().min(1),
            })).min(1).max(8),
          }),
          timeout_secs: 120,
        },
      );
      await logActivity(ctx, node.boardId, "AI 品评 UI 设计", `「${node.title || "UI 设计"}」${result.findings.length} 条建议`);
      return result;
    },
  }),
  sendToChat: defineAction({
    privileged: byokPrivileged,
    description:
      "画布「与 AI 对话」输入框发送：选中的图片作为引用和用户的话一起发到主对话，Muse 在对话里收到卡片名和原图位置直接改图，改好的新图放回画布新卡；没引用图片时就是一句普通对话。",
    request: z.object({
      boardId: idSchema,
      nodeIds: z.array(idSchema).max(12).default([]),
      // One selected non-picture card referenced as context.
      contextNodeId: optionalIdSchema,
      instruction: z.string().trim().max(2000).default(""),
      /** BYOK model config id; null/absent = built-in (main chat). */
      modelId: z.number().int().positive().nullable().default(null),
    }),
    response: z.object({ ok: z.literal(true), count: z.number(),
      titles: z.array(z.string()), reply: z.string(),
      engine: z.string(), fellBack: z.boolean(),
      fellBackReason: z.enum(["auth", "timeout", "http", "shape", "config-gone"]).nullable() }),
    async handler(ctx, args): Promise<{ ok: true; count: number;
      titles: string[]; reply: string; engine: string; fellBack: boolean;
      fellBackReason: "auth" | "timeout" | "http" | "shape" | "config-gone" | null }> {
      await assertBoardExists(ctx, args.boardId);
      await enforceRateLimit(ctx, "ai", "sendToChat", args.boardId);
      const db = ctx.db<typeof schema>();
      const rows = args.nodeIds.length > 0
        ? await db.select().from(schema.nodes)
            .where(inArray(schema.nodes.id, args.nodeIds))
        : [];
      // Keep the user's selection order; only cards that actually
      // carry a picture can be sent (audio cards store audio in the
      // same blob column, so they are excluded).
      const byId = new Map(rows.map((r) => [r.id, r]));
      const picked = args.nodeIds
        .map((id) => byId.get(id))
        .filter(
          (r): r is NodeRow =>
            r != null && r.boardId === args.boardId && !!r.imageBlobKey && r.kind !== "audio",
        );
      if (args.nodeIds.length > 0 && picked.length === 0) {
        throw new Error("引用的卡还没有图片，先上传或生成一张再发送。");
      }
      if (picked.length === 0 && !args.instruction) {
        throw new Error("先写一句想说什么，再发送。");
      }
      const boardName = (await boardNameOf(ctx, args.boardId)) || "未命名项目";
      // A referenced non-picture card (character / shot / note…)
      // travels as context: identity + its written fields.
      let contextLines: string[] = [];
      if (args.contextNodeId != null) {
        const [row] = await db.select().from(schema.nodes)
          .where(eq(schema.nodes.id, args.contextNodeId));
        if (row && row.boardId === args.boardId) {
          const data = parseData(row.data);
          const fields = [
            data.alias ? `@${data.alias}` : "",
            data.voice ? `音色：${data.voice}` : "",
            data.prompt,
            data.appearance,
            data.text,
            data.scene,
            data.action,
            data.dialogue,
            data.lines,
          ]
            .filter(Boolean)
            .join(" / ")
            .slice(0, 600);
          contextLines = [
            `引用的卡片：「${row.title || KIND_LABELS[row.kind] || "未命名卡片"}」（${KIND_LABELS[row.kind] ?? row.kind}卡，nodeId=${row.id}，位置 x=${Math.round(row.x)} y=${Math.round(row.y)}）`,
            fields ? `卡片文字：${fields}` : "",
          ].filter(Boolean);
        }
      }
      const titles = picked.map((r) => r.title || KIND_LABELS[r.kind] || "未命名卡片");
      const cardLines = picked.map((r, i) => {
        const data = parseData(r.data);
        const extra = [data.prompt, data.appearance, data.text]
          .filter(Boolean)
          .join(" / ")
          .slice(0, 300);
        return [
          `${i + 1}. 「${titles[i]}」（${KIND_LABELS[r.kind] ?? r.kind}卡，nodeId=${r.id}，位置 x=${Math.round(r.x)} y=${Math.round(r.y)}，尺寸 ${Math.round(r.w)}x${Math.round(r.h)}）`,
          `   原图 imageBlobKey=${r.imageBlobKey}`,
          extra ? `   卡片文字：${extra}` : "",
        ]
          .filter(Boolean)
          .join("\n");
      });
      // BYOK: own model answers in-canvas; failure -> main chat.
      let fellBack = false;
      let fellBackReason: "auth" | "timeout" | "http" | "shape" | "config-gone" | null = null;
      if (args.modelId != null && picked.length === 0 && isOwnerViewer(ctx)) {
        const answered = await byokChatReply(ctx, args.modelId, [
          `你是 AI 视频生成工作台「${boardName}」里的助手，正在画布对话里回复用户。直接回答，给可执行的建议，不要空话。`,
          ...contextLines, "", args.instruction,
        ].join("\n"));
        if (answered.reply) {
          await logActivity(ctx, args.boardId, "自有模型对话",
            `${answered.engine}：${args.instruction.slice(0, 120)}`);
          return { ok: true, count: 0, titles, ...answered, fellBack: false };
        }
        fellBack = true; fellBackReason = answered.fellBackReason;
      } else if (args.modelId != null) {
        fellBack = true; fellBackReason = picked.length > 0 ? "shape" : "auth";
      }
      const message =
        picked.length === 0
          ? [
              `[画布对话] 用户在「无限画布工作台」（Space slug: wu-xian-hua-bu-gong-zuo-tai）的项目「${boardName}」（boardId=${args.boardId}）里打开「与 AI 对话」输入框${contextLines.length > 0 ? "，引用了下面这张卡" : "（没有引用图片）"}，发来一句话：`,
              "",
              ...contextLines,
              ...(contextLines.length > 0 ? [""] : []),
              args.instruction,
              "",
              "请在主对话里直接回复/处理。如果涉及这个画布项目（建卡、改卡、整理资产），用该 Space 的 artifact 动作操作（slug 同上，boardId 见上），做完告诉用户结果；不要让用户再重复一遍。",
            ].join("\n")
          : [
        `[画布发图] 用户在「无限画布工作台」（Space slug: wu-xian-hua-bu-gong-zuo-tai）的项目「${boardName}」（boardId=${args.boardId}）里选中了 ${picked.length} 张图，图片作为引用出现在「与 AI 对话」输入框里，用户打字后一起发送。这是用户主动把图发进主对话让你改图，不用再下载上传，也不要再问用户要不要发送。`,
        "",
        "选中的卡片：",
        ...cardLines,
        "",
        args.instruction
          ? `用户随图写的要求：${args.instruction}`
          : "用户没有随图写要求，会在对话里接着打字说想怎么改。",
        "",
        "请这样处理：",
        "1. 先在主对话里简短回复用户，确认收到哪几张图（带卡片名），让用户知道图已经到了对话里。" +
          (args.instruction
            ? "然后直接按上面的要求处理。"
            : "然后问用户想怎么改（比如换表情、加字幕、换背景），不要自行改图，等用户回复。"),
        "2. 需要看原图时：用 artifact 动作 getBoard（slug 同上，boardId 见上）按 nodeId 找到这张卡的 imageBlobKey，再从该 Space 的 blobs 存储取原图文件查看/编辑。不要凭卡片名猜图的内容。",
        "3. 改图时遵守用户对这个角色/项目的既有约定（记忆里有的话）。改好的新图放回画布：在同一项目用 createNode 新建一张图片卡（放在原卡右侧附近，坐标参考上面给的位置），再用 uploadImage 把新图传到新卡上；不要覆盖原卡。标题用「原卡名 · 改动说明」。",
        "4. 做完在对话里告诉用户新卡的标题，让他回画布查看；没做完或做不到就直说原因。",
            ].join("\n");
      const sent = await ctx.agent.spawnTask(message, { allowParallel: true });
      if (!sent.ok) throw new Error("没能发到对话，请再试一次。");
      await logActivity(ctx, args.boardId, "发到对话",
        (picked.length > 0 ? `${picked.length} 张图：${titles.join("、")}`
          : args.instruction).slice(0, 200));
      return { ok: true, count: picked.length, titles, reply: "", engine: "内置模型", fellBack, fellBackReason };
    },
  }),
};
