// Lottie support （对齐 Figma 插件 / 剪映 / AE Bodymovin 的通行做法）:
// import a Lottie JSON onto a canvas card and play it with the
// official lottie-web player; turn a picture-animation preset into
// a real Lottie file (image asset + keyframed transform, the same
// shape Bodymovin exports); and hand exported UI code a player
// reference so a Lottie placeholder actually plays.
//
// Pure logic only — the player component lives in App.tsx, file
// storage in server actions. Everything here is unit-tested in
// tests/lottie.test.ts.

import {
animPresetOf,
animProgressAt,
animTransform,
exportDurationSec,
type AnimSettings,
} from "./animation";

/** Pinned lottie-web player for exported HTML (single-file pages
 *  reference the player instead of inlining 300KB of JS; the
 *  animation JSON itself is embedded or shipped beside the page). */
export const LOTTIE_PLAYER_CDN =
  "https://cdnjs.cloudflare.com/ajax/libs/bodymovin/5.12.2/lottie.min.js";

export interface LottieMeta {
  name: string;
  /** Frames per second. */
  fr: number;
  /** In / out frame. */
  ip: number;
  op: number;
  w: number;
  h: number;
  durationSec: number;
  layerCount: number;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function posNum(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0;
}

/** Validate a parsed value as a Lottie animation. The required
 *  fields are the ones every Bodymovin / LottieFiles export has:
 *  version, frame rate, in/out frames, stage size and layers.
 *  Returns null for anything else (project JSON, design.json…). */
export function lottieMetaOf(value: unknown): LottieMeta | null {
  if (!isRecord(value)) return null;
  const fr = posNum(value.fr);
  const w = posNum(value.w);
  const h = posNum(value.h);
  const ip = typeof value.ip === "number" && Number.isFinite(value.ip) ? value.ip : NaN;
  const op = typeof value.op === "number" && Number.isFinite(value.op) ? value.op : NaN;
  if (typeof value.v !== "string" || !value.v) return null;
  if (!fr || !w || !h || !Number.isFinite(ip) || !Number.isFinite(op) || op <= ip) {
    return null;
  }
  if (!Array.isArray(value.layers) || value.layers.length === 0) return null;
  return {
    name: typeof value.nm === "string" ? value.nm : "",
    fr,
    ip,
    op,
    w,
    h,
    durationSec: (op - ip) / fr,
    layerCount: value.layers.length,
  };
}

/** Strip Lottie expressions + external asset refs (review 133):
 *  lottie-web EVALUATES the string `x` expression field in the
 *  page context, so an uploaded animation was stored XSS for
 *  whoever opened the board; external asset URLs also phone
 *  home. Expressions are deleted (the keyframed `k` values stay,
 *  so the animation still plays), external assets lose their
 *  u/p reference (embedded data: assets keep working), and the
 *  counts are reported so upload can tell the user. Keyframe
 *  tangent `x` ARRAYS are untouched. Mirrored — keep in sync. */
export function sanitizeLottie(value: unknown): {
  data: unknown; expressions: number; externalAssets: number;
} {
  let expressions = 0, externalAssets = 0, nodes = 0;
  // Fix 264: past depth/node budget, drop subtree (never raw).
  const walk = (v: unknown, depth: number): unknown => {
    if (v == null || typeof v !== "object") return v;
    if (depth > 64 || ++nodes > 200_000) return null;
    if (Array.isArray(v)) return v.map((item) => walk(item, depth + 1));
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (k === "x" && typeof val === "string") { expressions++; continue; }
      out[k] = walk(val, depth + 1);
    }
    return out;
  };
  const data = walk(value, 0) as Record<string, unknown> | null;
  if (data && Array.isArray(data.assets)) {
    for (const asset of data.assets as Record<string, unknown>[]) {
      if (!asset || typeof asset !== "object") continue;
      const p = typeof asset.p === "string" ? asset.p : "";
      const u = typeof asset.u === "string" ? asset.u : "";
      const embedded = p.startsWith("data:");
      if ((u || p) && !embedded) {
        // External file/URL reference: never fetch it at play time.
        externalAssets++;
        asset.u = "";
        asset.p = "";
        asset.e = 0;
      }
    }
  }
  return { data, expressions, externalAssets };
}

