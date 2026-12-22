// BYOK image-to-video adapters (v1.6.58): the true reference
// channel the canvas lacked — per-shot generation against the
// owner's own video model, carrying the first frame, subject
// reference images, prompt, negative prompt and
// duration in each vendor's native shape. Adapters are pure
// request builders + response parsers (mock-tested); the
// action layer owns the key, SSRF guards and blob storage.
// Vendors without a reference channel (Wanxiang i2v, Hailuo
// non-S2V) still get the first frame, and the subject text is
// folded into the prompt — the UI capability note says so.

import {
  ByokError,
  assertHostResolvesGlobal,
  byokFetchFn,
  byokHttpError,
  hasByokFetchOverride,
  isBlockedHost,
  readJsonCapped,
  validateBaseUrl,
  type ByokConfig,
  type FetchLike,
} from "./ai-byok";
import type { VideoAdapter, VideoRequest } from "./video-byok-core";
import {
  customVideo,
  hailuo,
  kling,
  seedance,
  vidu,
  veo,
  wanxiang,
} from "./video-byok-vendors";

export type {
  VideoAdapter,
  VideoGenInput,
  VideoImage,
  VideoPoll,
  VideoRequest,
} from "./video-byok-core";

export const VIDEO_ADAPTERS: Record<string, VideoAdapter> = {
  kling,
  seedance,
  vidu,
  wanxiang,
  hailuo,
  veo,
  "custom-video": customVideo,
};
export const isVideoProvider = (provider: string): boolean =>
  provider in VIDEO_ADAPTERS;

/** One guarded JSON call to a vendor endpoint: base URL and
 *  DNS re-checked like the chat path, redirects refused,
 *  response size-capped, errors never echo key or body. */
export async function callVideoVendor(
  config: ByokConfig,
  request: VideoRequest,
  opts: {
    fetchFn?: FetchLike;
    resolveFn?: (host: string) => Promise<string[]>;
    timeoutMs?: number;
  } = {},
): Promise<unknown> {
  const checked = validateBaseUrl(config.baseUrl);
  if (!checked.ok) throw new ByokError("shape", checked.error);
  if (!config.apiKey.trim())
    throw new ByokError("config-gone", "video:no-key");
  const fetchFn = byokFetchFn(opts.fetchFn);
  // Real calls get the DNS re-check; injected test doubles skip
  // it, mirroring callByokChat.
  if (!opts.fetchFn && !hasByokFetchOverride())
    await assertHostResolvesGlobal(new URL(request.url).hostname, opts.resolveFn);
  let response;
  try {
    response = await fetchFn(request.url, {
      method: request.method,
      headers: request.headers,
      ...(request.body ? { body: request.body } : {}),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000),
      redirect: "error",
    });
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    if (name === "TimeoutError" || name === "AbortError")
      throw new ByokError("timeout", "video:timeout");
    throw new ByokError("http", "video:unreachable");
  }
  if (!response.ok)
    throw new ByokError(
      response.status === 401 || response.status === 403 ? "auth" : "http",
      byokHttpError(response.status),
      response.status,
    );
  return readJsonCapped(response);
}

const MAX_VIDEO_BYTES = 96 * 1024 * 1024;

/** Download a finished video from the vendor URL: https only,
 *  host + DNS guarded, size-capped while streaming, magic
 *  bytes must say MP4/WebM before it lands in blobs. */
export async function downloadVideo(
  videoUrl: string,
  opts: {
    headers?: Record<string, string>;
    /** Review18 #584: key headers ride ONLY when the first hop's
     *  origin is in this set (vendor base origin / official host).
     *  A vendor response pointing elsewhere downloads headerless —
     *  the API key must never follow an arbitrary https URL. */
    allowedOrigins?: string[];
    resolveFn?: (host: string) => Promise<string[]>;
    fetchFn?: typeof fetch;
  } = {},
): Promise<{ bytes: Uint8Array; contentType: string }> {
  let parsed: URL;
  try {
    parsed = new URL(videoUrl);
  } catch {
    throw new ByokError("shape", "video:bad-url");
  }
  const fetchFn = opts.fetchFn ?? fetch;
  // Manual redirects (review #375): every hop is re-validated
  // (https + blocked host + DNS) BEFORE the request is sent,
  // and vendor key headers never cross an origin boundary.
  let current = parsed;
  let headers = opts.allowedOrigins?.includes(parsed.origin)
    ? (opts.headers ?? {}) : {};
  let response: Response | null = null;
  for (let hop = 0; hop <= 3; hop++) {
    if (current.protocol !== "https:" || isBlockedHost(current.hostname))
      throw new ByokError("shape", hop ? "video:redirect-unsafe" : "video:unsafe-url");
    if (!hasByokFetchOverride())
      await assertHostResolvesGlobal(current.hostname, opts.resolveFn);
    response = await fetchFn(current.toString(), {
      headers,
      signal: AbortSignal.timeout(180_000),
      redirect: "manual",
    }).catch(() => {
      throw new ByokError("http", "video:download-failed");
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    const location = response.headers.get("location");
    if (!location || hop === 3)
      throw new ByokError("shape", "video:redirect-unsafe");
    const next = new URL(location, current);
    if (next.origin !== current.origin) headers = {};
    current = next;
    response = null;
  }
  if (!response?.ok || !response.body)
    throw new ByokError("http", `video:download-failed:${response?.status ?? 0}`);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > MAX_VIDEO_BYTES) {
      await reader.cancel().catch(() => {});
      throw new ByokError("shape", "video:too-large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const isMp4 =
    bytes.length > 12 &&
    String.fromCharCode(...bytes.slice(4, 8)) === "ftyp";
  const isWebm =
    bytes.length > 4 &&
    bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  if (!isMp4 && !isWebm)
    throw new ByokError("shape", "video:not-video");
  return { bytes, contentType: isMp4 ? "video/mp4" : "video/webm" };
}
