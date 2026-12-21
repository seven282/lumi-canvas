// Text export packs: Markdown / prompts / project JSON / CSV /
  // storyboard CSV / shot prompt pack, all from the same card summaries.
import { localeTag } from "./i18n";
import { csvCell, parseDurationSeconds } from "./primitives";
import { stripLeadingTitle } from "./primitives";
import { KIND_META } from "./kind-meta";
import {
audioLabel, edgeDisplayLabel,
frameMembers, isFavorite, linkedOfKind, shotSeqLabel, slotFilledCount, SLOT_DEFS,
sortedShots, summaryLines, tagsOf, type LinkedCharacters,
} from "./node-utils";
import { adapterPack, characterPack, frameTitlesOf, shotVideoPrompt } from "./prompt-pack";
import type { CanvasEdge, CanvasNode, Kind } from "./types";
import { videoModelOf } from "./video";
import { parseAnnotations } from "./image-hash-annotations";
import { annotationNoteLines } from "./reference-annotations";

export function buildMarkdownPack(
  boardName: string,
  nodes: CanvasNode[],
  linkedCharactersOf: LinkedCharacters,
  imageFileByNodeId?: Map<number, string>,
  edges: CanvasEdge[] = [],
): string {
  const byKind = (kind: Kind) => nodes.filter((n) => n.kind === kind);
  const lines: string[] = [`# ${boardName} · 人物资产包`, ""];
  const chars = byKind("character");
  if (chars.length) {
    lines.push("## 人物", "");
    for (const c of chars) {
      lines.push(characterPack(c.title, c.data));
      const slotBits = SLOT_DEFS.map((slot) => {
        const id = Number(c.data[slot.key]);
        const target = nodes.find((n) => n.id === id);
        return `${slot.label}${target ? `：${target.title || "未命名"}` : "（未填）"}`;
      });
      lines.push(`多角度资产槽（${slotFilledCount(c, nodes)}/4）：${slotBits.join(" · ")}`);
      const img = imageFileByNodeId?.get(c.id);
      if (img) lines.push(`参考图文件：${img}`);
      lines.push("");
    }
  }
  const subjects = byKind("subject");
  if (subjects.length) {
    lines.push("## 主体库", "");
    for (const c of subjects) {
      lines.push(`### 主体 · ${c.title || "未命名"}`);
      lines.push(characterPack(c.title, c.data, false));
      const refIds = (c.data.refIds ?? "").split(",").map(Number).filter((v) => v > 0);
      const refs = refIds.map((id) => nodes.find((n) => n.id === id)).filter(Boolean) as CanvasNode[];
      if (refs.length) lines.push(`参考图（${refs.length}）：${refs.map((r) => r.title || "未命名").join("、")}`);
      const img = imageFileByNodeId?.get(c.id);
      if (img) lines.push(`主体图文件：${img}`);
      lines.push("");
    }
  }
  const audios = byKind("audio");
  if (audios.length) {
    lines.push("## 音频", "");
    for (const a of audios) {
      lines.push(`### ${audioLabel(a)}`);
      if (stripLeadingTitle(a.data.note, a.title).trim()) lines.push(`说明：${stripLeadingTitle(a.data.note, a.title).trim()}`);
      if (a.data.transcript) lines.push(`台词文本：「${a.data.transcript}」`);
      const img = imageFileByNodeId?.get(a.id);
      if (img) lines.push(`音频文件：${img}`);
      lines.push("");
    }
  }
  const images = byKind("image");
  if (images.length) {
    lines.push("## 参考图", "");
    for (const n of images) {
      lines.push(`### ${n.title || "参考图"}`);
      if (stripLeadingTitle(n.data.caption, n.title).trim()) lines.push(`说明：${stripLeadingTitle(n.data.caption, n.title).trim()}`);
      if (stripLeadingTitle(n.data.prompt, n.title).trim()) lines.push(`生成提示词：${stripLeadingTitle(n.data.prompt, n.title).trim()}`);
      const marks = parseAnnotations(n.data);
      if (marks.length) {
        lines.push(`参考图标注（${marks.length} 处，编号与图上圈注对应）：`);
        for (const line of annotationNoteLines(marks)) lines.push(`- ${line}`);
      }
      const img = imageFileByNodeId?.get(n.id);
      if (img) lines.push(`图片文件：${img}`);
      lines.push("");
    }
  }
  const shots = sortedShots(nodes);
  if (shots.length) {
    const totalSec = shots.reduce(
      (sum, s) => sum + parseDurationSeconds(s.data.duration),
      0,
    );
    lines.push(
      `## 分镜序列（${shots.length} 镜${totalSec > 0 ? ` · 总时长约 ${totalSec} 秒` : ""}）`,
      "",
    );
    shots.forEach((s, i) => {
      const d = s.data;
      lines.push(`### 镜 ${shotSeqLabel(s, i)} · ${s.title || "未命名镜头"}`);
      const meta = [
        d.duration && `时长 ${d.duration}`,
        d.shotSize && `景别 ${d.shotSize}`,
        d.camera && `运镜 ${d.camera}`,
        d.transition && `转场 ${d.transition}`,
      ]
        .filter(Boolean)
        .join(" · ");
      if (meta) lines.push(meta);
      const linked = linkedCharactersOf(s.id);
      if (linked.length)
        lines.push(`出场主体/人物：${linked.map((c) => c.title || "未命名").join("、")}`);
      if (d.scene) lines.push(`场景：${d.scene}`);
      if (d.action) lines.push(`动作：${d.action}`);
      if (d.dialogue) lines.push(`台词：「${d.dialogue}」`);
      if (d.sound) lines.push(`音效/配乐：${d.sound}`);
      const linkedAudio = linkedOfKind(nodes, edges, s.id, ["audio"]);
      if (linkedAudio.length) lines.push(`音频：${linkedAudio.map(audioLabel).join("、")}`);
      const frames = frameTitlesOf(s, nodes);
      if (frames.first) lines.push(`首帧：${frames.first}`);
      if (frames.last) lines.push(`尾帧：${frames.last}`);
      lines.push(`视频提示词：${shotVideoPrompt(s, linked, [], frames)}`, "");
    });
  }
  const prompts = byKind("prompt");
  if (prompts.length) {
    lines.push("## 提示词", "");
    for (const p of prompts) {
      lines.push(`### ${p.title || "提示词"}`, stripLeadingTitle(p.data.prompt, p.title));
      if (p.data.negative) lines.push(`负面：${p.data.negative}`);
      if (p.data.params) lines.push(`参数：${p.data.params}`);
      lines.push("");
    }
  }
  const adapters = nodes.filter(
    (n) => n.kind === "ipadapter" || n.kind === "instantid",
  );
  if (adapters.length) {
    lines.push("## IP-Adapter / InstantID", "");
    for (const a of adapters) {
      lines.push(adapterPack(a));
      const img = imageFileByNodeId?.get(a.id);
      if (img) lines.push(`参考图文件：${img}`);
      lines.push("");
    }
  }
  const frames = byKind("frame");
  if (frames.length) {
    lines.push("## 分组", "");
    for (const f of frames) {
      const members = frameMembers(f, nodes);
      lines.push(`### ${f.title || "分组"}（${members.length} 张卡）`);
      if (stripLeadingTitle(f.data.note, f.title).trim()) lines.push(stripLeadingTitle(f.data.note, f.title).trim());
      for (const m of members) {
        lines.push(`- ${KIND_META[m.kind].label}：${m.title || "未命名"}`);
      }
      lines.push("");
    }
  }
  const tagged = nodes.filter((n) => tagsOf(n).length > 0 || isFavorite(n));
  if (tagged.length) {
    lines.push("## 标签与收藏", "");
    for (const n of tagged) {
      const bits = [
        isFavorite(n) ? "★ 收藏" : "",
        tagsOf(n).length ? `标签：${tagsOf(n).join("、")}` : "",
      ].filter(Boolean);
      lines.push(`- ${n.title || "未命名"}（${bits.join("；")}）`);
    }
    lines.push("");
  }
  if (edges.length) {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const rels = edges
      .map((e) => {
        const a = byId.get(e.fromId);
        const b = byId.get(e.toId);
        if (!a || !b) return "";
        const label = edgeDisplayLabel(e, a, b);
        return `- ${a.title || KIND_META[a.kind].label} —${label ? `「${label}」` : ""}→ ${b.title || KIND_META[b.kind].label}`;
      })
      .filter(Boolean);
    if (rels.length) lines.push("## 连线关系", "", ...rels, "");
  }
  const comments = byKind("comment");
  if (comments.length) {
    lines.push("## 批注", "");
    for (const n of comments) {
      lines.push(
        `### ${n.title || "批注"}（${n.data.status === "done" ? "已解决" : "待处理"}${n.data.author ? ` · ${n.data.author}` : ""}）`,
        stripLeadingTitle(n.data.text, n.title),
        "",
      );
    }
  }
  const texts = byKind("text");
  if (texts.length) {
    lines.push("## 文字", "");
    for (const n of texts) {
      if ((n.data.text ?? "").trim()) lines.push(n.data.text ?? "", "");
    }
  }
  const notes = byKind("note");
  if (notes.length) {
    lines.push("## 便签", "");
    for (const n of notes) {
      lines.push(`### ${n.title || "便签"}`, stripLeadingTitle(n.data.text, n.title), "");
    }
  }
  return lines.join("\n");
}

