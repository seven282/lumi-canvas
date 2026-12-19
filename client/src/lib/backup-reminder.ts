// Backup reminder （备份提醒， v1.3.0): when auto-backup is off and
// the last asset-pack backup is older than the chosen interval, the
// canvas shows one dismissible reminder. Dismissing snoozes a day;
// backing up (manual or auto) resets the clock via lastAt.

export const BACKUP_REMINDER_OPTIONS = [
  { days: 0, label: "不提醒" },
  { days: 3, label: "3 天" },
  { days: 7, label: "7 天" },
  { days: 14, label: "14 天" },
] as const;

export const DEFAULT_BACKUP_REMINDER_DAYS = 7;
const DAY_MS = 86400000;

/** Stored interval → a supported option; unknown → default 7. */
export function parseBackupReminderDays(raw: string | null): number {
  const value = Number(raw);
  return BACKUP_REMINDER_OPTIONS.some((o) => o.days === value)
    ? value
    : DEFAULT_BACKUP_REMINDER_DAYS;
}

export interface BackupReminderState {
  due: boolean;
  /** Whole days since the last backup; null = never backed up. */
  daysSince: number | null;
  label: string;
}

export function backupReminder(input: {
  /** Chosen interval in days; 0 = reminders off. */
  intervalDays: number;
  /** Epoch ms of the last backup; 0 = never. */
  lastAt: number;
  /** Epoch ms until which the reminder is snoozed; 0 = not snoozed. */
  snoozedUntil: number;
  /** Auto-backup on → it handles itself, never remind. */
  autoEnabled: boolean;
  now: number;
}): BackupReminderState {
  const daysSince =
    input.lastAt > 0
      ? Math.max(0, Math.floor((input.now - input.lastAt) / DAY_MS))
      : null;
  const label =
    daysSince === null
      ? "还没有备份过资产包"
      : daysSince === 0
        ? "今天已备份"
        : `上次备份是 ${daysSince} 天前`;
  const due =
    input.intervalDays > 0 &&
    !input.autoEnabled &&
    input.now >= input.snoozedUntil &&
    (daysSince === null || daysSince >= input.intervalDays);
  return { due, daysSince, label };
}

/** Snooze deadline when the reminder is dismissed: +1 day. */
export function backupSnoozeUntil(now: number): number {
  return now + DAY_MS;
}
