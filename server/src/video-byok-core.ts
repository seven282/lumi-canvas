// BYOK image-to-video leaf module: shared types + request
// helpers for the vendor adapters (video-byok-vendors.ts)
// and transport/registry (video-byok.ts). No imports from
// either, so the module graph stays acyclic.
import { ByokError, type ByokConfig } from "./ai-byok";

export interface VideoImage {
  /** Raw base64, no data: prefix. */
  base64: string;
  mime: string;
}
export interface VideoGenInput {
  prompt: string;
  negative: string;
  durationSec: number;
  firstFrame: VideoImage;
  lastFrame: VideoImage | null;
  /** Subject reference images, at most 3. */
  refs: VideoImage[];
  /** Subject description, folded in where refs cannot ride. */
  subjectText: string;
}
export interface VideoRequest {
  url: string;
  method: "GET" | "POST";
  headers: Record<string, string>;
  body?: string;
}
export type VideoPoll =
  | { status: "running" }
  | { status: "succeeded"; videoUrl: string }
  | { status: "succeeded-file"; fileId: string }
  | { status: "failed"; error: string };

export interface VideoAdapter {
  key: string;
  /** True when subject reference images ride in the request. */
  supportsRefs: boolean;
  create(config: ByokConfig, input: VideoGenInput): Promise<VideoRequest>;
  parseCreate(payload: unknown): string;
  poll(config: ByokConfig, taskId: string, multi?: boolean): Promise<VideoRequest>;
  parsePoll(payload: unknown): VideoPoll;
  /** Hailuo: file_id -> download_url, one extra hop. */
  resolveFile?(config: ByokConfig, fileId: string): Promise<VideoRequest>;
  parseFile?(payload: unknown): string;
  /** Extra headers for downloading the finished video (Veo). */
  downloadHeaders?(config: ByokConfig): Record<string, string>;
}

export const dataUrl = (img: VideoImage) => `data:${img.mime};base64,${img.base64}`;
export const base = (config: ByokConfig) => config.baseUrl.replace(/\/+$/, "");
export const jsonHeaders = (auth: string) => ({
  "Content-Type": "application/json",
  Authorization: auth,
});
export const bearer = (config: ByokConfig) => `Bearer ${config.apiKey.trim()}`;
/** Vendors with no negative field get it folded into the prompt. */
export const foldNegative = (input: VideoGenInput) =>
  input.negative.trim()
    ? `${input.prompt}\n避免：${input.negative.trim()}`
    : input.prompt;
export const foldSubject = (input: VideoGenInput) =>
  input.subjectText.trim()
    ? `${input.prompt}\n主体保持一致：${input.subjectText.trim()}`
    : input.prompt;
export const snap = (sec: number, allowed: number[]) =>
  allowed.reduce((best, v) =>
    Math.abs(v - sec) < Math.abs(best - sec) ? v : best,
  );
export const clampInt = (sec: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, Math.round(sec) || lo));

export function rec(payload: unknown): Record<string, unknown> {
  return typeof payload === "object" && payload !== null
    ? (payload as Record<string, unknown>)
    : {};
}
export function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}
export function taskIdOrThrow(id: string, payload: unknown): string {
  if (id) return id;
  const err = rec(payload).error;
  const message =
    str(rec(err).message) || str(rec(payload).message) || "video:no-task-id";
  throw new ByokError("shape", message.slice(0, 200));
}

/** Kling JWT (HS256) from an "AK:SK" key; a plain key is sent
 *  as a static Bearer token (newer Kling accounts). */
export async function klingAuth(config: ByokConfig): Promise<string> {
  const key = config.apiKey.trim();
  const colon = key.indexOf(":");
  if (colon <= 0) return `Bearer ${key}`;
  const ak = key.slice(0, colon);
  const sk = key.slice(colon + 1);
  const b64url = (bytes: Uint8Array) =>
    btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  const enc = new TextEncoder();
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const body = b64url(
    enc.encode(JSON.stringify({ iss: ak, exp: now + 1800, nbf: now - 5 })),
  );
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(sk),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(`${head}.${body}`)),
  );
  return `Bearer ${head}.${body}.${b64url(sig)}`;
}
