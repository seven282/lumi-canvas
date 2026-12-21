// Review16 client UI/design batch (#519/#540/#545): behaviour-level checks for the new Tooltip
// primitive, reading-size empty state, and the completed ICON_SIZE ladder.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { Tooltip } from "../client/src/components/ui/Tooltip";
import { EmptyState } from "../client/src/components/ui/Feedback";
import { ICON_SIZE } from "../client/src/lib/tokens";

describe("review16 UI/design", () => {
  test("#519 Tooltip injects data-tooltip-text and drops native title", () => {
    const html = renderToString(
      <Tooltip text="完整标题全文">
        <span className="truncate" title="完整标题全文">
          完整标题…
        </span>
      </Tooltip>,
    );
    expect(html).toContain('data-tooltip-text="完整标题全文"');
    expect(html).not.toContain("title=");
  });

  test("#519 Tooltip empty text renders child untouched; focusable adds tabIndex", () => {
    expect(renderToString(<Tooltip text=""><span>x</span></Tooltip>)).toBe("<span>x</span>");
    const html = renderToString(
      <Tooltip text="提示" focusable>
        <span>截断…</span>
      </Tooltip>,
    );
    expect(html).toContain('tabindex="0"');
  });

  test("#540 EmptyState hint + inline at label size, action wired", () => {
    const html = renderToString(
      <EmptyState compact title="还没有配置视频模型" hint="填自己的视频模型 Key 后逐镜生成。" actionLabel="去配置模型" onAction={() => {}} />,
    );
    expect(html).toContain("text-label");
    expect(html).toContain("去配置模型");
    const inline = renderToString(<EmptyState inline title="空" hint="下一步" />);
    expect(inline).toContain("text-label");
  });

  test("#545 ICON_SIZE ladder complete: badge/xs/sm/md/lg/xl", () => {
    expect(ICON_SIZE).toEqual({ badge: 11, xs: 13, sm: 15, md: 17, lg: 22, xl: 24 });
  });
});
