// Shot emotion curve + export naming rule （镜头情绪曲线 /
// 导出命名规则， v1.2.8 split from TimelinePanel): the curve
// plots each shot's mood score from its own words, dots jump to
// the shot; the naming rule shapes every export filename and
// previews itself with a real example.
import { useState } from "react";
import { Chip } from "../ui";
import type { CanvasNode } from "../../lib/types";
import {
  emotionCurve,
  emotionPolyline,
  emotionSummary,
} from "../../lib/emotion-curve";
import {
  EXPORT_NAMING_RULES,
  type ExportNamingKey,
} from "../../lib/export-naming";
import { readExportNaming, writeExportNaming } from "../../lib/prefs";
import { exportFileName } from "../../lib/save-file";

const W = 560;
const H = 72;

export function EmotionCurve(props: {
  shots: CanvasNode[];
  selectedId: number | null;
  onSelect: (shot: CanvasNode) => void;
}) {
  if (props.shots.length < 2) return null;
  const points = emotionCurve(props.shots);
  const summary = emotionSummary(points);
  const coords = emotionPolyline(points, W, H, 10)
    .split(" ")
    .map((pair) => pair.split(",").map(Number) as [number, number]);
  return (
    <div aria-label="镜头情绪曲线" className="px-3.5 pt-1.5">
      <p className="text-xs leading-relaxed text-[var(--dim)]">
        情绪曲线：{summary.verdict}
        <span className="ml-1">
          （按每镜标题/场景/台词里的情绪词估算，点圆点定位到镜）
        </span>
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-1 h-[72px] w-full"
        role="img"
        aria-label={`情绪曲线共 ${points.length} 镜，高潮第 ${summary.peakIndex + 1} 镜，低谷第 ${summary.valleyIndex + 1} 镜`}
        preserveAspectRatio="none"
      >
        <line
          x1="0"
          y1={H / 2}
          x2={W}
          y2={H / 2}
          stroke="var(--border)"
          strokeDasharray="4 4"
        />
        <polyline
          points={emotionPolyline(points, W, H, 10)}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {coords.map(([x, y], i) => {
          const shot = props.shots[i];
          const point = points[i];
          if (!shot || !point) return null;
          const active = props.selectedId === shot.id;
          return (
            <circle
              key={shot.id}
              cx={x}
              cy={y}
              r={active ? 6 : 4.5}
              fill={active ? "var(--selection)" : "var(--accent)"}
              stroke="var(--surface)"
              strokeWidth="1.5"
              className="cursor-pointer"
              onClick={() => props.onSelect(shot)}
            >
              <title>
                {`第 ${i + 1} 镜「${shot.title || "未命名镜头"}」情绪 ${point.score}（${point.label}）`}
              </title>
            </circle>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-[var(--dim)]">
        {points.map((point, i) => (
          <span key={i} className="tabular-nums">
            {i + 1}镜 {point.label}
            {point.score > 0 ? ` +${point.score}` : ` ${point.score}`}
          </span>
        ))}
      </div>
    </div>
  );
}

export function ExportNamingPicker(props: {
  boardName: string;
  showNotice?: (text: string) => void;
}) {
  const [rule, setRule] = useState<ExportNamingKey>(readExportNaming);
  const pick = (next: ExportNamingKey) => {
    setRule(next);
    writeExportNaming(next);
    props.showNotice?.(
      `导出命名已切换，之后导出如：${exportFileName(props.boardName || "未命名项目", "分镜表", "csv", next)}`,
    );
  };
  return (
    <div
      className="flex flex-wrap items-center gap-1.5 px-3.5 pt-2"
      role="group"
      aria-label="导出命名规则"
    >
      <span className="text-[11px] font-medium text-[var(--dim)]">
        导出命名
      </span>
      {EXPORT_NAMING_RULES.map((item) => (
        <Chip
          key={item.key}
          label={item.label}
          ariaLabel={`导出命名规则：${item.label}，如 ${item.example}`}
          pressed={rule === item.key}
          onClick={() => pick(item.key)}
        />
      ))}
      <span role="status" className="text-[11px] tabular-nums text-[var(--dim)]">
        如 {exportFileName(props.boardName || "未命名项目", "分镜表", "csv", rule)}
      </span>
    </div>
  );
}
