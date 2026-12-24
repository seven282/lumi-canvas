// BYOK model calls (v1.6.39; hardened v1.6.40/41, review
// items 108/120/121): the owner's own OpenAI-compatible
// endpoint, called server-side so the key never reaches the
// client after saving. The base URL is user-supplied, so it
// is treated as hostile: https only, no credentials, no
// non-global hosts (SSRF guard by IP-range parsing, not a
// host regex), DNS answers re-checked before the call,
// redirects refused, response body size-capped while reading.
// DNS resolution itself is host-only: callers inject resolveFn
// backed by the privileged resolveHost contract (privileged.ts).

export interface ByokConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
}

/** Why a BYOK call failed, for fallback copy + ops logging.
 *  Never carries the key or the response body. */
export type ByokErrorCode =
  | "auth"
  | "timeout"
  | "http"
  | "shape"
  | "config-gone";

export class ByokError extends Error {
  readonly code: ByokErrorCode;
  readonly status: number;
  constructor(code: ByokErrorCode, message: string, status = 0) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const TOO_LARGE = "接口返回内容过大，已停止读取。";
const UNREACHABLE = "连不上这个接口地址，检查地址和网络后再试。";

export const byokErrorCode = (e: unknown): ByokErrorCode =>
  e instanceof ByokError ? e.code : "http";

/** User-actionable message per HTTP status (never the body,
 *  which can echo the key back from a hostile endpoint). */
export function byokHttpError(status: number): string {
  if (status === 401 || status === 403)
    return "接口拒绝了这个 Key（401/403），检查 Key 是否有效、是否有这个模型的权限。";
  if (status === 404)
    return "接口返回 404，检查接口地址和模型名是否写对。";
  if (status === 400)
    return "接口返回 400，检查模型名是否写对。";
  if (status === 429)
    return "接口限流了（429），稍等一会儿再试，或检查账户额度。";
  if (status >= 500)
    return `服务商那边出错了（${status}），稍后再试。`;
  return `接口返回了 ${status}，检查模型名和地址。`;
}

/** Duplicate display names make the chat picker ambiguous. */
export function isDuplicateModelName(
  rows: { id: number; name: string }[],
  name: string,
  excludeId: number | null,
): boolean {
  const wanted = name.trim().toLowerCase();
  return rows.some(
    (r) => r.id !== excludeId && r.name.trim().toLowerCase() === wanted,
  );
}

/* ---- SSRF host guard: parse the IP, check IANA ranges ---- */

function parseIpv4(host: string): number[] | null {
  const parts = host.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN));
  return nums.every((n) => n >= 0 && n <= 255) ? nums : null;
}

/** Non-global IPv4 (IANA special-purpose registry): private,
 *  loopback, CGNAT, link-local, documentation, benchmarking,
 *  multicast and reserved space are all refused. WHATWG URL
 *  already normalizes integer/octal/hex forms (2130706433,
 *  0x7f000001) to dotted quad, so they land here too. */
export function isNonGlobalIpv4(nums: number[]): boolean {
  const [a = 0, b = 0, c = 0] = nums;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 0 && c === 2) ||
    (a === 192 && b === 12 && c === 109) ||
    (a === 192 && b === 31 && c === 196) ||
    (a === 192 && b === 52 && c === 193) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 192 && b === 175 && c === 48) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  );
}

/** Expand an IPv6 literal to 8 groups, or null. Handles "::"
 *  compression and an embedded dotted-quad tail. */
function parseIpv6(host: string): number[] | null {
  let text = host.toLowerCase();
  const v4Tail = text.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Tail?.[1]) {
    const v4 = parseIpv4(v4Tail[1]);
    if (!v4) return null;
    const hi = ((v4[0] ?? 0) << 8) | (v4[1] ?? 0);
    const lo = ((v4[2] ?? 0) << 8) | (v4[3] ?? 0);
    text = `${text.slice(0, -v4Tail[1].length)}${hi.toString(16)}:${lo.toString(16)}`;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const groups = side.split(":").map((g) =>
      /^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN,
    );
    return groups.every((g) => g >= 0 && g <= 0xffff) ? groups : null;
  };
  const head = parseSide(halves[0] ?? "");
  const tail = halves.length === 2 ? parseSide(halves[1] ?? "") : [];
  if (!head || !tail) return null;
  if (halves.length === 1) return head.length === 8 ? head : null;
  const missing = 8 - head.length - tail.length;
  if (missing < 1) return null;
  return [...head, ...Array.from({ length: missing }, () => 0), ...tail];
}

