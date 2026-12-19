// Per-device preferences in localStorage. The canvas runs in a
// sandboxed iframe on phones, where touching localStorage can throw
// a SecurityError — remembering is a nicety, never a render blocker.
import { clamp, rememberedGap } from "./core";
import { INSPECTOR_DEFAULT_W, INSPECTOR_MAX_W, INSPECTOR_MIN_W } from "./constants";
import { parsePromptHistory, pushPromptHistory } from "./prompt-history";
import {
parseLockedGuides,
type LockedGuide,
} from "./canvas-groups";
import {
normalizeSeed,
parseGenPresets,
removeGenPreset,
upsertGenPreset,
type GenPreset,
} from "./generation-presets";
export { INSPECTOR_DEFAULT_W, INSPECTOR_MAX_W, INSPECTOR_MIN_W };

export function readSavedBoardId(): number | null {
  try {
    const saved = Number(window.localStorage.getItem("canvas-board-id"));
    return Number.isFinite(saved) && saved > 0 ? saved : null;
  } catch {
    return null;
  }
}

export function writeSavedBoardId(id: number): void {
  try {
    window.localStorage.setItem("canvas-board-id", String(id));
  } catch {
    /* storage unavailable in this shell; the canvas still works */
  }
}

/** Docked inspector width: drag-resizable, remembered per device. */

export function readSavedInspectorWidth(): number {
  try {
    const saved = Number(window.localStorage.getItem("canvas-inspector-width"));
    return Number.isFinite(saved) && saved > 0
      ? clamp(saved, INSPECTOR_MIN_W, INSPECTOR_MAX_W)
      : INSPECTOR_DEFAULT_W;
  } catch {
    return INSPECTOR_DEFAULT_W;
  }
}

export function writeSavedInspectorWidth(w: number): void {
  try {
    window.localStorage.setItem("canvas-inspector-width", String(Math.round(w)));
  } catch {
    /* storage unavailable; width just won't persist */
  }
}

/** Snap-spacing memory (吸附间距记忆): the gaps a drag snapped to,
 *  most recent last, capped at 12. The median becomes the preferred
 *  snap candidate and the default align gap on this device. */
const GAP_HISTORY_KEY = "canvas-gap-history";