export type LottieParseResult =
  | { ok: true; data: Record<string, unknown>; meta: LottieMeta }
  | { ok: false; error: string };

/** Parse + validate Lottie JSON text from a picked / dropped file. */
export function parseLottieJson(text: string): LottieParseResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, error: "这个文件不是有效的 JSON，Lottie 要选 .json 动画文件" };
  }
  const meta = lottieMetaOf(value);
  if (!meta || !isRecord(value)) {
    return {
      ok: false,
      error: "这不是 Lottie 动画文件（缺帧率/图层），请选 AE Bodymovin 或 LottieFiles 导出的 .json",
    };
  }
  // Sanitised copy (review 133): expressions/external assets
  // never reach loadAnimation, even for pre-fix stored files.
  return { ok: true, data: sanitizeLottie(value).data as Record<string, unknown>, meta };
}

// ---- Playback settings (speed / loop), stored in card data -------

export type LottieLoop = "loop" | "pingpong" | "once";

export interface LottieSettings {
  speed: number;
  loop: LottieLoop;
}

export const LOTTIE_SPEEDS = [0.5, 1, 1.5, 2] as const;

export function lottieSettingsOf(data: Record<string, string>): LottieSettings {
  const speedRaw = Number(data.lottieSpeed);
  const speed = (LOTTIE_SPEEDS as readonly number[]).includes(speedRaw)
    ? speedRaw
    : 1;
  const loop: LottieLoop =
    data.lottieLoop === "pingpong" || data.lottieLoop === "once"
      ? data.lottieLoop
      : "loop";
  return { speed, loop };
}

export function lottieSettingsToData(s: LottieSettings): Record<string, string> {
  return { lottieSpeed: String(s.speed), lottieLoop: s.loop };
}

const LOOP_LABEL: Record<LottieLoop, string> = {
  loop: "循环",
  pingpong: "往返",
  once: "单次",
};

/** One-line summary from the meta the server stored on upload. */
export function lottieSummaryOf(data: Record<string, string>): string {
  const dur = Number(data.lottieDuration);
  const fr = Number(data.lottieFr);
  const layers = Number(data.lottieLayers);
  const s = lottieSettingsOf(data);
  if (!data.fileName && !(Number.isFinite(dur) && dur > 0)) {
    return "Lottie · 还没上传动画文件";
  }
  const bits = [
    "Lottie",
    Number.isFinite(dur) && dur > 0 ? `${Math.round(dur * 10) / 10}秒` : "",
    Number.isFinite(fr) && fr > 0 ? `${Math.round(fr)}fps` : "",
    Number.isFinite(layers) && layers > 0 ? `${Math.round(layers)} 图层` : "",
    `${s.speed}× · ${LOOP_LABEL[s.loop]}`,
  ].filter(Boolean);
  return bits.join(" · ");
}

// ---- Picture animation preset -> Lottie JSON ----------------------
// One embedded image asset + one image layer whose transform is
// keyframed by sampling the same preset math the GIF exporter
// uses, so the Lottie file moves exactly like the preview. Frame
// rate 30 (AE default); keyframes are sampled densely enough that
// linear interpolation between them is indistinguishable.

type Keyframe = {
  t: number;
  s: number[];
  i?: { x: number[]; y: number[] };
  o?: { x: number[]; y: number[] };
};

