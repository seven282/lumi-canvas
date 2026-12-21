import { copyText } from "../../../lib/app-shared";
import { ICON_SIZE } from "../../../lib/tokens";
import { hasCardImage } from "../../../lib/card-layers";
import { audioDurationOf, formatDuration } from "../../../lib/node-utils";
import { shotVideoPrompt, frameTitlesOf } from "../../../lib/prompt-pack";
import { videoModelOf, formatModelPrompt, shotPartsOf } from "../../../lib/video";
import { type InspectorProps } from "../Inspector";
import { Fingerprint, Check, AudioLines, Copy, Clapperboard } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";
import { InspectorSection } from "./InspectorSection";
import { type CanvasNode } from "../../../lib/types";

import { Button, TileButton, ToggleChip } from "../../ui/Button";
import { EmptyState } from "../../ui/Feedback";
import { Select } from "../../ui/Input";
export function ShotFramesSection(input: {
  data: Record<string, string>;
  imageOptions: CanvasNode[];
  node: CanvasNode;
  nodeTitle: (raw: string | undefined) => CanvasNode | null;
  props: InspectorProps;
  setData: Dispatch<SetStateAction<Record<string, string>>>;
  setShotExtraOpen: Dispatch<SetStateAction<boolean>>;
  shotExtraOpen: boolean;
  title: string;
}) {
  const { data, imageOptions, node, nodeTitle, props, setData, setShotExtraOpen, shotExtraOpen, title } = input;
  return (
    <>
        {node.kind === "shot" && (
          <InspectorSection
            id={`inspector-frames-${node.id}`}
            title="首尾帧与视频提示词"
            hint={`${data.firstFrameId ? "首帧已挂" : "无首帧"} · ${data.lastFrameId ? "尾帧已挂" : "无尾帧"}`}
            open={shotExtraOpen}
            onToggle={() => setShotExtraOpen((o) => !o)}
          >
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ["firstFrameId", "首帧图"],
                  ["lastFrameId", "尾帧图"],
                ] as const
              ).map(([key, label]) => {
                const target = nodeTitle(data[key]);
                return (
                  <div key={key}>
                    {target?.imageUrl ? (
                      <TileButton
                        aria-label={`定位到${label}卡「${target.title || "未命名"}」`}
                        onClick={() => props.onSelectNode(target.id)}
                        className="w-full rounded-xl"
                      >
                        <img
                          src={target.thumbUrl ?? target.imageUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-20 w-full bg-surface-2 object-cover"
                        />
                      </TileButton>
                    ) : (
                      <div className="flex h-20 items-center justify-center rounded-xl border border-dashed border-border bg-surface-2 text-xs text-dim">
                        还没挂{label}
                      </div>
                    )}
                    <label className="mt-1.5 block text-xs font-medium text-dim" htmlFor={`frame-${key}`}>
                      {label}
                    </label>
                    <Select variant="compact" id={`frame-${key}`} aria-label={`选择${label}图片卡`} className="mt-1" value={data[key] ?? ""} onChange={(e) =>
                        setData((d) => ({ ...d, [key]: e.target.value }))
                      }>
                      <option value="">不挂</option>
                      {imageOptions.map((n) => (
                        <option key={n.id} value={String(n.id)}>
                          {n.title || "未命名图片"}
                        </option>
                      ))}
                    </Select>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 border-t border-border pt-3">
              <p className="field-label">
                出场主体 / 人物（点选引用，生成时自动拼入一致性提示词）
              </p>
              {props.allNodes.filter((n) => n.kind === "subject" || n.kind === "character").length === 0 ? (
                <EmptyState inline title="还没有主体卡，先建一张。" />
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {props.allNodes
                    .filter((n) => n.kind === "subject" || n.kind === "character")
                    .map((c) => {
                      const active = props.linkedCharacters.some((x) => x.id === c.id);
                      return (
                        <ToggleChip
                          key={c.id}
                          aria-label={`${active ? "取消引用" : "引用"}主体「${c.title || "未命名"}」到这一镜`}
                          aria-pressed={active}
                          onClick={() => props.onToggleShotLink(c)}
                          active={active} size="xs" className="gap-1.5 py-1 text-xs"
                        >
                          {hasCardImage(c) ? (
                            <img src={c.thumbUrl ?? c.imageUrl ?? ""} alt="" className="h-6 w-6 rounded-full object-cover" loading="lazy" decoding="async" />
                          ) : (
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface text-dim"><Fingerprint size={ICON_SIZE.xs} /></span>
                          )}
                          {c.title || "未命名"}
                          {active && <Check size={ICON_SIZE.xs} />}
                        </ToggleChip>
                      );
                    })}
                </div>
              )}
              <p className="mt-3 text-xs font-medium text-dim">
                音频（点选连到这一镜，导出分镜与时间线预览会带上）
              </p>
              {props.allNodes.filter((n) => n.kind === "audio").length === 0 ? (
                <EmptyState inline title="还没有音频卡，先上传。" />
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {props.allNodes
                    .filter((n) => n.kind === "audio")
                    .map((a) => {
                      const active = props.linkedAudio.some((x) => x.id === a.id);
                      return (
                        <ToggleChip
                          key={a.id}
                          aria-label={`${active ? "取消引用" : "引用"}音频「${a.title || "音频"}」到这一镜`}
                          aria-pressed={active}
                          onClick={() => props.onToggleShotLink(a)}
                          active={active} size="xs" className="gap-1 px-2.5 py-1.5 text-xs"
                        >
                          <AudioLines size={ICON_SIZE.xs} />
                          {a.title || "音频"}
                          {audioDurationOf(a) > 0 && <span className="tabular-nums opacity-75">{formatDuration(audioDurationOf(a))}</span>}
                          {active && <Check size={ICON_SIZE.xs} />}
                        </ToggleChip>
                      );
                    })}
                </div>
              )}
              {props.linkedPrompts.length > 0 && (
                <>
                  <p className="mt-2 text-xs font-medium text-dim">
                    连线提示词卡
                  </p>
                  <p className="mt-1 text-sm">
                    {props.linkedPrompts.map((c) => c.title || "未命名").join("、")}
                  </p>
                </>
              )}
              <p className="mt-2 text-xs font-medium text-dim">
                视频提示词预览
              </p>
              <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-surface-2 p-2.5 text-label leading-relaxed text-dim">
                {shotVideoPrompt(
                  { ...node, title, data },
                  props.linkedCharacters,
                  props.linkedPrompts,
                  frameTitlesOf({ ...node, data }, props.allNodes),
                ) || "填好场景和动作后这里会自动拼好。"}
              </p>
              <Button variant="primary" className="mt-2 w-full"
                aria-label="复制拼好的视频提示词"
                onClick={() => {
                  const text = shotVideoPrompt(
                    { ...node, title, data },
                    props.linkedCharacters,
                    props.linkedPrompts,
                    frameTitlesOf({ ...node, data }, props.allNodes),
                  );
                  if (!text.trim()) {
                    props.showNotice("先填场景或动作，再复制");
                    return;
                  }
                  void copyText(text).then((ok) =>
                    props.showNotice(
                      ok ? "拼好的提示词已复制" : "复制失败，请手动选中文字复制",
                    ),
                  );
                }}
              >
                <Copy size={ICON_SIZE.sm} /> 一键复制拼好的提示词
              </Button>
              <Button variant="ghost" className="mt-2 w-full"
                aria-label="导出视频提示词包，缺首尾帧时先自动生成"
                onClick={() => props.onVideoPack()}
              >
                <Clapperboard size={ICON_SIZE.sm} /> 导出视频包（提示词 + 首尾帧 + 参考图）
              </Button>
              <p className="ui-hint-mt">没挂首尾帧时先按参考描述生成两帧再打包，ZIP 含提示词、负面词、首尾帧与主体参考图。</p>
              <div className="mt-3 border-t border-border pt-3">
                <p className="field-label">
                  模型适配 · {videoModelOf(data.model).label}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-dim">{videoModelOf(data.model).hint}在「更多设定 → 目标模型」切换，复制和逐镜导出自动按该格式打包。</p>
                <p className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-surface-2 p-2.5 text-label leading-relaxed text-dim">
                  {formatModelPrompt(
                    data.model ?? "",
                    shotPartsOf(
                      data,
                      props.linkedCharacters.map((c) => (c.data.prompt ?? "").trim() || c.title),
                      frameTitlesOf({ ...node, data }, props.allNodes),
                    ),
                  ) || "填好场景和动作后这里会按模型格式拼好。"}
                </p>
              </div>
            </div>
          </InspectorSection>
        )}
    </>
  );
}
