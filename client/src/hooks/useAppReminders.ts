import { useState } from "react";
import { cardReminders, reminderSnoozed, type CalendarCard } from "../lib/card-calendar";
import { todayKey } from "../lib/card-due";
import { backupReminder, backupSnoozeUntil } from "../lib/backup-reminder";
import {
  readBackupReminderDays,
  readBackupSnoozeUntil,
  readCardReminderSnooze,
  writeBackupSnoozeUntil,
  writeCardReminderSnooze,
} from "../lib/prefs";

/** Backup + card-due reminder banners (v1.6.17, split out of
 *  App.tsx so the composition layer stays under its line ratchet).
 *  Dismissing either snoozes it until tomorrow. */
export function useAppReminders({ nodes, autoBackup, showNotice }: {
  nodes: CalendarCard[];
  autoBackup: { enabled: boolean; lastAt: number };
  showNotice: (message: string) => void;
}) {
  const [, setTick] = useState(0);
  const backup = backupReminder({
    intervalDays: readBackupReminderDays(),
    lastAt: autoBackup.lastAt,
    snoozedUntil: readBackupSnoozeUntil(),
    autoEnabled: autoBackup.enabled,
    now: Date.now(),
  });
  const card = cardReminders(nodes);
  const snooze = (write: () => void, message: string) => () => {
    write();
    setTick((t) => t + 1);
    showNotice(message);
  };
  return {
    backupReminderLabel: backup.due ? backup.label : null,
    cardReminderLabel:
      card.label && !reminderSnoozed(readCardReminderSnooze()) ? card.label : null,
    dismissBackupReminder: snooze(
      () => writeBackupSnoozeUntil(backupSnoozeUntil(Date.now())),
      "明天再提醒备份",
    ),
    dismissCardReminder: snooze(
      () => writeCardReminderSnooze(todayKey()),
      "明天再提醒卡片截止",
    ),
  };
}
