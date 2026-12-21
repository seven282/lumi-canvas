// Final-cut checklist （成片检查清单， v1.3.0): auto-evaluated
// pre-export checks over the timeline — every item says pass/fail,
// how many shots are affected, and which shot to fix first. Nothing
// is ticked by hand; fixing the shot ticks the item.
import { dialogueSeconds } from "./dialogue-stats";
import { subtitleChecks } from "./subtitle-qc";

export interface FinalCheckShot {
  id: number;
  title: string;
  data: Record<string, string>;
  /** Whether the shot already has a picture (own or linked). */
  hasImage: boolean;
  durationSec: number;
}

export interface FinalCheckItem {
  key: string;
  label: string;
  pass: boolean;
  /** Shots failing this item (0 when passing). */
  failCount: number;
  detail: string;
  /** First failing shot id, for tap-to-locate; null when passing. */
  firstBadShotId: number | null;
}

export interface FinalChecklist {
  items: FinalCheckItem[];
  passed: number;
  total: number;
  /** True when every item passes — safe to export the final cut. */
  ready: boolean;
  verdict: string;
}

export function finalChecklist(shots: FinalCheckShot[]): FinalChecklist {
  if (shots.length === 0) {
    return {
      items: [],
      passed: 0,
      total: 0,
      ready: false,
      verdict: "还没有镜头，先加镜头再做成片检查",
    };
  }
  const item = (
    key: string,
    label: string,
    bad: FinalCheckShot[],
    okDetail: string,
    badDetail: (n: number) => string,
  ): FinalCheckItem => ({
    key,
    label,
    pass: bad.length === 0,
    failCount: bad.length,
    detail: bad.length === 0 ? okDetail : badDetail(bad.length),
    firstBadShotId: bad[0]?.id ?? null,
  });
  const totalSec = shots.reduce((sum, s) => sum + s.durationSec, 0);
  const items: FinalCheckItem[] = [
    item(
      "image", "每镜有画面",
      shots.filter((s) => !s.hasImage),
      `${shots.length} 个镜头都有画面`,
      (n) => `${n} 个镜头还没有图，生成或连一张图`,
    ),
    item(
      "duration", "每镜有时长",
      shots.filter((s) => s.durationSec <= 0),
      `总时长约 ${Math.round(totalSec)} 秒`,
      (n) => `${n} 个镜头没填时长，时间线排不开`,
    ),
    item(
      "scene-action", "场景与动作齐全",
      shots.filter((s) => !s.data.scene?.trim() || !s.data.action?.trim()),
      "每镜都写了场景和动作",
      (n) => `${n} 个镜头缺场景或动作，分镜表会空着`,
    ),
    item(
      "dialogue-fit", "台词读得完",
      shots.filter(
        (s) =>
          s.durationSec > 0 &&
          dialogueSeconds(s.data.dialogue ?? "") > s.durationSec + 0.5,
      ),
      "台词都在镜头时长内读得完",
      (n) => `${n} 个镜头台词太长，删字或拉长时长`,
    ),
    item(
      "subtitle", "字幕无双重/不截断",
      shots.filter((s) =>
        subtitleChecks(s.data, s.durationSec).some((c) => c.status !== "ok"),
      ),
      "字幕单层、完整显示、台词读得完、与台词一致",
      (n) => `${n} 个镜头字幕有问题（双重文字/截断/对不上），镜头质检里一键修复`,
    ),
    item(
      "sound", "声音有交代",
      shots.filter((s) => !s.data.sound?.trim()),
      "每镜都写了音效/配乐",
      (n) => `${n} 个镜头没写声音，成片会静音`,
    ),
    item(
      "qc", "质检已通过",
      shots.filter((s) => s.data.qcVerdict !== "通过"),
      "每镜质检都通过了",
      (n) => `${n} 个镜头还没质检通过（未检或需修复）`,
    ),
    item(
      "status", "状态已完成",
      shots.filter((s) => s.data.status !== "done"),
      "每镜都标记已完成",
      (n) => `${n} 个镜头状态还没到已完成`,
    ),
  ];
  const passed = items.filter((i) => i.pass).length;
  const ready = passed === items.length;
  return {
    items,
    passed,
    total: items.length,
    ready,
    verdict: ready
      ? `成片检查 ${passed}/${items.length} 全过，可以导出成片包`
      : `成片检查 ${passed}/${items.length}，还差 ${items.length - passed} 项，点条目定位到要修的镜头`,
  };
}
