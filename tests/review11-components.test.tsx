// Review11 (#345): component behaviour via server rendering —
// the shared ui primitives render their real states (pressed,
// checked, alert vs status, disabled) without a DOM env.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import {
  Button, IconButton, ToggleChip, RowButton, TextButton,
} from "../client/src/components/ui/Button";
import { Segmented } from "../client/src/components/ui/Controls";
import { Switch, Checkbox, Radio, Slider } from "../client/src/components/ui/Toggles";
import {
  Toast, EmptyState, SkeletonRows, SkeletonBlock, FavoriteStar, Spinner,
} from "../client/src/components/ui/Feedback";
import { MenuItem, MenuGroup, MenuDivider } from "../client/src/components/ui/Menu";
import { Input, Textarea } from "../client/src/components/ui/Input";
import { Field, Chip, ChipRow } from "../client/src/components/ui/Form";
import { LinkifiedText } from "../client/src/components/ui/LinkifiedText";

const html = (el: React.ReactNode) => renderToString(<>{el}</>);

describe("ui primitives render states", () => {
  test("Button variants + loading + disabled", () => {
    expect(html(<Button variant="primary">保存</Button>)).toContain("保存");
    expect(html(<Button loading>保存中</Button>)).toContain("animate-spin");
    expect(html(<Button disabled>禁用</Button>)).toContain("disabled");
    expect(html(<IconButton aria-label="关闭">x</IconButton>)).toContain('aria-label="关闭"');
    expect(html(<RowButton>行</RowButton>)).toContain("行");
    expect(html(<TextButton>文字</TextButton>)).toContain("文字");
  });

  test("ToggleChip pressed state is aria-pressed", () => {
    expect(html(<ToggleChip active aria-pressed="true">开</ToggleChip>)).toContain('aria-pressed="true"');
    expect(html(<ToggleChip aria-pressed="false">关</ToggleChip>)).toContain('aria-pressed="false"');
  });

  test("Segmented marks the active option pressed", () => {
    const out = html(
      <Segmented
        label="视图" value="grid" onChange={() => {}}
        options={[{ value: "grid", label: "网格" }, { value: "list", label: "列表" }]}
      />,
    );
    expect(out).toContain("网格");
    expect(out).toContain('aria-pressed="true"');
    expect(out).toContain('aria-pressed="false"');
    expect(out).not.toContain('role="tab"');
  });

  test("Switch/Checkbox/Radio/Slider expose checked + label", () => {
    expect(html(<Switch checked label="吸附" onChange={() => {}} />)).toContain('aria-checked="true"');
    expect(html(<Switch checked={false} label="吸附" onChange={() => {}} />)).toContain('aria-checked="false"');
    expect(html(<Checkbox checked label="锁定" onChange={() => {}} />)).toContain("锁定");
    expect(html(<Radio checked label="单选" onChange={() => {}} />)).toContain("单选");
    const slider = html(<Slider value={40} min={0} max={100} label="强度" onChange={() => {}} />);
    expect(slider).toContain('type="range"');
    expect(slider).toContain('value="40"');
  });

  test("Toast kinds: error alerts, info/success are status", () => {
    const err = html(<Toast notice={{ text: "失败", kind: "error" }} leaving={false} onDismiss={() => {}} />);
    expect(err).toContain('role="alert"');
    expect(err).toContain("失败");
    const info = html(<Toast notice={{ text: "先选一张卡", kind: "info" }} leaving={false} onDismiss={() => {}} />);
    expect(info).toContain('role="status"');
    const ok = html(
      <Toast
        notice={{ text: "已删除", kind: "success", actionLabel: "撤销", onAction: () => {} }}
        leaving onDismiss={() => {}}
      />,
    );
    expect(ok).toContain("撤销");
    expect(ok).toContain("leaving");
  });

  test("EmptyState shapes + skeletons + star/spinner", () => {
    expect(html(<EmptyState title="暂无卡片" hint="点 + 新建" />)).toContain("暂无卡片");
    expect(html(<EmptyState inline title="暂无" hint="说明" />)).toContain('role="status"');
    expect(html(
      <EmptyState compact title="读取失败" actionLabel="重新读取" onAction={() => {}} />,
    )).toContain("重新读取");
    expect(html(<SkeletonRows rows={2} label="加载中" />)).toContain('aria-label="加载中"');
    expect(html(<SkeletonBlock label="预览加载中" />)).toContain("预览加载中");
    expect(html(<FavoriteStar filled />)).toContain("fill-favorite");
    expect(html(<FavoriteStar filled={false} />)).toContain("fill-none");
    expect(html(<Spinner />)).toContain("animate-spin");
  });

  test("Menu + form primitives", () => {
    const menu = html(
      <MenuGroup>
        <MenuItem>复制</MenuItem>
        <MenuDivider />
        <MenuItem tone="danger">删除</MenuItem>
      </MenuGroup>,
    );
    expect(menu).toContain("复制");
    expect(menu).toContain("删除");
    expect(html(<Input aria-label="标题" defaultValue="小鹿" />)).toContain('value="小鹿"');
    expect(html(<Textarea aria-label="提示词" defaultValue="提示" />)).toContain("提示");
    expect(html(<Field label="名称"><span>控件</span></Field>)).toContain("名称");
    expect(html(<ChipRow label="分组"><Chip label="标签" pressed onClick={() => {}} /></ChipRow>)).toContain("标签");
  });

  test("LinkifiedText links https, leaves plain text", () => {
    const out = html(<LinkifiedText text="见 https://example.com/a 和普通文字" />);
    expect(out).toContain('href="https://example.com/a"');
    expect(out).toContain("普通文字");
    const plain = html(<LinkifiedText text="没有链接" />);
    expect(plain).not.toContain("<a ");
  });
});
