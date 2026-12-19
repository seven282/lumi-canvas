// Generation failure classification (v1.2.0): turn a raw error
// message into a category + a next step the user can act on, shown
// per job in the generation queue instead of a bare 失败.

export type GenerationFailureKind =
  | "network"
  | "timeout"
  | "rate-limit"
  | "content"
  | "permission"
  | "server"
  | "unknown";

export interface GenerationFailure {
  kind: GenerationFailureKind;
  /** Short category label, e.g. 网络中断. */
  label: string;
  /** What to do next, one line. */
  hint: string;
  /** Whether pressing 重试 as-is has a real chance. */
  retryable: boolean;
}

const RULES: { kind: GenerationFailureKind; label: string; hint: string; retryable: boolean; re: RegExp }[] = [
  {
    kind: "rate-limit",
    label: "生成太频繁",
    hint: "等一分钟再重试，或减少一次批量生成的张数",
    retryable: true,
    re: /429|rate.?limit|too many|频繁|限流|quota|配额/i,
  },
  {
    kind: "timeout",
    label: "生成超时",
    hint: "直接重试；反复超时就把描述写短一点",
    retryable: true,
    re: /timeout|timed out|超时|deadline/i,
  },
  {
    kind: "network",
    label: "网络中断",
    hint: "检查网络后重试，卡片内容没有丢",
    retryable: true,
    re: /network|fetch|offline|断网|网络|connection|econn|socket/i,
  },
  {
    kind: "content",
    label: "描述被拦截",
    hint: "改一下描述里的敏感词或真人姓名再生成",
    retryable: false,
    re: /safety|policy|blocked|moderation|违规|敏感|拦截|不合规/i,
  },
  {
    kind: "permission",
    label: "权限不足",
    hint: "只读模式或登录失效时不能生成，先恢复编辑权限",
    retryable: false,
    re: /401|403|unauthorized|forbidden|permission|权限|只读|登录/i,
  },
  {
    kind: "server",
    label: "服务暂时不可用",
    hint: "稍等片刻重试，队列里其他任务不受影响",
    retryable: true,
    re: /5\d\d|server|unavailable|服务|内部错误/i,
  },
];

export function classifyGenerationFailure(message: string): GenerationFailure {
  const text = (message || "").trim();
  for (const rule of RULES) {
    if (rule.re.test(text)) {
      return { kind: rule.kind, label: rule.label, hint: rule.hint, retryable: rule.retryable };
    }
  }
  return {
    kind: "unknown",
    label: "生成失败",
    hint: "重试一次；还失败就换个说法或稍后再试",
    retryable: true,
  };
}