export function isNonGlobalIpv6(groups: number[]): boolean {
  const [g0 = 0, g1 = 0, g2 = 0, g3 = 0, g4 = 0, g5 = 0, g6 = 0, g7 = 0] =
    groups;
  // v4-mapped ::ffff:a.b.c.d — judge the embedded IPv4.
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff)
    return isNonGlobalIpv4([g6 >> 8, g6 & 255, g7 >> 8, g7 & 255]);
  // NAT64 prefixes translate to IPv4; refuse outright rather
  // than trusting the embedded address.
  if (g0 === 0x64 && g1 === 0xff9b) return true;
  // Only global unicast 2000::/3 may pass; that alone refuses
  // ::/128, ::1, 100::/64, fc00::/7, fe80::/10, ff00::/8.
  if ((g0 & 0xe000) !== 0x2000) return true;
  if (g0 === 0x2001 && g1 === 0x0db8) return true;
  if (g0 === 0x2001 && g1 === 0) return true;
  // Benchmarking 2001:2::/48, AMT 2001:3::/32, AS112
  // 2001:4:112::/48, ORCHID 2001:20::/28, Drone ID
  // 2001:3? covered above; documentation handled by db8.
  if (g0 === 0x2001 && g1 === 2 && g2 === 0) return true;
  if (g0 === 0x2001 && g1 === 3) return true;
  if (g0 === 0x2001 && g1 === 4 && g2 === 0x0112) return true;
  if (g0 === 0x2001 && (g1 & 0xfff0) === 0x20) return true;
  if (g0 === 0x2620 && g1 === 0x004f && g2 === 0x8000) return true;
  if (g0 === 0x2002)
    return isNonGlobalIpv4([g1 >> 8, g1 & 255, g2 >> 8, g2 & 255]);
  return false;
}

/** True when a hostname is an IP literal in non-global space
 *  or a local-only name (localhost / *.localhost / *.local /
 *  *.internal, trailing dot included). Ordinary DNS names
 *  return false here and are re-checked after resolution. */
export function isBlockedHost(rawHost: string): boolean {
  const host = rawHost
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
    .replace(/\.+$/, "");
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  )
    return true;
  const v4 = parseIpv4(host);
  if (v4) return isNonGlobalIpv4(v4);
  if (host.includes(":")) {
    const v6 = parseIpv6(host);
    return v6 ? isNonGlobalIpv6(v6) : true;
  }
  return false;
}

/** Validate + normalize a base URL, or return an error message
 *  the user can act on. Trailing slashes/dots are trimmed. */
export function validateBaseUrl(
  raw: string,
): { ok: true; url: string } | { ok: false; error: string } {
  const value = raw.trim();
  if (!value) return { ok: false, error: "先填接口地址（Base URL）。" };
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return { ok: false, error: "接口地址格式不对，应是 https://… 的完整地址。" };
  }
  if (parsed.protocol !== "https:")
    return { ok: false, error: "接口地址必须用 https，Key 不能明文传输。" };
  if (parsed.username || parsed.password)
    return { ok: false, error: "接口地址里不要带账号密码，Key 单独填。" };
  if (isBlockedHost(parsed.hostname))
    return { ok: false, error: "接口地址不能指向本机或内网地址。" };
  parsed.hostname = parsed.hostname.replace(/\.+$/, "");
  parsed.search = "";
  parsed.hash = "";
  return { ok: true, url: parsed.toString().replace(/\/+$/, "") };
}

/** Chat completions endpoint for a base URL: appends the path
 *  unless the user already pasted the full endpoint. */
export function chatCompletionsUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  return trimmed.endsWith("/chat/completions")
    ? trimmed
    : `${trimmed}/chat/completions`;
}

/** Masked key hint for lists: "sk-…ab12", never the key itself. */
export function maskApiKey(apiKey: string): string {
  const key = apiKey.trim();
  if (!key) return "";
  if (key.length <= 8) return "已保存";
  return `${key.slice(0, 3)}…${key.slice(-4)}`;
}

const MAX_CONTENT_CHARS = 20_000;

/** Pull the assistant text out of an OpenAI-compatible
 *  chat/completions payload; "" when the shape is unusable.
 *  Parts and total length are capped (item 120). */
export function parseChatContent(payload: unknown): string {
  if (typeof payload !== "object" || payload === null) return "";
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return "";
  const first = choices[0] as { message?: { content?: unknown } } | null;
  const content = first?.message?.content;
  if (typeof content === "string")
    return content.slice(0, MAX_CONTENT_CHARS);
  if (Array.isArray(content)) {
    return content
      .slice(0, 64)
      .map((part) =>
        typeof part === "object" && part !== null &&
        typeof (part as { text?: unknown }).text === "string"
          ? (part as { text: string }).text
          : "",
      )
      .join("")
      .slice(0, MAX_CONTENT_CHARS);
  }
  return "";
}

/** Extract a JSON object from model text (tolerates code fences
 *  and surrounding prose); null when nothing parses. */
export function extractJsonObject(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start < 0 || end <= start) return null;
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

type FetchResponse = {
  ok: boolean;
  status: number;
  headers?: { get: (name: string) => string | null };
  body?: {
    getReader: () => {
      read: () => Promise<{ done: boolean; value?: Uint8Array }>;
      cancel: () => Promise<void>;
    };
  } | null;
  text?: () => Promise<string>;
  json: () => Promise<unknown>;
  arrayBuffer?: () => Promise<ArrayBuffer>;
};
export type FetchLike = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body?: string | FormData;
    signal: AbortSignal;
    redirect: "error";
  },
) => Promise<FetchResponse>;

