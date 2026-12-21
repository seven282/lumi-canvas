// UI component library: the 30 insertable element-group
// modules. ui-design.ts re-exports this module.
import { IOS_LAYOUT, iosTabBarElements } from "./ui-layout";
import type { UiElement } from "./ui-design";

/* ---- Component library: 30 insertable modules (element groups) ---- */
export interface UiComponentDef {
  key: string; label: string; group: string;
  build: (W: number) => Partial<UiElement>[];
}
const M = (W: number) => (W >= 1000 ? 32 : 16);
/** Element literal shorthand: E(type, name, x, y, w, h, extra)
 *  for the 127 catalogue entries below (bundle/source budget). */
export const E = (
  type: UiElement["type"], name: string,
  x: number, y: number, w: number, h: number,
  extra?: Partial<UiElement>,
): Partial<UiElement> & { type: UiElement["type"] } =>
  ({ type, name, x, y, w, h, ...extra });

export const UI_COMPONENTS: UiComponentDef[] = [
  /* ---- iOS components (HIG): large title, nav bar, grouped list,
     tab bar, search field, segmented control, buttons, data card ---- */
  { key: "ios-large-title", label: "iOS 大标题", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("text", "大标题", m, 0, cw - 108, 41, { text: "健康", fontSize: 34, weight: 700 }),
      E("box", "通知按钮底", W - m - 96, 0, 44, 44, { fill: "surface", radius: 999 }),
      E("icon", "通知图标", W - m - 88, 8, 28, 28, { icon: "bell" }),
      E("avatar", "头像", W - m - 44, 0, 44, 44, { text: "我", fill: "primary", color: "onPrimary" }),
      E("text", "大标题副题", m, 45, cw, 18, { text: "12月18日 · 星期五", color: "muted", fontSize: 13 }),
    ];
  }},
  { key: "ios-navbar", label: "iOS 导航栏", group: "iOS", build: (W) => {
    const m = M(W);
    return [
      E("box", "导航栏底", 0, 0, W, IOS_LAYOUT.navBarH, { fill: "surface", radius: 0 }),
      E("divider", "导航栏分割线", 0, IOS_LAYOUT.navBarH, W, 1, { fill: "border", radius: 0 }),
      E("text", "返回", m, 11, 90, 22, { text: "‹ 返回", color: "primary", fontSize: 17 }),
      E("text", "导航标题", W / 2 - 80, 11, 160, 22, { text: "详情", fontSize: 17, weight: 600, align: "center" }),
      E("text", "导航操作", W - m - 60, 11, 60, 22, { text: "编辑", color: "primary", fontSize: 17, align: "right" }),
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
      E("text", "分组标题", m + 16, 0, cw - 32, 18, { text: "通用", color: "muted", fontSize: 13 }),
      E("box", "分组卡底", m, 24, cw, rowH * rows.length, { fill: "surface", radius: IOS_LAYOUT.radiusCard }),
    ];
    rows.forEach((row, i) => {
      const y = 24 + i * rowH;
      els.push(
        E("box", `${row.label}图标底`, m + 16, y + 11, 30, 30, { fill: row.fill, radius: 8 }),
        E("icon", `${row.label}图标`, m + 21, y + 16, 20, 20, { icon: row.icon, color: "onPrimary" }),
        E("text", row.label, m + 58, y + 15, cw - 160, 22, { text: row.label, fontSize: 17 }),
      );
      if (row.kind === "toggle") {
        els.push(E("toggle", `${row.label}开关`, m + cw - 16 - 51, y + 10, 51, 31, { checked: true }));
      } else {
        if (row.kind === "value") {
          els.push(E("text", `${row.label}值`, m + cw - 140, y + 15, 100, 22, { text: row.value, color: "muted", fontSize: 17, align: "right" }));
        }
        els.push(E("text", `${row.label}箭头`, m + cw - 32, y + 13, 16, 24, { text: "›", color: "muted", fontSize: 20, align: "center" }));
      }
      if (i < rows.length - 1) {
        els.push(E("divider", `分组分割${i + 1}`, m + 58, y + rowH, cw - 58, 1, { fill: "border", radius: 0 }));
      }
    });
    return els;
  }},
  { key: "ios-tabbar", label: "iOS 标签栏", group: "iOS", build: (W) => iosTabBarElements(W, 0) },
  { key: "ios-search", label: "iOS 搜索栏", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("box", "搜索栏底", m, 0, cw, IOS_LAYOUT.searchH, { fill: "surface2", radius: IOS_LAYOUT.radiusSearch }),
      E("icon", "搜索图标", m + 12, 12, 20, 20, { icon: "search", color: "muted" }),
      E("text", "搜索占位", m + 40, 11, cw - 56, 22, { text: "搜索", color: "muted", fontSize: 17 }),
    ];
  }},
  { key: "ios-segmented", label: "iOS 分段控件", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2, seg = (cw - 8) / 3;
    const labels = ["日", "周", "月"];
    const els: Partial<UiElement>[] = [
      E("box", "分段底", m, 0, cw, 44, { fill: "surface2", radius: 10 }),
      E("box", "分段选中", m + 4, 4, seg, 36, { fill: "surface", radius: 8 }),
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
      E("button", "主按钮", m, 0, cw, IOS_LAYOUT.buttonH, { text: "继续", radius: IOS_LAYOUT.radiusButton }),
      E("button", "次按钮", m, 62, cw, IOS_LAYOUT.buttonH, { text: "稍后再说", fill: "surface", color: "primary", radius: IOS_LAYOUT.radiusButton }),
      E("text", "危险操作", m, 126, cw, 22, { text: "删除账户", color: "danger", fontSize: 17, align: "center" }),
    ];
  }},
  { key: "ios-data-card", label: "iOS 数据卡", group: "iOS", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("box", "数据卡底", m, 0, cw, 132, { fill: "surface", radius: 16 }),
      E("icon", "数据卡图标", m + 16, 16, 20, 20, { icon: "zap", color: "success" }),
      E("text", "数据卡标题", m + 42, 15, 160, 20, { text: "今日步数", color: "muted", fontSize: 15, weight: 600 }),
      E("text", "数据卡目标", m + cw - 116, 16, 100, 18, { text: "目标 10,000 步", color: "muted", fontSize: 13, align: "right" }),
      E("text", "数据卡数字", m + 16, 44, cw - 120, 36, { text: "8,432 步", fontSize: 28, weight: 700 }),
      E("text", "数据卡百分比", m + cw - 96, 50, 80, 28, { text: "84%", color: "success", fontSize: 20, weight: 700, align: "right" }),
      E("box", "进度槽", m + 16, 100, cw - 32, 8, { fill: "surface2", radius: 999 }),
      E("box", "进度条", m + 16, 100, Math.round((cw - 32) * 0.84), 8, { fill: "success", radius: 999 }),
    ];
  }},
  { key: "navbar", label: "顶部导航栏", group: "导航", build: (W) => [
    E("box", "导航栏底", 0, 0, W, 64, { fill: "surface", radius: 0 }),
    E("text", "导航标题", M(W), 18, 200, 30, { text: "应用名", fontSize: 19, weight: 700 }),
    E("icon", "搜索图标", W - M(W) - 84, 14, 36, 36, { icon: "search" }),
    E("avatar", "导航头像", W - M(W) - 40, 12, 40, 40, { text: "我" }),
  ]},
  { key: "tabbar", label: "底部标签栏", group: "导航", build: (W) => [
    E("box", "标签栏底", 0, 0, W, 72, { fill: "surface", radius: 0 }),
    E("tabs", "底部标签", M(W), 14, W - M(W) * 2, 44, { items: ["首页", "发现", "消息", "我的"] }),
  ]},
  { key: "sidebar", label: "侧边栏", group: "导航", build: () => [
    E("box", "侧边栏底", 0, 0, 220, 560, { fill: "surface" }),
    E("text", "侧栏标题", 20, 20, 180, 30, { text: "工作台", fontSize: 19, weight: 700 }),
    E("tabs", "侧栏菜单", 20, 72, 180, 44, { items: ["概览", "项目", "设置"] }),
    E("button", "侧栏按钮", 20, 480, 180, 46, { text: "新建项目" }),
  ]},
  { key: "search", label: "搜索框", group: "输入", build: (W) => [
    E("input", "搜索框", M(W), 0, W - M(W) * 2, 50, { text: "搜索…" }),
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
      E("badge", "英雄徽章", m, 0, 96, 28, { text: "新功能" }),
      E("text", "英雄标题", m, 44, cw, 88, { text: "一句话说清\n产品价值", fontSize: 36, weight: 800 }),
      E("text", "英雄副标题", m, 144, cw, 48, { text: "副标题补充说明，让访客三秒内知道这是什么、能做什么。", color: "muted", fontSize: 16 }),
      E("button", "英雄主按钮", m, 208, 168, 52, { text: "免费开始" }),
      E("button", "英雄次按钮", m + 184, 208, 140, 52, { text: "看演示", fill: "surface2", color: "text" }),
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
      E("box", "列表项底", m, 0, cw, 76, { fill: "surface" }),
      E("avatar", "列表头像", m + 14, 14, 48, 48, { text: "鹿" }),
      E("text", "列表标题", m + 76, 14, cw - 140, 24, { text: "列表标题", weight: 600, fontSize: 16 }),
      E("text", "列表副标题", m + 76, 42, cw - 140, 22, { text: "副标题说明", color: "muted", fontSize: 13 }),
      E("badge", "列表徽章", m + cw - 66, 25, 52, 26, { text: "新" }),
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
      E("box", "主页头底", m, 0, cw, 190, { fill: "surface" }),
      E("avatar", "主页头像", m + 20, 24, 72, 72, { text: "鹿" }),
      E("text", "主页名字", m + 20, 110, cw - 40, 30, { text: "小鹿 lumi", fontSize: 22, weight: 700 }),
      E("text", "主页简介", m + 20, 144, cw - 40, 24, { text: "平时软乎乎，被惹毛就耷拉眼", color: "muted", fontSize: 14 }),
    ];
  }},
  { key: "pricing", label: "定价卡", group: "内容", build: (W) => {
    const m = M(W), cw = Math.min(W - m * 2, 360), x = (W - cw) / 2;
    return [
      { type: "card", name: "定价卡底", x, y: 0, w: cw, h: 300, text: "专业版\n¥29 / 月\n\n· 全部功能\n· 优先支持\n· 无限项目" },
      E("button", "定价按钮", x + 20, 232, cw - 40, 50, { text: "升级专业版" }),
    ];
  }},
  { key: "empty", label: "空状态", group: "状态", build: (W) => {
    const cw = Math.min(W - 64, 320), x = (W - cw) / 2;
    return [
      E("icon", "空状态图标", W / 2 - 28, 0, 56, 56, { icon: "inbox", color: "muted" }),
      { type: "text", name: "空状态标题", x, y: 72, w: cw, h: 28, text: "还没有内容", fontSize: 18, weight: 600, align: "center" },
      { type: "text", name: "空状态说明", x, y: 106, w: cw, h: 44, text: "创建第一条，开始使用。", color: "muted", fontSize: 14, align: "center" },
      E("button", "空状态按钮", W / 2 - 80, 162, 160, 48, { text: "新建" }),
    ];
  }},
  { key: "modal", label: "弹窗", group: "状态", build: (W) => {
    const cw = Math.min(W - 48, 400), x = (W - cw) / 2;
    return [
      { type: "card", name: "弹窗底", x, y: 0, w: cw, h: 240, text: "确认删除？\n删除后无法恢复，请确认。" },
      E("button", "弹窗取消", x + 20, 168, (cw - 52) / 2, 50, { text: "取消", fill: "surface2", color: "text" }),
      E("button", "弹窗确认", x + 32 + (cw - 52) / 2, 168, (cw - 52) / 2, 50, { text: "删除", fill: "danger", color: "onPrimary" }),
    ];
  }},
  { key: "settings", label: "设置列表", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("box", "设置底", m, 0, cw, 208, { fill: "surface" }),
      E("text", "设置项1", m + 18, 20, cw - 120, 26, { text: "消息通知", fontSize: 16 }),
      E("toggle", "通知开关", m + cw - 82, 14, 64, 36, { checked: true }),
      E("divider", "设置分割1", m + 18, 68, cw - 36, 2),
      E("text", "设置项2", m + 18, 86, cw - 120, 26, { text: "深色模式", fontSize: 16 }),
      E("toggle", "深色开关", m + cw - 82, 80, 64, 36, { checked: false }),
      E("divider", "设置分割2", m + 18, 134, cw - 36, 2),
      E("text", "设置项3", m + 18, 152, cw - 120, 26, { text: "语言", fontSize: 16 }),
      E("select", "语言选择", m + cw - 138, 144, 120, 42, { text: "简体中文" }),
    ];
  }},
  { key: "chat", label: "聊天列表", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("box", "气泡左", m, 0, cw * 0.72, 64, { fill: "surface" }),
      E("text", "气泡左文", m + 16, 14, cw * 0.72 - 32, 40, { text: "你好，这版设计怎么样？", fontSize: 15 }),
      E("box", "气泡右", m + cw * 0.28, 80, cw * 0.72, 64, { fill: "primary" }),
      E("text", "气泡右文", m + cw * 0.28 + 16, 94, cw * 0.72 - 32, 40, { text: "不错，主按钮再大一点。", color: "onPrimary", fontSize: 15 }),
      E("input", "聊天输入", m, 164, cw - 76, 50, { text: "输入消息…" }),
      E("button", "发送按钮", m + cw - 64, 164, 64, 50, { text: "发送" }),
    ];
  }},
  { key: "table-page", label: "数据表格", group: "数据", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("text", "表格标题", m, 0, 220, 32, { text: "订单列表", fontSize: 22, weight: 700 }),
      E("button", "表格新建", m + cw - 120, 0, 120, 44, { text: "新建订单" }),
      E("table", "订单表格", m, 60, cw, 220, { items: ["订单号", "金额", "状态"], rows: [["#1001", "¥128", "已完成"], ["#1002", "¥256", "待发货"], ["#1003", "¥89", "已完成"]] }),
    ];
  }},
  { key: "chart-card", label: "图表卡", group: "数据", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("card", "图表卡底", m, 0, cw, 280, { text: "本周访问\n" }),
      E("chart", "访问图表", m + 18, 76, cw - 36, 180, { data: [32, 54, 41, 68, 59, 82, 74], chartKind: "bar" }),
    ];
  }},
  { key: "banner", label: "横幅图", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("image", "横幅图", m, 0, cw, Math.round(cw * 0.42), { text: "横幅图片" }),
      E("text", "横幅标题", m, Math.round(cw * 0.42) + 14, cw, 30, { text: "横幅标题", fontSize: 20, weight: 700 }),
      E("text", "横幅说明", m, Math.round(cw * 0.42) + 50, cw, 44, { text: "横幅说明文字，两行以内说清。", color: "muted", fontSize: 14 }),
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
      E("card", "进度卡底", m, 0, cw, 132, { text: "本月目标\n已完成 68%" }),
      E("box", "进度槽", m + 18, 92, cw - 36, 12, { fill: "surface2", radius: 999 }),
      E("box", "进度条", m + 18, 92, Math.round((cw - 36) * 0.68), 12, { fill: "primary", radius: 999 }),
    ];
  }},
  { key: "product", label: "商品卡", group: "内容", build: (W) => {
    const m = M(W), cw = Math.min(W - m * 2, 320), x = (W - cw) / 2;
    return [
      { type: "card", name: "商品卡底", x, y: 0, w: cw, h: 330, text: "" },
      E("image", "商品图", x + 14, 14, cw - 28, 180, { text: "商品图片" }),
      E("text", "商品名", x + 18, 208, cw - 36, 28, { text: "商品名称", fontSize: 18, weight: 600 }),
      E("text", "商品价", x + 18, 242, 140, 30, { text: "¥199", color: "primary", fontSize: 22, weight: 700 }),
      E("button", "购买按钮", x + cw - 128, 262, 110, 46, { text: "加入购物车" }),
    ];
  }},
  { key: "wallet", label: "钱包余额卡", group: "数据", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("box", "余额卡底", m, 0, cw, 180, { fill: "primary" }),
      E("text", "余额标签", m + 22, 24, 160, 24, { text: "总余额", color: "onPrimary", fontSize: 14 }),
      E("text", "余额数字", m + 22, 54, cw - 44, 48, { text: "¥12,480.00", color: "onPrimary", fontSize: 36, weight: 800 }),
      E("button", "充值按钮", m + 22, 118, 110, 44, { text: "充值", fill: "surface", color: "text" }),
      E("button", "提现按钮", m + 146, 118, 110, 44, { text: "提现", fill: "surface2", color: "text" }),
    ];
  }},
  { key: "calendar", label: "日程卡", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("card", "日程卡底", m, 0, cw, 220, { text: "今天的日程\n" }),
      E("text", "日程1", m + 18, 76, cw - 36, 28, { text: "09:00  团队晨会", fontSize: 15 }),
      E("text", "日程2", m + 18, 118, cw - 36, 28, { text: "14:00  设计评审", fontSize: 15 }),
      E("text", "日程3", m + 18, 160, cw - 36, 28, { text: "17:30  健身", fontSize: 15 }),
    ];
  }},
  { key: "music", label: "播放器", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("image", "专辑封面", m, 0, cw, cw, { text: "专辑封面" }),
      E("text", "歌名", m, cw + 18, cw, 32, { text: "歌曲名", fontSize: 22, weight: 700, align: "center" }),
      E("text", "歌手", m, cw + 56, cw, 24, { text: "歌手", color: "muted", fontSize: 14, align: "center" }),
      E("button", "播放按钮", W / 2 - 36, cw + 96, 72, 72, { text: "▶", radius: 999 }),
    ];
  }},
  { key: "article", label: "文章卡", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("badge", "文章分类", m, 0, 72, 28, { text: "设计" }),
      E("text", "文章标题", m, 42, cw, 64, { text: "文章标题写在这里\n最多两行", fontSize: 26, weight: 700 }),
      E("text", "文章摘要", m, 118, cw, 66, { text: "摘要三行以内，勾起阅读兴趣，不重复标题信息。", color: "muted", fontSize: 15 }),
      E("avatar", "作者头像", m, 198, 36, 36, { text: "作" }),
      E("text", "作者名", m + 48, 204, 200, 24, { text: "作者 · 5 分钟读完", color: "muted", fontSize: 13 }),
    ];
  }},
  { key: "steps", label: "步骤条", group: "导航", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("tabs", "步骤", m, 0, cw, 48, { items: ["1 填写", "2 确认", "3 完成"] }),
      E("divider", "步骤线", m, 56, cw, 2),
    ];
  }},
  { key: "alert", label: "提示条", group: "状态", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("box", "提示条底", m, 0, cw, 60, { fill: "surface2" }),
      E("icon", "提示图标", m + 14, 14, 32, 32, { icon: "bell", color: "warning" }),
      E("text", "提示文字", m + 56, 18, cw - 76, 28, { text: "系统今晚 23:00 维护", fontSize: 15 }),
    ];
  }},
  { key: "rating", label: "评分卡", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("card", "评分卡底", m, 0, cw, 150, { text: "给这次体验打分\n" }),
      E("text", "星级", m + 18, 72, cw - 36, 36, { text: "★★★★☆", color: "warning", fontSize: 30 }),
    ];
  }},
  { key: "map-card", label: "地图卡", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("image", "地图占位", m, 0, cw, 220, { text: "地图" }),
      E("card", "地点卡", m + 14, 150, cw - 28, 96, { text: "地点名称\n地址 · 距离 1.2km" }),
    ];
  }},
  { key: "cta", label: "底部行动栏", group: "导航", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("box", "行动栏底", 0, 0, W, 84, { fill: "surface", radius: 0 }),
      E("text", "行动栏价", m, 24, 140, 34, { text: "¥199", fontSize: 26, weight: 800 }),
      E("button", "行动栏按钮", m + cw - 180, 16, 180, 54, { text: "立即购买" }),
    ];
  }},
  { key: "lottie-anim", label: "Lottie 动画", group: "内容", build: (W) => {
    const m = M(W), cw = W - m * 2;
    return [
      E("lottie", "Lottie 动画", m, 0, cw, Math.round(cw * 0.72), { text: "animation.json" }),
      E("text", "动画说明", m, Math.round(cw * 0.72) + 12, cw, 24, { text: "把 animation.json 换成自己的 Lottie 文件", color: "muted", fontSize: 13, align: "center" }),
    ];
  }},
];

