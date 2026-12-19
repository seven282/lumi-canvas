// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { copyText } from "../../../lib/app-shared";
import { hasCardImage } from "../../../lib/core";
import { audioDurationOf, formatDuration } from "../../../lib/node-utils";
import { shotVideoPrompt, frameTitlesOf } from "../../../lib/prompt-pack";
import { videoModelOf, formatModelPrompt, shotPartsOf } from "../../../lib/video";
import { type InspectorProps } from "../Inspector";
import { Fingerprint, Check, AudioLines, Copy, Clapperboard } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";
import { InspectorSection } from "./InspectorSection";
import { type CanvasNode } from "../../../lib/types";

export function ShotFramesSection(input: {
  data: Record<string, string>;
  imageOptions: CanvasNode[];
  inputCls: string;
  node: CanvasNode;
  nodeTitle: (raw: string | undefined) => CanvasNode | null;
  props: InspectorProps;
  setData: Dispatch<SetStateAction<Record<string, string>>>;
  setShotExtraOpen: Dispatch<SetStateAction<boolean>>;
  shotExtraOpen: boolean;
  title: string;
}) {
  const { data, imageOptions, inputCls, node, nodeTitle, props, setData, setShotExtraOpen, shotExtraOpen, title } = input;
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
                      <button
                        type="button"
                        aria-label={`定位到${label}卡「${target.title || "未命名"}」`}
                        onClick={() => props.onSelectNode(target.id)}
                        className="block w-full overflow-hidden rounded-xl"
                      >
                        <img
                          src={target.thumbUrl ?? target.imageUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-20 w-full bg-[var(--surface-2)] object-cover"
                        />
                      </button>
                    ) : (
                      <div className="flex h-20 items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] text-xs text-[var(--dim)]">
                        还没挂{label}
                      </div>
                    )}
                    <label className="mt-1.5 block text-xs font-medium text-[var(--dim)]" htmlFor={`frame-${key}`}>
                      {label}
                    </label>
                    <select
                      id={`frame-${key}`}
                      aria-label={`选择${label}图片卡`}
                      className={`${inputCls} mt-1`}
                      value={data[key] ?? ""}
                      onChange={(e) =>
                        setData((d) => ({ ...d, [key]: e.target.value }))
                      }
                    >
                      <option value="">不挂</option>
                      {imageOptions.map((n) => (
                        <option key={n.id} value={String(n.id)}>
                          {n.title || "未命名图片"}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 border-t border-[var(--border)] pt-3">
              <p className="text-xs font-medium text-[var(--dim)]">
                出场主体 / 人物（点选引用，生成自动带一致性提示词）
              </p>
              {props.allNodes.filter((n) => n.kind === "subject" || n.kind === "character").length === 0 ? (
                <p className="mt-1 text-sm text-[var(--dim)]">画布上还没有主体/人物卡，先在工具条「更多工具」建主体。</p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {props.allNodes
                    .filter((n) => n.kind === "subject" || n.kind === "character")
                    .map((c) => {
                      const active = props.linkedCharacters.some((x) => x.id === c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          aria-label={`${active ? "取消引用" : "引用"}主体「${c.title || "未命名"}」到这一镜`}
                          aria-pressed={active}
                          onClick={() => props.onToggleShotLink(c)}
                          className={`flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 text-xs font-medium ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                        >
                          {hasCardImage(c) ? (
                            <img src={c.thumbUrl ?? c.imageUrl ?? ""} alt="" className="h-6 w-6 rounded-full object-cover" loading="lazy" decoding="async" />
                          ) : (
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--dim)]"><Fingerprint size={13} /></span>
                          )}
                          {c.title || "未命名"}
                          {active && <Check size={12} />}
                        </button>
                      );
                    })}
                </div>
              )}
              <p className="mt-3 text-xs font-medium text-[var(--dim)]">
                音频（点选连到这一镜，导出分镜与时间线预览会带上）
              </p>
              {props.allNodes.filter((n) => n.kind === "audio").length === 0 ? (
                <p className="mt-1 text-sm text-[var(--dim)]">还没有音频卡，在工具条「更多工具 → 音频」上传配音/音效。</p>
              ) : (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {props.allNodes
                    .filter((n) => n.kind === "audio")
                    .map((a) => {
                      const active = props.linkedAudio.some((x) => x.id === a.id);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          aria-label={`${active ? "取消引用" : "引用"}音频「${a.title || "音频"}」到这一镜`}
                          aria-pressed={active}
                          onClick={() => props.onToggleShotLink(a)}
                          className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                        >
                          <AudioLines size={13} />
                          {a.title || "音频"}
                          {audioDurationOf(a) > 0 && <span className="tabular-nums opacity-75">{formatDuration(audioDurationOf(a))}</span>}
                          {active && <Check size={12} />}
                        </button>
                      );
                    })}
                </div>
              )}
              {props.linkedPrompts.length > 0 && (
                <>
                  <p className="mt-2 text-xs font-medium text-[var(--dim)]">
                    连线提示词卡
                  </p>
                  <p className="mt-1 text-sm">
                    {props.linkedPrompts.map((c) => c.title || "未命名").join("、")}
                  </p>
                </>
              )}
              <p className="mt-2 text-xs font-medium text-[var(--dim)]">
                视频提示词预览
              </p>
              <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-[var(--surface-2)] p-2.5 text-[13px] leading-relaxed text-[var(--dim)]">
                {shotVideoPrompt(
                  { ...node, title, data },
                  props.linkedCharacters,
                  props.linkedPrompts,
                  frameTitlesOf({ ...node, data }, props.allNodes),
                ) || "填好场景和动作后这里会自动拼好。"}
              </p>
              <button
                type="button"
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
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-medium text-[var(--on-accent)]"
              >
                <Copy size={15} /> 一键复制拼好的提示词
              </button>
              <button
                type="button"
                aria-label="导出视频提示词包，缺首尾帧时先自动生成"
                onClick={() => props.onVideoPack()}
                className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium"
              >
                <Clapperboard size={15} /> 导出视频包（提示词 + 首尾帧 + 参考图）
              </button>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">没挂首尾帧时会先带参考图自动生成两帧再打包，ZIP 里有提示词、负面词、首帧、尾帧和出场主体参考图。</p>
              <div className="mt-3 border-t border-[var(--border)] pt-3">
                <p className="text-xs font-medium text-[var(--dim)]">
                  模型适配 · {videoModelOf(data.model).label}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">{videoModelOf(data.model).hint}在「更多设定 → 目标模型」切换，复制和逐镜导出自动按该格式打包。</p>
                <p className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-[var(--surface-2)] p-2.5 text-[13px] leading-relaxed text-[var(--dim)]">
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