// Test seam (item 112): action-level tests inject a fake fetch
// instead of hitting the network. Production never sets this.
let fetchOverride: FetchLike | null = null;
export function setByokFetchForTest(fn: FetchLike | null): void {
  fetchOverride = fn;
}
export const hasByokFetchOverride = (): boolean => fetchOverride !== null;

const MAX_RESPONSE_BYTES = 1_048_576;

/** The fetch implementation BYOK calls use (test seam included). */
export function byokFetchFn(fetchFn?: FetchLike): FetchLike {
  return fetchFn ?? fetchOverride ?? ((url, init) => fetch(url, init));
}

/** Read a JSON body with a hard size cap: declared length,
 *  content type, then streamed bytes (item 120). A hostile or
 *  broken endpoint cannot exhaust server memory. */
export async function readJsonCapped(response: FetchResponse): Promise<unknown> {
  const declared = Number(response.headers?.get("content-length") ?? "");
  if (declared > MAX_RESPONSE_BYTES)
    throw new ByokError("shape", TOO_LARGE, response.status);
  const type = response.headers?.get("content-type") ?? "";
  if (type && !/json|text\/plain/i.test(type))
    throw new ByokError("shape", "接口返回的不是 JSON，检查地址是否填对。", response.status);
  if (response.body?.getReader) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_RESPONSE_BYTES) {
        await reader.cancel().catch(() => {});
        throw new ByokError("shape", TOO_LARGE, response.status);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    try {
      const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes)); return parsed;
    } catch {
      return null;
    }
  }
  if (response.text) {
    const text = await response.text();
    if (text.length > MAX_RESPONSE_BYTES)
      throw new ByokError("shape", TOO_LARGE, response.status);
    try {
      const parsed: unknown = JSON.parse(text); return parsed;
    } catch {
      return null;
    }
  }
  return response.json().catch(() => null);
}

/** Resolve a DNS name and refuse if any answer is non-global
 *  (rebinding to the LAN). IP literals were already checked.
 *  Residual TOCTOU between this lookup and fetch's own
 *  resolution remains; TLS + redirect refusal bound impact. */
export async function assertHostResolvesGlobal(
  hostname: string,
  resolveFn?: (host: string) => Promise<string[]>,
): Promise<void> {
  const host = hostname.replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (parseIpv4(host) || host.includes(":")) return;
  // No resolver injected (test doubles): fetch resolves. Real
  // action callers always inject the privileged resolver.
  if (!resolveFn) return;
  const addresses = await resolveFn(host).catch(() => {
    throw new ByokError("http", UNREACHABLE);
  });
  if (addresses.length === 0 || addresses.some((a) => isBlockedHost(a)))
    throw new ByokError("http", "接口地址解析到了本机或内网，已拒绝请求。");
}

/** One chat completion against the user's endpoint. Throws a
 *  ByokError (code + status only, never the key or body) so
 *  callers can fall back and say which failure it was. */
export async function callByokChat(
  config: ByokConfig,
  prompt: string,
  opts: {
    timeoutMs?: number;
    maxTokens?: number;
    fetchFn?: FetchLike;
    resolveFn?: (host: string) => Promise<string[]>;
  } = {},
): Promise<string> {
  const checked = validateBaseUrl(config.baseUrl);
  if (!checked.ok) throw new ByokError("shape", checked.error);
  if (!config.model.trim()) throw new ByokError("shape", "先填模型名。");
  if (!config.apiKey.trim())
    throw new ByokError("config-gone", "这个模型还没有保存 Key，先补填。");
  const fetchFn: FetchLike =
    opts.fetchFn ?? fetchOverride ?? ((url, init) => fetch(url, init));
  // Real network calls get the DNS re-check; injected test
  // doubles opt in explicitly via resolveFn.
  if (opts.resolveFn || (!opts.fetchFn && !fetchOverride))
    await assertHostResolvesGlobal(
      new URL(checked.url).hostname,
      opts.resolveFn,
    );
  let response: FetchResponse;
  try {
    response = await fetchFn(chatCompletionsUrl(checked.url), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model.trim(),
        messages: [{ role: "user", content: prompt }],
        ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 90_000),
      redirect: "error",
    });
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    if (name === "TimeoutError" || name === "AbortError")
      throw new ByokError("timeout", "接口响应超时，检查地址或换个模型再试。");
    throw new ByokError("http", UNREACHABLE);
  }
  if (!response.ok)
    throw new ByokError(
      response.status === 401 || response.status === 403 ? "auth" : "http",
      byokHttpError(response.status),
      response.status,
    );
  const content = parseChatContent(await readJsonCapped(response));
  if (!content.trim())
    throw new ByokError("shape", "接口返回了空内容，换个模型名再试。", response.status);
  return content;
}
