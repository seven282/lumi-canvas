// card is never a timeline shot; a generated clip always beats the first-frame image animation, never the reverse.
import { clipSeconds } from "./primitives";

export type ShotRole = "timeline" | "reference" | "cover" | "final";
export type ShotMediaKind = "video" | "image" | "missing";
/** Playability, split from the persisted gen status (v1.6.82):
 *  a clip key whose URL never resolved is NOT a playable video. */
export type ShotMediaState = "video-ready" | "key-unresolved"
  | "image-animation" | "missing";
export type ShotMediaSource = "generated" | "imported" | "image" | "none";
export type ShotGenStatus =
  | "verified" | "ready" | "running" | "failed" | "pending";

export interface ShotLike {
  kind?: string;
  title?: string;
  data: Record<string, string>;
  genVideoUrl?: string | null;
  imageUrl?: string | null;
  thumbUrl?: string | null;
}

const ROLES: ShotRole[] = ["timeline", "reference", "cover", "final"];

/** Role of a shot card. Explicit data.shotRole wins; legacy cards fall back to finalFilm / the weekend reference
 *  import key / a 分镜参考 title so old boards heal without a rewrite. */
export function shotRoleOf(shot: ShotLike): ShotRole {
  const role = (shot.data.shotRole ?? "").trim() as ShotRole;
  if (ROLES.includes(role)) return role;
  if (shot.data.finalFilm === "1") return "final";
  if (shot.data.importKey === "lumi-weekend-shot") return "reference";
  if ((shot.title ?? "").includes("分镜参考")) return "reference";
  return "timeline";
}

export function isTimelineShot(shot: ShotLike): boolean {
  return (shot.kind === undefined || shot.kind === "shot") &&
    shotRoleOf(shot) === "timeline";
}

export const SHOT_ROLE_LABEL: Record<ShotRole, string> = {
  timeline: "分镜", reference: "参考", cover: "封面", final: "成片",
};

/** Generation status from persisted fields only (genStatus is
 *  server-stamped; a clip key alone still counts as ready). */
export function shotGenStatusOf(data: Record<string, string>): ShotGenStatus {
  const s = (data.genStatus ?? "").trim();
  if (s === "已生成验收" || s === "verified") return "verified";
  if (s === "生成中" || s === "排队中" || s === "running" || s === "queued")
    return "running";
  if (s === "生成失败" || s === "failed") return "failed";
  if (data.genVideoKey || s === "已生成" || s === "ready") return "ready";
  return "pending";
}

export interface ShotMedia {
  kind: ShotMediaKind;
  state: ShotMediaState;
  source: ShotMediaSource;
  status: ShotGenStatus;
  /** Badge copy: 已验收/真视频/图片动画/生成中/失败/待生成. */
  label: string;
  url: string | null;
  poster: string | null;
  durationSec: number;
  hasVideo: boolean;
  /** Real media size when persisted (genVideoW/H etc.); 0 = unknown. */
  width: number; height: number; aspect: number;
}

/** Resolve what a shot plays: playable generated clip > imported
 *  clip > first-frame image animation > missing. hasVideo is true
 *  ONLY with a non-empty playable URL; a genVideoKey whose URL did
 *  not resolve falls back to the imported clip, else surfaces as
 *  key-unresolved (never 已验收/真视频 over a poster). `imageUrl`
 *  is the resolved first-frame/subject picture. */
export function resolveShotMedia(
  shot: ShotLike,
  imageUrl?: string | null,
): ShotMedia {
  const data = shot.data;
  const status = shotGenStatusOf(data);
  const poster = imageUrl ?? shot.thumbUrl ?? shot.imageUrl ?? null;
  const durationSec = clipSeconds(data) || 3;
  const genUrl = (shot.genVideoUrl ?? "").trim() ||
    (data.genVideoKey ? (data.genVideoUrl ?? "").trim() : "") || null;
  const imported = (data.importedVideoUrl ?? "").trim() || null;
  const width = Number(data.genVideoW) || Number(data.mediaW) ||
    Number(data.imageW) || 0;
  const height = Number(data.genVideoH) || Number(data.mediaH) ||
    Number(data.imageH) || 0;
  const dims = { width, height,
    aspect: width > 0 && height > 0 ? width / height : 0 };
  if (genUrl) {
    return {
      kind: "video", state: "video-ready", source: "generated", status,
      label: status === "verified" ? "已验收" : "真视频",
      url: genUrl, poster, durationSec, hasVideo: true, ...dims,
    };
  }
  if (imported) {
    return {
      kind: "video", state: "video-ready", source: "imported", status,
      label: "真视频", url: imported, poster, durationSec,
      hasVideo: true, ...dims,
    };
  }
  if (data.genVideoKey) {
    return {
      kind: poster ? "image" : "missing", state: "key-unresolved",
      source: poster ? "image" : "none", status,
      label: "视频地址未解析", url: poster, poster, durationSec,
      hasVideo: false, ...dims,
    };
  }
  if (status === "running" || status === "failed") {
    return {
      kind: poster ? "image" : "missing",
      state: poster ? "image-animation" : "missing",
      source: poster ? "image" : "none",
      status, label: status === "running" ? "生成中" : "失败",
      url: poster, poster, durationSec, hasVideo: false, ...dims,
    };
  }
  if (poster) {
    return {
      kind: "image", state: "image-animation", source: "image", status,
      label: "图片动画", url: poster, poster, durationSec,
      hasVideo: false, ...dims,
    };
  }
  return {
    kind: "missing", state: "missing", source: "none", status,
    label: "待生成", url: null, poster: null, durationSec,
    hasVideo: false, ...dims,
  };
}

export interface ShotMediaSummary {
  total: number; video: number; image: number; missing: number;
  unresolved: number;
  running: number; failed: number; totalSec: number;
}

export function summarizeShotMedia(list: ShotMedia[]): ShotMediaSummary {
  const out: ShotMediaSummary = {
    total: list.length, video: 0, image: 0, missing: 0, unresolved: 0,
    running: 0, failed: 0, totalSec: 0,
  };
  for (const m of list) {
    out.totalSec += m.durationSec;
    if (m.state === "key-unresolved") out.unresolved++;
    if (m.hasVideo) out.video++;
    else if (m.kind === "image") out.image++;
    else out.missing++;
    if (m.status === "running") out.running++;
    if (m.status === "failed") out.failed++;
  }
  return out;
}