export function readGapHistory(): number[] {
  try {
    const raw = window.localStorage.getItem(GAP_HISTORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter(
          (g): g is number =>
            typeof g === "number" && Number.isFinite(g) && g >= 4 && g <= 128,
        )
      : [];
  } catch {
    return [];
  }
}

export function recordGapUse(gap: number): void {
  if (!Number.isFinite(gap) || gap < 4 || gap > 128) return;
  try {
    const next = [...readGapHistory(), Math.round(gap)].slice(-12);
    window.localStorage.setItem(GAP_HISTORY_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable; spacing just won't be remembered */
  }
}

/** This device's remembered gap (24 until the user snaps a few). */
export function preferredGap(): number {
  return rememberedGap(readGapHistory());
}

/** Prompt history （提示词历史）: instructions the user generated
 *  with on this device, most recent first (see prompt-history.ts). */
const PROMPT_HISTORY_KEY = "canvas-prompt-history";

export function readPromptHistory(): string[] {
  try {
    return parsePromptHistory(window.localStorage.getItem(PROMPT_HISTORY_KEY));
  } catch {
    return [];
  }
}

export function recordPromptUse(instruction: string): string[] {
  const next = pushPromptHistory(readPromptHistory(), instruction);
  try {
    window.localStorage.setItem(PROMPT_HISTORY_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable; history just won't persist */
  }
  return next;
}

/** Locked reference guides （参考线锁定）: per board, this device.
 *  Keyed by board id so each project keeps its own lines. */

const lockedGuidesKey = (boardId: number) =>
  `canvas-locked-guides-${boardId}`;

export function readLockedGuides(boardId: number | null): LockedGuide[] {
  if (boardId == null) return [];
  try {
    return parseLockedGuides(
      window.localStorage.getItem(lockedGuidesKey(boardId)),
    );
  } catch {
    return [];
  }
}

export function writeLockedGuides(
  boardId: number | null,
  guides: LockedGuide[],
): void {
  if (boardId == null) return;
  try {
    if (guides.length === 0) {
      window.localStorage.removeItem(lockedGuidesKey(boardId));
    } else {
      window.localStorage.setItem(
        lockedGuidesKey(boardId),
        JSON.stringify(guides),
      );
    }
  } catch {
    /* storage unavailable; guides just won't persist */
  }
}

/** Generation presets + last seed （参数预设 / 种子复用）. */
const GEN_PRESETS_KEY = "canvas-gen-presets";
const LAST_SEED_KEY = "canvas-last-seed";

export function readGenPresets(): GenPreset[] {
  try {
    return parseGenPresets(window.localStorage.getItem(GEN_PRESETS_KEY));
  } catch {
    return [];
  }
}

export function saveGenPreset(preset: GenPreset): GenPreset[] {
  const next = upsertGenPreset(readGenPresets(), preset);
  try {
    window.localStorage.setItem(GEN_PRESETS_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable; preset just won't persist */
  }
  return next;
}

export function deleteGenPreset(name: string): GenPreset[] {
  const next = removeGenPreset(readGenPresets(), name);
  try {
    window.localStorage.setItem(GEN_PRESETS_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable */
  }
  return next;
}

export function readLastSeed(): string {
  try {
    return normalizeSeed(window.localStorage.getItem(LAST_SEED_KEY) ?? "");
  } catch {
    return "";
  }
}

export function writeLastSeed(seed: string): void {
  const normalized = normalizeSeed(seed);
  if (!normalized) return;
  try {
    window.localStorage.setItem(LAST_SEED_KEY, normalized);
  } catch {
    /* storage unavailable */
  }
}

/** Custom shortcuts + grid density + shot numbering + generation
 *  strength (v1.2.7): per-device, parsed defensively in their
 *  own lib modules. */
import {
gridDensityOf,
parseShortcuts,
type GridDensity,
type ShortcutBindings,
} from "./shortcuts";
import {
parseNumbering,
type ShotNumberingRule,
} from "./shot-numbering";
import {
normalizeGenStrength,
parseGenStrength,
type GenStrength,
} from "./gen-strength";

const SHORTCUTS_KEY = "canvas-shortcuts";
const GRID_DENSITY_KEY = "canvas-grid-density";
const NUMBERING_KEY = "canvas-shot-numbering";
const GEN_STRENGTH_KEY = "canvas-gen-strength";

export function readShortcuts(): ShortcutBindings {
  try {
    return parseShortcuts(window.localStorage.getItem(SHORTCUTS_KEY));
  } catch {
    return parseShortcuts(null);
  }
}

export function writeShortcuts(bindings: ShortcutBindings): void {
  try {
    window.localStorage.setItem(SHORTCUTS_KEY, JSON.stringify(bindings));
  } catch {
    /* storage unavailable; bindings just won't persist */
  }
}

export function readGridDensity(): GridDensity {
  try {
    return gridDensityOf(window.localStorage.getItem(GRID_DENSITY_KEY));
  } catch {
    return "standard";
  }
}

export function writeGridDensity(density: GridDensity): void {
  try {
    window.localStorage.setItem(GRID_DENSITY_KEY, density);
  } catch {
    /* storage unavailable */
  }
}

export function readNumberingRule(): ShotNumberingRule {
  try {
    return parseNumbering(window.localStorage.getItem(NUMBERING_KEY));
  } catch {
    return parseNumbering(null);
  }
}

export function writeNumberingRule(rule: ShotNumberingRule): void {
  try {
    window.localStorage.setItem(NUMBERING_KEY, JSON.stringify(rule));
  } catch {
    /* storage unavailable */
  }
}

export function readGenStrength(): GenStrength {
  try {
    return parseGenStrength(window.localStorage.getItem(GEN_STRENGTH_KEY));
  } catch {
    return parseGenStrength(null);
  }
}

export function writeGenStrength(strength: GenStrength): void {
  try {
    window.localStorage.setItem(
      GEN_STRENGTH_KEY,
      JSON.stringify(normalizeGenStrength(strength)),
    );
  } catch {
    /* storage unavailable */
  }
}

/** Canvas background + prompt favourites + export naming
 *  (v1.2.8): per-device, parsed defensively in their lib modules. */
import { canvasBgOf } from "./canvas-appearance";
import { parseArchivedBoards } from "./board-archive";
import { parseBackupReminderDays } from "./backup-reminder";
import {
parsePromptFavorites,
togglePromptFavorite,
} from "./prompt-history";
import { exportNamingOf, type ExportNamingKey } from "./export-naming";

const CANVAS_BG_KEY = "canvas-bg";
const PROMPT_FAVORITES_KEY = "canvas-prompt-favorites";
const EXPORT_NAMING_KEY = "canvas-export-naming";

export function readCanvasBg(): string {
  try {
    return canvasBgOf(window.localStorage.getItem(CANVAS_BG_KEY)).key;
  } catch {
    return "default";
  }
}

export function writeCanvasBg(key: string): void {
  try {
    window.localStorage.setItem(CANVAS_BG_KEY, canvasBgOf(key).key);
  } catch {
    /* storage unavailable; background just won't persist */
  }
}

export function readPromptFavorites(): string[] {
  try {
    return parsePromptFavorites(
      window.localStorage.getItem(PROMPT_FAVORITES_KEY),
    );
  } catch {
    return [];
  }
}

export function togglePromptFavoriteStored(instruction: string): string[] {
  const next = togglePromptFavorite(readPromptFavorites(), instruction);
  try {
    window.localStorage.setItem(PROMPT_FAVORITES_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable; favourite just won't persist */
  }
  return next;
}

/** Chat template library （对话模板收藏/最近， v1.4.1): template ids
 *  only, parsed against the catalogue in chat-templates.ts. */
import {
parseTemplateIds,
pushTemplateRecent,
toggleTemplateFavorite,
} from "./chat-templates";

const CHAT_TEMPLATE_FAVORITES_KEY = "canvas-chat-template-favorites";
const CHAT_TEMPLATE_RECENTS_KEY = "canvas-chat-template-recents";

export function readChatTemplateFavorites(): string[] {
  try {
    return parseTemplateIds(
      window.localStorage.getItem(CHAT_TEMPLATE_FAVORITES_KEY),
    );
  } catch {
    return [];
  }
}

export function toggleChatTemplateFavoriteStored(id: string): string[] {
  const next = toggleTemplateFavorite(readChatTemplateFavorites(), id);
  try {
    window.localStorage.setItem(
      CHAT_TEMPLATE_FAVORITES_KEY,
      JSON.stringify(next),
    );
  } catch {
    /* storage unavailable; favourite just won't persist */
  }
  return next;
}

export function readChatTemplateRecents(): string[] {
  try {
    return parseTemplateIds(
      window.localStorage.getItem(CHAT_TEMPLATE_RECENTS_KEY),
    );
  } catch {
    return [];
  }
}

export function recordChatTemplateUse(id: string): string[] {
  const next = pushTemplateRecent(readChatTemplateRecents(), id);
  try {
    window.localStorage.setItem(
      CHAT_TEMPLATE_RECENTS_KEY,
      JSON.stringify(next),
    );
  } catch {
    /* storage unavailable; recents just won't persist */
  }
  return next;
}

export function readExportNaming(): ExportNamingKey {
  try {
    return exportNamingOf(window.localStorage.getItem(EXPORT_NAMING_KEY));
  } catch {
    return exportNamingOf(null);
  }
}

export function writeExportNaming(rule: ExportNamingKey): void {
  try {
    window.localStorage.setItem(EXPORT_NAMING_KEY, exportNamingOf(rule));
  } catch {
    /* storage unavailable */
  }
}

/** Smart-cover choice （智能封面， v1.2.9): the card the user picked
 *  as this project's cover, per device and per board. */
const BOARD_COVER_KEY = "canvas-board-cover";

export function readBoardCover(boardId: number | null): number | null {
  if (boardId == null) return null;
  try {
    const raw = window.localStorage.getItem(BOARD_COVER_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") {
      const value = (parsed as Record<string, unknown>)[String(boardId)];
      return typeof value === "number" && value > 0 ? value : null;
    }
  } catch {
    /* storage unavailable */
  }
  return null;
}

export function writeBoardCover(boardId: number | null, nodeId: number): void {
  if (boardId == null) return;
  try {
    const raw = window.localStorage.getItem(BOARD_COVER_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    const map =
      parsed && typeof parsed === "object"
        ? (parsed as Record<string, unknown>)
        : {};
    map[String(boardId)] = nodeId;
    window.localStorage.setItem(BOARD_COVER_KEY, JSON.stringify(map));
  } catch {
    /* storage unavailable; cover just won't persist */
  }
}

/** Project archive （项目归档， v1.3.0): archived board ids, per device. */
const ARCHIVED_BOARDS_KEY = "canvas-archived-boards";

export function readArchivedBoards(): number[] {
  try {
    return parseArchivedBoards(window.localStorage.getItem(ARCHIVED_BOARDS_KEY));
  } catch {
    return [];
  }
}

export function writeArchivedBoards(ids: number[]): void {
  try {
    window.localStorage.setItem(ARCHIVED_BOARDS_KEY, JSON.stringify(ids));
  } catch {
    /* storage unavailable; archive just won't persist */
  }
}

/** Backup reminder （备份提醒， v1.3.0): interval days + snooze. */
const BACKUP_REMINDER_KEY = "canvas-backup-reminder-days";
const BACKUP_SNOOZE_KEY = "canvas-backup-reminder-snooze";

export function readBackupReminderDays(): number {
  try {
    return parseBackupReminderDays(
      window.localStorage.getItem(BACKUP_REMINDER_KEY),
    );
  } catch {
    return parseBackupReminderDays(null);
  }
}

export function writeBackupReminderDays(days: number): void {
  try {
    window.localStorage.setItem(BACKUP_REMINDER_KEY, String(days));
  } catch {
    /* storage unavailable */
  }
}

export function readBackupSnoozeUntil(): number {
  try {
    const value = Number(window.localStorage.getItem(BACKUP_SNOOZE_KEY));
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function writeBackupSnoozeUntil(until: number): void {
  try {
    window.localStorage.setItem(BACKUP_SNOOZE_KEY, String(until));
  } catch {
    /* storage unavailable */
  }
}

/** Card reminder snooze （卡片提醒， v1.3.1): local date key through
 *  which the overdue/today banner stays quiet. */
const CARD_REMINDER_SNOOZE_KEY = "canvas-card-reminder-snooze";

export function readCardReminderSnooze(): string {
  try {
    return window.localStorage.getItem(CARD_REMINDER_SNOOZE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function writeCardReminderSnooze(dayKey: string): void {
  try {
    window.localStorage.setItem(CARD_REMINDER_SNOOZE_KEY, dayKey);
  } catch {
    /* storage unavailable */
  }
}
