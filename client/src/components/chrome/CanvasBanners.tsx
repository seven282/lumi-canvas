// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { type OfflineQueueEntry } from "../../lib/core";
import { KIND_META } from "../../lib/kind-meta";
import { Archive, X, WifiOff } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";
import { type CanvasNode } from "../../lib/types";

export function CanvasBanners(props: {
  bannerNode: CanvasNode | null;
  bannerPresence: { mounted: boolean; leaving: boolean; };
  isOnline: boolean;
  offlineQueue: OfflineQueueEntry[];
  replayQueue: () => Promise<void>;
  retryOpen: () => void;
  setConnectFromId: Dispatch<SetStateAction<number | null>>;
  setTextToolArmed: Dispatch<SetStateAction<boolean>>;
  textToolArmed: boolean;
  usingCache: boolean;
  /** Backup reminder （备份提醒， v1.3.0): label when due, else null. */
  backupReminderLabel: string | null;
  onOpenBackup: () => void;
  onDismissBackupReminder: () => void;
}) {
  const { bannerNode, bannerPresence, isOnline, offlineQueue, replayQueue, retryOpen, setConnectFromId, setTextToolArmed, textToolArmed, usingCache, backupReminderLabel, onOpenBackup, onDismissBackupReminder } = props;
  return (
    <>
        {/* Connect banner */}
        {bannerPresence.mounted && bannerNode && (
          <div className={`${bannerPresence.leaving ? "banner-out leaving" : "banner-in"} absolute left-2 right-2 top-[76px] z-40 mx-auto flex w-fit max-w-[calc(100%-16px)] items-center gap-2 rounded-full bg-[var(--accent)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--on-accent)] shadow-lg`}>
            <span className="min-w-0">
              从「{bannerNode.title || KIND_META[bannerNode.kind].label}」连到…点另一张卡
            </span>
            <button
              type="button"
              aria-label="取消连线"
              onClick={() => setConnectFromId(null)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              style={{ background: "rgba(0,0,0,0.15)" }}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Text tool hint */}
        {textToolArmed && (
          <div className="banner-in absolute left-2 right-2 top-[76px] z-40 mx-auto flex w-fit max-w-[calc(100%-16px)] items-center gap-2 rounded-full bg-[var(--accent)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--on-accent)] shadow-lg">
            <span className="min-w-0">点画布任意位置放文字</span>
            <button
              type="button"
              aria-label="取消文字工具"
              onClick={() => setTextToolArmed(false)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              style={{ background: "rgba(0,0,0,0.15)" }}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Offline / pending-sync banner */}
        {(!isOnline || usingCache || offlineQueue.length > 0) && (
          <div
            role="status"
            aria-live="polite"
            className="banner-in absolute left-2 right-2 top-[76px] z-[35] mx-auto flex w-fit max-w-[calc(100%-16px)] items-center gap-2 rounded-full bg-[var(--text)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--bg)] shadow-lg"
          >
            <WifiOff size={15} className="shrink-0" />
            <span className="min-w-0">
              {!isOnline || usingCache
                ? `离线模式，编辑会保存在本机${offlineQueue.length > 0 ? `（待同步 ${offlineQueue.length} 项）` : ""}，联网后自动同步`
                : `有 ${offlineQueue.length} 项离线编辑待同步`}
            </span>
            <button
              type="button"
              aria-label={isOnline ? "立即同步离线编辑" : "重新连接"}
              onClick={() => {
                retryOpen();
                void replayQueue();
              }}
              className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold"
              style={{ background: "rgba(127,127,127,0.35)" }}
            >
              {isOnline ? "立即同步" : "重连"}
            </button>
          </div>
        )}
        {/* Backup reminder: due and not snoozed; dismiss = +1 day. */}
        {backupReminderLabel && (
          <div
            role="status"
            className="banner-in absolute left-2 right-2 top-[124px] z-[34] mx-auto flex w-fit max-w-[calc(100%-16px)] items-center gap-2 rounded-full bg-[var(--text)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--bg)] shadow-lg"
          >
            <Archive size={15} className="shrink-0" />
            <span className="min-w-0">{backupReminderLabel}，备份一份资产包更安心</span>
            <button
              type="button"
              aria-label="去备份资产包"
              onClick={onOpenBackup}
              className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold"
              style={{ background: "rgba(127,127,127,0.35)" }}
            >
              去备份
            </button>
            <button
              type="button"
              aria-label="明天再提醒备份"
              onClick={onDismissBackupReminder}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              style={{ background: "rgba(127,127,127,0.35)" }}
            >
              <X size={15} />
            </button>
          </div>
        )}
    </>
  );
}
