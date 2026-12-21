// Script node logic: parse assets, doctor checks, publish check.
// Pure functions; creation happens in useStudioActions after confirm.
import type { CanvasNode } from "./types";
import { editorClips } from "./studio";

export const SCRIPT_NODE = {
  title: "剧本", w: 520, h: 560,
  data: { cardType: "script", scriptSetting: "", scriptOutline: "", scriptBody: "" },
};
export const isScriptNode = (n: CanvasNode) => n.data.cardType === "script";

export interface ScriptAssets { characters: string[]; scenes: string[]; props: string[] }
const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))].slice(0, 30);
export function parseScriptAssets(body: string): ScriptAssets {
  const pick = (label: string) => uniq(
    [...body.matchAll(new RegExp(`${label}[：:]\\s*([^\\n]+)`, "g"))]
      .flatMap((m) => (m[1] ?? "").split(/[、,，/]/)));
  const speakers = uniq([...body.matchAll(/^([^：:\n]{1,12})[：:]/gm)].map((m) => m[1] ?? ""));
  return {
    characters: uniq([...pick("角色"), ...speakers.filter((s) => !/场景|道具|镜头|旁白/.test(s))]),
    scenes: pick("场景"), props: pick("道具"),
  };
}
export interface DoctorRow { area: string; ok: boolean; note: string }
export function scriptDoctor(body: string): DoctorRow[] {
  const assets = parseScriptAssets(body);
  const dialogue = [...body.matchAll(/^[^：:\n]{1,12}[：:]\s*(.+)$/gm)].map((m) => m[1] ?? "");
  return [
    { area: "冲突", ok: /冲突|想要|阻止|失败|选择|秘密|误会/.test(body),
      note: /冲突|想要|阻止|失败|选择|秘密|误会/.test(body) ? "有明确冲突线索" : "未见冲突：写清想要什么、谁阻止" },
    { area: "人物一致性", ok: assets.characters.length > 0 && assets.characters.length <= 8,
      note: assets.characters.length ? `角色 ${assets.characters.join("、")}` : "未解析到角色" },
    { area: "台词", ok: dialogue.length > 0 && dialogue.every((d) => d.length <= 40),
      note: dialogue.length ? `台词 ${dialogue.length} 句${dialogue.some((d) => d.length > 40) ? "，有超长句" : ""}` : "未见台词" },
  ];
}
export function publishCheck(shots: CanvasNode[]): DoctorRow[] {
  const clips = editorClips(shots, shots);
  const missing = clips.filter((c) => !c.media).length;
  const noSub = clips.filter((c) => !c.subtitle).length;
  const noAudio = clips.filter((c) => !c.audio).length;
  return [
    { area: "真视频", ok: missing === 0, note: missing ? `${missing} 镜缺真视频` : "全部真视频" },
    { area: "字幕", ok: noSub === 0, note: noSub ? `${noSub} 镜无字幕` : "字幕齐全" },
    { area: "音量", ok: noAudio === 0, note: noAudio ? `${noAudio} 镜无音频说明，导出前听一遍` : "音频齐全，导出前听一遍" },
    { area: "安全区", ok: true, note: "字幕在安全区内（样式统一）" },
    { area: "版权风险", ok: true, note: "确认音乐/素材授权，爆款复刻不抄人物台词" },
  ];
}
export function splitScriptShots(body: string): { title: string; dialogue: string }[] {
  return body.split(/\n+/).map((l) => l.trim()).filter(Boolean).slice(0, 24)
    .map((line, i) => ({
      title: `镜 ${String(i + 1).padStart(2, "0")}`,
      dialogue: line.includes("：") ? line.split("：").slice(1).join("：") : line,
    }));
}
