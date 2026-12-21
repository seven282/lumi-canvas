// Join continuity QC (v1.6.59): transition type, visual
// anchor carried across the cut, first/last-frame handoff,
// cut timing. Pure; wired into shotQcChecks in video.ts.
import { cleanText as clean } from "./primitives";
import type { CardData, QcCheck, ShotQcContext } from "./video";

/** Join continuity: transition type, visual anchor carried
 *  across the cut, first/last-frame handoff, cut timing. */
export function continuityChecks(
data: CardData,
ctx: ShotQcContext,
): QcCheck[] {
const trans = clean(data.trans) || clean(data.transition);
const anchor = clean(data.visualAnchor);
const prevAnchor = clean(ctx.prevVisualAnchor);
const cut = clean(data.cutPoint);
const cutSec = Number.parseFloat(cut);
const cutTooLate = Number.isFinite(cutSec) && ctx.durationSec > 0 &&
cutSec > ctx.durationSec;
const frameHandoff = Boolean(
ctx.prevLastFrameId && clean(data.firstFrameId) &&
ctx.prevLastFrameId !== clean(data.firstFrameId),
);
return [
{
key: "transition",
label: "转场衔接",
status: ctx.hasNext === false || trans? "ok": "warn",
hint: ctx.hasNext === false
? "最后一镜，无需转场"
: trans
? `${trans}到下一镜，合并导出 0.25 秒转场`
: "没定转场类型，合并导出按默认叠化+缩放 0.25 秒；要硬切请明说",
},
{
key: "visual-anchor",
label: "视觉锚点",
status: anchor? "ok": prevAnchor? "missing": "warn",
hint: anchor
? `锚点「${anchor}」与相邻镜对齐叠化`
: prevAnchor
? `上一镜锚点「${prevAnchor}」到这镜断了，补同一锚点衔接`
: "写一个与相邻镜共用的画面元素，叠化才不漂",
},
{
key: "frame-handoff",
label: "首尾帧衔接",
status: frameHandoff? "warn": "ok",
hint: frameHandoff
? "上一镜尾帧与本镜首帧不是同一张，接缝可能跳变"
: ctx.prevLastFrameId || clean(data.firstFrameId)
? "首尾帧衔接已对上"
: "未挂首尾帧，靠视觉锚点衔接",
},
{
key: "cut-point",
label: "切点时机",
status: cutTooLate? "missing": cut? "ok": "warn",
hint: cutTooLate
? `切点 ${cutSec} 秒超过镜头 ${ctx.durationSec} 秒，切不到`
: cut
? `切点：${cut}`
: "定切点时机（动作落点/眨眼时切），切在动作中间会跳",
},
];
}