function keyframed(values: { t: number; s: number[] }[]): { a: 1; k: Keyframe[] } {
  const dims = values[0]?.s.length ?? 1;
  const lin = (v: number) => Array.from({ length: dims }, () => v);
  return {
    a: 1,
    k: values.map((v, idx) =>
      idx === values.length - 1
        ? { t: v.t, s: v.s }
        : {
            t: v.t,
            s: v.s,
            // Near-linear easing handles: the motion curve already
            // lives in the sampled values themselves.
            o: { x: lin(0.167), y: lin(0.167) },
            i: { x: lin(0.833), y: lin(0.833) },
          },
    ),
  };
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

export function buildImageLottie(
  settings: AnimSettings,
  opts: { name: string; imageDataUri: string; imageW: number; imageH: number },
): Record<string, unknown> {
  const fps = 30;
  const periodSec = Math.max(0.1, exportDurationSec(settings, "gif"));
  const totalFrames = Math.max(2, Math.round(periodSec * fps));
  // Sample at most ~90 keyframes; short cycles keyframe every frame.
  const step = Math.max(1, Math.ceil(totalFrames / 90));
  const times: number[] = [];
  for (let f = 0; f < totalFrames; f += step) times.push(f);
  if (times[times.length - 1] !== totalFrames) times.push(totalFrames);

  const preset = animPresetOf(settings.preset);
  // Same fit as the canvas/GIF renderer: camera moves overscan so
  // pan/zoom never reveals an edge; sticker moves keep a margin.
  const fit =
    preset.fit === "camera" ? 1.12 : settings.preset === "spin" ? 0.82 : 0.94;
  const W = Math.max(2, Math.round(opts.imageW));
  const H = Math.max(2, Math.round(opts.imageH));

  const pos: { t: number; s: number[] }[] = [];
  const scale: { t: number; s: number[] }[] = [];
  const rotate: { t: number; s: number[] }[] = [];
  const opacity: { t: number; s: number[] }[] = [];
  for (const f of times) {
    const elapsed = (f / totalFrames) * periodSec;
    // At the wrap frame of a looping preset the transform must be
    // back at the start value, which animProgressAt gives for
    // elapsed == period only via the modulo; sample just inside.
    const progress = animProgressAt(
      settings.loop === "loop" && f === totalFrames
        ? periodSec - 1e-6
        : elapsed,
      settings,
    );
    const tr = animTransform(
      settings.preset,
      progress,
      settings.intensity,
      settings.easing,
    );
    pos.push({
      t: f,
      s: [round3(W / 2 + tr.tx * W), round3(H / 2 + tr.ty * H), 0],
    });
    scale.push({
      t: f,
      s: [round3(tr.scaleX * fit * 100), round3(tr.scaleY * fit * 100), 100],
    });
    rotate.push({ t: f, s: [round3(tr.rotateDeg)] });
    opacity.push({ t: f, s: [round3(tr.opacity * 100)] });
  }

  return {
    v: "5.7.4",
    fr: fps,
    ip: 0,
    op: totalFrames,
    w: W,
    h: H,
    nm: opts.name || "图片动画",
    ddd: 0,
    assets: [
      { id: "image_0", w: W, h: H, u: "", p: opts.imageDataUri, e: 1 },
    ],
    layers: [
      {
        ddd: 0,
        ind: 1,
        ty: 2, // image layer
        nm: opts.name || "图片",
        refId: "image_0",
        sr: 1,
        ks: {
          o: keyframed(opacity),
          r: keyframed(rotate),
          p: keyframed(pos),
          a: { a: 0, k: [W / 2, H / 2, 0] },
          s: keyframed(scale),
        },
        ao: 0,
        ip: 0,
        op: totalFrames,
        st: 0,
        bm: 0,
      },
    ],
    markers: [],
  };
}

// ---- Placeholder animation for exported UI code -------------------
// A small bouncing-dot Lottie shipped beside exported UI code that
// contains a Lottie element, so the page plays something real out
// of the box; swapping in the designer's own file is one rename.

export function placeholderLottie(name = "animation"): Record<string, unknown> {
  const fps = 30;
  const total = 36; // 1.2s bounce
  const pos: { t: number; s: number[] }[] = [];
  const scale: { t: number; s: number[] }[] = [];
  for (let f = 0; f <= total; f += 3) {
    const t = f / total;
    const hop = Math.sin(Math.PI * t);
    const squash = Math.cos(Math.PI * 2 * t);
    pos.push({ t: f, s: [120, round3(150 - 56 * hop), 0] });
    scale.push({
      t: f,
      s: [round3(100 + 8 * squash), round3(100 - 10 * squash), 100],
    });
  }
  return {
    v: "5.7.4",
    fr: fps,
    ip: 0,
    op: total,
    w: 240,
    h: 240,
    nm: name,
    ddd: 0,
    assets: [],
    layers: [
      {
        ddd: 0,
        ind: 1,
        ty: 4, // shape layer
        nm: "dot",
        sr: 1,
        ks: {
          o: { a: 0, k: 100 },
          r: { a: 0, k: 0 },
          p: keyframed(pos),
          a: { a: 0, k: [0, 0, 0] },
          s: keyframed(scale),
        },
        ao: 0,
        shapes: [
          {
            ty: "gr",
            nm: "dot-group",
            it: [
              {
                ty: "el",
                nm: "ellipse",
                p: { a: 0, k: [0, 0] },
                s: { a: 0, k: [96, 96] },
              },
              {
                ty: "fl",
                nm: "fill",
                c: { a: 0, k: [0.8, 0.31, 0.01, 1] },
                o: { a: 0, k: 100 },
                r: 1,
              },
              {
                ty: "tr",
                p: { a: 0, k: [0, 0] },
                a: { a: 0, k: [0, 0] },
                s: { a: 0, k: [100, 100] },
                r: { a: 0, k: 0 },
                o: { a: 0, k: 100 },
              },
            ],
          },
        ],
        ip: 0,
        op: total,
        st: 0,
        bm: 0,
      },
    ],
    markers: [],
  };
}

// ---- Standalone HTML player page ----------------------------------
// One Lottie card exported as a page: animation JSON embedded,
// player referenced from CDN (the standard lottie-web embed).

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildLottieHtmlPage(opts: {
  title: string;
  animationJson: string;
  settings: LottieSettings;
}): string {
  const title = opts.title.trim() || "Lottie 动画";
  // Embedded JSON must not break out of the script tag, and
  // expressions/external assets are stripped (review 133) so the
  // exported page cannot run uploaded code either.
  let embedded = opts.animationJson;
  try {
    embedded = JSON.stringify(sanitizeLottie(JSON.parse(embedded)).data);
  } catch { /* keep original; player will fail visibly */ }
  const safeJson = embedded.replace(/<\//g, "<\\/");
  const loopJs =
    opts.settings.loop === "once"
      ? "loop: false"
      : "loop: true";
  const pingpongJs =
    opts.settings.loop === "pingpong"
      ? `\n  var dir = 1;\n  anim.addEventListener("loopComplete", function () { dir = -dir; anim.setDirection(dir); anim.play(); });`
      : "";
  return `<!doctype html>
<!--
  ${escapeHtml(title).replace(/--+/g, "-")} — 由无限画布工作台导出（Lottie 播放页）
  动画 JSON 已内嵌在本文件里；播放器引用 lottie-web CDN，
  联网打开即可播放。换动画：替换下面 animationData 的 JSON；
  改速度/循环：改 setSpeed 与 loop。
-->
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center;
      background: #f6f6f8; font-family: system-ui, -apple-system, "PingFang SC", sans-serif; }
    main { text-align: center; padding: 24px; }
    h1 { font-size: 17px; font-weight: 600; color: #17171a; margin: 0 0 16px; }
    #lottie { width: min(80vw, 420px); aspect-ratio: 1; margin: 0 auto; }
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(title)}</h1>
    <div id="lottie" role="img" aria-label="${escapeHtml(title)}"></div>
  </main>
  <script src="${LOTTIE_PLAYER_CDN}"></script>
  <script>
  var anim = lottie.loadAnimation({
    container: document.getElementById("lottie"),
    renderer: "svg",
    ${loopJs},
    autoplay: true,
    animationData: ${safeJson}
  });
  anim.setSpeed(${opts.settings.speed});${pingpongJs}
  </script>
</body>
</html>
`;
}

