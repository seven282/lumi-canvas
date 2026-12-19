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
  /** Fallback route when plain retry keeps failing: change the
   *  wording / shrink the batch / wait — the honest equivalent of
   *  "换个模型试试" in a product with one generation channel. */
  fallbackHint: string;
}

const RULES: { kind: GenerationFailureKind; label: string; hint: string; retryable: boolean; fallbackHint: string; re: RegExp }[] = [
  {
    kind: "rate-limit",
    label: "生成太频繁",
    hint: "等一分钟再重试，或减少一次批量生成的张数",
    retryable: true,
    fallbackHint: "换路子：把这一批拆成两次生成，或先只生成置顶/收藏的卡",
    re: /429|rate.?limit|too many|频繁|限流|quota|配额/i,
  },
  {
    kind: "timeout",
    label: "生成超时",
    hint: "直接重试；反复超时就把描述写短一点",
    retryable: true,
    fallbackHint: "换路子：描述写短、只留主体和动作，或换横版/竖版再试",
    re: /timeout|timed out|超时|deadline/i,
  },
  {
    kind: "network",
    label: "网络中断",
    hint: "检查网络后重试，卡片内容没有丢",
    retryable: true,
    fallbackHint: "换路子：切到稳定网络后点「重试失败」，不用重新选卡",
    re: /network|fetch|offline|断网|网络|connection|econn|socket/i,
  },
  {
    kind: "content",
    label: "描述被拦截",
    hint: "改一下描述里的敏感词或真人姓名再生成",
    retryable: false,
    fallbackHint: "换路子：换个说法描述同一画面（避开真人姓名与敏感词）",
    re: /safety|policy|blocked|moderation|违规|敏感|拦截|不合规/i,
  },
  {
    kind: "permission",
    label: "权限不足",
    hint: "只读模式或登录失效时不能生成，先恢复编辑权限",
    retryable: false,
    fallbackHint: "换路子：恢复编辑权限后再从队列重试，任务不会丢",
    re: /401|403|unauthorized|forbidden|permission|权限|只读|登录/i,
  },
  {
    kind: "server",
    label: "服务暂时不可用",
    hint: "稍等片刻重试，队列里其他任务不受影响",
    retryable: true,
    fallbackHint: "换路子：稍等几分钟再重试，或先生成其他卡，这张最后补",
    re: /5\d\d|server|unavailable|服务|内部错误/i,
  },
];

export function classifyGenerationFailure(message: string): GenerationFailure {
  const text = (message || "").trim();
  for (const rule of RULES) {
    if (rule.re.test(text)) {
      return { kind: rule.kind, label: rule.label, hint: rule.hint, retryable: rule.retryable, fallbackHint: rule.fallbackHint };
    }
  }
  return {
    kind: "unknown",
    label: "生成失败",
    hint: "重试一次；还失败就换个说法或稍后再试",
    retryable: true,
    fallbackHint: "换路子：换个说法或换个画幅再试，还失败就稍后再来",
  };
}
