// UI design export tab （导出页签， v1.2.7 split from UiDesign):
// HTML / React / tokens / design.json / component docs, one list.
import { Download } from "lucide-react";
import { ICON_SIZE } from "../../lib/tokens";
import { designSummary, type UiDesign } from "../../lib/ui-design";
import { toSkillDesignJson } from "../../lib/ui-design-io";
import { exportHtml, exportReact, exportTokens } from "../../lib/ui-design-export";
import { buildComponentDocs } from "../../lib/ui-docs";
import {
exportTokensJson,
exportTokensScss,
exportTokensTailwind,
} from "../../lib/ui-tokens-export";
import { UiPreflight } from "./UiPreflight";
import { RowButton } from "../ui/Button";

export function UiExportTab(props: {
  design: UiDesign;
  downloadText: (filename: string, text: string, mime?: string) => void;
}) {
  const { design, downloadText } = props;
  const items: [string, string, () => void][] = [
    ["导出 HTML", "语义化标签 + CSS 变量，双击预览、可直接改", () => downloadText(`${design.name || "ui-design"}.html`, exportHtml(design), "text/html")],
    ["导出 React + Tailwind", "独立组件 + 变量令牌，接入项目继续开发", () => downloadText(`${design.name || "UiDesign"}.tsx`, exportReact(design))],
    ["导出设计令牌 CSS", ":root 变量，并入全局样式", () => downloadText("tokens.css", exportTokens(design), "text/css")],
    ["导出令牌 JSON", "W3C 设计令牌格式，Style Dictionary / Tokens Studio 可读", () => downloadText("tokens.json", exportTokensJson(design), "application/json")],
    ["导出令牌 SCSS", "$变量，并入 Sass 项目", () => downloadText("tokens.scss", exportTokensScss(design))],
    ["导出令牌 Tailwind", "Tailwind v4 @theme，并入全局 CSS 变工具类", () => downloadText("tokens.tailwind.css", exportTokensTailwind(design), "text/css")],
    ["导出 design.json", "ui-designer 格式，可被 Agent 读写", () => downloadText("design.json", toSkillDesignJson(design), "application/json")],
    ["导出组件文档", "Markdown 交接文档：令牌、字阶、组件清单与注释", () => downloadText(`${design.name || "ui-design"}-组件文档.md`, buildComponentDocs(design), "text/markdown")],
  ];
  return (
    <div className="flex flex-col gap-2 pt-1">
      <UiPreflight design={design} />
      {items.map(([label, hint, run]) => (
        <RowButton
          key={label}
          aria-label={label}
          variant="accentSoft" size="lg" className="px-3.5 py-3 hover:bg-accent-soft r-md"
          onClick={run}
        >
          <Download size={ICON_SIZE.md} className="shrink-0 text-accent" />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{label}</span>
            <span className="block text-xs text-dim">{hint}</span>
          </span>
        </RowButton>
      ))}
      <p className="pt-1 text-label leading-relaxed text-dim">
        {designSummary(design)}。交互状态（hover/加载/空态）建议多建几张画板分别表达。
      </p>
    </div>
  );
}
