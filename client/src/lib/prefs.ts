// Per-device preferences in localStorage. The canvas runs in a
// sandboxed iframe on phones, where touching localStorage can throw
// a SecurityError — remembering is a nicety, never a render blocker.
// All storage access goes through the four helpers below; every
// preference is a one-liner on top of them plus its lib parser.
import { clamp } from "./primitives";
import { rememberedGap } from "./layout-smart";
import { INSPECTOR_DEFAULT_W, INSPECTOR_MAX_W, INSPECTOR_MIN_W } from "./constants";
import {
  parsePromptFavorites,
  parsePromptHistory,
  pushPromptHistory,
  togglePromptFavorite,
} from "./prompt-history";
import { parseLockedGuides, type LockedGuide } from "./canvas-groups";
import {
  normalizeSeed,
  parseGenPresets,
  removeGenPreset,
  upsertGenPreset,
  type GenPreset,
} from "./generation-presets";
import {
  gridDensityOf,
  parseShortcuts,
  type GridDensity,
  type ShortcutBindings,
} from "./shortcuts";
import { parseNumbering, type ShotNumberingRule } from "./shot-numbering";
import {
  normalizeGenStrength,
  parseGenStrength,
  type GenStrength,
} from "./gen-strength";
import { canvasBgOf } from "./canvas-appearance";
import { parseArchivedBoards } from "./board-archive";
import { parseBackupReminderDays } from "./backup-reminder";
import { exportNamingOf, type ExportNamingKey } from "./export-naming";
import {
  parseTemplateIds,
  pushTemplateRecent,
  toggleTemplateFavorite,
} from "./chat-templates";

export { INSPECTOR_DEFAULT_W, INSPECTOR_MAX_W, INSPECTOR_MIN_W };

/** Raw read; null when absent or storage is unavailable. */
export function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Raw write; silently dropped when storage is unavailable. */
export function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage unavailable in this shell; the canvas still works */
  }
}

function safeRemove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* storage unavailable */
  }
}