export function buildPromptsText(
  boardName: string,
  nodes: CanvasNode[],
  linkedCharactersOf: LinkedCharacters,
): string {
  const lines: string[] = [`${boardName} · 提示词汇总`, ""];
  for (const c of nodes.filter((n) => n.kind === "subject")) {
    lines.push(`【主体】${c.title || "未命名"}`);
    if (stripLeadingTitle(c.data.prompt, c.title).trim()) lines.push(`一致性提示词：${stripLeadingTitle(c.data.prompt, c.title).trim()}`);
    if (c.data.negative) lines.push(`负面提示词：${c.data.negative}`);
    if (c.data.consistency) lines.push(`一致性备注：${c.data.consistency}`);
    lines.push("");
  }
  for (const c of nodes.filter((n) => n.kind === "character")) {
    lines.push(`【人物】${c.title || "未命名"}`);
    if (stripLeadingTitle(c.data.prompt, c.title).trim()) lines.push(`一致性提示词：${stripLeadingTitle(c.data.prompt, c.title).trim()}`);
    if (c.data.negative) lines.push(`负面提示词：${c.data.negative}`);
    lines.push("");
  }
  sortedShots(nodes).forEach((s, i) => {
    lines.push(
      `【镜 ${shotSeqLabel(s, i)}】${s.title || "未命名镜头"}${s.data.duration ? ` · ${s.data.duration}` : ""}`,
    );
    lines.push(
      `视频提示词：${shotVideoPrompt(s, linkedCharactersOf(s.id), [], frameTitlesOf(s, nodes))}`,
    );
    lines.push("");
  });
  for (const p of nodes.filter((n) => n.kind === "prompt")) {
    lines.push(`【提示词】${p.title || "提示词"}`);
    if (stripLeadingTitle(p.data.prompt, p.title).trim()) lines.push(stripLeadingTitle(p.data.prompt, p.title).trim());
    if (p.data.negative) lines.push(`负面：${p.data.negative}`);
    if (p.data.params) lines.push(`参数：${p.data.params}`);
    lines.push("");
  }
  for (const a of nodes.filter(
    (n) => n.kind === "ipadapter" || n.kind === "instantid",
  )) {
    lines.push(adapterPack(a), "");
  }
  return lines.join("\n");
}

