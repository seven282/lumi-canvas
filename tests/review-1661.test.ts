// v1.6.61 code-review execution (run 12) behavior tests:
// #397 draft sanitisation, #375 redirect SSRF/header strip,
// #384 orphan sweep fail-closed on unknown age.
import { describe, expect, test } from "bun:test";
import { sanitizeDraft } from "../client/src/lib/reliability";
import { downloadVideo } from "../server/src/video-byok";
import { sweepOrphanBlobs } from "../server/src/board-guard";

describe("审查执行 v1.6.61", () => {
  test("#397 脏草稿只留字符串字段", () => {
    const out = sanitizeDraft({
      title: 42,
      color: "red",
      savedAt: "now",
      baseline: null,
      data: { ok: "v", num: 3, nested: { a: 1 }, arr: ["x"] },
    });
    expect(out).toEqual({ color: "red", data: { ok: "v" } });
    expect(sanitizeDraft("junk")).toEqual({});
    expect(sanitizeDraft({ data: [1, 2] })).toEqual({});
  });

  test("#375 重定向到内网地址在请求前拒绝", async () => {
    let calls = 0;
    const fetchFn = (async () => {
      calls++;
      return new Response(null, {
        status: 302,
        headers: { location: "https://169.254.169.254/latest/meta-data" },
      });
    }) as unknown as typeof fetch;
    await expect(
      downloadVideo("https://vendor.example.com/v.mp4", {
        fetchFn,
        resolveFn: async () => ["93.184.216.34"],
        headers: { Authorization: "Bearer secret" },
      }),
    ).rejects.toThrow("video:redirect-unsafe");
    expect(calls).toBe(1); // second hop never requested
  });

  test("#375 跨源重定向剥掉厂商 key 头", async () => {
    const seen: (string | null)[] = [];
    const mp4 = new Uint8Array(16);
    mp4.set([0, 0, 0, 24], 0);
    mp4.set([102, 116, 121, 112], 4); // ftyp
    const fetchFn = (async (_url: string, init: RequestInit) => {
      const h = new Headers(init.headers as HeadersInit);
      seen.push(h.get("authorization"));
      if (seen.length === 1)
        return new Response(null, {
          status: 302,
          headers: { location: "https://cdn.example.net/v.mp4" },
        });
      return new Response(mp4, { status: 200 });
    }) as typeof fetch;
    const out = await downloadVideo("https://vendor.example.com/v.mp4", {
      fetchFn,
      resolveFn: async () => ["93.184.216.34"],
      headers: { Authorization: "Bearer secret" },
      allowedOrigins: ["https://vendor.example.com"],
    });
    expect(out.contentType).toContain("mp4");
    expect(seen).toEqual(["Bearer secret", null]);
  });

  test("#384 无时间戳 blob 永不被孤儿清扫删除", async () => {
    const deleted: string[] = [];
    const ctx = {
      blobs: {
        list: async () => [
          { key: "unknown-age" },
          { key: "nan-age", createdAtMs: Number.NaN },
        ],
        delete: async (k: string) => { deleted.push(k); },
      },
    };
    const out = await sweepOrphanBlobs(ctx as never);
    expect(out).toEqual({ checked: 0, deleted: 0 });
    expect(deleted).toEqual([]);
  });
});
