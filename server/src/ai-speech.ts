// BYOK speech (v1.7.7): auto-subtitles (ASR) and voice
// synthesis (TTS) through the owner's own OpenAI-compatible
// endpoint — official /audio/transcriptions and
// /audio/speech routes, key server-side only. No local
// model, no fabricated result: no key = unavailable.
import {
  assertHostResolvesGlobal, byokFetchFn, ByokError,
  validateBaseUrl, type ByokConfig,
} from "./ai-byok";

export const SPEECH_MAX_BYTES = 20 * 1024 * 1024;
const MSG = { model: "先填模型名。", key: "这个模型还没有保存 Key，先补填。", http: "语音接口连不上，请再试一次。", big: "片段文件太大，识别上限 20MB。", empty: "语音接口没有返回字幕文字。", badAudio: "语音接口返回的音频不合规。", noText: "先写字幕或台词，再合成配音。", noAudio: "没有可识别的片段音频。" };
export const SPEECH_MSG = MSG;


function speechUrl(baseUrl: string, kind: "asr" | "tts"):
  string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "")
    .replace(/\/chat\/completions$/, "");
  return `${trimmed}/audio/${
    kind === "asr" ? "transcriptions" : "speech"}`;
}

async function checkedConfig(
  config: ByokConfig,
  resolveFn?: (host: string) => Promise<string[]>,
): Promise<string> {
  const checked = validateBaseUrl(config.baseUrl);
  if (!checked.ok) throw new ByokError("shape", checked.error);
  if (!config.model.trim())
    throw new ByokError("shape", MSG.model);
  if (!config.apiKey.trim())
    throw new ByokError("config-gone", MSG.key);
  await assertHostResolvesGlobal(
    new URL(checked.url).hostname, resolveFn);
  return checked.url;
}

async function speechFetch(
  url: string, config: ByokConfig,
  init: { headers?: Record<string, string>;
    body: string | FormData },
) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 120_000);
  try {
    const response = await byokFetchFn()(url, {
      ...init, method: "POST", redirect: "error",
      signal: ctrl.signal,
      headers: {
        ...init.headers,
        authorization: `Bearer ${config.apiKey}`,
      },
    });
    if (!response.ok)
      throw new ByokError("http",
        `speech endpoint ${response.status}`,
        response.status);
    return response;
  } catch (e) {
    if (e instanceof ByokError) throw e;
    throw new ByokError("http", MSG.http);
  } finally {
    clearTimeout(timer);
  }
}

/** Transcribe audio/video bytes; returns plain text. */
export async function callByokTranscribe(
  config: ByokConfig, bytes: Uint8Array, mime: string,
  resolveFn?: (host: string) => Promise<string[]>,
): Promise<string> {
  if (bytes.byteLength > SPEECH_MAX_BYTES)
    throw new ByokError("shape", MSG.big);
  const base = await checkedConfig(config, resolveFn);
  const form = new FormData();
  form.append("file",
    new Blob([bytes.buffer as ArrayBuffer],
      { type: mime || "audio/mp4" }),
    "clip.mp4");
  form.append("model", config.model);
  const response = await speechFetch(
    speechUrl(base, "asr"), config, { body: form });
  const payload: unknown = await response.json().catch(() => null);
  const text = payload && typeof payload === "object"
    ? (payload as { text?: unknown }).text : null;
  if (typeof text !== "string" || !text.trim())
    throw new ByokError("shape", MSG.empty);
  return text.trim().slice(0, 4000);
}

/** Synthesize speech; returns audio bytes (capped). */
export async function callByokSpeech(
  config: ByokConfig, text: string,
  resolveFn?: (host: string) => Promise<string[]>,
): Promise<Uint8Array> {
  const base = await checkedConfig(config, resolveFn);
  const response = await speechFetch(
    speechUrl(base, "tts"), config, {
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: config.model, input: text.slice(0, 2000),
        voice: "alloy",
      }),
    });
  const buf = response.arrayBuffer
    ? await response.arrayBuffer() : new ArrayBuffer(0);
  const bytes = new Uint8Array(buf);
  if (bytes.byteLength === 0 ||
      bytes.byteLength > SPEECH_MAX_BYTES)
    throw new ByokError("shape", MSG.badAudio);
  return bytes;
}