export function buildProjectData(
  boardName: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  imageFileByNodeId?: Map<number, string>,
): Record<string, unknown> {
  return {
    format: "infinite-canvas-project",
    version: 1,
    exportedAt: new Date().toISOString(),
    board: { name: boardName },
    nodes: nodes.map((n) => ({
      id: n.id,
      kind: n.kind,
      title: n.title,
      x: n.x,
      y: n.y,
      w: n.w,
      h: n.h,
      z: n.z,
      color: n.color,
      data: n.data,
      imageFile: imageFileByNodeId?.get(n.id) ?? null,
    })),
    edges: edges.map((e) => ({
      fromId: e.fromId,
      toId: e.toId,
      label: e.label ?? "",
    })),
  };
}

export function buildCsv(
  nodes: CanvasNode[],
  linkedCharactersOf: LinkedCharacters,
): string {
  const header = [
    "编号",
    "类型",
    "标题",
    "内容摘要",
    "提示词",
    "负面提示词",
    "有参考图",
    "标签",
    "收藏",
    "所属分组",
    "更新时间",
  ];
  const rows = nodes.map((n, i) => {
    const prompt =
      n.kind === "shot"
        ? shotVideoPrompt(n, linkedCharactersOf(n.id))
        : stripLeadingTitle(n.data.prompt, n.title).trim();
    return [
      String(i + 1),
      KIND_META[n.kind].label,
      n.title || "未命名",
      summaryLines(n).join(" / "),
      prompt,
      n.data.negative ?? "",
      n.imageUrl ? "是" : "否",
      tagsOf(n).join(" "),
      isFavorite(n) ? "★" : "",
      nodes
        .filter((f) => f.kind === "frame" && frameMembers(f, nodes).some((m) => m.id === n.id))
        .map((f) => f.title || "分组")
        .join("、"),
      new Date(n.updatedAt).toLocaleString(localeTag(), { hour12: false }),
    ]
      .map(csvCell)
      .join(",");
  });
  // BOM so Excel opens the Chinese headers correctly.
  return `\uFEFF${[header.map(csvCell).join(","), ...rows].join("\r\n")}`;
}

