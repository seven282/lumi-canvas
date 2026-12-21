// Storyboard batch export （分镜批量导出， v1.2.5 split from
// useExports): build the ZIP entries — notes with music suggestion,
// storyboard table, prompt pack, shot pictures — the hook only
// saves the blob and reports.
import { makeZipBlobAsync } from "./zip-async";
import { parseDurationSeconds } from "./primitives";
import type { ZipPartEntry } from "./zip-async";
import { buildShotPromptPack, buildStoryboardCsv } from "./export-pack";
import { storyboardPackManifest, suggestMusic } from "./music-suggest";
import { shotImageNode, sortedShots } from "./node-utils";
import type { CanvasEdge, CanvasNode } from "./types";

export async function buildStoryboardBatchZip(args: {
  boardName: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  linkedCharactersOf: (shotId: number) => CanvasNode[];
  linkedPromptsOf: (shotId: number) => CanvasNode[];
}): Promise<{ blob: Blob; shotCount: number; imageCount: number } | null> {
  const { boardName, nodes, edges } = args;
  const shots = sortedShots(nodes);
  if (shots.length === 0) return null;
  const music = suggestMusic(
    shots,
    shots.map((s) => parseDurationSeconds(s.data.duration)),
  );
  const enc = new TextEncoder();
  const manifest = storyboardPackManifest(
    shots.map((s) => ({
      title: s.title,
      hasImage: !!(s.imageUrl || shotImageNode(s, nodes, edges)?.imageUrl),
    })),
  );
  const notes = [
    `# ${boardName} · 分镜说明`, "",
    `- 镜头数：${shots.length}`,
    `- 配乐建议：${music.soundLine}（${music.reason}）`, "",
    ...shots.flatMap((s, i) => [
      `## 镜 ${i + 1} · ${s.title || "未命名镜头"}`,
      `- 景别/机位：${[s.data.shotSize, s.data.angle].filter(Boolean).join(" / ") || "未填"}`,
      `- 场景/动作：${[s.data.scene, s.data.action].filter(Boolean).join("；") || "未填"}`,
      `- 台词：${s.data.dialogue || "无"} · 时长：${s.data.duration || "未填"}`,
      `- 音效/配乐：${s.data.sound || music.soundLine}`,
      `- 转场：${s.data.transition || "叠化"}`, "",
    ]),
  ].join("\n");
  const textByName: Record<string, string> = {
    "分镜说明.md": notes,
    "分镜表.csv": buildStoryboardCsv(nodes, args.linkedCharactersOf, args.linkedPromptsOf, edges),
    "逐镜提示词包.txt": buildShotPromptPack(boardName, nodes, args.linkedCharactersOf, args.linkedPromptsOf, edges),
  };
  const entries: ZipPartEntry[] = [];
  let imageCount = 0;
  for (const item of manifest) {
    if (item.kind === "text") {
      entries.push({ name: item.name, data: enc.encode(textByName[item.name] ?? "") });
      continue;
    }
    const shot = item.shotIndex != null ? shots[item.shotIndex] : undefined;
    const url =
      shot?.imageUrl ||
      (shot ? shotImageNode(shot, nodes, edges)?.imageUrl : null);
    if (!url) continue;
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const blob = await res.blob();
      const ext = blob.type.includes("jpeg")
        ? "jpg"
        : blob.type.includes("webp")
          ? "webp"
          : "png";
      // Blob part: async ZIP CRCs in yielding slices (see zip-async).
      entries.push({ name: item.name.replace(/\.png$/, `.${ext}`), data: blob });
      imageCount += 1;
    } catch {
      // Picture unavailable: the text pack still ships.
    }
  }
  return { blob: await makeZipBlobAsync(entries), shotCount: shots.length, imageCount };
}
