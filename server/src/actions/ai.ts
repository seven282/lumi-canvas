// Component engineering (v1.0.0): ai actions, split verbatim
// from server/src/actions.ts — see docs/COMPONENTS.md. Behaviour unchanged.
import { defineAction, z } from "@hatch/space-sdk";
import { eq, inArray } from "drizzle-orm";
import * as schema from "../schema";
import { clampData, clampTitle, parseData, referenceImageSchema } from "../core";
import { getNodeRow, KIND_LABELS, logActivity, enforceRateLimit, nextBoardId, nextEdgeId, nextNodeId, recordOps } from "../shared";
import type { BatchItem } from "drizzle-orm/batch";
import { idSchema, optionalBoardNameSchema, instructionSchema, longTextSchema } from "../validation";
import { aiUiActions } from "./ai-ui";
import { ByokError, byokErrorCode, callByokChat, extractJsonObject, type ByokErrorCode } from "../ai-byok";
import { isOwnerViewer } from "../viewer-guard";
import { byokPrivileged, byokResolveFn } from "../byok-resolve";
import { renameDigest, renamePlan } from "../ai-rename";

export const aiActions = {
  aiAssist: defineAction({
    privileged: byokPrivileged,
    description:
      "AI 助手进画布：选中卡片改提示词、想台词、拆镜头或直接提问，结果返回草稿供用户写回卡片。",
    request: z.object({
      nodeId: idSchema,
      mode: z.enum(["rewrite-prompt", "dialogue", "split-shots", "ask"]),
      instruction: instructionSchema,
      /** BYOK model config id; null/absent = built-in model. */
      modelId: z.number().int().positive().nullable().default(null),
    }),
    response: z.object({
      text: z.string(),
      /** Which engine answered: 内置模型 or the config name. */
      engine: z.string(),
      /** True when the chosen BYOK model failed and the
       *  built-in model answered instead. */
      fellBack: z.boolean(),
      /** Why the BYOK model failed (null when it answered or
       *  the built-in model was chosen directly). */
      fellBackReason: z
        .enum(["auth", "timeout", "http", "shape", "config-gone"])
        .nullable(),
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
      const prompt = [
        "你是 AI 视频生成工作台里的助手，正在帮用户打磨画布上的一张卡片。",
        "",
        context,
        "",
        `任务：${modeGuide[args.mode]}`,
        ...(args.instruction ? [`用户补充要求：${args.instruction}`] : []),
      ].join("\n");
      const shotField = z.string().max(600);
      const resultSchema = z.object({
        text: z.string().max(20_000),
        shots: z
          .array(
            z.object({
              title: shotField,
              scene: shotField,
              action: shotField,
              camera: shotField,
              dialogue: shotField,
              duration: shotField,
              shotSize: shotField,
              angle: shotField,
              lighting: shotField,
              beats: shotField,
            }),
          )
          .max(8),
      });
      // BYOK (v1.6.39): the chosen own model answers first; any
      // failure (unreachable, bad key, unparsable reply) falls
      // back to the built-in model instead of failing the chat.
      let result: z.infer<typeof resultSchema> | null = null;
      let engine = "内置模型";
      let fellBack = false;
      let fellBackReason: ByokErrorCode | null = null;
      if (args.modelId != null && isOwnerViewer(ctx)) {
        const [config] = await db
          .select()
          .from(schema.aiModels)
          .where(eq(schema.aiModels.id, args.modelId));
        if (config) {
          const started = Date.now();
          try {
            const raw = await callByokChat(
              config,
              `${prompt}\n\n只输出一个 JSON 对象，不要解释、不要代码块：{"text":"…","shots":[{"title":"","scene":"","action":"","camera":"","dialogue":"","duration":"","shotSize":"","angle":"","lighting":"","beats":""}]}（shots 按任务要求填或空数组）`,
              { timeoutMs: 120_000, resolveFn: byokResolveFn(ctx) },
            );
            const parsed = resultSchema.safeParse(extractJsonObject(raw));
            if (!parsed.success)
              throw new ByokError("shape", "模型返回格式不对");
            result = parsed.data;
            engine = config.name || config.model;
          } catch (e) {
            fellBack = true;
            fellBackReason = byokErrorCode(e);
            await recordOps(
              ctx, "error", "ai", "aiAssist", node.boardId,
              `byok-fallback reason=${fellBackReason} status=${e instanceof ByokError ? e.status : 0}`,
              Date.now() - started,
            );
          }
        } else {
          fellBack = true;
          fellBackReason = "config-gone";
        }
      } else if (args.modelId != null) {
        fellBack = true;
        fellBackReason = "auth";
      }
      if (!result) {
        result = await ctx.inference.complete(prompt, {
          schema: resultSchema,
          timeout_secs: 120,
        });
        engine = "内置模型";
      }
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
      return { ...result, engine, fellBack, fellBackReason };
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
      // One batch with pre-assigned ids (fix 7) and every AI
      // field clamped to the payload schema (fix 3): the plan
      // schema sets no length bounds of its own.
      const boardId = await nextBoardId(ctx);
      let nodeId = await nextNodeId(ctx);
      let edgeId = await nextEdgeId(ctx);
      const colors = ["orange", "rose", "blue", "lime", "violet", "sand"];
      const charIdByName = new Map<string, number>();
      let zTop = 1;
      const statements: BatchItem<"sqlite">[] = [
        db.insert(schema.boards).values({ id: boardId, name: boardName }),
      ];
      plan.characters.forEach((c, i) => {
        const id = nodeId++;
        charIdByName.set(c.name, id);
        statements.push(db.insert(schema.nodes).values({
          id, boardId, kind: "character", title: clampTitle(c.name),
          x: 0, y: i * 440, w: 272, h: 392, z: zTop++,
          color: colors[i % colors.length] ?? "orange",
          data: JSON.stringify(clampData({
            role: c.role, appearance: c.appearance, outfit: c.outfit,
            vibe: c.vibe, style: c.style, prompt: c.prompt, negative: c.negative,
          })),
        }));
      });
      const shotIds: number[] = [];
      plan.shots.forEach((shot, i) => {
        const id = nodeId++;
        shotIds.push(id);
        statements.push(db.insert(schema.nodes).values({
          id, boardId, kind: "shot", title: clampTitle(shot.title),
          x: 420 + (i % 3) * 336, y: Math.floor(i / 3) * 348,
          w: 288, h: 300, z: zTop++, color: "lime",
          data: JSON.stringify(clampData({
            seq: String(i + 1), shotSize: shot.shotSize, scene: shot.scene,
            action: shot.action, camera: shot.camera, dialogue: shot.dialogue,
            sound: shot.sound, duration: shot.duration, angle: shot.angle,
            lighting: shot.lighting, beats: shot.beats,
          })),
        }));
        for (const charName of new Set(shot.characters)) {
          const charId = charIdByName.get(charName);
          if (charId != null) {
            statements.push(db.insert(schema.edges).values({
              id: edgeId++, boardId, fromId: charId, toId: id, label: "出场",
            }));
          }
        }
      });
      statements.push(db.insert(schema.nodes).values({
        id: nodeId++, boardId, kind: "note", title: "剧情梗概",
        x: 0, y: plan.characters.length * 440, w: 272, h: 220,
        z: zTop++, color: "sand",
        data: JSON.stringify(clampData({
          text: `${args.story}\n\n（AI 按梗概拆的人物与分镜，逐张检查改好后，人物卡补定妆图、镜头卡点「出图」。）`,
        })),
      }));
      const [first, ...rest] = statements;
      if (first) await db.batch([first, ...rest]);
      const nodeCount = charIdByName.size + shotIds.length + 1;
      await logActivity(ctx, boardId, "一句话建项目",
        `「${boardName}」${plan.characters.length} 个人物、${shotIds.length} 个镜头`);
      ctx.invalidateQueries();
      return { id: boardId, name: boardName, nodeCount };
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
  reversePrompt: defineAction({
    description:
      "提示词反推：看一张卡片的图片，反推出可复现同款画面的英文提示词、中文说明、负面提示词和风格标签，返回草稿供用户复制、存为提示词卡或写回本卡。",
    request: z.object({
      nodeId: idSchema,
      image: referenceImageSchema,
    }),
    response: z.object({
      promptEn: z.string(),
      promptZh: z.string(),
      negative: z.string(),
      styleTags: z.array(z.string()),
    }),
    async handler(ctx, args) {
      const node = await getNodeRow(ctx, args.nodeId);
      await enforceRateLimit(ctx, "ai", "reversePrompt", node.boardId);
      if (!node.imageBlobKey || node.kind === "audio" || node.kind === "lottie") {
        throw new Error("这张卡还没有图片，先放一张图再反推提示词。");
      }
      const result = await ctx.inference.complete(
        [
          "You are reverse-engineering an image-generation prompt from this picture, so the user can reproduce the same look in an image/video generator.",
          "- promptEn: one dense English prompt covering, in order: subject and identity traits (species/type, proportions, face, hair/ears/horns, outfit, accessories, colours and markings), pose and expression, scene and background, composition and camera angle, lighting, art style and rendering quality. End with: no text, no watermark. Under 160 words, comma-separated phrases where natural.",
          "- promptZh: a concise Chinese summary of the same picture (主体、姿势、场景、构图、光线、画风），两三句。",
          "- negative: English negative prompt, comma-separated, covering the defects this kind of image usually risks (deformed hands, extra fingers, distorted face, blurry, watermark, text, low quality) plus anything that would break this subject's design.",
          "- styleTags: 3-6 short style labels in Chinese (e.g. 皮克斯3D、治愈系、纯色背景、特写）, each under 8 characters.",
          "Describe only what is actually visible; do not invent text, logos, or background details that are not there. Numbered orange circles, if present, are user annotations — never describe them.",
          ...(node.title ? [`The card is titled: ${node.title.slice(0, 60)}`] : []),
        ].join("\n"),
        {
          schema: z.object({
            promptEn: z.string().min(10).max(1600),
            promptZh: z.string().min(2).max(800),
            negative: z.string().min(2).max(600),
            styleTags: z.array(z.string().max(24)).max(8),
          }),
          images: [
            {
              dataBase64: args.image.dataBase64,
              mimeType: args.image.mimeType,
              filename: "reverse.jpg",
              caption: node.title || "image to reverse-engineer",
            },
          ],
          timeout_secs: 90,
        },
      );
      await logActivity(
        ctx,
        node.boardId,
        "提示词反推",
        `「${node.title || "未命名"}」反推出英文提示词与风格标签`,
      );
      return result;
    },
  }),
  aiRenameCards: defineAction({
    description:
      "AI 批量重命名：按每张卡已写的内容给所选卡片起简短好认的名字，返回预览清单供用户确认后应用，不直接改名。",
    request: z.object({
      ids: z.array(idSchema).min(1).max(30),
    }),
    response: z.object({
      plan: z.array(
        z.object({ id: z.number(), from: z.string(), to: z.string() }),
      ),
    }),
    async handler(ctx, args) {
      await enforceRateLimit(ctx, "ai", "aiRenameCards", null);
      const rows = await ctx
        .db<typeof schema>()
        .select()
        .from(schema.nodes)
        .where(inArray(schema.nodes.id, args.ids));
      if (rows.length === 0) throw new Error("所选卡片不存在了，刷新后再试。");
      const order = new Map(args.ids.map((id, i) => [id, i]));
      const candidates = rows
        .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
        .map((row) => ({
          id: row.id,
          kind: row.kind,
          title: row.title,
          digest: renameDigest(row.kind, row.title, parseData(row.data)),
        }));
      const result = await ctx.inference.complete(
        [
          "你是画布资产整理助手。给下面每张卡片起一个简短、好认、能区分彼此的中文名字：",
          "- 4-14 个字，点明主体+场景/动作/用途，如「小鹿挥手定稿」「夜景森林镜头」；不要编号、不要引号、不要「卡片/图片」这类空词。",
          "- 只用卡片已写的内容取名，不编造没写的主体或场景；内容太少就按类型和现名润色。",
          "- 已经起得很好的名字原样返回，不要为了改而改。",
          "- names 与输入一一对应，id 原样带回。",
          "",
          ...candidates.map((c) => `- id=${c.id} ${c.digest}`),
        ].join("\n"),
        {
          schema: z.object({
            names: z
              .array(z.object({ id: z.number(), name: z.string().max(80) }))
              .max(30),
          }),
          timeout_secs: 60,
        },
      );
      return { plan: renamePlan(candidates, result.names) };
    },
  }),
  ...aiUiActions,
};
