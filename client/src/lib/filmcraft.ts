// FilmCraft professional-editing handoff (v1.6.89, link mode).
// Verified 2026-12-22: FilmCraft's official ?host=parent bridge
// needs a same-origin iframe hosting its static web build
// (~13 MB WASM, ~5 MB compressed, application/wasm MIME,
// immutable caching, OPFS). This platform ships one bundle and
// serves blobs sandboxed, so it cannot independently host that
// site same-origin; per the approved fallback we hand off via
// OTIO/FCPXML + media pack, open the official FilmCraft, and
// import the finished file back onto the final card. Version
// pinned to the latest alpha release checked that day.
export const FILMCRAFT_VERSION = "0.21.1";
export const FILMCRAFT_RELEASE_URL =
  "https://github.com/storytold/filmcraft/releases/tag/v0.21.1";
export const FILMCRAFT_REPO_URL = "https://github.com/storytold/filmcraft";

/** Attribution kept with every handoff (MIT OR Apache-2.0);
 *  no third-party branding is used as our own. */
export const FILMCRAFT_NOTICE = [
  "FilmCraft is an open-source non-linear video editor",
  "(MIT OR Apache-2.0), copyright the FilmCraft contributors.",
  `Source and releases: ${FILMCRAFT_REPO_URL}`,
  `This handoff targets FilmCraft v${FILMCRAFT_VERSION} (alpha).`,
  "lumi canvas does not bundle or redistribute FilmCraft.",
].join("\n");

/** Final-import gate mirroring the server action (mp4/webm,
 *  24 MB cap, magic bytes re-checked server-side). */
export function classifyFinalImport(
  name: string,
  mime: string,
  size: number,
): { ok: true; mimeType: "video/mp4" | "video/webm" } | { ok: false; reason: string } {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const mimeType =
    mime === "video/mp4" || ext === "mp4" || ext === "m4v"
      ? "video/mp4"
      : mime === "video/webm" || ext === "webm"
        ? "video/webm"
        : null;
  if (!mimeType) {
    return { ok: false, reason: "只收 MP4 / WebM 成片（FilmCraft 导出选 H.264 MP4）" };
  }
  if (size <= 0) return { ok: false, reason: "文件为空，重新导出后再导入" };
  if (size > 24 * 1024 * 1024) {
    return { ok: false, reason: "成片超过 24MB 上限，先压缩或分段导出" };
  }
  return { ok: true, mimeType };
}

export function filmcraftHandoffReadme(
  boardName: string,
  shotCount: number,
  mediaCount: number,
): string {
  return [
    `# ${boardName || "未命名项目"} · FilmCraft 交接包`,
    "",
    `镜头 ${shotCount} · 素材文件 ${mediaCount}（media/）`,
    "",
    "1. 打开 FilmCraft（桌面版，或自托管官方 Web 包；",
    `   锁定版本 v${FILMCRAFT_VERSION} alpha）：${FILMCRAFT_RELEASE_URL}`,
    "2. 导入 timeline.otio（或 timeline.fcpxml）对齐镜头，",
    "   media/ 里是逐镜视频/图与音频，subtitles.srt 是字幕。",
    "3. 修剪、调色、字幕后导出 H.264 MP4（≤24MB），",
    "   回 lumi canvas 剪辑工作区「专业剪辑」导入成片回流成片卡。",
    "4. FilmCraft 项目文件（.fcproj）留在本机，下次在",
    "   FilmCraft 里打开继续剪；简体中文界面需官方包内",
    "   filmcraft-cjk-sc.otf 字体，Web 版 WebGPU 优先、",
    "   WebGL2 回退，均由 FilmCraft 自身处理。",
    "",
    "---",
    "",
    `# ${boardName || "Untitled"} · FilmCraft handoff`,
    "",
    `${shotCount} shots · ${mediaCount} media files (media/)`,
    `Open FilmCraft v${FILMCRAFT_VERSION} (alpha), import`,
    "timeline.otio (or .fcpxml), relink media/, add",
    "subtitles.srt, export H.264 MP4 (≤24 MB), then import",
    "it back in lumi canvas (Editor > Professional editing).",
    "",
    FILMCRAFT_NOTICE,
    "",
  ].join("\n");
}
