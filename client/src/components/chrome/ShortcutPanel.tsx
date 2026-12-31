// Shortcut panel （快捷键自定义）: fixed combos listed, plain
import { useEffect, useState } from "react";
import { ICON_SIZE } from "../../lib/tokens";
import { Keyboard } from "lucide-react";
import { Button, Pressable } from "../ui/Button";
import { DialogHeader, DialogPanel, DialogShell } from "../ui/Dialog";
import { DEFAULT_SHORTCUTS, SHORTCUT_ACTIONS, isDefaultShortcuts, rebindShortcut, type ShortcutAction, type ShortcutBindings } from "../../lib/shortcuts";
import { readShortcuts, writeShortcuts } from "../../lib/prefs";
import { isComposingKey } from "../../lib/keyboard-yield";
import type { ShowNotice } from "../../lib/app-shared";

const FIXED_ROWS: [string, string][] = [
  ["Ctrl / Cmd + K", "全局搜索与命令面板（输入 > 只看命令）"],
  ["?", "打开 / 关闭本面板"],
  ["Tab / Shift + Tab", "按阅读顺序选中下一张 / 上一张卡（播报序号）"],
  ["F6 / Shift + F6", "在顶栏 / 左栏 / 画布之间切换键盘焦点"],
  ["Enter", "打开选中卡的属性面板"],
  ["方向键（Shift 加速）", "移动选中卡 1px / 10px"],
  ["Ctrl / Cmd + Z / Shift + Z", "撤销 / 重做"],
  ["Ctrl / Cmd + C / V / D / A", "复制 / 粘贴 / 复制一份 / 全选"],
  ["Delete / Backspace", "删除选中卡或连线（进回收站）"],
  ["Shift + 1 / 2 / 0", "适应全部 / 缩放至选区 / 缩放到 100%"],
  ["Shift + H / Shift + V", "水平 / 垂直翻转选中卡"],
  ["Alt + A / D / W / S / H / V", "多选对齐左 / 右 / 上 / 下 / 水平居中 / 垂直居中"],
  ["Ctrl / Cmd + ] / [", "上移 / 下移一层；加 Shift 移到最上 / 最下（多选只到最上/最下）"],
  ["Ctrl / Cmd + Shift + L / H", "锁定 / 解锁、隐藏 / 显示选中卡（多选混合状态先全部锁定 / 隐藏）"],
  ["Ctrl / Cmd + G / Shift + G", "编组 / 解组选中卡（编组至少选 2 张，解组需选中已编组卡）"],
  ["Alt + M", "打开 / 关闭小地图"],
  ["空格 / 中键拖动", "临时抓手，平移画布"],
  ["Esc", "关闭面板或取消选中"],
];

export function ShortcutPanel(props: {
  onClose: () => void;
  showNotice: ShowNotice;
}) {
  const [bindings, setBindings] = useState<ShortcutBindings>(readShortcuts);
  const [listening, setListening] = useState<ShortcutAction | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      // A composition key (229/Process) is not a bindable key.
      if (isComposingKey(e)) return;
      e.preventDefault();
      if (e.repeat) { e.stopPropagation(); return; }
      e.stopPropagation();
      if (e.key === "Escape") {
        setListening(null);
        return;
      }
      const result = rebindShortcut(bindings, listening, e.key);
      if (!result.ok) {
        setError(result.reason);
        return;
      }
      setBindings(result.bindings);
      writeShortcuts(result.bindings);
      setError("");
      setListening(null);
      const label =
        SHORTCUT_ACTIONS.find((a) => a.key === listening)?.label ?? "";
      props.showNotice(
        `「${label}」已改绑到 ${result.bindings[listening].toUpperCase()} 键`,
      );
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [listening, bindings]);

  const reset = () => {
    setBindings({ ...DEFAULT_SHORTCUTS });
    writeShortcuts({ ...DEFAULT_SHORTCUTS });
    setError("");
    setListening(null);
    props.showNotice("快捷键已恢复默认");
  };

  return (
    <DialogShell onClose={props.onClose} closeOnEscape={!listening}>
      <DialogPanel label="快捷键面板" size="lg" scroll maxHeight="88%">
        <DialogHeader
          title={
            <>
              <Keyboard size={ICON_SIZE.md} className="text-accent" />
              快捷键
            </>
          }
          onClose={props.onClose}
          closeLabel="关闭快捷键面板"
        />
        <p className="ui-hint-mt2">
          工具键可以改：点右侧按键，再按一下想绑的键（Esc 取消）。
          组合键固定，避免和浏览器冲突。改绑只存在这台设备。
        </p>
        <dl className="mt-2 space-y-1 text-sm">
          {SHORTCUT_ACTIONS.map((action) => (
            <div key={action.key} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-surface-2" >
              <dt className="u-mf text-dim">
                {action.label}
              </dt>
              <dd className="shrink-0">
                <Pressable
                  aria-label={`改绑${action.label}，当前 ${bindings[action.key].toUpperCase()} 键`}
                  aria-pressed={listening === action.key}
                  onClick={() => {
                    setError("");
                    setListening(listening === action.key ? null : action.key,);
                  }}
                  className={`kbd min-w-16 ${listening === action.key ? "outline-2 outline-accent" : ""}`}
                >
                  {listening === action.key ? "按一个键…" : bindings[action.key].toUpperCase()}
                </Pressable>
              </dd>
            </div>
          ))}
        </dl>
        {error && (<p role="alert" className="mt-2 text-xs text-danger"> {error} </p>)}
        {!isDefaultShortcuts(bindings) && (
          <Button variant="ghost" size="sm" className="mt-2"
            aria-label="恢复默认快捷键"
            onClick={reset}
          >
            恢复默认快捷键
          </Button>
        )}
        <dl className="mt-4 space-y-1 text-sm">
          {FIXED_ROWS.map(([key, desc]) => (
            <div key={key} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-surface-2" >
              <dt className="w-44 shrink-0">
                <span className="kbd">{key}</span>
              </dt>
              <dd className="u-mf text-dim">{desc}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs leading-relaxed text-dim">
          键盘选中卡后，顶栏、图层方向键和属性面板都可用键盘操作；焦点环在深浅主题下都可见。
        </p>
      </DialogPanel>
    </DialogShell>
  );
}
