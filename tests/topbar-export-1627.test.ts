// v1.6.27 top-bar export: icon-only, aligned with the
// search / more buttons beside it (Figma-style chrome —
// no labelled pill). Guards against the text pill creeping
// back and pins the accessible name + busy state.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const topBar = readFileSync(
  join(root, "client/src/components/chrome/TopBarActions.tsx"),
  "utf8",
);

describe("顶栏导出纯图标 v1.6.27", () => {
  test("导出是与搜索/更多同规格的 plain IconButton", () => {
    const exportBlock = topBar.slice(topBar.indexOf("aria-label={exportBusy"));
    expect(exportBlock).toContain('variant="plain"');
    expect(exportBlock).toContain("<Download size={ICON_SIZE.md} />");
    expect(exportBlock).toContain('aria-expanded={showExportMenu}');
  });

  test("无文字胶囊：没有 primary pill、没有可见「导出」标签", () => {
    expect(topBar).not.toContain('variant="primary"');
    expect(topBar).not.toContain('>导出<');
    expect(topBar).not.toContain('"导出中…" : "导出"}\n              <ChevronDown');
  });

  test("无障碍名与 tooltip 保留，忙碌时换 spinner 并改名", () => {
    expect(topBar).toContain('aria-label={exportBusy ? "导出中…" : "导出"}');
    expect(topBar).toContain("只读预览中不能导出");
    expect(topBar).toContain('"导出中…"');
    expect(topBar).toContain("<Spinner size={ICON_SIZE.md} />");
  });

  test("菜单展开态与相邻按钮一致（surface-2 底）", () => {
    expect(topBar).toContain(
      'className={showExportMenu ? "bg-surface-2" : ""}',
    );
  });
});
