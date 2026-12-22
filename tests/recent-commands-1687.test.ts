// v1.6.87: command palette recent commands listed first
// (empty-query group + query matches), persisted per device.
import { describe, expect, test } from "bun:test";
import {
  orderCommandsByRecent,
  parseRecentCommands,
  pushRecentCommand,
  splitRecentCommands,
} from "../client/src/lib/search-hits";
import { RECENT_COMMAND_CAP } from "../client/src/lib/constants";
import { read } from "./source-read";

const cmds = (...labels: string[]) => labels.map((label) => ({ label }));

describe("recent commands", () => {
  test("push dedupes by label, newest first, capped, blank ignored", () => {
    let list: string[] = [];
    list = pushRecentCommand(list, "导出 PNG");
    list = pushRecentCommand(list, "  适应全部 ");
    expect(list).toEqual(["适应全部", "导出 PNG"]);
    list = pushRecentCommand(list, "导出 PNG");
    expect(list).toEqual(["导出 PNG", "适应全部"]);
    expect(pushRecentCommand(list, "   ")).toEqual(list);
    for (let i = 0; i < 20; i++) list = pushRecentCommand(list, `命令${i}`);
    expect(list.length).toBe(RECENT_COMMAND_CAP);
    expect(list[0]).toBe("命令19");
  });

  test("parse drops malformed persisted data", () => {
    expect(parseRecentCommands(null)).toEqual([]);
    expect(parseRecentCommands("not json")).toEqual([]);
    expect(parseRecentCommands('{"a":1}')).toEqual([]);
    expect(parseRecentCommands('"导出"')).toEqual([]);
    expect(parseRecentCommands('["导出", 3, "", "  ", "导出", " 适应全部 "]')).toEqual([
      "导出",
      "适应全部",
    ]);
    const many = JSON.stringify(Array.from({ length: 20 }, (_, i) => `命令${i}`));
    expect(parseRecentCommands(many).length).toBe(RECENT_COMMAND_CAP);
  });

  test("empty query: recent group filters removed commands, rest never repeats them", () => {
    const all = cmds("新建卡片", "导出 PNG", "适应全部", "撤销", "重做", "搜索", "帮助", "关于");
    const { recent, rest } = splitRecentCommands(["已移除命令", "适应全部", "导出 PNG"], all, 6);
    expect(recent.map((c) => c.label)).toEqual(["适应全部", "导出 PNG"]);
    expect(rest.map((c) => c.label)).toEqual(["新建卡片", "撤销", "重做", "搜索", "帮助", "关于"]);
    const labels = [...recent, ...rest].map((c) => c.label);
    expect(new Set(labels).size).toBe(labels.length);
    expect(splitRecentCommands([], all, 6).rest.length).toBe(6);
    expect(splitRecentCommands(["不存在"], [], 6)).toEqual({ recent: [], rest: [] });
  });

  test("query matches: recent first in recent order, rest keep fixed order", () => {
    const matched = cmds("导出 PNG", "导出 ZIP", "导出 Markdown", "导出 CSV");
    const ordered = orderCommandsByRecent(matched, ["导出 CSV", "导出 PNG", "已移除"]);
    expect(ordered.map((c) => c.label)).toEqual([
      "导出 CSV",
      "导出 PNG",
      "导出 ZIP",
      "导出 Markdown",
    ]);
    expect(orderCommandsByRecent(matched, []).map((c) => c.label)).toEqual(
      matched.map((c) => c.label),
    );
  });

  test("palette wiring: records on run, recent group with clear, memo deps complete", () => {
    const src = read("client/src/components/panels/GlobalSearch.tsx");
    expect(src.includes('"canvas-recent-commands"')).toBe(true);
    expect(src.includes("pushRecentCommand(recentCommands, c.label)")).toBe(true);
    expect(src.includes('label: "最近命令"')).toBe(true);
    expect(src.includes("persistRecentCommands([])")).toBe(true);
    expect(src.includes("props.commands, props.onClose")).toBe(true);
  });
});
