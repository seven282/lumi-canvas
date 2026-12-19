// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../../api";
import { parseOpsLog, perfAssessment, summarizeOps } from "../../lib/core";
import { Button, DialogPanel, DialogShell, IconButton, Spinner } from "../ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Activity, Archive, Gauge, RotateCcw, ShieldCheck, Trash2, X } from "lucide-react";
import { useState } from "react";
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
  invalidate: () => void;
  onSwitchBoard: (id: number) => void;
  autoBackup: { enabled: boolean; intervalMin: number; lastAt: number };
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

  const trashQuery = useQuery({
    queryKey: ["trash"],
    queryFn: () => api.listTrash({}),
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

  const opsQuery = useQuery({
    queryKey: ["ops"],
    queryFn: () => api.listOps({ limit: 80 }),
    enabled: props.tab === "ops",
    retry: 1,
  });
  const healthQuery = useQuery({
    queryKey: ["health"],
    queryFn: () => api.getHealth({}),
    enabled: props.tab === "ops",
    retry: 1,
  });
  const localOps = (() => {
    try {
      return parseOpsLog(window.localStorage.getItem("canvas-ops-log-v1"));
    } catch {
      return [];
    }
  })();
  const localSummary = summarizeOps(localOps);

  const restore = useMutation({
    mutationFn: (id: number) => api.restoreTrash({ id }),
    onSuccess: ({ boardId, nodeCount, kind }) => {
      setConfirmPurgeId(null);
      void trashQuery.refetch();
      props.invalidate();
      if (boardId !== props.activeBoardId) props.onSwitchBoard(boardId);
      props.showNotice(
        kind === "board"
          ? `项目已恢复（${nodeCount} 张卡），已切过去`
          : `已恢复 ${nodeCount} 张卡，图片和连线一起回来了`,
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
    onError: () => props.showNotice("彻底删除失败，请再试一次"),
  });
  const empty = useMutation({
    mutationFn: () => api.emptyTrash({}),
    onSuccess: ({ purged }) => {
      setConfirmEmpty(false);
      void trashQuery.refetch();
      props.showNotice(`回收站已清空，彻底删除 ${purged} 项`);
    },
    onError: () => props.showNotice("清空失败，请再试一次"),
  });

  const trashItems = trashQuery.data?.items ?? [];
  const entries = activityQuery.data?.entries ?? [];
  const tabs = [
    ["trash", "回收站", "回收站", Trash2],
    ["activity", "记录", "操作记录", Activity],
    ["backup", "备份", "自动备份", ShieldCheck],
    ["ops", "状态", "运行状态", Activity],
  ] as const;

  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel label="回收站、操作记录、自动备份与运行状态" size="lg" column maxHeight="88%">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-1 gap-1.5" role="tablist" aria-label="数据">
            {tabs.map(([key, label, ariaLabel, Icon]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={props.tab === key}
                aria-label={ariaLabel}
                onClick={() => props.onTab(key)}
                className={`flex flex-1 items-center justify-center gap-1 rounded-full px-2 py-2 text-[13px] font-medium ${
                  props.tab === key
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "bg-[var(--surface-2)]"
                }`}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
          <IconButton
            type="button"
            aria-label="关闭数据面板"
            onClick={props.onClose}
            variant="plain"
          >
            <X size={18} />
          </IconButton>
        </div>

        <div className="mt-3 min-h-0 flex-1 overflow-y-auto">
          {props.tab === "trash" && (
            <>
              {trashQuery.isPending && (
                <p className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--dim)]">
                  <Spinner size={16} /> 读取回收站…
                </p>
              )}
              {trashQuery.isError && (
                <div className="py-8 text-center">
                  <p className="text-sm text-[var(--dim)]">
                    回收站没读出来，里面的卡还在。
                  </p>
                  <Button
                    type="button"
                    aria-label="重新读取回收站"
                    onClick={() => void trashQuery.refetch()}
                    variant="ghost" className="mt-3"
                  >
                    重新读取
                  </Button>
                </div>
              )}
              {!trashQuery.isPending && !trashQuery.isError && trashItems.length === 0 && (
                <p className="py-8 text-center text-sm text-[var(--dim)]">
                  回收站是空的。
                </p>
              )}
              <ul className="mt-2 space-y-2">
                {trashItems.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-2xl bg-[var(--surface-2)] p-3"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          item.kind === "board"
                            ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                            : "bg-[var(--surface)] text-[var(--dim)]"
                        }`}
                      >
                        {item.kind === "board" ? "整个项目" : "卡片"}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {item.title || "未命名"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--dim)]">
                      {item.nodeCount} 张卡
                      {item.boardName ? ` · 来自「${item.boardName}」` : ""} ·{" "}
                      {new Date(item.createdAt).toLocaleString("zh-CN", {
                        hour12: false,
                      })}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        aria-label={`恢复${item.title || "这一项"}`}
                        disabled={restore.isPending}
                        onClick={() => restore.mutate(item.id)}
                        className="flex flex-1 items-center justify-center gap-1 rounded-full bg-[var(--accent)] px-3 py-2 text-[13px] font-medium text-[var(--on-accent)] disabled:opacity-50"
                      >
                        <RotateCcw size={14} /> 恢复
                      </button>
                      {confirmPurgeId === item.id ? (
                        <button
                          type="button"
                          aria-label={`确认彻底删除${item.title || "这一项"}`}
                          disabled={purge.isPending}
                          onClick={() => purge.mutate(item.id)}
                          className="flex-1 rounded-full bg-[var(--danger)] px-3 py-2 text-[13px] font-medium text-white disabled:opacity-50"
                        >
                          确认彻底删除？
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`彻底删除${item.title || "这一项"}`}
                          onClick={() => setConfirmPurgeId(item.id)}
                          className="flex-1 rounded-full bg-[var(--surface)] px-3 py-2 text-[13px] font-medium text-[var(--danger)]"
                        >
                          彻底删除
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {trashItems.length > 0 &&
                (confirmEmpty ? (
                  <button
                    type="button"
                    aria-label="确认清空回收站"
                    disabled={empty.isPending}
                    onClick={() => empty.mutate()}
                    className="mt-3 w-full rounded-full bg-[var(--danger)] px-3 py-2.5 text-sm font-medium text-white disabled:opacity-50"
                  >
                    确认清空回收站（{trashItems.length} 项全部彻底删除）？
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label="清空回收站"
                    onClick={() => setConfirmEmpty(true)}
                    className="mt-3 w-full rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium text-[var(--danger)]"
                  >
                    清空回收站
                  </button>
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
                  <button
                    key={scope}
                    type="button"
                    aria-label={scope === "board" ? "只看当前项目记录" : "看全部项目记录"}
                    aria-pressed={activityScope === scope}
                    onClick={() => setActivityScope(scope)}
                    className={`max-w-[60%] truncate rounded-full px-3 py-1.5 text-[13px] font-medium ${
                      activityScope === scope
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--surface-2)]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {activityQuery.isPending && (
                <p className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--dim)]">
                  <Spinner size={16} /> 读取记录…
                </p>
              )}
              {activityQuery.isError && (
                <div className="py-8 text-center">
                  <p className="text-sm text-[var(--dim)]">
                    操作记录没读出来。
                  </p>
                  <Button
                    type="button"
                    aria-label="重新读取操作记录"
                    onClick={() => void activityQuery.refetch()}
                    variant="ghost" className="mt-3"
                  >
                    重新读取
                  </Button>
                </div>
              )}
              {!activityQuery.isPending && !activityQuery.isError && entries.length === 0 && (
                <p className="py-8 text-center text-sm text-[var(--dim)]">
                  还没有操作记录。
                </p>
              )}
              <ul className="mt-2 divide-y divide-[var(--border)]">
                {entries.map((entry) => (
                  <li key={entry.id} className="py-2.5">
                    <p className="text-sm">
                      <span className="font-medium">{entry.action}</span>
                      {entry.detail && (
                        <span className="text-[var(--dim)]">
                          {" "}
                          · {entry.detail}
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--dim)]">
                      {new Date(entry.createdAt).toLocaleString("zh-CN", {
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
            <>
              {(() => {
                const mem = (performance as unknown as {
                  memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
                }).memory;
                const heapUsedMb = mem ? mem.usedJSHeapSize / 1048576 : null;
                const heapLimitMb = mem ? mem.jsHeapSizeLimit / 1048576 : null;
                const deviceMemoryGb =
                  (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? null;
                const assessment = perfAssessment({
                  nodeCount: props.perf.nodeCount,
                  imageCount: props.perf.imageCount,
                  visibleCount: props.perf.visibleCount,
                  heapUsedMb, heapLimitMb, deviceMemoryGb,
                });
                return (
                  <div aria-label="画布性能" className="mb-2 rounded-2xl bg-[var(--surface-2)] p-3.5">
                    <p className="flex items-center gap-1.5 text-sm font-semibold">
                      <Gauge size={16} className="text-[var(--accent)]" /> 画布性能
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${assessment.level === "high" ? "bg-[var(--danger-soft)] text-[var(--danger)]" : assessment.level === "warn" ? "bg-[var(--warning-soft)] text-[var(--warning)]" : "bg-[var(--success-soft)] text-[var(--success)]"}`}>
                        {assessment.level === "high" ? "偏重" : assessment.level === "warn" ? "略重" : "流畅"}
                      </span>
                    </p>
                    <div className="mt-2 grid grid-cols-2 gap-2 text-[13px]">
                      <p>打开耗时<br /><span className="font-semibold tabular-nums">{props.perf.openMs != null ? `${props.perf.openMs} ms` : "测量中…"}</span></p>
                      <p>卡片 / 图片卡<br /><span className="font-semibold tabular-nums">{props.perf.nodeCount} / {props.perf.imageCount} 张</span></p>
                      <p>当前渲染<br /><span className="font-semibold tabular-nums">{props.perf.visibleCount} 张</span><span className="text-[var(--dim)]">（画布外不渲染）</span></p>
                      <p>页面内存<br /><span className="font-semibold tabular-nums">{heapUsedMb != null ? `${Math.round(heapUsedMb)} MB` : "浏览器不提供"}</span>{deviceMemoryGb != null && <span className="text-[var(--dim)]"> · 设备约 {deviceMemoryGb}GB</span>}</p>
                    </div>
                    {assessment.reasons.length > 0 && (
                      <ul className="mt-2 list-disc space-y-0.5 pl-4 text-[13px] leading-relaxed text-[var(--dim)]">
                        {assessment.reasons.map((r) => <li key={r}>{r}</li>)}
                      </ul>
                    )}
                    <div className="mt-2.5 flex items-center gap-2">
                      <button type="button" role="switch" aria-checked={props.perf.smoothMode}
                        aria-label="流畅模式开关"
                        onClick={() => props.onToggleSmoothMode(!props.perf.smoothMode)}
                        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${props.perf.smoothMode ? "bg-emerald-500" : "bg-[var(--border)]"}`}>
                        <span className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all"
                          style={{ left: props.perf.smoothMode ? 22 : 2 }} />
                      </button>
                      <p className="min-w-0 flex-1 text-[13px]">
                        流畅模式<span className="block text-xs text-[var(--dim)]">画布外的卡更早卸载、图片渐进加载（先缩略图后大图）</span>
                      </p>
                    </div>
                    {assessment.level !== "ok" && (
                      <button type="button" aria-label="检测重复图片并合并减负"
                        onClick={props.onDetectDuplicates}
                        className="mt-2.5 w-full rounded-full bg-[var(--surface)] px-3 py-2 text-[13px] font-medium">
                        检测重复图片并合并（少加载大图）
                      </button>
                    )}
                  </div>
                );
              })()}
              <div className="grid grid-cols-2 gap-2" role="status" aria-label="运行状态概览">
                <div className="rounded-2xl bg-[var(--surface-2)] p-3">
                  <p className="text-xs text-[var(--dim)]">服务状态</p>
                  <p className="mt-1 text-sm font-semibold">
                    {healthQuery.isPending
                      ? "检查中…"
                      : healthQuery.isError
                        ? "连不上服务"
                        : `正常 · ${healthQuery.data?.boards ?? 0} 个项目 / ${healthQuery.data?.nodes ?? 0} 张卡`}
                  </p>
                  {healthQuery.isError && (
                    <button
                      type="button"
                      aria-label="重新检查服务状态"
                      onClick={() => void healthQuery.refetch()}
                      className="mt-2 rounded-full bg-[var(--surface)] px-3 py-1.5 text-xs font-medium"
                    >
                      重新检查
                    </button>
                  )}
                </div>
                <div className="rounded-2xl bg-[var(--surface-2)] p-3">
                  <p className="text-xs text-[var(--dim)]">待同步离线编辑</p>
                  <p className="mt-1 text-sm font-semibold">
                    {props.offlineQueueCount} 项
                  </p>
                  {props.offlineQueueCount > 0 && (
                    <button
                      type="button"
                      aria-label="立即同步离线编辑"
                      onClick={props.onSyncNow}
                      className="mt-2 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)]"
                    >
                      立即同步
                    </button>
                  )}
                </div>
                <div className="rounded-2xl bg-[var(--surface-2)] p-3">
                  <p className="text-xs text-[var(--dim)]">近 1 小时生成 / AI</p>
                  <p className="mt-1 text-sm font-semibold">
                    {opsQuery.data
                      ? `${opsQuery.data.counts.generateLastHour} 次生成 · ${opsQuery.data.counts.aiLastHour} 次 AI`
                      : "—"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--dim)]">
                    防刷上限：每分钟 60 次
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--surface-2)] p-3">
                  <p className="text-xs text-[var(--dim)]">本机记录</p>
                  <p className="mt-1 text-sm font-semibold">
                    错误 {localSummary.errors} · 慢操作 {localSummary.slow} ·
                    离线排队 {localSummary.offline}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--dim)]">
                    保存冲突 {localSummary.conflicts} 次
                    {localSummary.slowestMs > 0
                      ? ` · 最慢 ${(localSummary.slowestMs / 1000).toFixed(1)} 秒`
                      : ""}
                  </p>
                </div>
              </div>
              {opsQuery.isPending && (
                <p className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--dim)]">
                  <Spinner size={16} /> 读取运行记录…
                </p>
              )}
              {opsQuery.isError && (
                <div className="py-8 text-center">
                  <p className="text-sm text-[var(--dim)]">
                    运行记录没读出来，画布数据不受影响。
                  </p>
                  <Button
                    type="button"
                    aria-label="重新读取运行记录"
                    onClick={() => void opsQuery.refetch()}
                    variant="ghost" className="mt-3"
                  >
                    重新读取
                  </Button>
                </div>
              )}
              {!opsQuery.isPending &&
                !opsQuery.isError &&
                (opsQuery.data?.entries.length ?? 0) === 0 && (
                  <p className="py-8 text-center text-sm text-[var(--dim)]">
                    还没有异常记录：没触发限流、没保存冲突、没慢操作。
                  </p>
                )}
              <ul className="mt-2 divide-y divide-[var(--border)]">
                {(opsQuery.data?.entries ?? []).map((entry) => (
                  <li key={entry.id} className="py-2.5">
                    <p className="text-sm">
                      <span className="font-medium">
                        {entry.kind === "rate-rejected"
                          ? "触发限流"
                          : entry.kind === "conflict"
                            ? "保存冲突"
                            : entry.kind === "slow"
                              ? "慢操作"
                              : "错误"}
                      </span>
                      <span className="text-[var(--dim)]">
                        {" "}
                        · {entry.action}
                        {entry.detail ? ` · ${entry.detail}` : ""}
                        {entry.durationMs > 0
                          ? ` · ${(entry.durationMs / 1000).toFixed(1)} 秒`
                          : ""}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--dim)]">
                      {new Date(entry.createdAt).toLocaleString("zh-CN", {
                        hour12: false,
                      })}
                    </p>
                  </li>
                ))}
              </ul>
            </>
          )}

          {props.tab === "backup" && (
            <>
              <div className="rounded-2xl bg-[var(--surface-2)] p-3.5">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={17} className="text-emerald-500" />
                  <p className="flex-1 text-sm font-semibold">
                    自动备份到导出包
                  </p>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={props.autoBackup.enabled}
                    aria-label="自动备份开关"
                    onClick={() =>
                      props.onAutoBackupChange({
                        enabled: !props.autoBackup.enabled,
                      })
                    }
                    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                      props.autoBackup.enabled
                        ? "bg-emerald-500"
                        : "bg-[var(--border)]"
                    }`}
                  >
                    <span
                      className="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all"
                      style={{
                        left: props.autoBackup.enabled ? 22 : 2,
                      }}
                    />
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-[var(--dim)]">
                  有改动时自动下载资产包 ZIP（画布打开时）
                </p>
                <div className="mt-3 flex items-center gap-1.5">
                  <span className="text-xs font-medium text-[var(--dim)]">
                    间隔
                  </span>
                  {[15, 30, 60].map((min) => (
                    <button
                      key={min}
                      type="button"
                      aria-label={`自动备份间隔 ${min} 分钟`}
                      aria-pressed={props.autoBackup.intervalMin === min}
                      onClick={() =>
                        props.onAutoBackupChange({ intervalMin: min })
                      }
                      className={`rounded-full px-3 py-1.5 text-[13px] font-medium ${
                        props.autoBackup.intervalMin === min
                          ? "bg-[var(--accent)] text-[var(--on-accent)]"
                          : "bg-[var(--surface)]"
                      }`}
                    >
                      {min} 分钟
                    </button>
                  ))}
                </div>
                <p className="mt-2.5 text-xs text-[var(--dim)]">
                  上次备份：
                  {props.autoBackup.lastAt > 0
                    ? new Date(props.autoBackup.lastAt).toLocaleString(
                        "zh-CN",
                        { hour12: false },
                      )
                    : "还没有"}
                </p>
              </div>
              <div className="mt-3 rounded-2xl bg-[var(--surface-2)] p-3.5">
                <p className="text-sm font-semibold">备份提醒</p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
                  {props.autoBackup.enabled
                    ? "自动备份开着，不用提醒；关掉自动备份后按下面间隔提醒。"
                    : `${reminderState.label}。超过间隔没备份，画布顶部会提醒一次，点掉可延后一天。`}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-medium text-[var(--dim)]">
                    每
                  </span>
                  {BACKUP_REMINDER_OPTIONS.map((option) => (
                    <button
                      key={option.days}
                      type="button"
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
                      className={`rounded-full px-3 py-1.5 text-[13px] font-medium ${
                        reminderDays === option.days
                          ? "bg-[var(--accent)] text-[var(--on-accent)]"
                          : "bg-[var(--surface)]"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                aria-label="立即备份资产包 ZIP"
                disabled={props.backupBusy}
                onClick={props.onBackupNow}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
              >
                {props.backupBusy ? (
                  <Spinner size={15} />
                ) : (
                  <Archive size={15} />
                )}
                立即备份（下载资产包 ZIP）
              </button>
            </>
          )}
        </div>
      </DialogPanel>
    </DialogShell>
  );
}
