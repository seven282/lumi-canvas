// Shortcut panel （快捷键自定义 + 画布网格密度， v1.2.7 split
// from TailOverlays): fixed combos listed, plain tool keys
// rebindable by pressing a key, grid density switchable here and
// from the command palette. Bindings persist per device (prefs).
import { useEffect, useState } from "react";
import { Keyboard } from "lucide-react";
import { DialogHeader, DialogPanel, DialogShell } from "../ui";
import { CanvasAppearanceControls } from "./CanvasAppearanceControls";
import {
DEFAULT_SHORTCUTS,
SHORTCUT_ACTIONS,
isDefaultShortcuts,
rebindShortcut,
type GridDensity,
type ShortcutAction,
type ShortcutBindings,
} from "../../lib/shortcuts";
import { readShortcuts, writeShortcuts } from "../../lib/prefs";

const FIXED_ROWS: [string, string][] = [
  ["Ctrl / Cmd + K", "全局搜索与命令面板（输入 > 只看命令）"],
  ["?", "打开 / 关闭本面板"],
  ["Tab / Shift + Tab", "依次选中下一张 / 上一张卡"],
  ["Enter", "打开选中卡的属性面板"],
  ["方向键（Shift 加速）", "移动选中卡 1px / 10px"],
  ["Ctrl / Cmd + Z / Shift + Z", "撤销 / 重做"],
  ["Ctrl / Cmd + C / V / D / A", "复制 / 粘贴 / 复制一份 / 全选"],
  ["Delete / Backspace", "删除选中卡或连线（进回收站）"],
  ["Shift + 2", "缩放至选区（无选区时适应全部）"],
  ["Alt + M", "打开 / 关闭小地图"],
  ["空格 / 中键拖动", "临时抓手，平移画布"],
  ["Esc", "关闭面板或取消选中"],
];

export function ShortcutPanel(props: {
  gridDensity: GridDensity;
  onGridDensity: (density: GridDensity) => void;
  canvasBg: string;
  onCanvasBg: (key: string) => void;
  onClose: () => void;
  showNotice: (text: string) => void;
}) {
  const [bindings, setBindings] = useState<ShortcutBindings>(readShortcuts);
  const [listening, setListening] = useState<ShortcutAction | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listening, bindings]);

  const reset = () => {
    setBindings({ ...DEFAULT_SHORTCUTS });
    writeShortcuts({ ...DEFAULT_SHORTCUTS });
    setError("");
    setListening(null);
    props.showNotice("快捷键已恢复默认（V/H/T/F/+/-/0）");
  };

  return (
    <DialogShell onClose={props.onClose} closeOnEscape={!listening}>
      <DialogPanel label="快捷键面板" size="lg" scroll maxHeight="88%">
        <DialogHeader
          title={
            <>
              <Keyboard size={19} className="text-[var(--accent)]" />
              快捷键
            </>
          }
          onClose={props.onClose}
          closeLabel="关闭快捷键面板"
        />
        <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
          工具键可以改：点右侧按键，再按一下想绑的键（Esc 取消）。
          组合键固定，避免和浏览器冲突。改绑只存在这台设备。
        </p>
        <dl className="mt-2 space-y-1 text-sm">
          {SHORTCUT_ACTIONS.map((action) => (
            <div
              key={action.key}
              className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-[var(--surface-2)]"
            >
              <dt className="min-w-0 flex-1 text-[var(--dim)]">
                {action.label}
              </dt>
              <dd className="shrink-0">
                <button
                  type="button"
                  aria-label={`改绑${action.label}，当前 ${bindings[action.key].toUpperCase()} 键`}
                  aria-pressed={listening === action.key}
                  onClick={() => {
                    setError("");
                    setListening(
                      listening === action.key ? null : action.key,
                    );
                  }}
                  className={`kbd min-w-16 ${listening === action.key ? "outline-2 outline-[var(--accent)]" : ""}`}
                >
                  {listening === action.key
                    ? "按一个键…"
                    : bindings[action.key].toUpperCase()}
                </button>
              </dd>
            </div>
          ))}
        </dl>
        {error && (
          <p role="alert" className="mt-2 text-xs text-[var(--danger)]">
            {error}
          </p>
        )}
        {!isDefaultShortcuts(bindings) && (
          <button
            type="button"
            aria-label="恢复默认快捷键"
            onClick={reset}
            className="mt-2 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] font-medium"
          >
            恢复默认快捷键
          </button>
        )}
        <CanvasAppearanceControls
          gridDensity={props.gridDensity}
          onGridDensity={props.onGridDensity}
          canvasBg={props.canvasBg}
          onCanvasBg={props.onCanvasBg}
        />
        <dl className="mt-4 space-y-1 text-sm">
          {FIXED_ROWS.map(([key, desc]) => (
            <div
              key={key}
              className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-[var(--surface-2)]"
            >
              <dt className="w-44 shrink-0">
                <span className="kbd">{key}</span>
              </dt>
              <dd className="min-w-0 flex-1 text-[var(--dim)]">{desc}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
          键盘选中卡后，顶栏、图层方向键和属性面板都可用键盘操作；焦点环在深浅主题下都可见。
        </p>
      </DialogPanel>
    </DialogShell>
  );
}
