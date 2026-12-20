// BYOK model calls (v1.6.39): the owner's own OpenAI-compatible
// endpoint, called server-side so the key never reaches the
// client after saving. Pure helpers + an injectable fetch, so
// tests cover validation/parsing without network. The base URL
// is user-supplied, so it is treated as hostile: https only,
// no credentials, no private/loopback hosts (SSRF guard).

export interface ByokConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
}

const PRIVATE_HOST =
  /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[?::1\]?|\[?fe80:.*|\[?fc[0-9a-f]{2}:.*|\[?fd[0-9a-f]{2}:.*)$/i;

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
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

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
  } catch {
    throw new Error("连不上这个接口地址，检查地址和网络后再试。");
  }
  if (!response.ok)
    throw new Error(
      response.status === 401 || response.status === 403
        ? "接口拒绝了这个 Key（401/403），检查 Key 是否有效。"
        : `接口返回了 ${response.status}，检查模型名和地址。`,
    );
  const content = parseChatContent(await response.json().catch(() => null));
  if (!content.trim()) throw new Error("接口返回了空内容，换个模型名再试。");
  return content;
}
