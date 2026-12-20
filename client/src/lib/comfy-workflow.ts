// ComfyUI workflow JSON export built from the board's adapter cards.
import { clamp, sanitizeFileBase } from "./primitives";
import type { CanvasEdge, CanvasNode, Kind } from "./types";

// ---- ComfyUI workflow export ----
// Builds a standard ComfyUI workflow JSON (the format ComfyUI itself
// saves and can re-open by dragging the file in): checkpoint + prompts,
// then each IP-Adapter / InstantID canvas node chained left-to-right
// into KSampler -> VAE Decode -> Save Image. Node types and widget
// order follow the cubiq ComfyUI_IPAdapter_plus / ComfyUI_InstantID
// packs, which must be installed in the user's ComfyUI.
export type ComfyWidgetValue = string | number | boolean;
export interface ComfyInput {
  name: string;
  type: string;
  link: number | null;
}
export interface ComfyOutput {
  name: string;
  type: string;
  links: number[] | null;
}
export interface ComfyNode {
  id: number;
  type: string;
  pos: [number, number];
  size: [number, number];
  flags: Record<string, never>;
  order: number;
  mode: number;
  inputs: ComfyInput[];
  outputs: ComfyOutput[];
  properties: Record<string, string>;
  widgets_values: ComfyWidgetValue[];
  title?: string;
}

export function numVal(raw: string | undefined, fallback: number, min: number, max: number): number {
  const text = (raw ?? "").trim();
  if (!text) return fallback;
  const v = Number(text);
  if (!Number.isFinite(v)) return fallback;
  return clamp(v, min, max);
}

export function oneOf(raw: string | undefined, options: string[], fallback: string): string {
  const v = (raw ?? "").trim();
  return options.includes(v) ? v : fallback;
}


