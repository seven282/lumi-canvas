// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { memo } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { type OfflineQueueEntry } from "../../lib/core";
import { KIND_META } from "../../lib/kind-meta";
import { Archive, AlertTriangle, BellRing, X, WifiOff } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";
import { type CanvasNode } from "../../lib/types";
import { Button, IconButton } from "../ui";

export const CanvasBanners = memo(function CanvasBanners(props: {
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
  /** Card reminder （卡片提醒， v1.3.1): label when due, else null. */
  cardReminderLabel: string | null;
  onOpenCalendar: () => void;
  onDismissCardReminder: () => void;
  /** Sync conflict （同步冲突）: server card count when another
   *  device updated the board, else null. Lives in this stack
   *  (review 149) instead of its own absolute anchor. */
  syncConflictNodeCount: number | null;
  syncConflictUpdatedAt: string;
  onSyncRefresh: () => void;
  onSyncDismiss: () => void;
}) {
  const { bannerNode, bannerPresence, isOnline, offlineQueue, replayQueue, retryOpen, setConnectFromId, setTextToolArmed, textToolArmed, usingCache, backupReminderLabel, onOpenBackup, onDismissBackupReminder, cardReminderLabel, onOpenCalendar, onDismissCardReminder, syncConflictNodeCount, onSyncRefresh, onSyncDismiss } = props;
  const anyBanner = syncConflictNodeCount != null || textToolArmed ||
    (bannerPresence.mounted && bannerNode != null) ||
    !isOnline || usingCache || offlineQueue.length > 0 ||
    backupReminderLabel != null || cardReminderLabel != null;
  if (!anyBanner) return null;
  // One vertical stack for every banner (review 149): sync
  // conflict first, then offline, connect/text hints, reminders.
  // Previously connect/text/offline shared top-19 and the sync
  // banner sat at top-17, so two pills overlapped unreadably.
  return (
    <div className="absolute left-2 right-2 top-19 z-banner-stack mx-auto flex w-fit max-w-gutter flex-col items-center gap-2">
        {syncConflictNodeCount != null && (
          <div role="alert" className="glass-panel banner-in flex max-w-full items-center gap-2 rounded-full py-1.5 pl-3.5 pr-1.5 text-label font-medium">
            <AlertTriangle size={15} className="shrink-0 text-[var(--warning)]" />
            <span className="min-w-0 truncate" title={`画布已在别处更新（${syncConflictNodeCount} 张卡），刷新看最新版`}>画布已在别处更新（{syncConflictNodeCount} 张卡），刷新看最新版</span>
            <Button variant="primary" size="sm" className="shrink-0" aria-label="刷新画布到最新版" onClick={onSyncRefresh}>刷新</Button>
            <Button variant="ghost" size="sm" className="shrink-0" aria-label="暂不刷新，继续看当前版" onClick={onSyncDismiss}>先不刷</Button>
          </div>
        )}
        {/* Connect banner */}
        {bannerPresence.mounted && bannerNode && (
          <div className={`${bannerPresence.leaving ? "banner-out leaving" : "banner-in"} flex max-w-full items-center gap-2 rounded-full bg-[var(--accent)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--on-accent)] shadow-lg`}>
            <span className="min-w-0">
              从「{bannerNode.title || KIND_META[bannerNode.kind].label}」连到…点另一张卡
            </span>
            <IconButton
              aria-label="取消连线"
              onClick={() => setConnectFromId(null)}
              variant="overlay" size={32} className="shrink-0 justify-center"
            >
              <X size={15} />
            </IconButton>
          </div>
        )}

        {/* Text tool hint */}
        {textToolArmed && (
          <div className="banner-in flex max-w-full items-center gap-2 rounded-full bg-[var(--accent)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--on-accent)] shadow-lg">
            <span className="min-w-0">点画布任意位置放文字</span>
            <IconButton
              aria-label="取消文字工具"
              onClick={() => setTextToolArmed(false)}
              variant="overlay" size={32} className="shrink-0 justify-center"
            >
              <X size={15} />
            </IconButton>
          </div>
        )}

        {/* Offline / pending-sync banner */}
        {(!isOnline || usingCache || offlineQueue.length > 0) && (
          <div
            role="status"
            aria-live="polite"
            className="banner-in flex max-w-full items-center gap-2 rounded-full bg-[var(--text)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--bg)] shadow-lg"
          >
            <WifiOff size={15} className="shrink-0" />
            <span className="min-w-0">
              {!isOnline || usingCache
                ? `离线中，编辑存本机${offlineQueue.length > 0 ? `（待同步 ${offlineQueue.length} 项）` : ""}，联网自动同步`
                : `${offlineQueue.length} 项待同步`}
            </span>
            <Button
              aria-label={isOnline ? "立即同步离线编辑" : "重新连接"}
              onClick={() => {
                retryOpen();
                void replayQueue();
              }}
              variant="overlay" size="sm" className="shrink-0 py-1.5 font-semibold text-xs"
            >
              {isOnline ? "立即同步" : "重连"}
            </Button>
          </div>
        )}
        {/* Backup + card reminders stack so both can show at once;
            dismissing either snoozes it until tomorrow. */}
        {backupReminderLabel && (
          <div
            role="status"
            className="banner-in flex max-w-full items-center gap-2 rounded-full bg-[var(--text)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--bg)] shadow-lg"
          >
            <Archive size={15} className="shrink-0" />
            <span className="min-w-0">{backupReminderLabel}，备份一份资产包更安心</span>
            <Button
              aria-label="去备份资产包"
              onClick={onOpenBackup}
              variant="overlay" size="sm" className="shrink-0 py-1.5 font-semibold text-xs"
            >
              去备份
            </Button>
            <IconButton
              aria-label="明天再提醒备份"
              onClick={onDismissBackupReminder}
              variant="overlay" size={32} className="shrink-0 justify-center"
            >
              <X size={15} />
            </IconButton>
          </div>
        )}
        {cardReminderLabel && (
          <div
            role="status"
            className="banner-in flex max-w-full items-center gap-2 rounded-full bg-[var(--text)] py-1.5 pl-4 pr-1.5 text-sm font-medium text-[var(--bg)] shadow-lg"
          >
            <BellRing size={15} className="shrink-0" />
            <span className="min-w-0">{cardReminderLabel}</span>
            <Button
              aria-label="打开日历视图看截止卡片"
              onClick={onOpenCalendar}
              variant="overlay" size="sm" className="shrink-0 py-1.5 font-semibold text-xs"
            >
              看日历
            </Button>
            <IconButton
              aria-label="明天再提醒卡片截止"
              onClick={onDismissCardReminder}
              variant="overlay" size={32} className="shrink-0 justify-center"
            >
              <X size={15} />
            </IconButton>
          </div>
        )}
    </div>
  );
}, chromePropsEqual);