/** JSON read; null when absent, unavailable or unparseable. */
export function readJson(key: string): unknown {
  const raw = safeGet(key);
  if (raw == null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

/** JSON write via safeSet. */
export function writeJson(key: string, value: unknown): void {
  safeSet(key, JSON.stringify(value));
}

export function readSavedBoardId(): number | null {
  const saved = Number(safeGet("canvas-board-id"));
  return Number.isFinite(saved) && saved > 0 ? saved : null;
}

export function writeSavedBoardId(id: number): void {
  safeSet("canvas-board-id", String(id));
}

/** Docked inspector width: drag-resizable, remembered per device. */
export function readSavedInspectorWidth(): number {
  const saved = Number(safeGet("canvas-inspector-width"));
  return Number.isFinite(saved) && saved > 0
    ? clamp(saved, INSPECTOR_MIN_W, INSPECTOR_MAX_W)
    : INSPECTOR_DEFAULT_W;
}

export function writeSavedInspectorWidth(w: number): void {
  safeSet("canvas-inspector-width", String(Math.round(w)));
}

/** Snap-spacing memory: the gaps a drag snapped to, most recent
 *  last, capped at 12. The median becomes the preferred snap
 *  candidate and the default align gap on this device. */
const GAP_HISTORY_KEY = "canvas-gap-history";

export function readGapHistory(): number[] {
  const parsed = readJson(GAP_HISTORY_KEY);
  return Array.isArray(parsed)
    ? parsed.filter(
        (g): g is number =>
          typeof g === "number" && Number.isFinite(g) && g >= 4 && g <= 128,
      )
    : [];
}

export function recordGapUse(gap: number): void {
  if (!Number.isFinite(gap) || gap < 4 || gap > 128) return;
  writeJson(GAP_HISTORY_KEY, [...readGapHistory(), Math.round(gap)].slice(-12));
}

/** This device's remembered gap (24 until the user snaps a few). */
export function preferredGap(): number {
  return rememberedGap(readGapHistory());
}

/** Prompt history: instructions the user generated with on this
 *  device, most recent first (see prompt-history.ts). */
const PROMPT_HISTORY_KEY = "canvas-prompt-history";

export function readPromptHistory(): string[] {
  return parsePromptHistory(safeGet(PROMPT_HISTORY_KEY));
}

export function recordPromptUse(instruction: string): string[] {
  const next = pushPromptHistory(readPromptHistory(), instruction);
  writeJson(PROMPT_HISTORY_KEY, next);
  return next;
}

/** Locked reference guides: per board, this device. Keyed by
 *  board id so each project keeps its own lines. */
const lockedGuidesKey = (boardId: number) => `canvas-locked-guides-${boardId}`;

export function readLockedGuides(boardId: number | null): LockedGuide[] {
  if (boardId == null) return [];
  return parseLockedGuides(safeGet(lockedGuidesKey(boardId)));
}

export function writeLockedGuides(
  boardId: number | null,
  guides: LockedGuide[],
): void {
  if (boardId == null) return;
  if (guides.length === 0) safeRemove(lockedGuidesKey(boardId));
  else writeJson(lockedGuidesKey(boardId), guides);
}

/** Generation presets + last seed. */
const GEN_PRESETS_KEY = "canvas-gen-presets";
const LAST_SEED_KEY = "canvas-last-seed";

export function readGenPresets(): GenPreset[] {
  return parseGenPresets(safeGet(GEN_PRESETS_KEY));
}

export function saveGenPreset(preset: GenPreset): GenPreset[] {
  const next = upsertGenPreset(readGenPresets(), preset);
  writeJson(GEN_PRESETS_KEY, next);
  return next;
}

export function deleteGenPreset(name: string): GenPreset[] {
  const next = removeGenPreset(readGenPresets(), name);
  writeJson(GEN_PRESETS_KEY, next);
  return next;
}

export function readLastSeed(): string {
  return normalizeSeed(safeGet(LAST_SEED_KEY) ?? "");
}

export function writeLastSeed(seed: string): void {
  const normalized = normalizeSeed(seed);
  if (normalized) safeSet(LAST_SEED_KEY, normalized);
}

/** Custom shortcuts + grid density + shot numbering + generation
 *  strength: per-device, parsed defensively in their lib modules. */
const SHORTCUTS_KEY = "canvas-shortcuts";
const GRID_DENSITY_KEY = "canvas-grid-density";
const NUMBERING_KEY = "canvas-shot-numbering";
const GEN_STRENGTH_KEY = "canvas-gen-strength";

export function readShortcuts(): ShortcutBindings {
  return parseShortcuts(safeGet(SHORTCUTS_KEY));
}

export function writeShortcuts(bindings: ShortcutBindings): void {
  writeJson(SHORTCUTS_KEY, bindings);
}

export function readGridDensity(): GridDensity {
  return gridDensityOf(safeGet(GRID_DENSITY_KEY));
}

export function writeGridDensity(density: GridDensity): void {
  safeSet(GRID_DENSITY_KEY, density);
}

export function readNumberingRule(): ShotNumberingRule {
  return parseNumbering(safeGet(NUMBERING_KEY));
}

export function writeNumberingRule(rule: ShotNumberingRule): void {
  writeJson(NUMBERING_KEY, rule);
}

export function readGenStrength(): GenStrength {
  return parseGenStrength(safeGet(GEN_STRENGTH_KEY));
}

export function writeGenStrength(strength: GenStrength): void {
  writeJson(GEN_STRENGTH_KEY, normalizeGenStrength(strength));
}

/** Canvas background + prompt favourites + export naming:
 *  per-device, parsed defensively in their lib modules. */
const CANVAS_BG_KEY = "canvas-bg";
const PROMPT_FAVORITES_KEY = "canvas-prompt-favorites";
const EXPORT_NAMING_KEY = "canvas-export-naming";

export function readCanvasBg(): string {
  return canvasBgOf(safeGet(CANVAS_BG_KEY)).key;
}

export function writeCanvasBg(key: string): void {
  safeSet(CANVAS_BG_KEY, canvasBgOf(key).key);
}

export function readPromptFavorites(): string[] {
  return parsePromptFavorites(safeGet(PROMPT_FAVORITES_KEY));
}

export function togglePromptFavoriteStored(instruction: string): string[] {
  const next = togglePromptFavorite(readPromptFavorites(), instruction);
  writeJson(PROMPT_FAVORITES_KEY, next);
  return next;
}

/** Chat template library (favourites/recents): template ids only,
 *  parsed against the catalogue in chat-templates.ts. */
const CHAT_TEMPLATE_FAVORITES_KEY = "canvas-chat-template-favorites";
const CHAT_TEMPLATE_RECENTS_KEY = "canvas-chat-template-recents";

export function readChatTemplateFavorites(): string[] {
  return parseTemplateIds(safeGet(CHAT_TEMPLATE_FAVORITES_KEY));
}

export function toggleChatTemplateFavoriteStored(id: string): string[] {
  const next = toggleTemplateFavorite(readChatTemplateFavorites(), id);
  writeJson(CHAT_TEMPLATE_FAVORITES_KEY, next);
  return next;
}

export function readChatTemplateRecents(): string[] {
  return parseTemplateIds(safeGet(CHAT_TEMPLATE_RECENTS_KEY));
}

export function recordChatTemplateUse(id: string): string[] {
  const next = pushTemplateRecent(readChatTemplateRecents(), id);
  writeJson(CHAT_TEMPLATE_RECENTS_KEY, next);
  return next;
}

export function readExportNaming(): ExportNamingKey {
  return exportNamingOf(safeGet(EXPORT_NAMING_KEY));
}

export function writeExportNaming(rule: ExportNamingKey): void {
  safeSet(EXPORT_NAMING_KEY, exportNamingOf(rule));
}

/** Smart-cover choice: the card the user picked as this project's
 *  cover, per device and per board. */
const BOARD_COVER_KEY = "canvas-board-cover";

export function readBoardCover(boardId: number | null): number | null {
  if (boardId == null) return null;
  const parsed = readJson(BOARD_COVER_KEY);
  if (parsed && typeof parsed === "object") {
    const value = (parsed as Record<string, unknown>)[String(boardId)];
    return typeof value === "number" && value > 0 ? value : null;
  }
  return null;
}

export function writeBoardCover(boardId: number | null, nodeId: number): void {
  if (boardId == null) return;
  const parsed = readJson(BOARD_COVER_KEY);
  const map =
    parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : {};
  map[String(boardId)] = nodeId;
  writeJson(BOARD_COVER_KEY, map);
}

/** Project archive: archived board ids, per device. */
const ARCHIVED_BOARDS_KEY = "canvas-archived-boards";

export function readArchivedBoards(): number[] {
  return parseArchivedBoards(safeGet(ARCHIVED_BOARDS_KEY));
}

export function writeArchivedBoards(ids: number[]): void {
  writeJson(ARCHIVED_BOARDS_KEY, ids);
}

/** Backup reminder: interval days + snooze. */
const BACKUP_REMINDER_KEY = "canvas-backup-reminder-days";
const BACKUP_SNOOZE_KEY = "canvas-backup-reminder-snooze";

export function readBackupReminderDays(): number {
  return parseBackupReminderDays(safeGet(BACKUP_REMINDER_KEY));
}

export function writeBackupReminderDays(days: number): void {
  safeSet(BACKUP_REMINDER_KEY, String(days));
}

export function readBackupSnoozeUntil(): number {
  const value = Number(safeGet(BACKUP_SNOOZE_KEY));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function writeBackupSnoozeUntil(until: number): void {
  safeSet(BACKUP_SNOOZE_KEY, String(until));
}

/** Card reminder snooze: local date key through which the
 *  overdue/today banner stays quiet. */
const CARD_REMINDER_SNOOZE_KEY = "canvas-card-reminder-snooze";

export function readCardReminderSnooze(): string {
  return safeGet(CARD_REMINDER_SNOOZE_KEY) ?? "";
}

export function writeCardReminderSnooze(dayKey: string): void {
  safeSet(CARD_REMINDER_SNOOZE_KEY, dayKey);
}

/** Theme / minimap / smooth mode / auto-backup (review item
 *  89): these four used to read/write localStorage directly in
 *  useCanvasUiState (and main.tsx re-parsed the theme key), so
 *  the "all storage goes through prefs" claim was false. One
 *  parser per key now; semantics unchanged (light only when the
 *  stored value says so, minimap on unless "off", smooth on
 *  only when "1"). */
export type ThemePref = "dark" | "light";

export function readTheme(): ThemePref {
  return safeGet("canvas-theme") === "light" ? "light" : "dark";
}

export function writeTheme(theme: ThemePref): void {
  safeSet("canvas-theme", theme);
}

export function readMinimap(): boolean {
  return safeGet("canvas-minimap") !== "off";
}

export function writeMinimap(on: boolean): void {
  safeSet("canvas-minimap", on ? "on" : "off");
}

export function readSmoothMode(): boolean {
  return safeGet("canvas-smooth-mode") === "1";
}

export function writeSmoothMode(on: boolean): void {
  safeSet("canvas-smooth-mode", on ? "1" : "0");
}

export interface AutoBackupPrefs {
  enabled: boolean;
  intervalMin: number;
  /** Last SUCCESSFUL backup time; failures never move it. */
  lastAt: number;
  /** Board-state key of the last successful backup. */
  lastKey: string;
  /** Last attempt (success or failure) — retry throttle. */
  lastAttemptAt?: number;
  /** Last failed attempt; > lastAt means "failed, will retry". */
  lastErrorAt?: number;
}

export function readAutoBackup(): AutoBackupPrefs {
  const parsed = readJson("canvas-auto-backup") as
    | Partial<AutoBackupPrefs>
    | null;
  if (parsed && typeof parsed === "object") {
    return {
      enabled: parsed.enabled ?? true,
      intervalMin: parsed.intervalMin ?? 30,
      lastAt: parsed.lastAt ?? Date.now(),
      lastKey: parsed.lastKey ?? "",
      lastAttemptAt: parsed.lastAttemptAt ?? 0,
      lastErrorAt: parsed.lastErrorAt ?? 0,
    };
  }
  return {
    enabled: true,
    intervalMin: 30,
    lastAt: Date.now(),
    lastKey: "",
    lastAttemptAt: 0,
    lastErrorAt: 0,
  };
}

export function writeAutoBackup(next: AutoBackupPrefs): void {
  writeJson("canvas-auto-backup", next);
}

export {
  isStringRecord,
  stringRecordOf,
  parseInspectorDraft,
  parseOfflineCache,
  type InspectorDraft,
  type OfflineCache,
} from "./prefs-payloads";
