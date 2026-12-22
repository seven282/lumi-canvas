// v1.6.89 FilmCraft link-mode handoff: pinned alpha version,
// attribution, final-import gate, bilingual readme.
import { describe, expect, test } from "bun:test";
import {
  FILMCRAFT_NOTICE,
  FILMCRAFT_RELEASE_URL,
  FILMCRAFT_VERSION,
  classifyFinalImport,
  filmcraftHandoffReadme,
} from "../client/src/lib/filmcraft";

describe("filmcraft handoff (v1.6.89)", () => {
  test("version pinned to checked alpha release", () => {
    expect(FILMCRAFT_VERSION).toBe("0.21.1");
    expect(FILMCRAFT_RELEASE_URL).toContain("v0.21.1");
    expect(FILMCRAFT_NOTICE).toContain("MIT OR Apache-2.0");
    expect(FILMCRAFT_NOTICE).toContain("does not bundle");
  });

  test("final import accepts mp4/webm within cap only", () => {
    expect(classifyFinalImport("final.mp4", "video/mp4", 1024))
      .toEqual({ ok: true, mimeType: "video/mp4" });
    expect(classifyFinalImport("final.webm", "", 1024))
      .toEqual({ ok: true, mimeType: "video/webm" });
    expect(classifyFinalImport("final.mov", "video/quicktime", 1024).ok)
      .toBe(false);
    expect(classifyFinalImport("final.mp4", "video/mp4", 0).ok).toBe(false);
    expect(classifyFinalImport("final.mp4", "video/mp4", 25 * 1024 * 1024).ok)
      .toBe(false);
  });

  test("readme is bilingual and names the round trip", () => {
    const text = filmcraftHandoffReadme("小鹿周末", 4, 6);
    expect(text).toContain("镜头 4");
    expect(text).toContain("timeline.otio");
    expect(text).toContain("4 shots");
    expect(text).toContain("filmcraft-cjk-sc.otf");
  });
});
