import { spaceQueryClient } from "@hatch/space-sdk/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { Component, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { api } from "./api";
import {
createErrorReporter,
installGlobalErrorReporting,
slowBootReport,
} from "./lib/observability";
import { installTooltips } from "./lib/tooltip";
import { readTheme } from "./lib/prefs";
import { translateText } from "./lib/i18n";
import { CRASH_THEME } from "./lib/tokens";
import { installI18n } from "./lib/i18n-dom";
import { installShellScrollGuard } from "./lib/shell-layout";
import "./styles/index.css";

// Observability: uncaught errors / unhandled rejections and a slow
// first paint land in the same bounded ops log the 数据与安全 panel
// reads (deduped, capped, redacted — see lib/observability.ts).
const reportError = createErrorReporter((report) => {
  if (!navigator.onLine) return;
  void api
    .reportOps({ ...report, boardId: null })
    // Reporting channel itself: retrying/recursing here could
    // flood the ops log; the deduped reporter already bounded it.
    .catch(() => undefined);
});
installGlobalErrorReporting(reportError);
installI18n();
installTooltips();
// The host root owns header/bottom offsets; keep it unscrolled
// so focus and dialogs cannot shift the whole canvas frame.
installShellScrollGuard();

const rootEl = document.querySelector<HTMLElement>("[data-generated-space-root]");
if (!rootEl) {
  throw new Error("missing generated space root element");
}

// Last line of defence against a blank page: if the first render throws
// on some phone WebView, show a way back instead of an empty screen.
// Inline styles on purpose — this must render even if the stylesheet
// is part of what went wrong.
class BootErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    // Follow the saved app theme (dark by default, light only
    // when canvas-theme says so — useCanvasUiState's rule), not
    // the system theme. Palette is CRASH_THEME (lib/tokens,
    // fix 287) — inline styles so it renders even if the
    // stylesheet is what broke, values test-locked to
    // tokens.css. Same parser as the app (prefs.readTheme).
    const dark = readTheme() !== "light";
    const crash = dark ? CRASH_THEME.dark : CRASH_THEME.light;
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
          {translateText(
            "项目和卡片都还在。先重新加载；还不行清本地缓存。",
          )}
        </div>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{ ...btn, background: crash.accent, color: crash.onAccent }}
        >
          {translateText("重新加载")}
        </button>
        <button
          type="button"
          onClick={() => {
            try {
              window.localStorage.removeItem("canvas-offline-cache");
              window.localStorage.removeItem("canvas-tool-usage");
            } catch {
              /* storage may be unavailable; reload anyway */
            }
            window.location.reload();
          }}
          style={{
            ...btn,
            marginTop: 0,
            background: crash.surface,
            color: crash.text,
          }}
        >
          {translateText("清除本地缓存并重载")}
        </button>
      </div>
    );
  }
}

// If you edit this file: keep `<QueryClientProvider client={spaceQueryClient}>`
// wrapping the app (every space shares the SDK's QueryClient), and keep
// BOTH the `hatch-space-root` class AND the `data-hatch-space-root`
// attribute on the outer div. The SDK styles select on
// `.hatch-space-root[data-hatch-space-root]` to apply mobile safe-area
// insets (notches, gesture bars, etc.), correct viewport sizing, and the
// hosting header/chrome offsets — dropping either breaks layout silently.
// The static boot fallback from index.html stays in place until React's
// first render replaces it, so a slow or failed mount is never blank.
createRoot(rootEl).render(
  <StrictMode>
    <BootErrorBoundary>
      <QueryClientProvider client={spaceQueryClient}>
        <div className="hatch-space-root" data-hatch-space-root>
          <App />
        </div>
      </QueryClientProvider>
    </BootErrorBoundary>
  </StrictMode>,
);

// Slow first paint (> slow-op budget) gets one ops record so the
// 运行状态 panel can show it; fast opens report nothing.
window.setTimeout(() => {
  const slow = slowBootReport(performance.now());
  if (slow) reportError(slow);
}, 0);
