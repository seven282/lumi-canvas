// Observability + log desensitization (v1.1.0): redaction rules
// (client/server mirrors), error-reporter dedupe/cap, slow boot.
import { describe, expect, test } from "bun:test";
import { appendOpsLog, redactLogText as redactClient } from "../client/src/lib/reliability";
import { redactLogText as redactServer } from "../server/src/core";
import {
  createErrorReporter,
  errorMessageOf,
  installGlobalErrorReporting,
  slowBootReport,
  type ErrorReport,
} from "../client/src/lib/observability";

describe("log desensitization", () => {
  const cases: [string, string][] = [
    ["联系 a.b+tag@example.com 失败", "联系 [邮箱已脱敏] 失败"],
    ["Bearer abcdefghij", "Bearer [已脱敏]"],
    ["token=xyz123", "token [已脱敏]"],
    ["data:image/png;base64,iVBORw0KGgo=", "data:[已脱敏]"],
    [
      "key abcdefghijklmnopqrstuvwxyz0123456789 end",
      "key [长串已脱敏] end",
    ],
    ["  多   空格\n换行  ", "多 空格 换行"],
    ["普通错误：保存冲突", "普通错误：保存冲突"],
  ];
  test("client and server mirrors agree", () => {
    for (const [input, expected] of cases) {
      expect(redactClient(input)).toBe(expected);
      expect(redactServer(input)).toBe(expected);
    }
  });

  test("appendOpsLog stores only redacted messages", () => {
    const log = appendOpsLog([], {
      kind: "error",
      action: "updateNode",
      message: "mail me at x@y.com",
      durationMs: 3,
      at: 1,
    });
    expect(log[0]?.message).toBe("mail me at [邮箱已脱敏]");
  });
});

describe("error reporter", () => {
  test("dedupes identical reports and caps per session", () => {
    const sent: ErrorReport[] = [];
    const report = createErrorReporter((r) => sent.push(r), 2);
    const base: ErrorReport = {
      kind: "error",
      action: "页面错误",
      message: "boom",
      durationMs: 0,
    };
    expect(report(base)).toBe(true);
    expect(report(base)).toBe(false);
    expect(report({ ...base, message: "bang" })).toBe(true);
    expect(report({ ...base, message: "third" })).toBe(false);
    expect(sent.length).toBe(2);
  });

  test("redacts before sending; sender failure never throws", () => {
    const sent: ErrorReport[] = [];
    const report = createErrorReporter((r) => sent.push(r));
    report({
      kind: "error",
      action: "页面错误",
      message: "user a@b.com crashed",
      durationMs: 0,
    });
    expect(sent[0]?.message).toBe("user [邮箱已脱敏] crashed");
    const broken = createErrorReporter(() => {
      throw new Error("send failed");
    });
    expect(
      broken({ kind: "error", action: "x", message: "y", durationMs: 0 }),
    ).toBe(true);
  });

  test("errorMessageOf normalises unknown values", () => {
    expect(errorMessageOf(new Error("nope"))).toBe("nope");
    expect(errorMessageOf("plain")).toBe("plain");
    expect(errorMessageOf(42)).toBe("未知错误");
    expect(errorMessageOf(undefined)).toBe("未知错误");
  });

  test("global reporting wires error + rejection, uninstalls clean", () => {
    const listeners = new Map<string, (e: Event) => void>();
    const target = {
      addEventListener: (type: string, fn: (e: Event) => void) => {
        listeners.set(type, fn);
      },
      removeEventListener: (type: string) => {
        listeners.delete(type);
      },
    };
    const sent: ErrorReport[] = [];
    const uninstall = installGlobalErrorReporting(
      createErrorReporter((r) => sent.push(r)),
      target as Pick<Window, "addEventListener" | "removeEventListener">,
    );
    listeners.get("error")?.(
      Object.assign(new Event("error"), { error: new Error("render boom") }),
    );
    listeners.get("unhandledrejection")?.(
      Object.assign(new Event("unhandledrejection"), {
        reason: "async nope",
      }),
    );
    expect(sent.map((r) => r.action)).toEqual(["页面错误", "未处理异常"]);
    expect(sent[0]?.message).toBe("render boom");
    expect(sent[1]?.message).toBe("async nope");
    uninstall();
    expect(listeners.size).toBe(0);
  });

  test("slow boot only past the slow-op budget", () => {
    expect(slowBootReport(100)).toBeNull();
    expect(slowBootReport(Number.NaN)).toBeNull();
    const slow = slowBootReport(9000.4);
    expect(slow?.kind).toBe("slow");
    expect(slow?.action).toBe("首屏加载");
    expect(slow?.durationMs).toBe(9000);
  });
});
