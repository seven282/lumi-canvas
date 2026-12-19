// Component engineering (v1.0.0): ai actions, split verbatim
// from server/src/actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { defineAction, z } from "@hatch/space-sdk";
import { eq, inArray } from "drizzle-orm";
import * as schema from "../schema";
import { buildUiDesign, uiDesignPrompt, uiFrameOf, uiPlanSchema, uiThemeKeyOf, uiThemeOf, UI_FRAMES, type UiFrame } from "../ui-design-build";
import { parseData } from "../core";
import { type NodeRow, getNodeRow, KIND_LABELS, boardNameOf, logActivity, enforceRateLimit } from "../shared";
import { idSchema, optionalIdSchema, optionalBoardNameSchema, instructionSchema, longTextSchema } from "../validation";

export const aiActions = {
  aiAssist: defineAction({
    description:
      "AI 助手进画布：选中卡片改提示词、想台词、拆镜头或直接提问，结果返回草稿供用户写回卡片。",
    request: z.object({
      nodeId: idSchema,
      mode: z.enum(["rewrite-prompt", "dialogue", "split-shots", "ask"]),
      instruction: instructionSchema,
    }),
    response: z.object({
      text: z.string(),
      shots: z.array(
        z.object({
          title: z.string(),
          scene: z.string(),
          action: z.string(),
          camera: z.string(),
          dialogue: z.string(),
          duration: z.string(),
          shotSize: z.string(),
          angle: z.string(),
          lighting: z.string(),
          beats: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      await enforceRateLimit(ctx, "ai", "aiAssist", node.boardId);
      const d = parseData(node.data);
      const db = ctx.db<typeof schema>();
      const boardEdges = await db
        .select()
        .from(schema.edges)
        .where(eq(schema.edges.boardId, node.boardId));
      const linkedIds = new Set<number>();
      for (const e of boardEdges) {
        if (e.fromId === node.id) linkedIds.add(e.toId);
        if (e.toId === node.id) linkedIds.add(e.fromId);
      }
      const linked =
        linkedIds.size > 0
          ? await db
              .select()
              .from(schema.nodes)
              .where(inArray(schema.nodes.id, [...linkedIds]))
          : [];
      const skipKeys = new Set([
        "locked", "favorite", "pinned", "coverNodeId", "tags",
        "slotFront", "slotSide", "slotBack", "slotExpressions",
        "firstFrameId", "lastFrameId", "generatedFrom", "annotations", "uiDesign", "layers", "layerOrder",
      ]);
      const fieldLines = Object.entries(d)
        .filter(([k, v]) => v.trim() && !skipKeys.has(k))
        .map(([k, v]) => `- ${k}：${v.slice(0, 600)}`);
      const context = [
        `卡片类型：${KIND_LABELS[node.kind] ?? node.kind}`,
        `卡片名称：${node.title || "未命名"}`,
        ...(fieldLines.length > 0 ? ["卡片内容：", ...fieldLines] : ["卡片内容：（还空着）"]),
        ...(linked.length > 0
          ? [
              "连线关联的卡片：",
              ...linked.map((n) => {
                const ld = parseData(n.data);
                const bits = [
                  ld.prompt, ld.appearance, ld.scene, ld.action, ld.text,
                ]
                  .map((v) => (v ?? "").trim())
                  .filter(Boolean)
                  .join("；")
                  .slice(0, 300);
                return `- ${KIND_LABELS[n.kind] ?? n.kind}「${n.title || "未命名"}」${bits ? `：${bits}` : ""}`;
              }),
            ]
          : []),
      ].join("\n");
      const modeGuide: Record<typeof args.mode, string> = {
        "rewrite-prompt":
          node.kind === "note" || node.kind === "comment"
            ? "把这张卡的文字改写得更清楚、更具体，保留原意和语气。text 只放改写后的正文，不要解释。shots 返回空数组。"
            : "改写并优化这张卡的生成提示词：人物/镜头/参考图/提示词卡输出一段连贯的英文提示词（保留原设定，补齐构图、光线、质感与一致性约束，结尾带 no text, no watermark）；如果原内容是中文场景描述，先理解再用英文写。text 只放提示词正文，不要解释。shots 返回空数组。",
        dialogue:
          node.kind === "shot"
            ? "为这一镜想台词：贴合场景、动作和出场人物性格，口语化、有记忆点，一到三句。text 格式为「人物名：台词」逐行；没有明确人物就只写台词。不要解释。shots 返回空数组。"
            : "为这个人物想标志性台词：贴合气质与性格，给 3 句不同情绪的口头禅式台词，逐行写。不要解释。shots 返回空数组。",
        "split-shots":
          "把这张卡的内容拆成 3-6 个连续镜头（分镜）：shots 逐个填写 title（镜头名）、scene（场景）、action（动作与表演）、camera（运镜，一镜一个运动，固定机位也要明说）、dialogue（台词，可空，长度要能在时长内说完）、duration（如 5 秒）、shotSize（远景/全景/中景/近景/特写/大特写之一）、angle（机位角度：平视/俯拍/仰拍/过肩/主观视角/鸟瞰之一）、lighting（光线：时间、光源、软硬，如黄昏侧光暖色）、beats（节拍：按秒分段，如 0-2s 推门，2-5s 回头）。相邻镜头运动方向不要无故翻转。text 用一句话概括拆分思路。",
        ask: "结合卡片上下文，直接回答用户的问题，给可执行的建议，不要空话。text 放回答。shots 返回空数组。",
      };
      if (args.mode === "ask" && !args.instruction) {
        throw new Error("先写下想问 AI 的问题。");
      }
      const result = await ctx.inference.complete(
        [
          "你是 AI 视频生成工作台里的助手，正在帮用户打磨画布上的一张卡片。",
          "",
          context,
          "",
          `任务：${modeGuide[args.mode]}`,
          ...(args.instruction
            ? [`用户补充要求：${args.instruction}`]
            : []),
        ].join("\n"),
        {
          schema: z.object({
            text: z.string(),
            shots: z
              .array(
                z.object({
                  title: z.string(),
                  scene: z.string(),
                  action: z.string(),
                  camera: z.string(),
                  dialogue: z.string(),
                  duration: z.string(),
                  shotSize: z.string(),
                  angle: z.string(),
                  lighting: z.string(),
                  beats: z.string(),
                }),
              )
              .max(8),
          }),
          timeout_secs: 120,
        },
      );
      const modeLabel: Record<typeof args.mode, string> = {
        "rewrite-prompt": "AI 改提示词",
        dialogue: "AI 想台词",
        "split-shots": "AI 拆镜头",
        ask: "AI 问答",
      };
      await logActivity(
        ctx,
        node.boardId,
        modeLabel[args.mode],
        `「${node.title || "未命名"}」${args.instruction ? `：${args.instruction.slice(0, 60)}` : ""}`,
      );
      return result;
    },
  }),
  createProjectFromStory: defineAction({
    description:
      "一句话建项目：输入剧情梗概，AI 自动生成人物卡和分镜镜头卡并排好、连好线，新建一个项目。",
    request: z.object({
      story: z.string().trim().min(4).max(2000),
      name: optionalBoardNameSchema,
    }),
    response: z.object({
      id: z.number(),
      name: z.string(),
      nodeCount: z.number(),
    }),
    async handler(ctx, args) {
      await enforceRateLimit(ctx, "ai", "createProjectFromStory", null);
      const plan = await ctx.inference.complete(
        [
          "你是 AI 短剧/视频生成的策划。根据下面的剧情梗概，拆出一套可直接开工的人物资产与分镜：",
          "- name：项目名，简短有记忆点（不超过 12 个字）。",
          "- characters：1-5 个主要人物。name 人物名，role 定位，appearance 外貌（中文，具体到发型、脸型、标志物），outfit 服装，vibe 气质性格，style 画面风格，prompt 英文人物一致性提示词（只写人物本身，结尾带 consistent character design, same face, same outfit），negative 英文负面提示词。",
          "- shots：4-10 个镜头，按剧情顺序。title 如「镜头 01 · 雨夜相遇」，scene 场景，action 动作与表演，camera 运镜（一镜一个运动），dialogue 台词（可空，时长内说得完），sound 音效/配乐，duration 如「5 秒」，shotSize 从远景/全景/中景/近景/特写/大特写里选，angle 机位角度（平视/俯拍/仰拍/过肩/主观视角/鸟瞰），lighting 光线（时间、光源、软硬），beats 节拍（按秒分段），characters 出场人物名数组（必须和 characters 里的 name 完全一致）。",
          "所有人物与镜头都要贴合梗概，不要编造梗概之外的重大剧情。",
          "",
          `剧情梗概：${args.story}`,
        ].join("\n"),
        {
          schema: z.object({
            name: z.string().min(1),
            characters: z
              .array(
                z.object({
                  name: z.string().min(1),
                  role: z.string(),
                  appearance: z.string(),
                  outfit: z.string(),
                  vibe: z.string(),
                  style: z.string(),
                  prompt: z.string(),
                  negative: z.string(),
                }),
              )
              .min(1)
              .max(6),
            shots: z
              .array(
                z.object({
                  title: z.string().min(1),
                  scene: z.string(),
                  action: z.string(),
                  camera: z.string(),
                  dialogue: z.string(),
                  sound: z.string(),
                  duration: z.string(),
                  shotSize: z.string(),
                  angle: z.string(),
                  lighting: z.string(),
                  beats: z.string(),
                  characters: z.array(z.string()).max(6),
                }),
              )
              .min(1)
              .max(12),
          }),
          timeout_secs: 180,
        },
      );
      const db = ctx.db<typeof schema>();
      const boardName = (args.name || plan.name || "AI 新项目").slice(0, 60);
      const [board] = await db
        .insert(schema.boards)
        .values({ name: boardName })
        .returning();
      if (!board) throw new Error("建项目失败，请再试一次。");
      const colors = ["orange", "rose", "blue", "lime", "violet", "sand"];
      const charIdByName = new Map<string, number>();
      let zTop = 1;
      for (let i = 0; i < plan.characters.length; i++) {
        const c = plan.characters[i];
        if (!c) continue;
        const [row] = await db
          .insert(schema.nodes)
          .values({
            boardId: board.id,
            kind: "character",
            title: c.name.slice(0, 80),
            x: 0,
            y: i * 440,
            w: 272,
            h: 392,
            z: zTop++,
            color: colors[i % colors.length] ?? "orange",
            data: JSON.stringify({
              role: c.role,
              appearance: c.appearance,
              outfit: c.outfit,
              vibe: c.vibe,
              style: c.style,
              prompt: c.prompt,
              negative: c.negative,
            }),
          })
          .returning();
        if (row) charIdByName.set(c.name, row.id);
      }
      const shotIds: number[] = [];
      for (let i = 0; i < plan.shots.length; i++) {
        const shot = plan.shots[i];
        if (!shot) continue;
        const col = i % 3;
        const rowIdx = Math.floor(i / 3);
        const [row] = await db
          .insert(schema.nodes)
          .values({
            boardId: board.id,
            kind: "shot",
            title: shot.title.slice(0, 80),
            x: 420 + col * 336,
            y: rowIdx * 348,
            w: 288,
            h: 300,
            z: zTop++,
            color: "lime",
            data: JSON.stringify({
              seq: String(i + 1),
              shotSize: shot.shotSize,
              scene: shot.scene,
              action: shot.action,
              camera: shot.camera,
              dialogue: shot.dialogue,
              sound: shot.sound,
              duration: shot.duration,
              angle: shot.angle,
              lighting: shot.lighting,
              beats: shot.beats,
            }),
          })
          .returning();
        if (!row) continue;
        shotIds.push(row.id);
        for (const charName of shot.characters) {
          const charId = charIdByName.get(charName);
          if (charId != null) {
            await db.insert(schema.edges).values({
              boardId: board.id,
              fromId: charId,
              toId: row.id,
              label: "出场",
            });
          }
        }
      }
      await db.insert(schema.nodes).values({
        boardId: board.id,
        kind: "note",
        title: "剧情梗概",
        x: 0,
        y: plan.characters.length * 440,
        w: 272,
        h: 220,
        z: zTop++,
        color: "sand",
        data: JSON.stringify({
          text: `${args.story}\n\n（AI 按梗概拆的人物与分镜，逐张检查改好后，人物卡补定妆图、镜头卡点「出图」。）`,
        }),
      });
      const nodeCount = charIdByName.size + shotIds.length + 1;
      await logActivity(
        ctx,
        board.id,
        "一句话建项目",
        `「${boardName}」${plan.characters.length} 个人物、${shotIds.length} 个镜头`,
      );
      ctx.invalidateQueries();
      return { id: board.id, name: boardName, nodeCount };
    },
  }),
  expandPrompt: defineAction({
    description:
      "把人物卡的中文设定扩写成可直接用于视频/图像生成的英文提示词与负面提示词，返回草稿供用户修改。",
    request: z.object({
      name: z.string().max(80).default(""),
      appearance: longTextSchema,
      outfit: longTextSchema,
      vibe: longTextSchema,
      style: z.string().max(200).default(""),
    }),
    response: z.object({ prompt: z.string(), negative: z.string() }),
    async handler(ctx, args) {
      await enforceRateLimit(ctx, "ai", "expandPrompt", null);
      const parts = [
        args.name && `人物名：${args.name}`,
        args.appearance && `外貌：${args.appearance}`,
        args.outfit && `服装与标志物：${args.outfit}`,
        args.vibe && `气质与性格：${args.vibe}`,
        args.style && `画面风格：${args.style}`,
      ].filter(Boolean);
      if (parts.length === 0) {
        throw new Error("先在人物卡里写一点外貌或服装，再让我扩写提示词。");
      }
      const result = await ctx.inference.complete(
        [
          "你是 AI 视频生成的人物资产提示词专家。根据下面的人物设定，写一段英文人物一致性提示词（character consistency prompt），供文生视频/图生视频工具复用：",
          "- prompt：一段连贯的英文描述，依次包含年龄感与体型、发型发色、面部特征、服装与标志物、气质；只写人物本身，不写具体场景和动作；结尾加上 consistent character design, same face, same outfit 之类的一致性约束。不要出现人物姓名。",
          "- negative：英文负面提示词，逗号分隔，覆盖变形的手、额外手指、面部扭曲、换装、换发型、水印、文字等常见问题。",
          "",
          ...parts,
        ].join("\n"),
        {
          schema: z.object({
            prompt: z.string().min(1),
            negative: z.string().min(1),
          }),
        },
      );
      return result;
    },
  }),
  translatePrompt: defineAction({
    description:
      "提示词翻译：把生成提示词在中/英/日/韩之间互译，保留构图、光线、风格等生成术语的准确对应，返回译文草稿供用户替换或复制。",
    request: z.object({
      text: z.string().trim().min(1).max(2000),
      target: z.enum(["en", "zh", "ja", "ko"]).default("en"),
    }),
    response: z.object({ text: z.string(), target: z.string() }),
    async handler(ctx, args) {
      await enforceRateLimit(ctx, "ai", "translatePrompt", null);
      const targetName = { en: "英文", zh: "中文", ja: "日文", ko: "韩文" }[args.target];
      const result = await ctx.inference.complete(
        [
          `把下面这段 AI 图像/视频生成提示词翻译成${targetName}：`,
          "- 只输出译文，不要解释、不要加引号或标题。",
          "- 构图、镜头、光线、画风、材质等生成术语用目标语言里生成模型最常用的说法（如特写=close-up，浅色纯背景=plain light background）。",
          "- 人名、品牌名、模板变量 {{...}} 原样保留；否定词（不要/无/no/without）的意思不能丢。",
          "- 原文的标点分段尽量对应，方便逐句对照修改。",
          "",
          args.text,
        ].join("\n"),
        { schema: z.object({ text: z.string().min(1) }), timeout_secs: 60 },
      );
      return { text: result.text.trim(), target: args.target };
    },
  }),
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
    description:
      "画布「与 AI 对话」输入框发送：选中的图片作为引用和用户的话一起发到主对话，Muse 在对话里收到卡片名和原图位置直接改图，改好的新图放回画布新卡；没引用图片时就是一句普通对话。",
    request: z.object({
      boardId: idSchema,
      nodeIds: z.array(idSchema).max(12).default([]),
      // One selected non-picture card referenced as context.
      contextNodeId: optionalIdSchema,
      instruction: z.string().trim().max(2000).default(""),
    }),
    response: z.object({ ok: z.literal(true), count: z.number(), titles: z.array(z.string()) }),
    async handler(ctx, args): Promise<{ ok: true; count: number; titles: string[] }> {
      await enforceRateLimit(ctx, "ai", "sendToChat", args.boardId);
      const db = ctx.db<typeof schema>();
      const rows =
        args.nodeIds.length > 0
          ? await db
              .select()
              .from(schema.nodes)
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
        const [row] = await db
          .select()
          .from(schema.nodes)
          .where(eq(schema.nodes.id, args.contextNodeId));
        if (row && row.boardId === args.boardId) {
          const data = parseData(row.data);
          const fields = [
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
      const titles = picked.map(
        (r) => r.title || KIND_LABELS[r.kind] || "未命名卡片",
      );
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
      if (!sent.ok) {
        throw new Error("没能发到对话，请再试一次。");
      }
      await logActivity(
        ctx,
        args.boardId,
        "发到对话",
        (picked.length > 0
          ? `${picked.length} 张图：${titles.join("、")}`
          : args.instruction
        ).slice(0, 200),
      );
      return { ok: true, count: picked.length, titles };
    },
  }),
};
