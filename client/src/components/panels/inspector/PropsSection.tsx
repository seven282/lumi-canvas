// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { CARD_COLORS } from "../../../lib/tokens";
import { type FieldDef, type CanvasNode } from "../../../lib/types";
import { type Dispatch, type SetStateAction } from "react";
import { InspectorSection } from "./InspectorSection";

import { Select } from "../../ui";
export function PropsSection(props: {
  categoryField: FieldDef | null;
  color: string;
  data: Record<string, string>;
  imageOptions: CanvasNode[];
  inputCls: string;
  node: CanvasNode;
  propsOpen: boolean;
  setColor: Dispatch<SetStateAction<string>>;
  setData: Dispatch<SetStateAction<Record<string, string>>>;
  setPropsOpen: Dispatch<SetStateAction<boolean>>;
}) {
  const { categoryField, color, data, imageOptions, inputCls, node, propsOpen, setColor, setData, setPropsOpen } = props;
  return (
    <>
        {/* 属性组: 分类 / 标签 / 标记色 / 封面（收藏、置顶在卡片顶栏） */}
        <InspectorSection
          title="属性"
          hint={data.category || undefined}
          open={propsOpen}
          onToggle={() => setPropsOpen((o) => !o)}
        >
          <div className="flex items-center gap-1.5">
            {categoryField?.options && (
              <Select
                aria-label={categoryField.label}
                className="w-[92px] shrink-0 rounded-xl border border-transparent bg-[var(--surface-2)] px-2 py-2 text-[13px] outline-none focus:border-[var(--accent)]"
                value={data.category ?? categoryField.options[0]?.value ?? ""}
                onChange={(e) =>
                  setData((d) => ({ ...d, category: e.target.value }))
                }
              >
                {categoryField.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            )}
            <input
              aria-label="标签，用空格分隔"
              className={`${inputCls} min-w-0 flex-1 text-[13px]`}
              value={data.tags ?? ""}
              placeholder="标签，空格分隔"
              onChange={(e) => setData((d) => ({ ...d, tags: e.target.value }))}
            />
          </div>
          <div className="mt-2.5 flex items-center gap-1.5">
            <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
              标记色
            </span>
            {Object.entries(CARD_COLORS).map(([key, hex]) => (
              <button
                key={key}
                type="button"
                aria-label={`标记色 ${key}`}
                aria-pressed={color === key}
                onClick={() => setColor(key)}
                className="color-swatch box-border h-6 w-6 min-h-0 shrink-0 rounded-full border-2 p-0"
                style={{
                  background: hex,
                  borderColor: color === key ? "var(--text)" : "transparent",
                }}
              />
            ))}
          </div>
          {node.kind !== "frame" && node.kind !== "text" && node.kind !== "shape" && node.kind !== "audio" && node.kind !== "lottie" && (
            <div className="mt-2.5 flex items-center gap-2">
              <label
                className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]"
                htmlFor="field-cover"
              >
                封面图
              </label>
              <Select
                id="field-cover"
                aria-label="选择卡片封面图"
                title="可选，盖过本卡图片显示"
                className="min-w-0 flex-1 rounded-xl border border-transparent bg-[var(--surface-2)] px-2.5 py-2 text-[13px] outline-none focus:border-[var(--accent)]"
                value={data.coverNodeId ?? ""}
                onChange={(e) =>
                  setData((d) => ({ ...d, coverNodeId: e.target.value }))
                }
              >
                <option value="">不用封面</option>
                {imageOptions.map((n) => (
                  <option key={n.id} value={String(n.id)}>
                    {n.title || "未命名图片"}
                  </option>
                ))}
              </Select>
            </div>
          )}
        </InspectorSection>
    </>
  );
}
