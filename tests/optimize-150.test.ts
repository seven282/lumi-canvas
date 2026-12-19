// v1.5.0 text-card task lists: "- [ ] 事项" lines render as
// tappable checkboxes, toggling rewrites the marker in the card
// text through the existing commit path. Pure logic in
// lib/task-list; rendering guards read the component source.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  parseTaskLine,
  taskStats,
  toggleTaskLine,
} from "../client/src/lib/task-list";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("任务清单解析", () => {
  test("基本形：- [ ] / - [x] / * [ ] / [X] 大写", () => {
    expect(parseTaskLine("- [ ] 买菜")).toEqual({
      indent: "",
      bullet: "-",
      done: false,
      label: "买菜",
    });
    expect(parseTaskLine("- [x] 买菜")?.done).toBe(true);
    expect(parseTaskLine("* [ ] 买菜")?.bullet).toBe("*");
    expect(parseTaskLine("- [X] 买菜")?.done).toBe(true);
  });
  test("行首空格容错，缩进保留", () => {
    const task = parseTaskLine("  - [ ] 子事项");
    expect(task?.indent).toBe("  ");
    expect(task?.label).toBe("子事项");
  });
  test("非清单行不误判", () => {
    for (const line of [
      "- 普通列表",
      "[ ] 没子弹",
      "- [] 空括号",
      "- [y] 不是勾",
      "-[ ] 没空格",
      "普通文字 [ ] 在中间",
      "",
    ]) {
      expect(parseTaskLine(line)).toBeNull();
    }
  });
  test("标签可为空、可带链接原文", () => {
    expect(parseTaskLine("- [ ]")?.label).toBe("");
    expect(parseTaskLine("- [ ] 看 https://example.com")?.label).toBe(
      "看 https://example.com",
    );
  });
});

describe("任务清单切换", () => {
  test("勾选/取消往返，只动目标行", () => {
    const text = "标题\n- [ ] 甲\n- [x] 乙\n普通行";
    const once = toggleTaskLine(text, 1);
    expect(once).toBe("标题\n- [x] 甲\n- [x] 乙\n普通行");
    expect(toggleTaskLine(once, 1)).toBe(text);
    expect(toggleTaskLine(text, 2)).toContain("- [ ] 乙");
  });
  test("保留子弹与缩进，[X] 取消后写回 [ ]", () => {
    expect(toggleTaskLine("  * [X] 子事项", 0)).toBe("  * [ ] 子事项");
    expect(toggleTaskLine("* [ ] 甲", 0)).toBe("* [x] 甲");
  });
  test("非清单行与越界原样返回", () => {
    const text = "- 普通列表\n文字";
    expect(toggleTaskLine(text, 0)).toBe(text);
    expect(toggleTaskLine(text, 9)).toBe(text);
    expect(toggleTaskLine(text, -1)).toBe(text);
  });
});

describe("任务清单统计", () => {
  test("done/total 只数清单行", () => {
    const text = "- [x] 甲\n普通行\n* [ ] 乙\n  - [X] 丙\n- 不是清单";
    expect(taskStats(text)).toEqual({ done: 2, total: 3 });
    expect(taskStats("纯文字")).toEqual({ done: 0, total: 0 });
  });
});

describe("文字卡渲染接线", () => {
  const src = read("client/src/components/canvas/cards/TextCardBody.tsx");
  test("勾选框走既有提交路径，锁定/只读禁用", () => {
    expect(src).toContain("toggleTaskLine(node.data.text");
    expect(src).toContain("props.onCommitText(");
    expect(src).toContain("isLayerLocked(node)");
    expect(src).toContain("props.readOnly");
    expect(src).toContain('role="checkbox"');
  });
  test("完成项删除线降透明，标签内链接仍走 LinkifiedText", () => {
    expect(src).toContain("line-through opacity-55");
    expect(src).toContain("<LinkifiedText text={task.label}");
  });
  test("进度行高度在测量里预留，不裁切", () => {
    const measure = read("client/src/lib/text-style.ts");
    expect(measure).toContain("taskStats(text).total >= 2");
  });
});
