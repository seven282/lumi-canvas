// On-demand Lottie player loading: the single-file bundle
// inlines dynamic import(), so bundling lottie-web put
// ~170KB into first paint for a rare feature. The player is
// fetched from the pinned CDN exported HTML already
// references, only when a Lottie card/preview mounts.
// Failure rejects; the caller shows its 动画加载失败 fallback
// and card data stays untouched.
import { LOTTIE_PLAYER_CDN } from "./lottie";

export interface LottiePlayerGlobal {
  loadAnimation: (opts: Record<string, unknown>) => unknown;
}

let pending: Promise<LottiePlayerGlobal> | null = null;

function globalPlayer(): LottiePlayerGlobal | null {
  const g = globalThis as { lottie?: LottiePlayerGlobal };
  return g.lottie && typeof g.lottie.loadAnimation === "function"
    ? g.lottie
    : null;
}

/** Load (once) and return the lottie-web player global. Concurrent
 *  cards share one script fetch; a failed load clears the cache so
 *  a later mount can retry after reconnecting. */
export function loadLottiePlayer(): Promise<LottiePlayerGlobal> {
  const ready = globalPlayer();
  if (ready) return Promise.resolve(ready);
  if (pending) return pending;
  pending = new Promise<LottiePlayerGlobal>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = LOTTIE_PLAYER_CDN;
    script.async = true;
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("lottie player load timeout"));
    }, 15000);
    const cleanup = () => {
      window.clearTimeout(timer);
      script.remove();
    };
    script.onload = () => {
      cleanup();
      const player = globalPlayer();
      if (player) resolve(player);
      else reject(new Error("lottie player missing after load"));
    };
    script.onerror = () => {
      cleanup();
      reject(new Error("lottie player load failed"));
    };
    document.head.appendChild(script);
  });
  pending.catch(() => {
    pending = null;
  });
  return pending;
}
