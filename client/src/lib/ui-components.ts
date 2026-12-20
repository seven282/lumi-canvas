// UI component library (v1.3.9 review split): the 30 insertable
// element-group modules, split verbatim out of lib/ui-design.ts so
// every source file stays under the 700-line cap. ui-design.ts
// re-exports this module; existing imports hold.
import { IOS_LAYOUT, iosTabBarElements } from "./ui-layout";
import type { UiElement } from "./ui-design";

/* ---- Component library: 30 insertable modules (element groups) ---- */
export interface UiComponentDef {
  key: string; label: string; group: string;
  build: (W: number) => Partial<UiElement>[];
}
const M = (W: number) => (W >= 1000 ? 32 : 16);
export const UI_COMPONENTS: UiComponentDef[] = [
  /* ---- iOS components (HIG): large title, nav bar, grouped list,
     tab bar, search field, segmented control, buttons, data card ---- */
  { key: "ios-large-title", label: "iOS 大标题", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "text", name: "大标题", x: m, y: 0, w: cw - 108, h: 41, text: "健康", fontSize: 34, weight: 700 },
      { type: "box", name: "通知按钮底", x: W - m - 96, y: 0, w: 44, h: 44, fill: "surface", radius: 999 },
      { type: "icon", name: "通知图标", x: W - m - 88, y: 8, w: 28, h: 28, icon: "bell" },
      { type: "avatar", name: "头像", x: W - m - 44, y: 0, w: 44, h: 44, text: "我", fill: "primary", color: "onPrimary" },
      { type: "text", name: "大标题副题", x: m, y: 45, w: cw, h: 18, text: "12月18日 · 星期五", color: "muted", fontSize: 13 },
    ];
  }},
  { key: "ios-navbar", label: "iOS 导航栏", group: "iOS", build: (W) => {
    const m = M(W);
    return [
      { type: "box", name: "导航栏底", x: 0, y: 0, w: W, h: IOS_LAYOUT.navBarH, fill: "surface", radius: 0 },
      { type: "divider", name: "导航栏分割线", x: 0, y: IOS_LAYOUT.navBarH, w: W, h: 1, fill: "border", radius: 0 },
      { type: "text", name: "返回", x: m, y: 11, w: 90, h: 22, text: "‹ 返回", color: "primary", fontSize: 17 },
      { type: "text", name: "导航标题", x: W / 2 - 80, y: 11, w: 160, h: 22, text: "详情", fontSize: 17, weight: 600, align: "center" },
      { type: "text", name: "导航操作", x: W - m - 60, y: 11, w: 60, h: 22, text: "编辑", color: "primary", fontSize: 17, align: "right" },
    ];
  }},
  { key: "ios-grouped-list", label: "iOS 分组列表", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2, rowH = 52;
    const rows = [
      { icon: "bell", fill: "danger", label: "消息通知", kind: "toggle" as const },
      { icon: "moon", fill: "primary", label: "深色模式", kind: "value" as const, value: "跟随系统" },
      { icon: "shield", fill: "success", label: "隐私与安全", kind: "chevron" as const },
    ];
    const els: Partial<UiElement>[] = [
      { type: "text", name: "分组标题", x: m + 16, y: 0, w: cw - 32, h: 18, text: "通用", color: "muted", fontSize: 13 },
      { type: "box", name: "分组卡底", x: m, y: 24, w: cw, h: rowH * rows.length, fill: "surface", radius: IOS_LAYOUT.radiusCard },
    ];
    rows.forEach((row, i) => {
      const y = 24 + i * rowH;
      els.push(
        { type: "box", name: `${row.label}图标底`, x: m + 16, y: y + 11, w: 30, h: 30, fill: row.fill, radius: 8 },
        { type: "icon", name: `${row.label}图标`, x: m + 21, y: y + 16, w: 20, h: 20, icon: row.icon, color: "onPrimary" },
        { type: "text", name: row.label, x: m + 58, y: y + 15, w: cw - 160, h: 22, text: row.label, fontSize: 17 },
      );
      if (row.kind === "toggle") {
        els.push({ type: "toggle", name: `${row.label}开关`, x: m + cw - 16 - 51, y: y + 10, w: 51, h: 31, checked: true });
      } else {
        if (row.kind === "value") {
          els.push({ type: "text", name: `${row.label}值`, x: m + cw - 140, y: y + 15, w: 100, h: 22, text: row.value, color: "muted", fontSize: 17, align: "right" });
        }
        els.push({ type: "text", name: `${row.label}箭头`, x: m + cw - 32, y: y + 13, w: 16, h: 24, text: "›", color: "muted", fontSize: 20, align: "center" });
      }
      if (i < rows.length - 1) {
        els.push({ type: "divider", name: `分组分割${i + 1}`, x: m + 58, y: y + rowH, w: cw - 58, h: 1, fill: "border", radius: 0 });
      }
    });
    return els;
  }},
  { key: "ios-tabbar", label: "iOS 标签栏", group: "iOS", build: (W) => iosTabBarElements(W, 0) },
  { key: "ios-search", label: "iOS 搜索栏", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "搜索栏底", x: m, y: 0, w: cw, h: IOS_LAYOUT.searchH, fill: "surface2", radius: IOS_LAYOUT.radiusSearch },
      { type: "icon", name: "搜索图标", x: m + 12, y: 12, w: 20, h: 20, icon: "search", color: "muted" },
      { type: "text", name: "搜索占位", x: m + 40, y: 11, w: cw - 56, h: 22, text: "搜索", color: "muted", fontSize: 17 },
    ];
  }},
  { key: "ios-segmented", label: "iOS 分段控件", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2, seg = (cw - 8) / 3;
    const labels = ["日", "周", "月"];
    const els: Partial<UiElement>[] = [
      { type: "box", name: "分段底", x: m, y: 0, w: cw, h: 44, fill: "surface2", radius: 10 },
      { type: "box", name: "分段选中", x: m + 4, y: 4, w: seg, h: 36, fill: "surface", radius: 8 },
    ];
    labels.forEach((label, i) => {
      els.push({
        type: "text", name: `分段·${label}`, x: m + 4 + seg * i, y: 12, w: seg, h: 20,
        text: label, fontSize: 15, weight: i === 0 ? 600 : 400, align: "center",
      });
    });
    return els;
  }},
  { key: "ios-buttons", label: "iOS 按钮组", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "button", name: "主按钮", x: m, y: 0, w: cw, h: IOS_LAYOUT.buttonH, text: "继续", radius: IOS_LAYOUT.radiusButton },
      { type: "button", name: "次按钮", x: m, y: 62, w: cw, h: IOS_LAYOUT.buttonH, text: "稍后再说", fill: "surface", color: "primary", radius: IOS_LAYOUT.radiusButton },
      { type: "text", name: "危险操作", x: m, y: 126, w: cw, h: 22, text: "删除账户", color: "danger", fontSize: 17, align: "center" },
    ];
  }},
  { key: "ios-data-card", label: "iOS 数据卡", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "数据卡底", x: m, y: 0, w: cw, h: 132, fill: "surface", radius: 16 },
      { type: "icon", name: "数据卡图标", x: m + 16, y: 16, w: 20, h: 20, icon: "zap", color: "success" },
      { type: "text", name: "数据卡标题", x: m + 42, y: 15, w: 160, h: 20, text: "今日步数", color: "muted", fontSize: 15, weight: 600 },
      { type: "text", name: "数据卡目标", x: m + cw - 116, y: 16, w: 100, h: 18, text: "目标 10,000 步", color: "muted", fontSize: 13, align: "right" },
      { type: "text", name: "数据卡数字", x: m + 16, y: 44, w: cw - 120, h: 36, text: "8,432 步", fontSize: 28, weight: 700 },
      { type: "text", name: "数据卡百分比", x: m + cw - 96, y: 50, w: 80, h: 28, text: "84%", color: "success", fontSize: 20, weight: 700, align: "right" },
      { type: "box", name: "进度槽", x: m + 16, y: 100, w: cw - 32, h: 8, fill: "surface2", radius: 999 },
      { type: "box", name: "进度条", x: m + 16, y: 100, w: Math.round((cw - 32) * 0.84), h: 8, fill: "success", radius: 999 },
    ];
  }},
  { key: "navbar", label: "顶部导航栏", group: "导航", build: (W) => [
    { type: "box", name: "导航栏底", x: 0, y: 0, w: W, h: 64, fill: "surface", radius: 0 },
    { type: "text", name: "导航标题", x: M(W), y: 18, w: 200, h: 30, text: "应用名", fontSize: 19, weight: 700 },
    { type: "icon", name: "搜索图标", x: W - M(W) - 84, y: 14, w: 36, h: 36, icon: "search" },
    { type: "avatar", name: "导航头像", x: W - M(W) - 40, y: 12, w: 40, h: 40, text: "我" },
  ]},
  { key: "tabbar", label: "底部标签栏", group: "导航", build: (W) => [
    { type: "box", name: "标签栏底", x: 0, y: 0, w: W, h: 72, fill: "surface", radius: 0 },
    { type: "tabs", name: "底部标签", x: M(W), y: 14, w: W - M(W) * 2, h: 44, items: ["首页", "发现", "消息", "我的"] },
  ]},
  { key: "sidebar", label: "侧边栏", group: "导航", build: () => [
    { type: "box", name: "侧边栏底", x: 0, y: 0, w: 220, h: 560, fill: "surface" },
    { type: "text", name: "侧栏标题", x: 20, y: 20, w: 180, h: 30, text: "工作台", fontSize: 19, weight: 700 },
    { type: "tabs", name: "侧栏菜单", x: 20, y: 72, w: 180, h: 44, items: ["概览", "项目", "设置"] },
    { type: "button", name: "侧栏按钮", x: 20, y: 480, w: 180, h: 46, text: "新建项目" },
  ]},
  { key: "search", label: "搜索框", group: "输入", build: (W) => [
    { type: "input", name: "搜索框", x: M(W), y: 0, w: W - M(W) * 2, h: 50, text: "搜索…" },
  ]},
  { key: "form", label: "登录表单", group: "输入", build: (W) => {
    const m = M(W), cw = Math.min(W - m * 2, 420), x = (W - cw) / 2;
    return [
      { type: "text", name: "表单标题", x, y: 0, w: cw, h: 36, text: "欢迎回来", fontSize: 26, weight: 700 },
      { type: "text", name: "表单副标题", x, y: 44, w: cw, h: 24, text: "登录继续使用", color: "muted", fontSize: 14 },
      { type: "input", name: "邮箱输入", x, y: 88, w: cw, h: 52, text: "邮箱" },
      { type: "input", name: "密码输入", x, y: 156, w: cw, h: 52, text: "密码" },
      { type: "checkbox", name: "记住我", x, y: 224, w: 160, h: 32, text: "记住我" },
      { type: "button", name: "登录按钮", x, y: 268, w: cw, h: 54, text: "登录" },
    ];
  }},
  { key: "hero", label: "英雄区", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "badge", name: "英雄徽章", x: m, y: 0, w: 96, h: 28, text: "新功能" },
      { type: "text", name: "英雄标题", x: m, y: 44, w: cw, h: 88, text: "一句话说清\n产品价值", fontSize: 36, weight: 800 },
      { type: "text", name: "英雄副标题", x: m, y: 144, w: cw, h: 48, text: "副标题补充说明，让访客三秒内知道这是什么、能做什么。", color: "muted", fontSize: 16 },
      { type: "button", name: "英雄主按钮", x: m, y: 208, w: 168, h: 52, text: "免费开始" },
      { type: "button", name: "英雄次按钮", x: m + 184, y: 208, w: 140, h: 52, text: "看演示", fill: "surface2", color: "text" },
    ];
  }},
  { key: "stats", label: "指标行", group: "内容", build: (W) => {
    const m = M(W), gap = 12, cw = (W - m * 2 - gap * 2) / 3;
    return ["总收入\n¥12,480", "订单\n328", "转化率\n4.6%"].map((t, i) => ({
      type: "card" as const, name: `指标卡${i + 1}`, x: m + i * (cw + gap), y: 0, w: cw, h: 104, text: t,
    }));
  }},
  { key: "list-item", label: "列表项", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "列表项底", x: m, y: 0, w: cw, h: 76, fill: "surface" },
      { type: "avatar", name: "列表头像", x: m + 14, y: 14, w: 48, h: 48, text: "鹿" },
      { type: "text", name: "列表标题", x: m + 76, y: 14, w: cw - 140, h: 24, text: "列表标题", weight: 600, fontSize: 16 },
      { type: "text", name: "列表副标题", x: m + 76, y: 42, w: cw - 140, h: 22, text: "副标题说明", color: "muted", fontSize: 13 },
      { type: "badge", name: "列表徽章", x: m + cw - 66, y: 25, w: 52, h: 26, text: "新" },
    ];
  }},
  { key: "card-grid", label: "卡片网格", group: "内容", build: (W) => {
    const m = M(W), gap = 12, cw = (W - m * 2 - gap) / 2;
    return [0, 1, 2, 3].map((i) => ({
      type: "card" as const, name: `网格卡${i + 1}`,
      x: m + (i % 2) * (cw + gap), y: Math.floor(i / 2) * 152, w: cw, h: 140,
      text: `卡片 ${i + 1}\n说明文字`,
    }));
  }},
  { key: "profile", label: "个人主页头", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "主页头底", x: m, y: 0, w: cw, h: 190, fill: "surface" },
      { type: "avatar", name: "主页头像", x: m + 20, y: 24, w: 72, h: 72, text: "鹿" },
      { type: "text", name: "主页名字", x: m + 20, y: 110, w: cw - 40, h: 30, text: "小鹿 lumi", fontSize: 22, weight: 700 },
      { type: "text", name: "主页简介", x: m + 20, y: 144, w: cw - 40, h: 24, text: "平时软乎乎，被惹毛就耷拉眼", color: "muted", fontSize: 14 },
    ];
  }},
  { key: "pricing", label: "定价卡", group: "内容", build: (W) => {
    const m = M(W), cw = Math.min(W - m * 2, 360), x = (W - cw) / 2;
    return [
      { type: "card", name: "定价卡底", x, y: 0, w: cw, h: 300, text: "专业版\n¥29 / 月\n\n· 全部功能\n· 优先支持\n· 无限项目" },
      { type: "button", name: "定价按钮", x: x + 20, y: 232, w: cw - 40, h: 50, text: "升级专业版" },
    ];
  }},
  { key: "empty", label: "空状态", group: "状态", build: (W) => {
    const cw = Math.min(W - 64, 320), x = (W - cw) / 2;
    return [
      { type: "icon", name: "空状态图标", x: W / 2 - 28, y: 0, w: 56, h: 56, icon: "inbox", color: "muted" },
      { type: "text", name: "空状态标题", x, y: 72, w: cw, h: 28, text: "还没有内容", fontSize: 18, weight: 600, align: "center" },
      { type: "text", name: "空状态说明", x, y: 106, w: cw, h: 44, text: "创建第一条，开始使用。", color: "muted", fontSize: 14, align: "center" },
      { type: "button", name: "空状态按钮", x: W / 2 - 80, y: 162, w: 160, h: 48, text: "新建" },
    ];
  }},
  { key: "modal", label: "弹窗", group: "状态", build: (W) => {
    const cw = Math.min(W - 48, 400), x = (W - cw) / 2;
    return [
      { type: "card", name: "弹窗底", x, y: 0, w: cw, h: 240, text: "确认删除？\n删除后无法恢复，请确认。" },
      { type: "button", name: "弹窗取消", x: x + 20, y: 168, w: (cw - 52) / 2, h: 50, text: "取消", fill: "surface2", color: "text" },
      { type: "button", name: "弹窗确认", x: x + 32 + (cw - 52) / 2, y: 168, w: (cw - 52) / 2, h: 50, text: "删除", fill: "danger", color: "onPrimary" },
    ];
  }},
  { key: "settings", label: "设置列表", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "设置底", x: m, y: 0, w: cw, h: 208, fill: "surface" },
      { type: "text", name: "设置项1", x: m + 18, y: 20, w: cw - 120, h: 26, text: "消息通知", fontSize: 16 },
      { type: "toggle", name: "通知开关", x: m + cw - 82, y: 14, w: 64, h: 36, checked: true },
      { type: "divider", name: "设置分割1", x: m + 18, y: 68, w: cw - 36, h: 2 },
      { type: "text", name: "设置项2", x: m + 18, y: 86, w: cw - 120, h: 26, text: "深色模式", fontSize: 16 },
      { type: "toggle", name: "深色开关", x: m + cw - 82, y: 80, w: 64, h: 36, checked: false },
      { type: "divider", name: "设置分割2", x: m + 18, y: 134, w: cw - 36, h: 2 },
      { type: "text", name: "设置项3", x: m + 18, y: 152, w: cw - 120, h: 26, text: "语言", fontSize: 16 },
      { type: "select", name: "语言选择", x: m + cw - 138, y: 144, w: 120, h: 42, text: "简体中文" },
    ];
  }},
  { key: "chat", label: "聊天列表", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "气泡左", x: m, y: 0, w: cw * 0.72, h: 64, fill: "surface" },
      { type: "text", name: "气泡左文", x: m + 16, y: 14, w: cw * 0.72 - 32, h: 40, text: "你好，这版设计怎么样？", fontSize: 15 },
      { type: "box", name: "气泡右", x: m + cw * 0.28, y: 80, w: cw * 0.72, h: 64, fill: "primary" },
      { type: "text", name: "气泡右文", x: m + cw * 0.28 + 16, y: 94, w: cw * 0.72 - 32, h: 40, text: "不错，主按钮再大一点。", color: "onPrimary", fontSize: 15 },
      { type: "input", name: "聊天输入", x: m, y: 164, w: cw - 76, h: 50, text: "输入消息…" },
      { type: "button", name: "发送按钮", x: m + cw - 64, y: 164, w: 64, h: 50, text: "发送" },
    ];
  }},
  { key: "table-page", label: "数据表格", group: "数据", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "text", name: "表格标题", x: m, y: 0, w: 220, h: 32, text: "订单列表", fontSize: 22, weight: 700 },
      { type: "button", name: "表格新建", x: m + cw - 120, y: 0, w: 120, h: 44, text: "新建订单" },
      { type: "table", name: "订单表格", x: m, y: 60, w: cw, h: 220, items: ["订单号", "金额", "状态"], rows: [["#1001", "¥128", "已完成"], ["#1002", "¥256", "待发货"], ["#1003", "¥89", "已完成"]] },
    ];
  }},
  { key: "chart-card", label: "图表卡", group: "数据", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "card", name: "图表卡底", x: m, y: 0, w: cw, h: 280, text: "本周访问\n" },
      { type: "chart", name: "访问图表", x: m + 18, y: 76, w: cw - 36, h: 180, data: [32, 54, 41, 68, 59, 82, 74], chartKind: "bar" },
    ];
  }},
  { key: "banner", label: "横幅图", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "image", name: "横幅图", x: m, y: 0, w: cw, h: Math.round(cw * 0.42), text: "横幅图片" },
      { type: "text", name: "横幅标题", x: m, y: Math.round(cw * 0.42) + 14, w: cw, h: 30, text: "横幅标题", fontSize: 20, weight: 700 },
      { type: "text", name: "横幅说明", x: m, y: Math.round(cw * 0.42) + 50, w: cw, h: 44, text: "横幅说明文字，两行以内说清。", color: "muted", fontSize: 14 },
    ];
  }},
  { key: "chips", label: "筛选标签", group: "导航", build: (W) => {
    const m = M(W);
    return ["全部", "推荐", "最新", "热门"].map((t, i) => ({
      type: "badge" as const, name: `筛选${t}`, x: m + i * 84, y: 0, w: 72, h: 36, text: t,
      fill: i === 0 ? "primary" : "surface2", color: i === 0 ? "onPrimary" : "text", fontSize: 14,
    }));
  }},
  { key: "progress", label: "进度卡", group: "数据", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "card", name: "进度卡底", x: m, y: 0, w: cw, h: 132, text: "本月目标\n已完成 68%" },
      { type: "box", name: "进度槽", x: m + 18, y: 92, w: cw - 36, h: 12, fill: "surface2", radius: 999 },
      { type: "box", name: "进度条", x: m + 18, y: 92, w: Math.round((cw - 36) * 0.68), h: 12, fill: "primary", radius: 999 },
    ];
  }},
  { key: "product", label: "商品卡", group: "内容", build: (W) => {
    const m = M(W), cw = Math.min(W - m * 2, 320), x = (W - cw) / 2;
    return [
      { type: "card", name: "商品卡底", x, y: 0, w: cw, h: 330, text: "" },
      { type: "image", name: "商品图", x: x + 14, y: 14, w: cw - 28, h: 180, text: "商品图片" },
      { type: "text", name: "商品名", x: x + 18, y: 208, w: cw - 36, h: 28, text: "商品名称", fontSize: 18, weight: 600 },
      { type: "text", name: "商品价", x: x + 18, y: 242, w: 140, h: 30, text: "¥199", color: "primary", fontSize: 22, weight: 700 },
      { type: "button", name: "购买按钮", x: x + cw - 128, y: 262, w: 110, h: 46, text: "加入购物车" },
    ];
  }},
  { key: "wallet", label: "钱包余额卡", group: "数据", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "余额卡底", x: m, y: 0, w: cw, h: 180, fill: "primary" },
      { type: "text", name: "余额标签", x: m + 22, y: 24, w: 160, h: 24, text: "总余额", color: "onPrimary", fontSize: 14 },
      { type: "text", name: "余额数字", x: m + 22, y: 54, w: cw - 44, h: 48, text: "¥12,480.00", color: "onPrimary", fontSize: 36, weight: 800 },
      { type: "button", name: "充值按钮", x: m + 22, y: 118, w: 110, h: 44, text: "充值", fill: "surface", color: "text" },
      { type: "button", name: "提现按钮", x: m + 146, y: 118, w: 110, h: 44, text: "提现", fill: "surface2", color: "text" },
    ];
  }},
  { key: "calendar", label: "日程卡", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "card", name: "日程卡底", x: m, y: 0, w: cw, h: 220, text: "今天的日程\n" },
      { type: "text", name: "日程1", x: m + 18, y: 76, w: cw - 36, h: 28, text: "09:00  团队晨会", fontSize: 15 },
      { type: "text", name: "日程2", x: m + 18, y: 118, w: cw - 36, h: 28, text: "14:00  设计评审", fontSize: 15 },
      { type: "text", name: "日程3", x: m + 18, y: 160, w: cw - 36, h: 28, text: "17:30  健身", fontSize: 15 },
    ];
  }},
  { key: "music", label: "播放器", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "image", name: "专辑封面", x: m, y: 0, w: cw, h: cw, text: "专辑封面" },
      { type: "text", name: "歌名", x: m, y: cw + 18, w: cw, h: 32, text: "歌曲名", fontSize: 22, weight: 700, align: "center" },
      { type: "text", name: "歌手", x: m, y: cw + 56, w: cw, h: 24, text: "歌手", color: "muted", fontSize: 14, align: "center" },
      { type: "button", name: "播放按钮", x: W / 2 - 36, y: cw + 96, w: 72, h: 72, text: "▶", radius: 999 },
    ];
  }},
  { key: "article", label: "文章卡", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "badge", name: "文章分类", x: m, y: 0, w: 72, h: 28, text: "设计" },
      { type: "text", name: "文章标题", x: m, y: 42, w: cw, h: 64, text: "文章标题写在这里\n最多两行", fontSize: 26, weight: 700 },
      { type: "text", name: "文章摘要", x: m, y: 118, w: cw, h: 66, text: "摘要三行以内，勾起阅读兴趣，不重复标题信息。", color: "muted", fontSize: 15 },
      { type: "avatar", name: "作者头像", x: m, y: 198, w: 36, h: 36, text: "作" },
      { type: "text", name: "作者名", x: m + 48, y: 204, w: 200, h: 24, text: "作者 · 5 分钟读完", color: "muted", fontSize: 13 },
    ];
  }},
  { key: "steps", label: "步骤条", group: "导航", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "tabs", name: "步骤", x: m, y: 0, w: cw, h: 48, items: ["1 填写", "2 确认", "3 完成"] },
      { type: "divider", name: "步骤线", x: m, y: 56, w: cw, h: 2 },
    ];
  }},
  { key: "alert", label: "提示条", group: "状态", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "提示条底", x: m, y: 0, w: cw, h: 60, fill: "surface2" },
      { type: "icon", name: "提示图标", x: m + 14, y: 14, w: 32, h: 32, icon: "bell", color: "warning" },
      { type: "text", name: "提示文字", x: m + 56, y: 18, w: cw - 76, h: 28, text: "系统今晚 23:00 维护", fontSize: 15 },
    ];
  }},
  { key: "rating", label: "评分卡", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "card", name: "评分卡底", x: m, y: 0, w: cw, h: 150, text: "给这次体验打分\n" },
      { type: "text", name: "星级", x: m + 18, y: 72, w: cw - 36, h: 36, text: "★★★★☆", color: "warning", fontSize: 30 },
    ];
  }},
  { key: "map-card", label: "地图卡", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "image", name: "地图占位", x: m, y: 0, w: cw, h: 220, text: "地图" },
      { type: "card", name: "地点卡", x: m + 14, y: 150, w: cw - 28, h: 96, text: "地点名称\n地址 · 距离 1.2km" },
    ];
  }},
  { key: "cta", label: "底部行动栏", group: "导航", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "box", name: "行动栏底", x: 0, y: 0, w: W, h: 84, fill: "surface", radius: 0 },
      { type: "text", name: "行动栏价", x: m, y: 24, w: 140, h: 34, text: "¥199", fontSize: 26, weight: 800 },
      { type: "button", name: "行动栏按钮", x: m + cw - 180, y: 16, w: 180, h: 54, text: "立即购买" },
    ];
  }},
  { key: "lottie-anim", label: "Lottie 动画", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      { type: "lottie", name: "Lottie 动画", x: m, y: 0, w: cw, h: Math.round(cw * 0.72), text: "animation.json" },
      { type: "text", name: "动画说明", x: m, y: Math.round(cw * 0.72) + 12, w: cw, h: 24, text: "把 animation.json 换成自己的 Lottie 文件", color: "muted", fontSize: 13, align: "center" },
    ];
  }},
];

