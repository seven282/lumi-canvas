// UI design tokens tab （令牌页签， v1.3.0 split from UiDesign):
// theme presets, live preview, colour tokens + contrast report,
// radius/font/space sliders, iOS type scale, copy tokens CSS.
import { IOS_TYPE_SCALE, THEME_PRESETS, type UiDesign } from "../../lib/ui-design";
import { exportTokens } from "../../lib/ui-design-export";
import { contrastReport } from "../../lib/ui-critique";

import { ColorInput } from "../ui";
export const TOKEN_LABELS: [keyof UiDesign["theme"], string][] = [
  ["primary", "主色"], ["onPrimary", "主色上文字"], ["bg", "背景"], ["surface", "表面"],
  ["surface2", "次表面"], ["text", "文字"], ["muted", "次要文字"], ["border", "描边"],
  ["success", "成功"], ["warning", "警告"], ["danger", "危险"],
];

export function UiTokensTab(props: {
  design: UiDesign;
  commit: (design: UiDesign) => void;
  setDesign: (design: UiDesign) => void;
  showNotice: (t: string) => void;
  downloadText: (filename: string, text: string, mime?: string) => void;
}) {
  const { design, commit, setDesign, showNotice, downloadText } = props;
  return (
<div className="flex flex-col gap-4 pt-1">
  <div className="flex flex-wrap gap-1.5">
    {THEME_PRESETS.map((preset) => {
      const active = design.theme.primary === preset.theme.primary
        && design.theme.bg === preset.theme.bg
        && design.theme.radius === preset.theme.radius;
      return (
        <button key={preset.key} type="button" aria-label={`应用主题：${preset.label}`}
          aria-pressed={active}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
          onClick={() => commit({ ...design, theme: { ...preset.theme } })}>
          <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full border border-[var(--border)]" style={{ background: preset.theme.primary }} />
          {preset.label}
        </button>
      );
    })}
  </div>

  {/* Live preview: every token edit shows here (and on the
      frame) immediately, no apply step. */}
  <div aria-label="令牌实时预览" className="overflow-hidden border border-[var(--border)]"
    style={{ background: design.theme.bg, borderRadius: design.theme.radius + 6, padding: design.theme.space * 2 }}>
    <div style={{ background: design.theme.surface, borderRadius: design.theme.radius, padding: design.theme.space * 2 }}>
      <p style={{ color: design.theme.text, fontSize: 20, fontWeight: 700, lineHeight: 1.25 }}>今日步数</p>
      <p style={{ color: design.theme.muted, fontSize: 13, marginTop: design.theme.space / 2 }}>目标 10,000 步 · 已完成 84%</p>
      <p style={{ color: design.theme.text, fontSize: design.theme.fontSize, marginTop: design.theme.space }}>
        正文 {Math.round(design.theme.fontSize)}pt，间距基准 {Math.round(design.theme.space)}pt，圆角 {Math.round(design.theme.radius)}pt。
      </p>
      <div className="flex items-center" style={{ gap: design.theme.space, marginTop: design.theme.space * 2 }}>
        <span style={{
          background: design.theme.primary, color: design.theme.onPrimary,
          borderRadius: Math.min(999, design.theme.radius + 2),
          padding: `${design.theme.space}px ${design.theme.space * 2.5}px`,
          fontSize: 15, fontWeight: 600,
        }}>主按钮</span>
        <span style={{
          background: design.theme.surface2, color: design.theme.text,
          borderRadius: 999, padding: "4px 10px", fontSize: 12, fontWeight: 600,
        }}>徽章</span>
        <span style={{ color: design.theme.success, fontSize: 13, fontWeight: 600 }}>正常</span>
      </div>
    </div>
  </div>

  <div className="flex flex-col gap-2">
    <p className="text-[11px] font-semibold text-[var(--dim)]">颜色（点色块选，或直接改色值）</p>
    {TOKEN_LABELS.map(([key, label]) => (
      <div key={key} className="flex items-center gap-2.5 text-sm">
        <ColorInput aria-label={`${label}颜色`} className="h-9 w-12 shrink-0 cursor-pointer r-sm border border-[var(--border)] bg-transparent p-0.5"
          value={design.theme[key] as string}
          onChange={(e) => setDesign({ ...design, theme: { ...design.theme, [key]: e.target.value } })} />
        <span className="flex-1">{label}</span>
        <input key={design.theme[key] as string} aria-label={`${label}色值`}
          className="w-[92px] r-sm border border-transparent bg-[var(--surface-2)] px-2 py-1.5 text-xs tabular-nums outline-none focus:border-[var(--accent)]"
          defaultValue={design.theme[key] as string}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) (e.target as HTMLInputElement).blur(); }}
          onBlur={(e) => {
            const raw = e.target.value.trim().replace(/^#?/, "#");
            if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
              setDesign({ ...design, theme: { ...design.theme, [key]: raw.toLowerCase() } });
            } else {
              e.target.value = design.theme[key] as string;
              showNotice("色值要写成 #rrggbb，如 #007aff");
            }
          }} />
      </div>
    ))}
    <div className="flex flex-col gap-1 pt-1" aria-label="无障碍对比度报告">
      <p className="text-[11px] font-semibold text-[var(--dim)]">无障碍对比度（WCAG AA）</p>
      {contrastReport(design).map(({ label, ratio, need, pass }) => (
        <p key={label} className="flex items-center gap-2 text-[13px]">
          <span className="flex-1 text-[var(--dim)]">{label}对比度</span>
          <span className="tabular-nums font-medium">{ratio.toFixed(1)}:1</span>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${pass ? "bg-[var(--success-soft)] text-[var(--success)]" : "bg-[var(--danger-soft)] text-[var(--danger)]"}`}>
            {pass ? "达标" : `低于 ${need}:1`}
          </span>
        </p>
      ))}
    </div>
  </div>

  <div className="flex flex-col gap-3">
    <p className="text-[11px] font-semibold text-[var(--dim)]">圆角 / 字号 / 间距（拖动实时预览）</p>
    {([
      ["圆角", design.theme.radius, 0, 32, (v: number) => ({ radius: v })],
      ["基础字号", design.theme.fontSize, 11, 22, (v: number) => ({ fontSize: v })],
      ["间距基准", design.theme.space, 2, 16, (v: number) => ({ space: v })],
    ] as const).map(([label, value, min, max, patch]) => (
      <label key={label} className="flex items-center gap-2.5 text-sm">
        <span className="w-[72px] shrink-0">{label}</span>
        <input aria-label={label} type="range" min={min} max={max} step={1}
          className="min-w-0 flex-1" value={Math.round(value)}
          onChange={(e) => setDesign({ ...design, theme: { ...design.theme, ...patch(Number(e.target.value)) } })} />
        <span className="w-[52px] shrink-0 text-right text-xs tabular-nums text-[var(--dim)]">{Math.round(value)}pt</span>
      </label>
    ))}
    <div aria-label="间距阶梯" className="flex items-end gap-2 pt-1">
      {([["xs", 0.5], ["sm", 1], ["md", 2], ["lg", 3], ["xl", 4], ["2xl", 6]] as const).map(([label, mult]) => (
        <div key={label} className="flex flex-col items-center gap-1">
          <span aria-hidden="true" className="block rounded-[4px] bg-[var(--accent-soft)]"
            style={{ width: Math.max(4, design.theme.space * mult), height: Math.max(4, design.theme.space * mult) }} />
          <span className="text-[10px] tabular-nums text-[var(--dim)]">{label} {Math.round(design.theme.space * mult)}</span>
        </div>
      ))}
    </div>
  </div>

  <div className="flex flex-col gap-1">
    <p className="text-[11px] font-semibold text-[var(--dim)]">iOS 字阶（导出令牌同名）</p>
    {IOS_TYPE_SCALE.map((scale) => (
      <p key={scale.key} className="flex items-baseline gap-2">
        <span className="w-[76px] shrink-0 text-[11px] tabular-nums text-[var(--dim)]">{scale.label} {scale.size}</span>
        <span style={{ fontSize: Math.min(scale.size, 28), fontWeight: scale.weight, lineHeight: 1.3 }}>健康 Health</span>
      </p>
    ))}
  </div>

  <button type="button" aria-label="复制设计令牌 CSS"
    className="rounded-full bg-[var(--surface-2)] px-4 py-2.5 text-sm font-medium"
    onClick={() => {
      const css = exportTokens(design);
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(css)
          .then(() => showNotice("令牌 CSS 已复制，粘到项目全局样式即可"))
          .catch(() => downloadText("tokens.css", css, "text/css"));
      } else {
        downloadText("tokens.css", css, "text/css");
      }
    }}>
    复制令牌 CSS
  </button>
  <p className="text-[13px] leading-relaxed text-[var(--dim)]">改令牌全局生效：引用主色/表面/文字的元素一起变，导出的 HTML/React 用同一套变量，改一处全屏换主题。</p>
</div>
  );
}
