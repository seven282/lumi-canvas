// BYOK model calls (v1.6.39, hardened v1.6.40): the owner's
// own OpenAI-compatible endpoint, called server-side so the
// key never reaches the client after saving. Pure helpers + an
// injectable fetch, so tests cover validation/parsing without
// network. The base URL is user-supplied, so it is treated as
// hostile: https only, no credentials, no private/loopback/
// reserved hosts (SSRF guard).

export interface ByokConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
}

// WHATWG URL already normalizes integer/octal/hex IPv4 forms
// (2130706433, 0x7f000001, 0177.0.0.1) to dotted quad, so the
// dotted ranges below catch those too. IPv4-mapped IPv6 is
// normalized to ::ffff:7f00:1 form — blocked as a whole prefix
// since a public mapped address is never a real API endpoint.
const PRIVATE_HOST =
  /^(localhost|.*\.localhost|.*\.local|.*\.internal|0\.\d+\.\d+\.\d+|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+|192\.0\.[02]\.\d+|198\.51\.100\.\d+|203\.0\.113\.\d+|198\.1[89]\.\d+\.\d+|2(4\d|5[0-5])\.\d+\.\d+\.\d+|\[?::1?\]?|\[?::ffff:.*|\[?fe80:.*|\[?fc[0-9a-f]{2}:.*|\[?fd[0-9a-f]{2}:.*)$/i;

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

/** Validate + normalize a base URL, or return an error message
 *  the user can act on. Trailing slashes are trimmed. */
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
  if (PRIVATE_HOST.test(parsed.hostname))
    return { ok: false, error: "接口地址不能指向本机或内网地址。" };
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

/** Pull the assistant text out of an OpenAI-compatible
 *  chat/completions payload; "" when the shape is unusable. */
export function parseChatContent(payload: unknown): string {
  if (typeof payload !== "object" || payload === null) return "";
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return "";
  const first = choices[0] as { message?: { content?: unknown } } | null;
  const content = first?.message?.content;
  if (typeof content === "string") return content;
  // Some providers return content parts instead of a string.
  if (Array.isArray(content)) {
    return content
      .map((part) =>
        typeof part === "object" && part !== null &&
        typeof (part as { text?: unknown }).text === "string"
          ? (part as { text: string }).text
          : "",
      )
      .join("");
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

type FetchLike = (
  url: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body: string;
    signal: AbortSignal;
    redirect: "error";
  },
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
  text?: () => Promise<string>;
}>;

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

/** One chat completion against the user's endpoint. Throws a
 *  user-readable error (status only, never the key or body) on
 *  transport/HTTP/shape failure so callers can fall back. */
export async function callByokChat(
  config: ByokConfig,
  prompt: string,
  opts: { timeoutMs?: number; maxTokens?: number; fetchFn?: FetchLike } = {},
): Promise<string> {
  const checked = validateBaseUrl(config.baseUrl);
  if (!checked.ok) throw new Error(checked.error);
  if (!config.model.trim()) throw new Error("先填模型名。");
  if (!config.apiKey.trim()) throw new Error("先填 API Key。");
  const fetchFn: FetchLike =
    opts.fetchFn ?? ((url, init) => fetch(url, init));
  let response: Awaited<ReturnType<FetchLike>>;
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
      // A redirect could bounce the key to another host.
      redirect: "error",
    });
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    throw new Error(
      name === "TimeoutError" || name === "AbortError"
        ? "接口响应超时，检查地址或换个模型再试。"
        : "连不上这个接口地址，检查地址和网络后再试。",
    );
  }
  if (!response.ok) throw new Error(byokHttpError(response.status));
  // Cap the body: a hostile/broken endpoint must not stream an
  // unbounded payload into memory. 1MB is far beyond a chat reply.
  const payload = response.text
    ? await response
        .text()
        .then((t) => JSON.parse(t.slice(0, 1_000_000)) as unknown)
        .catch(() => null)
    : await response.json().catch(() => null);
  const content = parseChatContent(payload);
  if (!content.trim()) throw new Error("接口返回了空内容，换个模型名再试。");
  return content;
}