export function buildComfyWorkflow(
  boardName: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
): Record<string, unknown> {
  const comfyNodes: ComfyNode[] = [];
  const links: [number, number, number, number, number, string][] = [];
  let nextNodeId = 1;
  let nextLinkId = 1;
  let order = 0;

  const addNode = (
    type: string,
    pos: [number, number],
    size: [number, number],
    inputs: { name: string; type: string }[],
    outputs: { name: string; type: string }[],
    widgets: ComfyWidgetValue[],
    title?: string,
  ): number => {
    const id = nextNodeId++;
    comfyNodes.push({
      id,
      type,
      pos,
      size,
      flags: {},
      order: order++,
      mode: 0,
      inputs: inputs.map((i) => ({ ...i, link: null })),
      outputs: outputs.map((o) => ({ ...o, links: null })),
      properties: { "Node name for S&R": type },
      widgets_values: widgets,
      ...(title ? { title } : {}),
    });
    return id;
  };

  const link = (
    fromId: number,
    fromSlot: number,
    toId: number,
    toInput: string,
    type: string,
  ) => {
    const from = comfyNodes.find((n) => n.id === fromId);
    const to = comfyNodes.find((n) => n.id === toId);
    if (!from || !to) return;
    const toSlot = to.inputs.findIndex((i) => i.name === toInput);
    const out = from.outputs[fromSlot];
    const input = to.inputs[toSlot];
    if (toSlot < 0 || !out || !input) return;
    const id = nextLinkId++;
    input.link = id;
    out.links = [...(out.links ?? []), id];
    links.push([id, fromId, fromSlot, toId, toSlot, type]);
  };

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const neighborsOf = (id: number): CanvasNode[] => {
    const ids = new Set<number>();
    for (const e of edges) {
      if (e.fromId === id) ids.add(e.toId);
      if (e.toId === id) ids.add(e.fromId);
    }
    return [...ids]
      .map((n) => byId.get(n))
      .filter((n): n is CanvasNode => n != null);
  };

  const adapters = nodes
    .filter((n) => n.kind === "ipadapter" || n.kind === "instantid")
    .sort((a, b) => a.x - b.x || a.y - b.y);
  const hasInstantId = adapters.some((n) => n.kind === "instantid");

  // Prompts: prefer cards wired to an adapter node; fall back to the
  // whole canvas so an unconnected board still exports something usable.
  const linkedIds = new Set<number>();
  for (const a of adapters) for (const n of neighborsOf(a.id)) linkedIds.add(n.id);
  const pickKind = (kind: Kind): CanvasNode[] => {
    const linked = nodes.filter((n) => n.kind === kind && linkedIds.has(n.id));
    return linked.length > 0 ? linked : nodes.filter((n) => n.kind === kind);
  };
  const chars = pickKind("character");
  const promptCards = pickKind("prompt");
  const shots = pickKind("shot");
  const dedupe = (parts: string[]): string[] => [...new Set(parts.filter(Boolean))];
  const positive = dedupe([
    ...chars.map(
      (c) =>
        (c.data.prompt ?? "").trim() ||
        [c.data.appearance, c.data.outfit, c.data.vibe, c.data.style]
          .map((s) => (s ?? "").trim())
          .filter(Boolean)
          .join(", "),
    ),
    ...promptCards.map((p) => (p.data.prompt ?? "").trim()),
    ...shots.map(
      (s) =>
        (s.data.prompt ?? "").trim() ||
        [s.data.scene, s.data.action, s.data.camera]
          .map((v) => (v ?? "").trim())
          .filter(Boolean)
          .join(", "),
    ),
  ]).join(", ");
  const negative =
    dedupe([
      ...chars.map((c) => (c.data.negative ?? "").trim()),
      ...promptCards.map((p) => (p.data.negative ?? "").trim()),
    ]).join(", ") || "deformed hands, extra fingers, blurry, watermark, text";

  const firstField = (key: string): string =>
    adapters.map((a) => (a.data[key] ?? "").trim()).find(Boolean) ?? "";
  const checkpoint = firstField("checkpoint") || "sd_xl_base_1.0.safetensors";
  const seed = Math.round(numVal(firstField("seed"), 42, 0, 2 ** 31 - 1));
  const steps = Math.round(numVal(firstField("steps"), 30, 1, 150));
  const cfgRaw = firstField("cfg");
  const cfg = cfgRaw ? numVal(cfgRaw, 7, 0, 30) : hasInstantId ? 4.5 : 7;
  const latentSize = hasInstantId ? 1016 : 1024;

  const imageNameFor = (adapter: CanvasNode): string => {
    const explicit = (adapter.data.imageName ?? "").trim();
    if (explicit) return explicit;
    const source =
      neighborsOf(adapter.id).find(
        (n) => (n.kind === "character" || n.kind === "image") && n.title.trim(),
      )?.title ?? adapter.title;
    return `${sanitizeFileBase(source, "reference")}.png`;
  };

  // Instructions ride along inside the workflow as a Markdown note.
  const noteLines = [
    `# ${boardName || "未命名项目"} · ComfyUI 工作流`,
    "",
    "由无限画布工作台导出，拖进 ComfyUI 即可导入。",
    "",
    "## 导入前准备",
    ...(adapters.some((a) => a.kind === "ipadapter")
      ? [
          "- IP-Adapter 需要在 ComfyUI 里安装 **ComfyUI_IPAdapter_plus** 插件，模型放 `models/ipadapter`，CLIP Vision 放 `models/clip_vision`，文件名按插件 README 命名。",
        ]
      : []),
    ...(hasInstantId
      ? [
          "- InstantID 需要安装 **ComfyUI_InstantID** 插件（仅 SDXL）：主模型放 `models/instantid`，IdentityNet 放 `models/controlnet`，InsightFace 的 antelopev2 放 `models/insightface/models/antelopev2`。",
          "- InstantID 的 CFG 建议 4–5，尺寸用 1016×1016 避开水印纹理（本工作流已设好）。",
        ]
      : []),
    `- 底模节点当前填的是 \`${checkpoint}\`，请改成你 \`models/checkpoints\` 里实际的 SDXL 底模。`,
    "- 每个 Load Image 节点填的是参考图文件名：把参考图放进 ComfyUI 的 `input` 目录并同名，或导入后在节点上重选图片。",
    "",
    "## 本工作流包含",
    ...(chars.length
      ? [`- 人物：${chars.map((c) => c.title || "未命名").join("、")}`]
      : []),
    ...adapters.map(
      (a) =>
        `- ${a.kind === "ipadapter" ? "IP-Adapter" : "InstantID"}「${a.title || "未命名"}」→ 参考图 \`${imageNameFor(a)}\``,
    ),
    ...(adapters.length === 0
      ? ["- 还没有 IP-Adapter / InstantID 节点，这是一条基础文生图管线；回画布加节点后再导出即可串上。"]
      : []),
  ];
  addNode("MarkdownNote", [40, -320], [820, 260], [], [], [noteLines.join("\n")], "使用说明");

  const ckptId = addNode(
    "CheckpointLoaderSimple",
    [40, 40],
    [340, 110],
    [],
    [
      { name: "MODEL", type: "MODEL" },
      { name: "CLIP", type: "CLIP" },
      { name: "VAE", type: "VAE" },
    ],
    [checkpoint],
    "底模（改成你的 SDXL checkpoint）",
  );
  const posId = addNode(
    "CLIPTextEncode",
    [40, 220],
    [400, 190],
    [{ name: "clip", type: "CLIP" }],
    [{ name: "CONDITIONING", type: "CONDITIONING" }],
    [positive],
    "正向提示词",
  );
  const negId = addNode(
    "CLIPTextEncode",
    [40, 460],
    [400, 160],
    [{ name: "clip", type: "CLIP" }],
    [{ name: "CONDITIONING", type: "CONDITIONING" }],
    [negative],
    "负向提示词",
  );
  const latentId = addNode(
    "EmptyLatentImage",
    [40, 680],
    [320, 110],
    [],
    [{ name: "LATENT", type: "LATENT" }],
    [latentSize, latentSize, 1],
  );
  link(ckptId, 1, posId, "clip", "CLIP");
  link(ckptId, 1, negId, "clip", "CLIP");

  // Chain adapters left-to-right as arranged on the canvas. Each one
  // transforms the model (InstantID also rewrites conditioning).
  let modelFrom: [number, number] = [ckptId, 0];
  let positiveFrom: [number, number] = [posId, 0];
  let negativeFrom: [number, number] = [negId, 0];

  adapters.forEach((adapter, i) => {
    const x = 540 + i * 480;
    const d = adapter.data;
    const loadImage = (y: number, title: string): number =>
      addNode(
        "LoadImage",
        [x, y],
        [340, 110],
        [],
        [
          { name: "IMAGE", type: "IMAGE" },
          { name: "MASK", type: "MASK" },
        ],
        [imageNameFor(adapter), "image"],
        title,
      );

    if (adapter.kind === "ipadapter") {
      const loaderId = addNode(
        "IPAdapterUnifiedLoader",
        [x, 560],
        [340, 110],
        [{ name: "model", type: "MODEL" }],
        [
          { name: "MODEL", type: "MODEL" },
          { name: "IPADAPTER", type: "IPADAPTER" },
        ],
        [
          oneOf(
            d.preset,
            [
              "LIGHT - SD1.5 only (low strength)",
              "STANDARD (medium strength)",
              "VIT-G (medium strength)",
              "PLUS (high strength)",
              "PLUS FACE (portraits)",
              "FULL FACE - SD1.5 only (portraits stronger)",
            ],
            "PLUS (high strength)",
          ),
        ],
        "IP-Adapter 模型加载",
      );
      const imageId = loadImage(720, `参考图：${adapter.title || "IP-Adapter"}`);
      const applyId = addNode(
        "IPAdapterAdvanced",
        [x, 180],
        [360, 320],
        [
          { name: "model", type: "MODEL" },
          { name: "ipadapter", type: "IPADAPTER" },
          { name: "image", type: "IMAGE" },
        ],
        [{ name: "MODEL", type: "MODEL" }],
        [
          numVal(d.weight, 0.8, -1, 5),
          oneOf(
            d.weightType,
            [
              "linear",
              "ease in",
              "ease out",
              "ease in-out",
              "reverse in-out",
              "weak input",
              "weak output",
              "weak middle",
              "strong middle",
              "style transfer",
              "composition",
              "strong style transfer",
              "style and composition",
              "style transfer precise",
              "composition precise",
            ],
            "linear",
          ),
          oneOf(
            d.combineEmbeds,
            ["concat", "add", "subtract", "average", "norm average"],
            "concat",
          ),
          numVal(d.startAt, 0, 0, 1),
          numVal(d.endAt, 1, 0, 1),
          oneOf(
            d.embedsScaling,
            ["V only", "K+V", "K+V w/ C penalty", "K+mean(V) w/ C penalty"],
            "V only",
          ),
        ],
        adapter.title || "IP-Adapter",
      );
      link(modelFrom[0], modelFrom[1], loaderId, "model", "MODEL");
      link(loaderId, 0, applyId, "model", "MODEL");
      link(loaderId, 1, applyId, "ipadapter", "IPADAPTER");
      link(imageId, 0, applyId, "image", "IMAGE");
      modelFrom = [applyId, 0];
    } else {
      const modelLoaderId = addNode(
        "InstantIDModelLoader",
        [x, 560],
        [340, 90],
        [],
        [{ name: "INSTANTID", type: "INSTANTID" }],
        [(d.modelFile ?? "").trim() || "ip-adapter.bin"],
        "InstantID 主模型",
      );
      const faceId = addNode(
        "InstantIDFaceAnalysis",
        [x, 680],
        [340, 90],
        [],
        [{ name: "FACEANALYSIS", type: "FACEANALYSIS" }],
        [oneOf(d.provider, ["CPU", "CUDA", "ROCM", "CoreML"], "CUDA")],
        "人脸分析（antelopev2）",
      );
      const cnId = addNode(
        "ControlNetLoader",
        [x, 800],
        [340, 90],
        [],
        [{ name: "CONTROL_NET", type: "CONTROL_NET" }],
        [(d.controlNetFile ?? "").trim() || "diffusion_pytorch_model.safetensors"],
        "IdentityNet（ControlNet）",
      );
      const imageId = loadImage(920, `人脸参考图：${adapter.title || "InstantID"}`);
      const applyId = addNode(
        "ApplyInstantIDAdvanced",
        [x, 180],
        [360, 330],
        [
          { name: "instantid", type: "INSTANTID" },
          { name: "insightface", type: "FACEANALYSIS" },
          { name: "control_net", type: "CONTROL_NET" },
          { name: "image", type: "IMAGE" },
          { name: "model", type: "MODEL" },
          { name: "positive", type: "CONDITIONING" },
          { name: "negative", type: "CONDITIONING" },
        ],
        [
          { name: "MODEL", type: "MODEL" },
          { name: "positive", type: "CONDITIONING" },
          { name: "negative", type: "CONDITIONING" },
        ],
        [
          numVal(d.ipWeight, 0.8, 0, 3),
          numVal(d.cnStrength, 0.8, 0, 10),
          numVal(d.startAt, 0, 0, 1),
          numVal(d.endAt, 1, 0, 1),
          numVal(d.noise, 0.35, 0, 1),
          oneOf(d.combineEmbeds, ["average", "norm average", "concat"], "average"),
        ],
        adapter.title || "InstantID",
      );
      link(modelLoaderId, 0, applyId, "instantid", "INSTANTID");
      link(faceId, 0, applyId, "insightface", "FACEANALYSIS");
      link(cnId, 0, applyId, "control_net", "CONTROL_NET");
      link(imageId, 0, applyId, "image", "IMAGE");
      link(modelFrom[0], modelFrom[1], applyId, "model", "MODEL");
      link(positiveFrom[0], positiveFrom[1], applyId, "positive", "CONDITIONING");
      link(negativeFrom[0], negativeFrom[1], applyId, "negative", "CONDITIONING");
      modelFrom = [applyId, 0];
      positiveFrom = [applyId, 1];
      negativeFrom = [applyId, 2];
    }
  });

  const samplerX = 540 + adapters.length * 480;
  const samplerId = addNode(
    "KSampler",
    [samplerX, 180],
    [340, 330],
    [
      { name: "model", type: "MODEL" },
      { name: "positive", type: "CONDITIONING" },
      { name: "negative", type: "CONDITIONING" },
      { name: "latent_image", type: "LATENT" },
    ],
    [{ name: "LATENT", type: "LATENT" }],
    [seed, "fixed", steps, cfg, "dpmpp_2m", "karras", 1],
    "采样器",
  );
  const decodeId = addNode(
    "VAEDecode",
    [samplerX + 420, 180],
    [300, 110],
    [
      { name: "samples", type: "LATENT" },
      { name: "vae", type: "VAE" },
    ],
    [{ name: "IMAGE", type: "IMAGE" }],
    [],
  );
  const saveId = addNode(
    "SaveImage",
    [samplerX + 800, 180],
    [340, 300],
    [{ name: "images", type: "IMAGE" }],
    [],
    [sanitizeFileBase(boardName, "canvas")],
    "保存图片",
  );
  link(modelFrom[0], modelFrom[1], samplerId, "model", "MODEL");
  link(positiveFrom[0], positiveFrom[1], samplerId, "positive", "CONDITIONING");
  link(negativeFrom[0], negativeFrom[1], samplerId, "negative", "CONDITIONING");
  link(latentId, 0, samplerId, "latent_image", "LATENT");
  link(samplerId, 0, decodeId, "samples", "LATENT");
  link(ckptId, 2, decodeId, "vae", "VAE");
  link(decodeId, 0, saveId, "images", "IMAGE");

  return {
    last_node_id: nextNodeId - 1,
    last_link_id: nextLinkId - 1,
    nodes: comfyNodes,
    links,
    groups: [],
    config: {},
    extra: { ds: { scale: 0.75, offset: [20, 340] } },
    version: 0.4,
  };
}

// ---- Saving an export where the user chooses ----
// Chromium (Chrome / Edge / the Windows desktop app) offers the
// system save dialog via showSaveFilePicker: the user picks the
// folder and can rename the file, and the dialog reopens in the
// last folder used (the picker `id`). The picker must be called
// during the click (transient activation), so exports that take a
// while to prepare request the save target FIRST and write the
// finished blob into it afterwards. Where the picker doesn't exist
// (Firefox / Safari / some WebViews) or the shell refuses it, fall
// back to a plain browser download into the default download
// folder — and the toast says which happened, with the filename,
// so the file is never "downloaded to nowhere". Cancelling the
