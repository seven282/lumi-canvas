// Unit tests for server pure logic (parseData, edge labels).
// Run: bun test tests
import { describe, expect, test } from "bun:test";
import {
  defaultEdgeLabel,
  parseData,
  stripCardLock,
  stripCardLockJson,
} from "../server/src/core";

describe("parseData", () => {
  test("keeps string fields only", () => {
    expect(parseData('{"prompt":"小鹿","n":3,"ok":true,"nested":{"a":1}}')).toEqual({
      prompt: "小鹿",
    });
  });
  test("malformed / non-object JSON degrades to empty, never throws", () => {
    expect(parseData("{oops")).toEqual({});
    expect(parseData("[1,2]")).toEqual({});
    expect(parseData('"text"')).toEqual({});
    expect(parseData("")).toEqual({});
    expect(parseData("{}")).toEqual({});
  });
});

describe("defaultEdgeLabel", () => {
  test("known kind pairs get relation labels", () => {
    expect(defaultEdgeLabel("character", "shot")).toBe("出场");
    expect(defaultEdgeLabel("subject", "shot")).toBe("主体出场");
    expect(defaultEdgeLabel("audio", "shot")).toBe("配音/音效");
    expect(defaultEdgeLabel("image", "instantid")).toBe("人脸参考");
  });
  test("unknown pairs fall back to 引用", () => {
    expect(defaultEdgeLabel("note", "note")).toBe("引用");
    expect(defaultEdgeLabel("bogus", "bogus")).toBe("引用");
  });
});

describe("stripCardLock (copies start unlocked)", () => {
  test("object form drops only layerLocked", () => {
    expect(stripCardLock({ layerLocked: "1", locked: "1", prompt: "小鹿" })).toEqual({
      locked: "1",
      prompt: "小鹿",
    });
    const plain = { prompt: "小鹿" };
    expect(stripCardLock(plain)).toBe(plain);
  });
  test("json form strips the flag, malformed input passes through", () => {
    expect(
      JSON.parse(stripCardLockJson('{"layerLocked":"1","prompt":"小鹿"}')),
    ).toEqual({ prompt: "小鹿" });
    expect(stripCardLockJson('{"prompt":"小鹿"}')).toBe('{"prompt":"小鹿"}');
    expect(stripCardLockJson("{oops")).toBe("{oops");
  });
});
