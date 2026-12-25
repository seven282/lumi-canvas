// Boot crash fallback: inline styles on purpose — this must
// render even if the stylesheet is part of what went wrong.
import { Component, type ReactNode } from "react";
import { translateText } from "../../lib/i18n";
import { readTheme } from "../../lib/prefs";
import { clearBootCaches, crashThemeOf } from "../../lib/boot-crash";
import { browserStorage } from "../../lib/compat";
import { Button } from "../ui/Button";

export class BootErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    // stylesheet is what broke, values test-locked to tokens.css. Same parser as the app (prefs.readTheme).
    const crash = crashThemeOf(readTheme());
    const btn = {
      marginTop: 6,
      border: "none",
      borderRadius: 999,
      padding: "10px 22px",
      fontSize: 15,
      fontWeight: 500,
      cursor: "pointer",
    } as const;
    return (
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          padding: 24,
          textAlign: "center",
          background: crash.bg,
          color: crash.text,
          font: "15px -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif",
        }}
      >
        <div style={{ fontSize: 17, fontWeight: 600 }}>{translateText("画布没打开")}</div>
        <div style={{ color: crash.dim, lineHeight: 1.6 }}>
          {translateText("项目和卡片都还在。先重新加载；还不行清本地缓存。",)}
        </div>
        <Button
          type="button"
          onClick={() => window.location.reload()}
          style={{ ...btn, background: crash.accent, color: crash.onAccent }}
        >
          {translateText("重新加载")}
        </Button>
        <Button
          type="button"
          onClick={() => {
            clearBootCaches(browserStorage());
            window.location.reload();
          }}
          style={{ ...btn, marginTop: 0, background: crash.surface, color: crash.text, }}
        >
          {translateText("清除本地缓存并重载")}
        </Button>
      </div>
    );
  }
}
