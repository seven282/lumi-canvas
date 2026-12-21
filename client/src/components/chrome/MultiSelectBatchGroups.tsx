// Multi-select batch groups （状态标记/批量扩图/批量风格统一/生成
// 尺寸， v1.3.2 split from MultiSelectBar): the preset-driven
// groups at the bottom of the 更多 menu, one entry each.
import { Expand, Palette, Scaling, X } from "lucide-react";
import { ICON_SIZE } from "../../lib/tokens";
import { CARD_STATUSES, type CardStatusKey } from "../../lib/card-status";
import { GEN_SIZE_PRESETS } from "../../lib/gen-size";
import { OUTPAINT_PRESETS } from "../../lib/outpaint";
import { STYLE_UNIFY_PRESETS } from "../../lib/style-unify";
import type { CanvasNode } from "../../lib/types";
import { MenuGroup, MenuItem } from "../ui/Menu";

export function MultiSelectBatchGroups(props: {
  selectedNodes: CanvasNode[];
  onCloseMenu: () => void;
  setCardStatus: (targets: CanvasNode[], status: CardStatusKey | "") => void;
  runBatchOutpaint: (targets: CanvasNode[], presetKey: string) => Promise<void>;
  runBatchStyleUnify: (targets: CanvasNode[], presetKey: string) => Promise<void>;
  setGenSize: (targets: CanvasNode[], key: string) => void;
}) {
  const { selectedNodes, onCloseMenu, setCardStatus, runBatchOutpaint, runBatchStyleUnify, setGenSize } = props;
  const close = () => onCloseMenu();
  return (
    <>
      <MenuGroup>状态标记</MenuGroup>
      {CARD_STATUSES.map((status) => (
        <MenuItem key={status.key} type="button" role="menuitem" aria-label={`把所选卡片标记为${status.label}`} onClick={() => { close(); setCardStatus(selectedNodes, status.key); }}>
          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: status.color }} /> {status.label}
        </MenuItem>
      ))}
      <MenuItem type="button" role="menuitem" aria-label="清除所选卡片的状态标记" onClick={() => { close(); setCardStatus(selectedNodes, ""); }}>
        <X size={ICON_SIZE.sm} className="shrink-0" /> 清除状态
      </MenuItem>
      <MenuGroup>批量扩图预设</MenuGroup>
      {OUTPAINT_PRESETS.map((preset) => (
        <MenuItem key={preset.key} type="button" role="menuitem" aria-label={`把所选有图卡片${preset.label}：${preset.hint}`} onClick={() => { close(); void runBatchOutpaint(selectedNodes, preset.key); }}>
          <Expand size={ICON_SIZE.sm} className="shrink-0" /> {preset.label}
          <span className="menu-hint">{preset.hint}</span>
        </MenuItem>
      ))}
      <MenuGroup>批量风格统一</MenuGroup>
      {STYLE_UNIFY_PRESETS.map((preset) => (
        <MenuItem key={preset.key} type="button" role="menuitem" aria-label={`把所选卡片统一${preset.label}：同批配色线条光线一致`} onClick={() => { close(); void runBatchStyleUnify(selectedNodes, preset.key); }}>
          <Palette size={ICON_SIZE.sm} className="shrink-0" /> 统一{preset.label}
        </MenuItem>
      ))}
      <MenuGroup>生成尺寸（批量）</MenuGroup>
      {GEN_SIZE_PRESETS.map((preset) => (
        <MenuItem key={preset.key} type="button" role="menuitem" aria-label={`把所选卡片生成尺寸设为${preset.label}`} onClick={() => { close(); setGenSize(selectedNodes, preset.key); }}>
          <Scaling size={ICON_SIZE.sm} className="shrink-0" /> {preset.label}
        </MenuItem>
      ))}
    </>
  );
}
