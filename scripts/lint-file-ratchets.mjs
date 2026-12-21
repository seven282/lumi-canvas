// File-size ratchets (split from lint.mjs, review #521/#522):
// caps only ever lowered; validation below rejects duplicate
// paths and entries for files that no longer exist, so a cap
// can never silently stop applying.
import { existsSync } from "node:fs";
import { join } from "node:path";

// File-size ratchets: only ever lowered. App/composition and the
// split modules stay split; new code goes in a new module.
/** @type {[string,number][]} */ export const RATCHETS = [ // review 163: explicit ratchets for >550 + split files first
  ["client/src/lib/canvas-png.ts", 505], ["client/src/lib/image-tools.ts", 429], // review #349 split ["server/src/core.ts", 525],
  ["client/src/components/canvas/cards/CardTopBar.tsx", 389], ["client/src/hooks/useImageEditorSave.ts", 145],
  ["client/src/hooks/useImportFile.ts", 140], ["client/src/hooks/useGenPresets.ts", 75],
  ["server/src/actions/nodes-edges.ts", 147], ["server/src/actions/generation-place.ts", 232], // v1.6.48 rev/source guards
  ["server/src/actions/ops-trash.ts", 335], ["client/src/lib/ai-chat-note.ts", 62], // v1.6.48 restore guard
  ["client/src/App.tsx", 376], // v1.6.17 useAppReminders split
  ["client/src/hooks/useAppReminders.ts", 60], // v1.6.17
  ["client/src/lib/ui-design.ts", 269], // v1.3.9 ui-components split
  ["client/src/lib/ui-design-export.ts", 520], // v1.6.44 ratchet to measured (wc 578, lint counts split)
  ["client/src/lib/layout-smart.ts", 237],
  ["client/src/lib/primitives.ts", 135], // #350 core.ts deleted; stripLeadingTitle/contrastRatio merged here
  ["client/src/lib/card-layers.ts", 462],
  ["client/src/lib/ui-critique.ts", 274],
  ["client/src/lib/edge-routing.ts", 122],
  ["client/src/lib/prompt-history.ts", 125], // v1.2.8 favourites
  ["client/src/lib/selection-stats.ts", 72],
  ["client/src/lib/cutout.ts", 486],
  ["client/src/lib/search-index.ts", 263], // v1.2.7 colour filter
  ["client/src/lib/canvas-groups.ts", 162],
  ["client/src/lib/generation-presets.ts", 183], // v1.2.8 preset compare
  ["client/src/lib/collections.ts", 111],
  ["client/src/lib/voice-align.ts", 115],
  ["client/src/lib/ui-font.ts", 103],
  ["client/src/components/canvas/NodeCard.tsx", 353],
  ["client/src/components/panels/Inspector.tsx", 432],
  ["client/src/components/panels/AiPanels.tsx", 506], // review 163 useGenPresets split (was 545)
  ["client/src/components/panels/AiChatComposer.tsx", 515],
  ["client/src/components/panels/UiDesign.tsx", 562], // v1.6.44 ratchet to measured (wc 561)
  ["client/src/components/panels/UiPreview.tsx", 194],
  ["client/src/components/panels/UiGenerate.tsx", 263],
  ["client/src/components/panels/inspector/FieldRow.tsx", 78],
  ["client/src/lib/constants.ts", 79],
  ["client/src/lib/style-presets.ts", 95],
  ["client/src/lib/asset-compare.ts", 115],
  ["client/src/lib/video-rhythm.ts", 145],
  ["client/src/lib/video-edl.ts", 100], // v1.6.28 EDL export
  ["client/src/lib/ui-glyphs.ts", 119],
  ["client/src/lib/minimap.ts", 100],
  ["server/src/actions.ts", 40],
  // v1.2.5 splits + archived utils stay split.
  ["client/src/components/canvas/cards/CardLabel.tsx", 80],
  ["client/src/components/canvas/cards/CardPorts.tsx", 80],
  ["client/src/components/panels/GenerateExtras.tsx", 120],
  ["client/src/components/panels/UiChecklist.tsx", 84],
  ["client/src/lib/batch-edit.ts", 130],
  ["client/src/lib/prompt-template.ts", 108],
  ["client/src/lib/watermark.ts", 110],
  ["client/src/lib/ui-checklist.ts", 130],
  ["client/src/lib/music-suggest.ts", 102],
  ["server/src/actions/bookmarks.ts", 140],
  ["server/src/actions/library.ts", 450],
  // v1.2.7 splits + new pure modules stay split.
  ["client/src/components/chrome/ShortcutPanel.tsx", 161],
  ["client/src/components/chrome/TailOverlays.tsx", 190],
  ["client/src/components/panels/GenerateStrength.tsx", 110],
  ["client/src/components/panels/PngExportExtras.tsx", 129],
  ["client/src/components/panels/PngExportDialog.tsx", 426], // v1.3.9 usePngExport split
  ["client/src/components/panels/UiExportTab.tsx", 60],
  ["client/src/lib/shortcuts.ts", 150],
  ["client/src/lib/gen-strength.ts", 145],
  ["client/src/lib/image-format.ts", 90],
  ["client/src/lib/shot-numbering.ts", 90],
  ["client/src/lib/ui-grid.ts", 120],
  ["client/src/lib/ui-docs.ts", 100],
  // v1.2.8 splits + domain modules stay split; caps tightened.
  ["client/src/components/panels/GenerateDialogs.tsx", 470], // v1.3.2 BatchEditDialog split
  ["client/src/components/panels/AssetPanels.tsx", 567], // v1.6.44 ratchet to measured (wc 571)
  ["client/src/components/panels/TimelinePanel.tsx", 309],
  ["client/src/components/panels/StoryProjectDialog.tsx", 130],
  ["client/src/components/panels/GenerateFavorites.tsx", 159],
  ["client/src/components/panels/AssetInsights.tsx", 110],
  ["client/src/components/panels/UiSafeArea.tsx", 125],
  ["client/src/components/panels/TimelineInsights.tsx", 150],
  ["client/src/components/chrome/CanvasAppearanceControls.tsx", 75],
  ["client/src/lib/canvas-appearance.ts", 95],
  ["client/src/lib/asset-insights.ts", 140],
  ["client/src/lib/ui-safe-area.ts", 100],
  ["client/src/lib/emotion-curve.ts", 120],
  ["client/src/lib/export-naming.ts", 60],
  // v1.2.9 splits + domain modules stay split.
  ["client/src/components/panels/BookmarkMenu.tsx", 187],
  ["client/src/components/panels/AssetHealth.tsx", 168],
  ["client/src/components/panels/PromptScore.tsx", 45],
  ["client/src/components/panels/UiStateMatrix.tsx", 75],
  ["client/src/components/panels/TimelineDialogue.tsx", 135],
  ["client/src/components/chrome/PresentationBar.tsx", 93],
  ["client/src/lib/card-status.ts", 95],
  ["client/src/lib/presentation.ts", 70],
  ["client/src/lib/prompt-score.ts", 124],
  ["client/src/lib/gen-size.ts", 60],
  ["client/src/lib/project-health.ts", 140],
  ["client/src/lib/ui-state-matrix.ts", 160],
  ["client/src/lib/dialogue-stats.ts", 90],
  ["client/src/lib/shot-list-print.ts", 95],
  ["server/src/validation.ts", 60],
  ["client/src/components/panels/GenerateReference.tsx", 45],
  ["client/src/components/panels/UiPreflight.tsx", 45],
  // v1.3.0 splits + domain modules stay split.
  ["client/src/components/chrome/KanbanBoard.tsx", 179],
  ["client/src/components/panels/PromptAbTest.tsx", 94],
  ["client/src/components/panels/UiUsageStats.tsx", 60],
  ["client/src/components/panels/TimelineDeps.tsx", 161],
  ["client/src/components/panels/UiTokensTab.tsx", 175],
  ["client/src/hooks/usePresentation.ts", 65],
  ["client/src/lib/card-due.ts", 145],
  ["client/src/lib/kanban.ts", 109],
  ["client/src/lib/prompt-ab.ts", 104],
  ["client/src/lib/outpaint.ts", 95],
  ["client/src/lib/board-archive.ts", 79],
  ["client/src/lib/backup-reminder.ts", 75],
  ["client/src/lib/ui-usage.ts", 90],
  ["client/src/lib/ui-tokens-export.ts", 100],
  ["client/src/lib/shot-deps.ts", 140],
  ["client/src/lib/final-checklist.ts", 130],
  ["client/src/components/panels/BoardMenu.tsx", 395],
  ["client/src/components/panels/DataPanel.tsx", 438],
  ["client/src/components/chrome/ContextMenu.tsx", 478],
  ["client/src/components/chrome/MultiSelectBar.tsx", 381], // v1.3.2 batch groups split
  ["client/src/components/chrome/TopBar.tsx", 230], // v1.6.35 actions/props split (was 275)
  ["client/src/components/chrome/TopBarActions.tsx", 150], ["client/src/components/chrome/TopBarProps.ts", 134],
  ["client/src/components/chrome/CanvasBanners.tsx", 165], // v1.3.1 card reminder banner
  ["client/src/hooks/useGenerationQueue.ts", 220], // v1.3.2 useBatchGeneration split
  ["client/src/hooks/useSelectionActions.ts", 308],
  // v1.3.1 splits + domain modules stay split.
  ["client/src/components/chrome/CalendarBoard.tsx", 177],
  ["client/src/components/chrome/BatchWatermarkDialog.tsx", 110],
  ["client/src/components/chrome/BoardDialogs.tsx", 70],
  ["client/src/components/chrome/TopBarViewMenu.tsx", 74],
  ["client/src/components/panels/PromptVersionCompare.tsx", 90],
  ["client/src/components/panels/UiFlowCheck.tsx", 120],
  ["client/src/components/panels/TimelineVoice.tsx", 125],
  ["client/src/components/panels/GenerationHistory.tsx", 237],
  ["client/src/lib/card-calendar.ts", 145],
  ["client/src/lib/prompt-versions.ts", 100],
  ["client/src/lib/style-transfer.ts", 70],
  ["client/src/lib/search-suggest.ts", 134],
  ["client/src/lib/batch-watermark.ts", 119],
  ["client/src/lib/ui-flow.ts", 145],
  ["client/src/lib/shot-duration.ts", 85],
  ["client/src/lib/voice-script.ts", 100],
  // v1.3.2 splits + domain modules stay split.
  ["client/src/components/chrome/GanttBoard.tsx", 285], // v1.3.3 critical path + milestones
  ["client/src/components/chrome/MultiSelectBatchGroups.tsx", 65],
  ["client/src/components/panels/BatchEditDialog.tsx", 280], // v1.4.6 extend/AI-rename wiring, sections split to BatchEditExtras
  ["client/src/components/panels/PromptTranslate.tsx", 110],
  ["client/src/components/panels/UiVariantMatrix.tsx", 60],
  ["client/src/components/panels/UiReviewBar.tsx", 120],
  ["client/src/components/panels/TimelineCheck.tsx", 211],
  ["client/src/lib/card-gantt.ts", 155],
  ["client/src/lib/card-deps.ts", 108],
  ["client/src/lib/prompt-translate.ts", 60],
  ["client/src/lib/style-unify.ts", 55],
  ["client/src/lib/smart-name.ts", 130],
  ["client/src/lib/project-templates.ts", 30],
  ["client/src/lib/ui-variant-matrix.ts", 70],
  ["client/src/lib/ui-review.ts", 105],
  ["client/src/lib/shot-check.ts", 130],
  ["client/src/lib/subtitle-timing.ts", 65],
  ["server/src/project-templates.ts", 140],
  ["client/src/hooks/useBatchGeneration.ts", 135],
  // v1.3.3 review splits: the four largest files under 800 lines.
  ["client/src/components/panels/ImageEditor.tsx", 449], // v1.3.9 text-panel split
  ["client/src/components/panels/CutoutSlider.tsx", 50],
  ["client/src/components/chrome/TopBarExportMenu.tsx", 420],
  ["client/src/components/chrome/TopBarMoreMenu.tsx", 332],
  ["client/src/hooks/useExports.ts", 490], // review 163 useImportFile split (was 590)
  ["client/src/hooks/useAutoBackup.ts", 105], ["client/src/lib/prefs-payloads.ts", 209],
  ["client/src/hooks/useExportDocs.ts", 340],
  ["client/src/hooks/useExportCode.ts", 185],
  ["client/src/hooks/useBoardActions.ts", 40],
  ["client/src/hooks/useBoardMutations.ts", 382],
  ["client/src/hooks/useBoardLayout.ts", 300],
  ["client/src/hooks/useBoardFocus.ts", 319],
  ["client/src/hooks/useImageEditor.ts", 542], // review 163 useImageEditorSave split (was 600)
  ["client/src/lib/card-critical.ts", 138],
  // v1.3.4 review splits: every file under 800 lines, new modules
  // ratcheted at birth so the split cannot regrow.
  ["client/src/hooks/useCanvasPointer.ts", 564], // review 163 ratchet down (measured 595)
  ["client/src/hooks/useCanvasZoom.ts", 75],
  ["client/src/hooks/useUiDesignEditor.ts", 250],
  ["client/src/lib/canvas-snap.ts", 180],
  ["client/src/lib/zip.ts", 100],
  ["client/src/lib/ui-design-io.ts", 140],
  ["client/src/lib/prompt-structured.ts", 85],
  ["client/src/lib/smart-album.ts", 87],
  ["client/src/components/panels/LibraryPanel.tsx", 231],
  ["client/src/components/panels/LayerSwatches.tsx", 90],
  ["client/src/components/panels/LayersPanel.tsx", 326], // v1.3.9 LayerEditor split
  ["client/src/components/panels/PromptStructured.tsx", 55],
  ["client/src/components/panels/SmartAlbumGrid.tsx", 80],
  ["server/src/shared.ts", 165], // v1.3.9 shared-generation split
  ["server/src/shared-ops.ts", 118], ["server/src/shared-ops-record.ts", 79], // review14 ops split
  // v1.3.9 review splits: the ten >700-line files split under the
  // new 700 cap; new modules ratcheted at birth.
  ["client/src/lib/reliability.ts", 398],
  ["client/src/lib/ui-components.ts", 380],
  ["server/src/shared-generation.ts", 250],
  ["client/src/components/panels/AnimSections.tsx", 420],
  ["client/src/components/panels/AnimLottieSections.tsx", 280],
  ["client/src/hooks/usePngExport.ts", 367],
  ["client/src/components/panels/ImageTextPanel.tsx", 262],
  ["client/src/components/panels/LayerEditor.tsx", 364],
  ["client/src/components/panels/UiDesignLeftPanel.tsx", 140],
  ["client/src/components/chrome/CanvasWorld.tsx", 450],
  ["client/src/components/chrome/CanvasEdgeLayer.tsx", 245],
  // v1.3.9 features: reference annotations + batch compress.
  ["client/src/lib/reference-annotations.ts", 135],
  ["client/src/lib/batch-compress.ts", 215],
  ["client/src/components/chrome/BatchCompressDialog.tsx", 145],
  // v1.4.0 review splits + features: 600 cap, new modules ratcheted.
  ["client/src/lib/anim-encode.ts", 245],
  ["client/src/lib/video-audio.ts", 155],
  ["client/src/lib/ui-critique-fix.ts", 349],
  ["client/src/lib/kind-meta-adapter.tsx", 295],
  ["client/src/lib/brush-paint.ts", 40],
  ["client/src/lib/perf-profile.ts", 75],
  ["client/src/components/panels/CardTemplatesPanel.tsx", 235],
  ["client/src/components/panels/TimelinePreview.tsx", 178],
  ["client/src/components/panels/OpsTab.tsx", 380],
  ["client/src/components/panels/AssetRow.tsx", 135],
  ["client/src/components/panels/UiDesignAiTab.tsx", 70],
  ["client/src/components/panels/AiChatResult.tsx", 160],
  ["client/src/components/canvas/cards/CardTopBarProps.ts", 55],
  ["server/src/actions/ai-ui.ts", 240],
  ["server/src/generation-stats.ts", 76],
  ["client/src/hooks/useCanvasPointerAux.ts", 276],
  // v1.4.1 chat template library: catalogue + panel module ratcheted.
  ["client/src/lib/chat-templates.ts", 118],
  // v1.4.2 Lottie playback policy: pure lib + wiring hook.
  ["client/src/lib/lottie-playback.ts", 100],
  ["client/src/hooks/useLottiePlayback.ts", 86],
  // v1.4.2 image refinement batch 1: pure lib + dialog.
  ["client/src/lib/image-refine.ts", 175],
  ["client/src/components/panels/ImageRefineDialog.tsx", 480],
  // v1.4.4 batch 2: subject bundles + @mention + style reference.
  ["client/src/lib/at-mention.ts", 95],
  ["client/src/lib/subject-asset.ts", 60],
  ["client/src/components/panels/MentionPicker.tsx", 105],
  ["client/src/components/panels/SubjectPanel.tsx", 150],
  ["client/src/hooks/useAtMention.ts", 85],
  ["server/src/actions/subject-assets.ts", 174],
  // v1.4.5 video batch splits + new modules stay split.
  ["client/src/lib/video-batch.ts", 153],
  ["client/src/lib/subtitle-align.ts", 90],
  ["client/src/components/panels/TextToFilmDialog.tsx", 125],
  ["client/src/components/panels/TimelineShotControls.tsx", 183],
  ["server/src/shared-style.ts", 55],
  // v1.4.6 batch 4: size extension + gen reuse + AI rename.
  ["client/src/lib/size-extend.ts", 153],
  ["client/src/lib/gen-reuse.ts", 60],
  ["server/src/ai-rename.ts", 85],
  ["client/src/components/panels/BatchEditExtras.tsx", 85],
  // v1.4.7 polish round: unified feedback rules stay a small lib.
  ["client/src/lib/polish.ts", 60],
  // v1.4.9 UI round + v1.5.0 task lists: new modules ratcheted.
  ["client/src/components/ui/DateField.tsx", 95],
  ["client/src/lib/task-list.ts", 70],
  // v1.6.26 bilingual UI: core + glossary parts stay split.
  ["client/src/lib/i18n.ts", 270],
  ["client/src/lib/i18n-dom.ts", 238], // v1.6.34 zh observer disconnect + attr guard (translateAttr split to i18n-attr.ts; observer state stays one module)
  ["client/src/components/chrome/TopBarLanguageMenu.tsx", 45],
  ["client/src/hooks/useLocale.ts", 20],
  ["client/src/components/panels/AiModelSettings.tsx", 532], // review 163 split, measured 531
  ["client/src/components/panels/AiModelPicker.tsx", 80], // review 163 split-out, measured 73
  ["client/src/lib/shell-layout.ts", 160], // v1.6.68 host-root scroll guard + chrome geometry
  ["client/src/components/chrome/AppShell.tsx", 431], ["server/src/board-capacity.ts", 261], ["server/src/board-cas.ts", 109], ["server/src/board-retention.ts", 123], ["server/src/board-blob-reclaim.ts", 162], ["server/src/board-guard.ts", 34], ["server/src/shared-snapshot.ts", 266], ["server/src/shared-trash.ts", 212], // #523/#546 splits
];
// v1.4.0: the review split list is done again at the tighter cap —
// every source file is under 600 lines (largest 599), so every
// directory cap is 600. A file that wants to grow past 600 splits
// into a new module.
/** @type {[string,number][]} */ export const DIR_CAPS = [
  ["client/src/components/", 600],
  ["client/src/hooks/", 600],
  ["client/src/lib/", 600],
  ["server/src/actions/", 600],
  ["server/src/", 600],
];

/** @param {string} root @param {(f:string,l:number,r:string,d:string)=>void} fail */
export function validateRatchets(root, fail) {
  const seen = new Set();
  for (const [file] of RATCHETS) {
    if (seen.has(file)) fail("scripts/lint-file-ratchets.mjs", 0, "ratchet-duplicate-path", `行数棘轮重复登记：${file}（find 只取首个，后登记的上限永不生效）`);
    seen.add(file);
    if (!existsSync(join(root, file))) fail("scripts/lint-file-ratchets.mjs", 0, "ratchet-missing-file", `行数棘轮登记了不存在的文件：${file}，删除失效条目`);
  }
}
