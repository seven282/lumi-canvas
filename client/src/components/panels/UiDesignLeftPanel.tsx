import type { ShowNotice } from "../../lib/app-shared";
// UI design left panel: component library + layer tree, split verbatim out of UiDesign.tsx so every source file
// stays under the 700-line cap. Receives the editor hook state.
import { Eye, EyeOff, Lock, LockOpen } from "lucide-react";
import { ICON_SIZE } from "../../lib/tokens";
import { UI_COMPONENTS, UI_ELEMENT_TYPES, insertComponent, makeElement, type UiElementType } from "../../lib/ui-design";
import { iconGroups } from "../../lib/ui-glyphs";
import type { useUiDesignEditor } from "../../hooks/useUiDesignEditor";
import { Button, IconButton, RowButton, TileButton, ToggleChip } from "../ui/Button";
import { EmptyState } from "../ui/Feedback";

const ELEMENT_LABELS: Record<UiElementType, string> = {
  box: "容器", text: "文字", button: "按钮", input: "输入框", image: "图片",
  icon: "图标", divider: "分割线", badge: "徽章", avatar: "头像", toggle: "开关",
  checkbox: "复选框", select: "下拉框", tabs: "标签页", table: "表格", chart: "图表", card: "卡片",
  lottie: "Lottie 动画",
};

export function UiDesignLeftPanel(props: {
  ed: ReturnType<typeof useUiDesignEditor>;
  showNotice: ShowNotice;
}) {
  const {
    design, selected, selectedId, setSelectedId, leftTab, setLeftTab,
    setMobileView, commit, patchElement,
  } = props.ed;
  return (
  <div className="flex min-h-0 flex-1 flex-col">
    <div className="flex gap-1 p-2" role="group" aria-label="左侧面板">
      {(["components", "layers"] as const).map((tab) => (
        <ToggleChip key={tab} aria-pressed={leftTab === tab}
          active={leftTab === tab} size="sm" className="flex-1 py-1.5 text-label"
          onClick={() => setLeftTab(tab)}>
          {tab === "components" ? "组件库" : `图层 ${design.elements.length}`}
        </ToggleChip>
      ))}
    </div>
    <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto px-2 pb-3">
      {leftTab === "components" ? (
        <>
          <p className="px-1 pb-1 pt-2 text-xs font-semibold text-dim">基础元素</p>
          <div className="flex flex-wrap gap-1.5">
            {UI_ELEMENT_TYPES.map((type) => (
              <Button variant="ghost" size="sm" className="hover:bg-accent-soft" key={type}  aria-label={`添加${ELEMENT_LABELS[type]}`}
                onClick={() => {
                  const bottom = design.elements.reduce((m, e) => Math.max(m, e.y + e.h), 0);
                  const el = makeElement({ type, x: 16, y: Math.min(bottom + 16, Math.max(16, design.frame.h - 120)) });
                  commit({ ...design, elements: [...design.elements, el] });
                  setSelectedId(el.id);
                }}>
                {ELEMENT_LABELS[type]}
              </Button>
            ))}
          </div>
          <p className="px-1 pb-1 pt-3 text-xs font-semibold text-dim">图标库{selected?.type === "icon" ? "（点选替换选中图标）" : "（点选插入）"}</p>
          {iconGroups().map(({ group, icons }) => (
            <div key={group} className="pb-1">
              <p className="px-1 pb-1 text-xs text-dim">{group}</p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={`图标库：${group}`}>
                {icons.map((icon) => (
                  <ToggleChip key={icon.name}
                    aria-label={selected?.type === "icon" ? `把选中图标换成${icon.label}` : `插入图标：${icon.label}`}
                    aria-pressed={selected?.type === "icon" && selected.icon === icon.name}
                    active={selected?.type === "icon" && selected.icon === icon.name} size="xs" className="px-2.5 py-1 font-semibold text-xs hover:bg-accent-soft"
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
                  </ToggleChip>
                ))}
              </div>
            </div>
          ))}
          {[...new Set(UI_COMPONENTS.map((c) => c.group))].map((group) => (
            <div key={group}>
              <p className="px-1 pb-1 pt-3 text-xs font-semibold text-dim">{group}模块</p>
              <div className="grid grid-cols-2 gap-1.5">
                {UI_COMPONENTS.filter((c) => c.group === group).map((c) => (
                  <TileButton key={c.key}  aria-label={`插入组件：${c.label}`}
                    variant="surface" className="px-2.5 py-2.5 text-label hover:bg-accent-soft"
                    onClick={() => { commit(insertComponent(design, c.key)); props.showNotice(`已插入「${c.label}」，拖动调整位置`); }}>
                    {c.label}
                  </TileButton>
                ))}
              </div>
            </div>
          ))}
        </>
      ) : (
        <div className="flex flex-col gap-0.5 pt-1">
          {[...design.elements].reverse().map((el) => (
            <div key={el.id}
              className={`flex items-center gap-1 r-sm px-2 py-1.5 text-label ${selectedId === el.id ? "bg-accent-soft font-semibold" : "hover:bg-surface-2"}`}>
              <RowButton  aria-label={`选中图层「${el.name}」`} variant="bare" title={`${el.name} ${ELEMENT_LABELS[el.type]}`} className="flex-1 min-w-0 truncate"
                onClick={() => { setSelectedId(el.id); setMobileView("canvas"); }}>
                {el.name}
                <span className="ml-1.5 text-xs font-normal text-dim">{ELEMENT_LABELS[el.type]}</span>
                {el.note.trim() && <span className="ml-1.5 text-xs font-normal text-accent" title={el.note}>注</span>}
              </RowButton>
              <IconButton  aria-label={`${el.hidden ? "显示" : "隐藏"}图层「${el.name}」`} size={24} shape="square" className="shrink-0"
                onClick={() => patchElement(el.id, { hidden: !el.hidden })}>
                {el.hidden ? <EyeOff size={ICON_SIZE.sm} /> : <Eye size={ICON_SIZE.sm} />}
              </IconButton>
              <IconButton  aria-label={`${el.locked ? "解锁" : "锁定"}图层「${el.name}」`} size={24} shape="square" className="shrink-0"
                onClick={() => patchElement(el.id, { locked: !el.locked })}>
                {el.locked ? <Lock size={ICON_SIZE.sm} /> : <LockOpen size={ICON_SIZE.sm} />}
              </IconButton>
            </div>
          ))}
          {design.elements.length === 0 && <EmptyState compact title="还没有元素" hint="去组件库插入" />}
        </div>
      )}
    </div>
  </div>
  );
}
