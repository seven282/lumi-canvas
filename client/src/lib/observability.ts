// Observability (v1.1.0): global error reporting + slow-boot
// detection. Pure decision logic lives here (unit-tested); main.tsx
// wires it to window events and the reportOps action. Reports are
// deduped and capped per session so a render loop cannot flood the
// ops log, and messages are redacted before they leave the device.
import { MAX_ERROR_REPORTS_PER_SESSION } from "./constants";
import { redactLogText } from "./reliability";
import { SLOW_OP_MS } from "./constants";
export { MAX_ERROR_REPORTS_PER_SESSION };

export interface ErrorReport {
  kind: "error" | "slow";
  action: string;
  message: string;
  durationMs: number;
}


/** Session-scoped reporter: same message once, hard cap overall. */
export function createErrorReporter(
  send: (report: ErrorReport) => void,
  cap = MAX_ERROR_REPORTS_PER_SESSION,
): (report: ErrorReport) => boolean {
  const seen = new Set<string>();
  let sent = 0;
  return (report) => {
    const message = redactLogText(report.message).slice(0, 200);
    const key = `${report.kind}:${report.action}:${message}`;
    if (seen.has(key) || sent >= cap) return false;
    seen.add(key);
    sent += 1;
    try {
      send({ ...report, message });
    } catch {
      /* reporting must never break the app */
    }
    return true;
  };
}

/** Normalise an unknown thrown value into a short report message. */
export function errorMessageOf(value: unknown): string {
  if (value instanceof Error) return value.message || value.name;
  if (typeof value === "string") return value;
  return "未知错误";
}

/** Boot slower than the slow-op budget is worth one ops record. */
export function slowBootReport(bootMs: number): ErrorReport | null {
  if (!Number.isFinite(bootMs) || bootMs <= SLOW_OP_MS) return null;
  return {
    kind: "slow",
    action: "首屏加载",
    message: "画布打开耗时较长",
    durationMs: Math.round(bootMs),
  };
}

/** Install window error / unhandled-rejection reporting.
 *  Returns an uninstall function (tests, teardown). */
export function installGlobalErrorReporting(
  report: (report: ErrorReport) => boolean,
  target: Pick<Window, "addEventListener" | "removeEventListener"> = window,
): () => void {
  const onError = (event: Event) => {
    // Defensive reads: older WebViews may lack ErrorEvent /
    // PromiseRejectionEvent constructors entirely.
    const e = event as Event & { error?: unknown; message?: string };
    const message = errorMessageOf(e.error ?? e.message ?? "页面错误");
    report({ kind: "error", action: "页面错误", message, durationMs: 0 });
  };
  const onRejection = (event: Event) => {
    const reason = (event as Event & { reason?: unknown }).reason;
    report({
      kind: "error",
      action: "未处理异常",
      message: errorMessageOf(reason),
      durationMs: 0,
    });
  };
  target.addEventListener("error", onError);
  target.addEventListener("unhandledrejection", onRejection);
  return () => {
    target.removeEventListener("error", onError);
    target.removeEventListener("unhandledrejection", onRejection);
  };
}
