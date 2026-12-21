// v1.4.7 polish round (Linear / WeChat-grade pass, no new

export type NoticeKind = "success" | "error" | "info";

/** Copy that means the action did not happen. Deliberately narrow:
 *  guidance copy ("先选一张卡") stays a plain notice, and a
 *  success line that merely mentions a count of failures in a
 *  batch still reads as an error the user should look at. */
const ERROR_COPY =
  /失败|出错|没读出来|没打开|无法|请再试|请重试|手动选中|手动复制|已失效/;
/** Guidance copy (review11): "先选一张卡" is an instruction,
 *  not a confirmation — info tone, no green check. */
const GUIDANCE_COPY = /^先|再点|请先|等一下再点|点选一张|先解锁/;

export function isErrorNoticeText(text: string): boolean {
  return ERROR_COPY.test(text);
}

/** Explicit kind wins; otherwise failure copy is an error toast
 *  (danger tone + alert role), everything else a confirmation. */
export function noticeKindOf(
  text: string,
  explicit?: NoticeKind,
): NoticeKind {
  if (explicit) return explicit;
  if (isErrorNoticeText(text)) return "error";
  return GUIDANCE_COPY.test(text) ? "info" : "success";
}

/** How long a toast stays: action toasts long enough to reach the
 *  button, errors long enough to read, confirmations brief. */
export function noticeStayMs(kind: NoticeKind, hasAction: boolean): number {
  return hasAction ? 6500 : kind === "error" ? 4600 : 2600;
}

/** Esc / Tab-trap ownership: only the last-opened dialog reacts.
 *  `stack` holds dialog ids in open order. */
export function isTopmostDialog(stack: readonly number[], id: number): boolean {
  return stack[stack.length - 1] === id;
}