/** 分镜表 CSV: one row per shot in storyboard order. */
export function buildStoryboardCsv(
  nodes: CanvasNode[],
  linkedCharactersOf: LinkedCharacters,
  linkedPromptsOf: (shotId: number) => CanvasNode[],
  edges: CanvasEdge[] = [],
): string {
  const header = [
    "镜号", "标题", "时长", "景别", "机位", "运镜", "焦段", "光线", "场景", "动作与表演", "节拍", "台词",
    "音效/配乐", "音频卡", "转场", "运动方向", "目标模型", "质检结论", "出场主体/人物", "首帧", "尾帧", "视频提示词", "负面提示词",
  ];
  const rows = sortedShots(nodes).map((s, i) => {
    const d = s.data;
    const frames = frameTitlesOf(s, nodes);
    return [
      shotSeqLabel(s, i),
      s.title || "未命名镜头",
      d.duration ?? "",
      d.shotSize ?? "",
      d.angle ?? "",
      d.camera ?? "",
      d.lens ?? "",
      d.lighting ?? "",
      d.scene ?? "",
      d.action ?? "",
      d.beats ?? "",
      d.dialogue ?? "",
      d.sound ?? "",
      linkedOfKind(nodes, edges, s.id, ["audio"]).map(audioLabel).join("、"),
      d.transition ?? "",
      d.screenDir ?? "",
      videoModelOf(d.model).label,
      d.qcVerdict || "未检",
      linkedCharactersOf(s.id).map((c) => c.title || "未命名").join("、"),
      frames.first ?? "",
      frames.last ?? "",
      shotVideoPrompt(s, linkedCharactersOf(s.id), linkedPromptsOf(s.id), frames),
      d.negative ?? "",
    ]
      .map(csvCell)
      .join(",");
  });
  return `\uFEFF${[header.map(csvCell).join(","), ...rows].join("\r\n")}`;
}

/** 逐镜提示词包: copy-ready block per shot, in storyboard order. */
export function buildShotPromptPack(
  boardName: string,
  nodes: CanvasNode[],
  linkedCharactersOf: LinkedCharacters,
  linkedPromptsOf: (shotId: number) => CanvasNode[],
  edges: CanvasEdge[] = [],
): string {
  const shots = sortedShots(nodes);
  const totalSec = shots.reduce(
    (sum, s) => sum + parseDurationSeconds(s.data.duration),
    0,
  );
  const lines: string[] = [
    `${boardName} · 逐镜提示词包（${shots.length} 镜${totalSec > 0 ? ` · 总时长约 ${totalSec} 秒` : ""}）`,
    "按镜号顺序逐段粘贴到视频生成工具；人物一致性、运镜、音效、首尾帧都已拼好。",
    "",
  ];
  shots.forEach((s, i) => {
    const d = s.data;
    const frames = frameTitlesOf(s, nodes);
    lines.push(
      `===== 镜 ${shotSeqLabel(s, i)} · ${s.title || "未命名镜头"}${d.duration ? ` · ${d.duration}` : ""}${d.shotSize ? ` · ${d.shotSize}` : ""}${d.model ? ` · ${videoModelOf(d.model).label}格式` : ""} =====`,
    );
    if (frames.first) lines.push(`首帧图：${frames.first}（图生视频时选这张）`);
    if (frames.last) lines.push(`尾帧图：${frames.last}`);
    lines.push(
      shotVideoPrompt(s, linkedCharactersOf(s.id), linkedPromptsOf(s.id), frames),
    );
    if (d.dialogue) lines.push(`台词：「${d.dialogue}」`);
    if (d.sound) lines.push(`音效/配乐：${d.sound}`);
    const linkedAudio = linkedOfKind(nodes, edges, s.id, ["audio"]);
    if (linkedAudio.length) lines.push(`音频：${linkedAudio.map(audioLabel).join("、")}`);
    lines.push("");
  });
  return lines.join("\n");
}
