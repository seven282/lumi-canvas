// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { localeTag } from "../../lib/i18n";
import { api } from "../../api";
import { Button, DialogHeader, DialogPanel, DialogShell, EmptyState, SkeletonRows, Spinner, Switch, ToggleChip } from "../ui";
import { OpsTab } from "./OpsTab";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Activity, Archive, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { nextPageLimit } from "../../lib/paging";
import {
BACKUP_REMINDER_OPTIONS,
backupReminder,
} from "../../lib/backup-reminder";
import {
readBackupReminderDays,
readBackupSnoozeUntil,
writeBackupReminderDays,
} from "../../lib/prefs";

export function DataPanel(props: {
  tab: "trash" | "activity" | "backup" | "ops";
  onTab: (tab: "trash" | "activity" | "backup" | "ops") => void;
  onClose: () => void;
  activeBoardId: number | null;
  activeBoardName: string;
  showNotice: (t: string) => void;
  invalidate: (reason: string) => void;
  onSwitchBoard: (id: number) => void;
  autoBackup: { enabled: boolean; intervalMin: number; lastAt: number; lastErrorAt?: number };
  onAutoBackupChange: (patch: { enabled?: boolean; intervalMin?: number }) => void;
  onBackupNow: () => void;
  backupBusy: boolean;
  offlineQueueCount: number;
  onSyncNow: () => void;
  perf: {
    openMs: number | null;
    nodeCount: number;
    imageCount: number;
    visibleCount: number;
    smoothMode: boolean;
  };
  onToggleSmoothMode: (on: boolean) => void;
  onDetectDuplicates: () => void;
  /** Read-only preview (item 99): destructive/backup actions
   *  hide; viewing trash/activity/ops stays available. */
  readOnly: boolean;
}) {
  const [confirmPurgeId, setConfirmPurgeId] = useState<number | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [activityScope, setActivityScope] = useState<"board" | "all">("board");
  // Backup reminder （备份提醒， v1.3.0): interval stored per device.
  const [reminderDays, setReminderDays] = useState<number>(readBackupReminderDays);
  const reminderState = backupReminder({
    intervalDays: reminderDays,
    lastAt: props.autoBackup.lastAt,
    snoozedUntil: readBackupSnoozeUntil(),
    autoEnabled: props.autoBackup.enabled,
    now: Date.now(),
  });

  // Fix 276: trash pages on demand so items 101-200 can be
  // restored/purged individually, not only via 清空.
  const [trashLimit, setTrashLimit] = useState(100);
  const trashQuery = useQuery({
    queryKey: ["trash", trashLimit],
    queryFn: () => api.listTrash({ limit: trashLimit }),
    enabled: props.tab === "trash",
    retry: 1,
  });
  const activityQuery = useQuery({
    queryKey: ["activity", activityScope, props.activeBoardId],
    queryFn: () =>
      api.listActivity({
        boardId: activityScope === "board" ? props.activeBoardId : null,
      }),
    enabled: props.tab === "activity",
    retry: 1,
  });


  const restore = useMutation({
    mutationFn: (id: number) => api.restoreTrash({ id }),
    onSuccess: ({ boardId, nodeCount, kind, droppedNodes, droppedEdges }) => {
      setConfirmPurgeId(null);
      void trashQuery.refetch();
      // Retained full refetch (151): trash restore reattaches
      // whole card sets / boards server-side.
      props.invalidate("trash-restore");
      if (boardId !== props.activeBoardId) props.onSwitchBoard(boardId);
      props.showNotice(
        (kind === "board"
          ? `项目已恢复（${nodeCount} 张卡），已切过去`
          : `已恢复 ${nodeCount} 张卡，图片和连线一起回来了`) +
          (droppedNodes + droppedEdges > 0
            ? `；有 ${droppedNodes + droppedEdges} 条损坏记录没能恢复`
            : ""),
      );
    },
    onError: (e) =>
      props.showNotice(e instanceof Error ? e.message : "恢复失败，请再试一次"),
  });
  const purge = useMutation({
    mutationFn: (id: number) => api.purgeTrash({ id }),
    onSuccess: () => {
      setConfirmPurgeId(null);
      void trashQuery.refetch();
      props.showNotice("已彻底删除，图片一并清理");
    },
    onError: (e) => props.showNotice(e instanceof Error ? e.message : "彻底删除失败，请再试一次"),
  });
  const empty = useMutation({
    // Server purges at most 200 per call (item 102); keep
    // calling while progress is made, stop on failures so a
    // stuck entry cannot loop forever.
    mutationFn: async () => {
      let purged = 0;
      let failed = 0;
      let remaining = 0;
      for (let round = 0; round < 50; round++) {
        const result = await api.emptyTrash({});
        purged += result.purged;
        failed += result.failed;
        remaining = result.remaining;
        if (remaining === 0 || result.failed > 0 || result.purged === 0) break;
      }
      return { purged, failed, remaining };
    },
    onSuccess: ({ purged, failed, remaining }) => {
      setConfirmEmpty(false);
      void trashQuery.refetch();
      props.showNotice(
        failed > 0 || remaining > 0
          ? `已彻底删除 ${purged} 项，还有 ${remaining} 项没删掉${failed > 0 ? `（${failed} 项失败）` : ""}，再点一次继续`
          : `回收站已清空，彻底删除 ${purged} 项`,
      );
    },
    onError: () => props.showNotice("清空失败，请再试一次"),
  });

  const trashItems = trashQuery.data?.items ?? [];
  const trashTotal = trashQuery.data?.total ?? trashItems.length;
  const entries = activityQuery.data?.entries ?? [];
  const activityTotal = activityQuery.data?.total ?? entries.length;
  const tabs = [
    ["trash", "回收站", "回收站", Trash2],
    ["activity", "记录", "操作记录", Activity],
    ["backup", "备份", "自动备份", ShieldCheck],
    ["ops", "状态", "运行状态", Activity],
  ] as const;

  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel label="回收站、操作记录、自动备份与运行状态" size="lg" column maxHeight="88%">
        <DialogHeader onClose={props.onClose} closeLabel="关闭数据面板">
          <div className="flex min-w-0 flex-1 gap-1.5" role="tablist" aria-label="数据">
            {tabs.map(([key, label, ariaLabel, Icon]) => (
              <ToggleChip
                key={key}
                role="tab"
                aria-selected={props.tab === key}
                aria-label={ariaLabel}
                onClick={() => props.onTab(key)}
                active={props.tab === key} size="md" className="flex-1 justify-center gap-1 px-2 py-2 text-label"
              >
                <Icon size={15} /> {label}
              </ToggleChip>
            ))}
          </div>
        </DialogHeader>

        <div className="scroll-fade-y mt-3 min-h-0 flex-1 overflow-y-auto">
          {props.tab === "trash" && (
            <>
              {trashQuery.isPending && <SkeletonRows rows={3} label="读取回收站" />}
              {trashQuery.isError && (
                <EmptyState compact title="回收站没读出来" hint="里面的卡还在。" actionLabel="重新读取" actionAriaLabel="重新读取回收站" onAction={() => void trashQuery.refetch()} />
              )}
              {!trashQuery.isPending && !trashQuery.isError && trashItems.length === 0 && (
                <EmptyState compact title="回收站是空的" />
              )}
              <ul className="mt-2 space-y-2">
                {trashItems.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-card bg-surface-2 p-3"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-caption font-medium ${
                          item.kind === "board"
                            ? "bg-[var(--accent-soft)] text-accent"
                            : "bg-surface text-dim"
                        }`}
                      >
                        {item.kind === "board" ? "整个项目" : "卡片"}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium" title={item.title || "未命名"} data-i18n-ignore={item.title ? true : undefined}>
                        {item.title || "未命名"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-dim">
                      {item.nodeCount} 张卡
                      {item.boardName ? ` · 来自「${item.boardName}」` : ""} ·{" "}
                      {new Date(item.createdAt).toLocaleString(localeTag(), {
                        hour12: false,
                      })}
                    </p>
                    {!props.readOnly && (
                    <div className="mt-2 flex gap-2">
                      <Button variant="primary" size="sm" className="flex-1 gap-1"
                        aria-label={`恢复${item.title || "这一项"}`}
                        disabled={restore.isPending}
                        onClick={() => restore.mutate(item.id)}
                      >
                        <RotateCcw size={15} /> 恢复
                      </Button>
                      {confirmPurgeId === item.id ? (
                        <Button variant="danger" size="sm" className="flex-1"
                          aria-label={`确认彻底删除${item.title || "这一项"}`}
                          disabled={purge.isPending}
                          onClick={() => purge.mutate(item.id)}
                        >
                          确认彻底删除？
                        </Button>
                      ) : (
                        <Button variant="surface" size="sm" className="flex-1 text-danger"
                          aria-label={`彻底删除${item.title || "这一项"}`}
                          onClick={() => setConfirmPurgeId(item.id)}
                        >
                          彻底删除
                        </Button>
                      )}
                    </div>
                    )}
                  </li>
                ))}
              </ul>
              {trashTotal > trashItems.length && (
                <Button variant="ghost" size="sm" className="mt-3 w-full text-dim"
                  aria-label="加载更多回收站项目"
                  disabled={trashQuery.isFetching}
                  onClick={() => setTrashLimit((v) => nextPageLimit(v, trashTotal, 100))}
                >
                  加载更多（已显示 {trashItems.length} / 共 {trashTotal} 项）
                </Button>
              )}
              {props.readOnly && trashItems.length > 0 && (
                <p className="mt-3 text-xs text-dim">
                  只读预览中：可以看回收站，恢复和彻底删除要先退出只读。
                </p>
              )}
              {!props.readOnly && trashItems.length > 0 &&
                (confirmEmpty ? (
                  <Button variant="danger" className="mt-3 w-full"
                    aria-label="确认清空回收站"
                    disabled={empty.isPending}
                    onClick={() => empty.mutate()}
                  >
                    确认清空回收站（{trashTotal} 项全部彻底删除）？
                  </Button>
                ) : (
                  <Button variant="ghost" className="mt-3 w-full text-danger"
                    aria-label="清空回收站"
                    onClick={() => setConfirmEmpty(true)}
                  >
                    清空回收站
                  </Button>
                ))}
            </>
          )}

          {props.tab === "activity" && (
            <>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    ["board", `当前项目${props.activeBoardName ? `「${props.activeBoardName}」` : ""}`],
                    ["all", "全部项目"],
                  ] as const
                ).map(([scope, label]) => (
                  <ToggleChip
                    key={scope}
                    aria-label={scope === "board" ? "只看当前项目记录" : "看全部项目记录"}
                    aria-pressed={activityScope === scope}
                    onClick={() => setActivityScope(scope)}
                    active={activityScope === scope} size="sm" title={label} className="truncate max-w-[60%] py-1.5 text-label"
                  >
                    {label}
                  </ToggleChip>
                ))}
              </div>
              {activityQuery.isPending && <SkeletonRows rows={3} label="读取记录" />}
              {activityQuery.isError && (
                <EmptyState compact title="操作记录没读出来" actionLabel="重新读取" actionAriaLabel="重新读取操作记录" onAction={() => void activityQuery.refetch()} />
              )}
              {!activityQuery.isPending && !activityQuery.isError && entries.length === 0 && (
                <EmptyState compact title="还没有操作记录" />
              )}
              {activityTotal > entries.length && (
                <p className="mt-2 text-xs text-dim">
                  只显示最近 {entries.length} 条，共 {activityTotal} 条。
                </p>
              )}
              <ul className="mt-2 divide-y divide-border">
                {entries.map((entry) => (
                  <li key={entry.id} className="py-2.5">
                    <p className="text-sm">
                      <span className="font-medium">{entry.action}</span>
                      {entry.detail && (
                        <span className="text-dim">
                          {" "}
                          · {entry.detail}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-dim">
                      {new Date(entry.createdAt).toLocaleString(localeTag(), {
                        hour12: false,
                      })}
                      {activityScope === "all" && entry.boardName
                        ? ` · 「${entry.boardName}」`
                        : ""}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}

          {props.tab === "ops" && (
            <OpsTab
              offlineQueueCount={props.offlineQueueCount}
              onSyncNow={props.onSyncNow}
              perf={props.perf}
              onToggleSmoothMode={props.onToggleSmoothMode}
              onDetectDuplicates={props.onDetectDuplicates}
            />
          )}

          {props.tab === "backup" && (
            <>
              <div className="rounded-card bg-surface-2 p-3.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={17} className="text-[var(--success)]" />
                  <p className="flex-1 text-sm font-semibold">
                    自动备份到导出包
                  </p>
                  <Switch
                    checked={props.autoBackup.enabled}
                    disabled={props.readOnly}
                    label="自动备份开关"
                    onChange={(enabled) =>
                      props.onAutoBackupChange({ enabled })
                    }
                  />
                </div>
                <p className="mt-1.5 text-xs text-dim">
                  有改动时自动下载资产包 ZIP（画布打开时）
                </p>
                <div className="mt-3 flex items-center gap-1.5">
                  <span className="field-label">
                    间隔
                  </span>
                  {[15, 30, 60].map((min) => (
                    <ToggleChip
                      key={min}
                      aria-label={`自动备份间隔 ${min} 分钟`}
                      aria-pressed={props.autoBackup.intervalMin === min}
                      onClick={() =>
                        props.onAutoBackupChange({ intervalMin: min })
                      }
                      active={props.autoBackup.intervalMin === min} inactive="surface" size="sm" className="py-1.5 text-label"
                    >
                      {min} 分钟
                    </ToggleChip>
                  ))}
                </div>
                {(props.autoBackup.lastErrorAt ?? 0) > props.autoBackup.lastAt && (
                  <p className="mt-2.5 text-xs text-danger">
                    上次自动备份失败，稍后会自动重试；成功前不会记为已备份。
                  </p>
                )}
                <p className="mt-2.5 text-xs text-dim">
                  上次成功备份：
                  {props.autoBackup.lastAt > 0
                    ? new Date(props.autoBackup.lastAt).toLocaleString(
                        localeTag(),
                        { hour12: false },
                      )
                    : "还没有"}
                </p>
              </div>
              <div className="mt-3 rounded-card bg-surface-2 p-3.5">
                <p className="text-sm font-semibold">备份提醒</p>
                <p className="mt-1 text-xs leading-relaxed text-dim">
                  {props.autoBackup.enabled
                    ? "自动备份开着，不用提醒；关掉自动备份后按下面间隔提醒。"
                    : `${reminderState.label}。超过间隔没备份，画布顶部会提醒一次，点掉可延后一天。`}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="field-label">
                    每
                  </span>
                  {BACKUP_REMINDER_OPTIONS.map((option) => (
                    <ToggleChip
                      key={option.days}
                      aria-label={
                        option.days === 0
                          ? "关闭备份提醒"
                          : `每 ${option.days} 天提醒备份`
                      }
                      aria-pressed={reminderDays === option.days}
                      onClick={() => {
                        setReminderDays(option.days);
                        writeBackupReminderDays(option.days);
                        props.showNotice(
                          option.days === 0
                            ? "备份提醒已关"
                            : `备份提醒：每 ${option.days} 天没备份就提醒`,
                        );
                      }}
                      active={reminderDays === option.days} inactive="surface" size="sm" className="py-1.5 text-label"
                    >
                      {option.label}
                    </ToggleChip>
                  ))}
                </div>
              </div>
              <Button variant="primary" className="mt-3 w-full"
                aria-label="立即备份资产包 ZIP"
                disabled={props.backupBusy || props.readOnly}
                onClick={props.onBackupNow}
              >
                {props.backupBusy ? (
                  <Spinner size={15} />
                ) : (
                  <Archive size={15} />
                )}
                立即备份（下载资产包 ZIP）
              </Button>
            </>
          )}
        </div>
      </DialogPanel>
    </DialogShell>
  );
}
