// Centralised constants （常量集中): every cap / limit /

/** Generation parameter presets kept per device. */
export const GEN_PRESETS_CAP = 12;
/** Prompt-history entries kept per device. */
export const PROMPT_HISTORY_CAP = 12;
/** Favourite prompt entries kept per device (never auto-evicted
 *  by history; only the user's own star toggles change them). */
export const PROMPT_FAVORITES_CAP = 24;
/** Locked reference guides kept per board. */
export const LOCKED_GUIDES_CAP = 24;
/** Overlay layers a single card may carry. */
export const MAX_OVERLAY_LAYERS = 12;
/** Decoded-image cache entries before LRU eviction. */
export const DECODE_CACHE_CAP = 160;
/** Recent-search entries in the command palette. */
export const RECENT_SEARCH_CAP = 8;
/** Recent-command entries in the command palette. */
export const RECENT_COMMAND_CAP = 6;
/** Files accepted in one batch import. */
export const IMPORT_BATCH_CAP = 60;
/** Offline edit queue entries before the oldest are dropped. */
export const OFFLINE_QUEUE_CAP = 200;
/** Automatic retries for a transient generation failure. */
export const MAX_AUTO_RETRIES = 2;
/** Ops-log rows kept server-side (observability ring buffer). */
export const OPS_LOG_CAP = 100;
/** Milliseconds after which an action counts as slow. */
export const SLOW_OP_MS = 4000;
/** Client error reports sent per session at most. */
export const MAX_ERROR_REPORTS_PER_SESSION = 5;

/** Docked inspector width bounds (drag-resizable, remembered). */
export const INSPECTOR_MIN_W = 260;
export const INSPECTOR_MAX_W = 480;
export const INSPECTOR_DEFAULT_W = 320;

/** Duplicate-image detection: perceptual-hash distance at or below this is the same picture; up to NEAR is a
 *  near-duplicate worth surfacing (labelled, never silently merged). */
export const DUPLICATE_EXACT_DISTANCE = 4;
export const DUPLICATE_NEAR_DISTANCE = 8;
/** Hash bits in the average hash (8x8), for similarity percentages. */
export const AVERAGE_HASH_BITS = 64;

/** Batch variants: versions generated per selected card. */
export const BATCH_VARIANT_COUNT = 2;

/** Shared one-line notices: one source for copy several
 *  surfaces used to repeat verbatim (v1.7.19 dedup). */
export const EMPTY_CANVAS_EXPORT_NOTICE = "画布还是空的，先建一张卡再导出";
export const CONNECT_HINT_NOTICE = "再点一张卡片，就把它们连起来";
export const IMAGE_READ_FAILED = "图片读取失败，确认这张卡的图片能打开";
/** Suffix when a saved card could not be linked (v1.7.20 dedup). */
export const LINK_FAILED_SUFFIX = "，但连线没连上，可手动连";
export const PLACE_BACK_FAILED_NOTICE = "放回画布失败，请再试一次";
export const SET_FAILED_NOTICE = "设置失败，请再试一次";

/** App version, kept in sync with package.json / VERSION / CHANGELOG
 *  (the lumi-canvas repo mirrors these files on every release). */
export const APP_VERSION = "1.7.30";

/** One-line summary of this release, shown by 关于 / command palette.
 *  Kept beside APP_VERSION so a version bump updates both together. */
export const APP_RELEASE_NOTE =
  "图层键盘：Ctrl+] 上移、Ctrl+[ 下移，加 Shift 到最上/最下";
