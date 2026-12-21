// Round-15 takeover behavior tests (#481-#511 subset): pure
// functions only, no source-string assertions.
import { describe, expect, test } from "bun:test";
import { remapDataRefs, stripInternalData } from "../server/src/core";
import { aiContextLines } from "../server/src/ai-context";
import { NODE_KINDS } from "../server/src/kinds";
import { parseStoredZip } from "../client/src/lib/zip-import";
import { fetchExportBlob } from "../client/src/lib/export-fetch";
import { makeZipBlobAsync } from "../client/src/lib/zip-async";
import { KIND_META } from "../client/src/lib/kind-meta";

describe("review15", () => {
  test("#481 clone remaps sourceShotId and mints a fresh group", () => {
    const out = remapDataRefs(
      { sourceShotId: "7", groupId: "g3", coverNodeId: "9", prompt: "x" },
      new Map([[7, 70], [9, 90]]),
    );
    expect(out.sourceShotId).toBe("70");
    expect(out.coverNodeId).toBe("90");
    expect(out.groupId).not.toBe("g3");
    expect(out.groupId).toContain("g3");
    const orphan = remapDataRefs({ sourceShotId: "7", groupId: "g3" }, new Map());
    expect(orphan.sourceShotId).toBeUndefined();
    expect(orphan.groupId).toBeUndefined();
  });

  test("#482 subject pack strip drops board-local identity", () => {
    const out = stripInternalData({
      prompt: "deer", groupId: "g1", sourceShotId: "5",
      genVideoKey: "gen-video/x.mp4", refIds: "1,2", alias: "lumi",
    });
    expect(out).toEqual({ prompt: "deer", alias: "lumi" });
  });

  test("#483 ai context whitelist excludes internal fields", () => {
    const lines = aiContextLines({
      prompt: "a deer", groupId: "g1", genVideoKey: "k",
      layers: "{}", locked: "1", dialogue: "你好",
    });
    expect(lines.join("\n")).toContain("a deer");
    expect(lines.join("\n")).toContain("你好");
    expect(lines.join("\n")).not.toContain("genVideoKey");
    expect(lines.join("\n")).not.toContain("groupId");
  });

  test("#493 stored zip round-trips project + video entries", async () => {
    const blob = await makeZipBlobAsync([
      { name: "项目数据.json", data: new TextEncoder().encode('{"format":"infinite-canvas-project"}') },
      { name: "videos/01-镜.mp4", data: new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]) },
    ]);
    const entries = parseStoredZip(await blob.arrayBuffer());
    expect(new TextDecoder().decode(entries.get("项目数据.json"))).toContain("infinite-canvas");
    expect(entries.get("videos/01-镜.mp4")?.length).toBe(8);
  });

  test("#500 export fetch failure branch returns null, never throws", async () => {
    expect(await fetchExportBlob("")).toBeNull();
    expect(await fetchExportBlob(null)).toBeNull();
  });

  test("#501 client kind meta matches the server kind list", () => {
    expect(Object.keys(KIND_META).sort()).toEqual([...NODE_KINDS].sort());
  });
});
