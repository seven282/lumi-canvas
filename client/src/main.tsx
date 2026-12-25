import { spaceQueryClient } from "@hatch/space-sdk/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { BootErrorBoundary } from "./components/chrome/BootErrorBoundary";
import { api } from "./api";
import { createErrorReporter, installGlobalErrorReporting, slowBootReport } from "./lib/observability";
import { installTooltips } from "./lib/tooltip";
import { requireRootEl } from "./lib/boot-crash";
import { installI18n } from "./lib/i18n-dom";
import { installShellScrollGuard } from "./lib/shell-layout";
import "./styles/index.css";

// 数据与安全 panel reads (deduped, capped, redacted — see lib/observability.ts).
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

const rootEl = requireRootEl(
  document.querySelector<HTMLElement>("[data-generated-space-root]"));

// shares the SDK's QueryClient), and keep BOTH the `hatch-space-root` class AND the `data-hatch-space-root`
// safe-area insets (notches, gesture bars, etc.), correct viewport sizing, and the hosting header/chrome offsets —
// dropping either breaks layout silently. The static boot fallback from index.html stays in place until React's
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

window.setTimeout(() => { const slow = slowBootReport(performance.now()); if (slow) reportError(slow); }, 0);
