// UI design left panel (v1.3.9 review split): component library +
// layer tree, split verbatim out of UiDesign.tsx so every source
// file stays under the 700-line cap. Receives the editor hook state.
import { Eye, EyeOff, Lock, LockOpen } from "lucide-react";
import {
  UI_COMPONENTS,
  UI_ELEMENT_TYPES,
  insertComponent,
  makeElement,
  type UiElementType,
} from "../../lib/ui-design";
import { iconGroups } from "../../lib/ui-glyphs";
import type { useUiDesignEditor } from "../../hooks/useUiDesignEditor";

const ELEMENT_LABELS: Record<UiElementType, string> = {
  box: "容器", text: "文字", button: "按钮", input: "输入框", image: "图片",
  icon: "图标", divider: "分割线", badge: "徽章", avatar: "头像", toggle: "开关",
  checkbox: "复选框", select: "下拉框", tabs: "标签页", table: "表格", chart: "图表", card: "卡片",
  lottie: "Lottie 动画",
};

export function UiDesignLeftPanel(props: {
  ed: ReturnType<typeof useUiDesignEditor>;
  showNotice: (t: string) => void;
}) {
  const {
    design, selected, selectedId, setSelectedId, leftTab, setLeftTab,
    setMobileView, commit, patchElement,
  } = props.ed;
  return (
  <div className="flex min-h-0 flex-1 flex-col">
    <div className="flex gap-1 p-2" role="tablist" aria-label="左侧面板">
      {(["components", "layers"] as const).map((tab) => (
        <button key={tab} type="button" role="tab" aria-selected={leftTab === tab}
          className={`flex-1 rounded-full px-3 py-1.5 text-[13px] font-medium ${leftTab === tab ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
          onClick={() => setLeftTab(tab)}>
          {tab === "components" ? "组件库" : `图层 ${design.elements.length}`}
        </button>
      ))}
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
      {leftTab === "components" ? (
        <>
          <p className="px-1 pb-1 pt-2 text-[11px] font-semibold text-[var(--dim)]">基础元素</p>
          <div className="flex flex-wrap gap-1.5">
            {UI_ELEMENT_TYPES.map((type) => (
              <button key={type} type="button" aria-label={`添加${ELEMENT_LABELS[type]}`}
                className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] hover:bg-[var(--accent-soft)]"
                onClick={() => {
                  const bottom = design.elements.reduce((m, e) => Math.max(m, e.y + e.h), 0);
                  const el = makeElement({ type, x: 16, y: Math.min(bottom + 16, Math.max(16, design.frame.h - 120)) });
                  commit({ ...design, elements: [...design.elements, el] });
                  setSelectedId(el.id);
                }}>
                {ELEMENT_LABELS[type]}
              </button>
            ))}
          </div>
          <p className="px-1 pb-1 pt-3 text-[11px] font-semibold text-[var(--dim)]">图标库{selected?.type === "icon" ? "（点选替换选中图标）" : "（点选插入）"}</p>
          {iconGroups().map(({ group, icons }) => (
            <div key={group} className="pb-1">
              <p className="px-1 pb-1 text-[11px] text-[var(--dim)]">{group}</p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={`图标库：${group}`}>
                {icons.map((icon) => (
                  <button key={icon.name} type="button"
                    aria-label={selected?.type === "icon" ? `把选中图标换成${icon.label}` : `插入图标：${icon.label}`}
                    aria-pressed={selected?.type === "icon" && selected.icon === icon.name}
                    className={`rounded-full px-2.5 py-1 text-xs ${selected?.type === "icon" && selected.icon === icon.name ? "bg-[var(--accent)] font-semibold text-[var(--on-accent)]" : "bg-[var(--surface-2)] hover:bg-[var(--accent-soft)]"}`}
                    onClick={() => {
                      if (selected?.type === "icon" && !selected.locked) {
                        patchElement(selected.id, { icon: icon.name, name: `${icon.label}图标` });
                        return;
                      }
                      const bottom = design.elements.reduce((m, e) => Math.max(m, e.y + e.h), 0);
                      const el = makeElement({ type: "icon", icon: icon.name, name: `${icon.label}图标`, x: 16, y: Math.min(bottom + 16, Math.max(16, design.frame.h - 80)) });
                      commit({ ...design, elements: [...design.elements, el] });
                      setSelectedId(el.id);
                    }}>
                    {icon.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
          {[...new Set(UI_COMPONENTS.map((c) => c.group))].map((group) => (
            <div key={group}>
              <p className="px-1 pb-1 pt-3 text-[11px] font-semibold text-[var(--dim)]">{group}模块</p>
              <div className="grid grid-cols-2 gap-1.5">
                {UI_COMPONENTS.filter((c) => c.group === group).map((c) => (
                  <button key={c.key} type="button" aria-label={`插入组件：${c.label}`}
                    className="rounded-[12px] bg-[var(--surface-2)] px-2.5 py-2.5 text-left text-[13px] font-medium hover:bg-[var(--accent-soft)]"
                    onClick={() => { commit(insertComponent(design, c.key)); props.showNotice(`已插入「${c.label}」，拖动调整位置`); }}>
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </>
      ) : (
        <div className="flex flex-col gap-0.5 pt-1">
          {[...design.elements].reverse().map((el) => (
            <div key={el.id}
              className={`flex items-center gap-1 rounded-[10px] px-2 py-1.5 text-[13px] ${selectedId === el.id ? "bg-[var(--accent-soft)] font-semibold" : "hover:bg-[var(--surface-2)]"}`}>
              <button type="button" aria-label={`选中图层「${el.name}」`} className="min-w-0 flex-1 truncate text-left"
                onClick={() => { setSelectedId(el.id); setMobileView("canvas"); }}>
                {el.name}
                <span className="ml-1.5 text-[11px] font-normal text-[var(--dim)]">{ELEMENT_LABELS[el.type]}</span>
                {el.note.trim() && <span className="ml-1.5 text-[11px] font-normal text-[var(--accent)]" title={el.note}>注</span>}
              </button>
              <button type="button" aria-label={`${el.hidden ? "显示" : "隐藏"}图层「${el.name}」`} className="shrink-0 rounded-md p-1 text-[var(--dim)]"
                onClick={() => patchElement(el.id, { hidden: !el.hidden })}>
                {el.hidden ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
              <button type="button" aria-label={`${el.locked ? "解锁" : "锁定"}图层「${el.name}」`} className="shrink-0 rounded-md p-1 text-[var(--dim)]"
                onClick={() => patchElement(el.id, { locked: !el.locked })}>
                {el.locked ? <Lock size={14} /> : <LockOpen size={14} />}
              </button>
            </div>
          ))}
          {design.elements.length === 0 && <p className="px-2 py-4 text-sm text-[var(--dim)]">还没有元素，去组件库插入。</p>}
        </div>
      )}
    </div>
  </div>
  );
}
