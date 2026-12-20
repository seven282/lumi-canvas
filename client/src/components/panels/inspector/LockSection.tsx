// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { SLOT_DEFS } from "../../../lib/node-utils";
import { SUBJECT_AUX_MAX, parseRefIds, toggleRefId } from "../../../lib/subject-asset";
import { type InspectorProps } from "../Inspector";
import { Lock, Check, ImagePlus } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";
import { InspectorSection } from "./InspectorSection";
import { type CanvasNode } from "../../../lib/types";

import { Select } from "../../ui";
export function LockSection(input: {
  data: Record<string, string>;
  flushSave: () => Promise<boolean>;
  imageOptions: CanvasNode[];
  inputCls: string;
  lockOpen: boolean;
  locked: boolean;
  node: CanvasNode;
  nodeTitle: (raw: string | undefined) => CanvasNode | null;
  props: InspectorProps;
  setData: Dispatch<SetStateAction<Record<string, string>>>;
  setLockOpen: Dispatch<SetStateAction<boolean>>;
}) {
  const { data, flushSave, imageOptions, inputCls, lockOpen, locked, node, nodeTitle, props, setData, setLockOpen } = input;
  return (
    <>
        {(node.kind === "character" || node.kind === "subject") && (
          <InspectorSection
            title={node.kind === "subject" ? "主体参考与锁定（防改）" : "锁定（防改）与多角度槽"}
            hint={node.kind === "subject" ? `${locked ? "已锁定" : "未锁定"} · 辅助图 ${parseRefIds(data.refIds).length}/${SUBJECT_AUX_MAX}` : `${locked ? "已锁定" : "未锁定"} · 角度 ${SLOT_DEFS.filter((slot) => nodeTitle(data[slot.key])).length}/4`}
            open={lockOpen}
            onToggle={() => setLockOpen((o) => !o)}
          >
            <div className="flex items-center gap-2">
              <Lock size={15} className={locked ? "text-[var(--accent)]" : "text-[var(--dim)]"} />
              <p className="flex-1 text-sm font-semibold">
                {locked ? "已锁定参考图与一致性提示词" : "锁定参考图与一致性提示词"}
              </p>
              <button
                type="button"
                aria-label={locked ? "解锁这张卡" : "锁定这张卡"}
                aria-pressed={locked}
                onClick={() =>
                  setData((d) => ({ ...d, locked: locked ? "" : "1" }))
                }
                className={`rounded-full px-3.5 py-2 text-[13px] font-medium ${locked ? "bg-[var(--surface-2)]" : "bg-[var(--accent)] text-[var(--on-accent)]"}`}
              >
                {locked ? "解锁" : "锁定"}
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--dim)]">锁定只是防改参考图与提示词，不能锁脸；生成时参考图转文字描述。</p>
            {node.kind === "subject" && (
              <div className="mt-3 border-t border-[var(--border)] pt-3">
                <p className="field-label">
                  辅助参考图 · 已挂 {parseRefIds(data.refIds).length}/{SUBJECT_AUX_MAX} 张（主图在本卡上，点选挂上/摘下）
                </p>
                {imageOptions.length === 0 ? (
                  <p className="mt-2 text-sm text-[var(--dim)]">画布上还没有图片卡，先上传定稿图再回来挂。</p>
                ) : (
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {imageOptions.map((img) => {
                      const refIds = parseRefIds(data.refIds);
                      const active = refIds.includes(img.id);
                      return (
                        <button
                          key={img.id}
                          type="button"
                          aria-label={`${active ? "摘下" : "挂上"}参考图「${img.title || "未命名"}」`}
                          aria-pressed={active}
                          title={img.title || "未命名"}
                          onClick={() =>
                            setData((d) => ({
                              ...d,
                              refIds: toggleRefId(parseRefIds(d.refIds), img.id).join(","),
                            }))
                          }
                          className={`relative overflow-hidden rounded-xl ${active ? "shadow-[0_0_0_2px_var(--selection)]" : "opacity-75"}`}
                        >
                          <img src={img.thumbUrl ?? img.imageUrl ?? ""} alt="" loading="lazy" decoding="async" className="h-14 w-full bg-[var(--surface-2)] object-cover" />
                          {active && (
                            <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--selection)] text-white"><Check size={12} /></span>
                          )}
                          <span className="block truncate px-1 py-1 text-[10px] font-medium">{img.title || "未命名"}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
                  镜头引用后生成时拼入一致性提示词；参考图转文字描述，不能锁脸。卡片「更多 → 存为主体资产包」整包存入主体库跨项目复用。
                </p>
              </div>
            )}
            {node.kind === "character" && (
            <div className="mt-3 border-t border-[var(--border)] pt-3">
              <p className="field-label">
                多角度资产槽 · {SLOT_DEFS.filter((slot) => nodeTitle(data[slot.key])).length}/4
              </p>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {SLOT_DEFS.map((slot) => {
                  const target = nodeTitle(data[slot.key]);
                  return (
                    <button
                      key={slot.key}
                      type="button"
                      aria-label={
                        target
                          ? `定位到${slot.label}槽位卡「${target.title || "未命名"}」`
                          : `${slot.label}槽位还没填`
                      }
                      disabled={!target}
                      onClick={() => target && props.onSelectNode(target.id)}
                      className="overflow-hidden rounded-xl bg-[var(--surface-2)] text-center disabled:opacity-70"
                    >
                      {target?.imageUrl ? (
                        <img
                          src={target.thumbUrl ?? target.imageUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-14 w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-14 items-center justify-center text-[var(--dim)]">
                          <ImagePlus size={16} />
                        </span>
                      )}
                      <span className="block py-1 text-[11px] font-medium">
                        {slot.label}
                        {target ? "" : " · 空"}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 space-y-2">
                {SLOT_DEFS.map((slot) => (
                  <div key={slot.key} className="flex items-center gap-2">
                    <label
                      className="w-14 shrink-0 text-xs font-medium text-[var(--dim)]"
                      htmlFor={`slot-${slot.key}`}
                    >
                      {slot.label}槽
                    </label>
                    <Select
                      id={`slot-${slot.key}`}
                      aria-label={`选择${slot.label}资产槽图片卡`}
                      className={`${inputCls} min-w-0 flex-1`}
                      value={data[slot.key] ?? ""}
                      onChange={(e) =>
                        setData((d) => ({ ...d, [slot.key]: e.target.value }))
                      }
                    >
                      <option value="">未填（{slot.hint}）</option>
                      {imageOptions.map((n) => (
                        <option key={n.id} value={String(n.id)}>
                          {n.title || "未命名图片"}
                        </option>
                      ))}
                    </Select>
                  </div>
                ))}
              </div>
              <button
                type="button"
                aria-label="一键创建多角度资产槽卡"
                onClick={() => {
                  void flushSave()
                    .then(() => props.onCreateAngleSlots())
                    .then((patch) => setData((d) => ({ ...d, ...patch })))
                    .catch(() =>
                      props.showNotice("创建资产槽失败，请再试一次"),
                    );
                }}
                className="mt-2.5 w-full rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium"
              >
                一键创建缺失的槽位卡（正 / 侧 / 背 / 表情集）
              </button>
            </div>
            )}
          </InspectorSection>
        )}
    </>
  );
}
