// Zero-dependency lint gate (v1.1.0 production engineering).
//
// Why not ESLint in CI: this repo's dependencies include file: paths
// (the Space SDK is not published to npm), so GitHub CI cannot
// `bun install` and therefore cannot run ESLint/Prettier binaries.
// The authoritative gate is this script — it runs anywhere with just
// Bun/Node, locally, in the pre-commit hook and in CI. Editor-side
// ESLint/Prettier configs (eslint.config.mjs / .prettierrc.json)
// mirror the same rules for developers who have the tools installed.
//
// Rules: no `any`, no ts-ignore/nocheck, no console/debugger, no
// eval/Function/dangerouslySetInnerHTML, no TODO/FIXME in src, no
// hard-coded secrets, every <img> has alt + decoding, icons only
// from lucide-react, no direct recharts/zod imports (z comes from
// the SDK), file-size ratchets so split modules cannot regrow,
// and a native-control ratchet (v1.6.22) so raw button/input/
// select/textarea outside components/ui can only shrink.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;

function walk(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : [rel];
  });
}

const srcFiles = [
  ...walk("client/src"),
  ...walk("server/src"),
].filter((f) => /\.(ts|tsx)$/.test(f));

const problems = [];
const fail = (file, line, rule, detail) =>
  problems.push(`${file}:${line} [${rule}] ${detail}`);

const BANNED = [
  [/:\s*any\b|as\s+any\b|<any>|\bany\[\]|Array<any>|Record<[^>]*,\s*any>/, "no-any", "禁止 any，用精确类型或 unknown + 收窄"],
  [/@ts-ignore|@ts-nocheck/, "no-ts-suppress", "禁止 @ts-ignore/@ts-nocheck"],
  [/\bconsole\.(log|debug|info|warn|error)\s*\(/, "no-console", "禁止 console，错误走运行状态日志（reportOps）"],
  [/\bdebugger\b/, "no-debugger", "禁止 debugger"],
  [/\beval\s*\(|new\s+Function\s*\(/, "no-eval", "禁止 eval / new Function"],
  [/dangerouslySetInnerHTML|document\.write\s*\(/, "no-raw-html", "禁止原始 HTML 注入"],
  [/\b(TODO|FIXME|XXX|HACK)\b/, "no-todo", "src 里不留 TODO/FIXME，记到 docs 或 issue"],
  [/from\s+["']recharts["']/, "no-unused-dep", "recharts 未使用，已移除依赖"],
  [/from\s+["']zod["']/, "sdk-zod", "z 统一从 @hatch/space-sdk 导入"],
  [
    /(api[_-]?key|secret|password|passwd|access[_-]?token)\s*[:=]\s*["'][^"']{8,}["']/i,
    "no-secret",
    "疑似硬编码密钥",
  ],
  [/\b(AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,})\b/, "no-secret", "疑似密钥字面量"],
];

// File-size ratchets: only ever lowered. App/composition and the
// split modules stay split; new code goes in a new module.
const RATCHETS = [
  ["client/src/App.tsx", 565], // v1.6.17 useAppReminders split (was 590)
  ["client/src/hooks/useAppReminders.ts", 60], // v1.6.17
  ["client/src/lib/core.ts", 420], // v1.3.9 reliability split
  ["client/src/lib/ui-design.ts", 365], // v1.3.9 ui-components split
  ["client/src/lib/ui-design-export.ts", 600],
  ["client/src/lib/layout-smart.ts", 250],
  ["client/src/lib/primitives.ts", 90],
  ["client/src/lib/card-layers.ts", 480],
  ["client/src/lib/ui-critique.ts", 395],
  ["client/src/lib/edge-routing.ts", 170],
  ["client/src/lib/prompt-history.ts", 130], // v1.2.8 favourites
  ["client/src/lib/selection-stats.ts", 80],
  ["client/src/lib/cutout.ts", 600],
  ["client/src/lib/search-index.ts", 275], // v1.2.7 colour filter
  ["client/src/lib/canvas-groups.ts", 180],
  ["client/src/lib/generation-presets.ts", 185], // v1.2.8 preset compare
  ["client/src/lib/collections.ts", 130],
  ["client/src/lib/voice-align.ts", 130],
  ["client/src/lib/ui-font.ts", 130],
  ["client/src/components/canvas/NodeCard.tsx", 470],
  ["client/src/components/panels/Inspector.tsx", 560],
  ["client/src/components/panels/AiPanels.tsx", 545], // v1.3.1 GenerationHistory split
  ["client/src/components/panels/AiChatComposer.tsx", 515],
  ["client/src/components/panels/UiDesign.tsx", 600], // v1.3.9 left-panel split
  ["client/src/components/panels/UiPreview.tsx", 220],
  ["client/src/components/panels/UiGenerate.tsx", 280],
  ["client/src/components/panels/inspector/FieldRow.tsx", 120],
  ["client/src/lib/constants.ts", 80],
  ["client/src/lib/style-presets.ts", 130],
  ["client/src/lib/asset-compare.ts", 140],
  ["client/src/lib/video-rhythm.ts", 150],
  ["client/src/lib/video-edl.ts", 100], // v1.6.28 EDL export
  ["client/src/lib/ui-glyphs.ts", 180],
  ["client/src/lib/minimap.ts", 100],
  ["server/src/actions.ts", 40],
  // v1.2.5 splits + archived utils stay split.
  ["client/src/components/canvas/cards/CardLabel.tsx", 80],
  ["client/src/components/canvas/cards/CardPorts.tsx", 80],
  ["client/src/components/panels/GenerateExtras.tsx", 120],
  ["client/src/components/panels/UiChecklist.tsx", 90],
  ["client/src/lib/batch-edit.ts", 130],
  ["client/src/lib/prompt-template.ts", 120],
  ["client/src/lib/watermark.ts", 110],
  ["client/src/lib/ui-checklist.ts", 130],
  ["client/src/lib/music-suggest.ts", 110],
  ["server/src/actions/bookmarks.ts", 140],
  ["server/src/actions/library.ts", 450],
  // v1.2.7 splits + new pure modules stay split.
  ["client/src/components/chrome/ShortcutPanel.tsx", 175],
  ["client/src/components/chrome/TailOverlays.tsx", 190],
  ["client/src/components/panels/GenerateStrength.tsx", 110],
  ["client/src/components/panels/PngExportExtras.tsx", 140],
  ["client/src/components/panels/PngExportDialog.tsx", 455], // v1.3.9 usePngExport split
  ["client/src/components/panels/UiExportTab.tsx", 60],
  ["client/src/lib/shortcuts.ts", 150],
  ["client/src/lib/gen-strength.ts", 145],
  ["client/src/lib/image-format.ts", 90],
  ["client/src/lib/shot-numbering.ts", 90],
  ["client/src/lib/ui-grid.ts", 120],
  ["client/src/lib/ui-docs.ts", 100],
  // v1.2.8 splits + domain modules stay split; caps tightened.
  ["client/src/components/panels/GenerateDialogs.tsx", 470], // v1.3.2 BatchEditDialog split
  ["client/src/components/panels/AssetPanels.tsx", 590], // v1.3.4 LibraryPanel split + smart album
  ["client/src/components/panels/TimelinePanel.tsx", 425],
  ["client/src/components/panels/StoryProjectDialog.tsx", 130],
  ["client/src/components/panels/GenerateFavorites.tsx", 160],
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
  ["client/src/components/panels/BookmarkMenu.tsx", 205],
  ["client/src/components/panels/AssetHealth.tsx", 175],
  ["client/src/components/panels/PromptScore.tsx", 45],
  ["client/src/components/panels/UiStateMatrix.tsx", 75],
  ["client/src/components/panels/TimelineDialogue.tsx", 135],
  ["client/src/components/chrome/PresentationBar.tsx", 95],
  ["client/src/lib/card-status.ts", 95],
  ["client/src/lib/presentation.ts", 70],
  ["client/src/lib/prompt-score.ts", 125],
  ["client/src/lib/gen-size.ts", 60],
  ["client/src/lib/project-health.ts", 140],
  ["client/src/lib/ui-state-matrix.ts", 170],
  ["client/src/lib/dialogue-stats.ts", 90],
  ["client/src/lib/shot-list-print.ts", 95],
  ["server/src/validation.ts", 60],
  ["client/src/components/panels/GenerateReference.tsx", 45],
  ["client/src/components/panels/UiPreflight.tsx", 45],
  // v1.3.0 splits + domain modules stay split.
  ["client/src/components/chrome/KanbanBoard.tsx", 185],
  ["client/src/components/panels/PromptAbTest.tsx", 95],
  ["client/src/components/panels/UiUsageStats.tsx", 60],
  ["client/src/components/panels/TimelineDeps.tsx", 165],
  ["client/src/components/panels/UiTokensTab.tsx", 175],
  ["client/src/hooks/usePresentation.ts", 65],
  ["client/src/lib/card-due.ts", 145],
  ["client/src/lib/kanban.ts", 115],
  ["client/src/lib/prompt-ab.ts", 105],
  ["client/src/lib/outpaint.ts", 95],
  ["client/src/lib/board-archive.ts", 80],
  ["client/src/lib/backup-reminder.ts", 75],
  ["client/src/lib/ui-usage.ts", 90],
  ["client/src/lib/ui-tokens-export.ts", 100],
  ["client/src/lib/shot-deps.ts", 140],
  ["client/src/lib/final-checklist.ts", 130],
  ["client/src/components/panels/BoardMenu.tsx", 435],
  ["client/src/components/panels/DataPanel.tsx", 495],
  ["client/src/components/chrome/ContextMenu.tsx", 505],
  ["client/src/components/chrome/MultiSelectBar.tsx", 385], // v1.3.2 batch groups split
  ["client/src/components/chrome/TopBar.tsx", 230], // v1.6.35 actions/props split (was 275)
  ["client/src/components/chrome/TopBarActions.tsx", 150], ["client/src/components/chrome/TopBarProps.ts", 235],
  ["client/src/components/chrome/CanvasBanners.tsx", 165], // v1.3.1 card reminder banner
  ["client/src/hooks/useGenerationQueue.ts", 220], // v1.3.2 useBatchGeneration split
  ["client/src/hooks/useSelectionActions.ts", 325],
  // v1.3.1 splits + domain modules stay split.
  ["client/src/components/chrome/CalendarBoard.tsx", 195],
  ["client/src/components/chrome/BatchWatermarkDialog.tsx", 130],
  ["client/src/components/chrome/BoardDialogs.tsx", 70],
  ["client/src/components/chrome/TopBarViewMenu.tsx", 75],
  ["client/src/components/panels/PromptVersionCompare.tsx", 90],
  ["client/src/components/panels/UiFlowCheck.tsx", 120],
  ["client/src/components/panels/TimelineVoice.tsx", 125],
  ["client/src/components/panels/GenerationHistory.tsx", 240],
  ["client/src/lib/card-calendar.ts", 145],
  ["client/src/lib/prompt-versions.ts", 100],
  ["client/src/lib/style-transfer.ts", 70],
  ["client/src/lib/search-suggest.ts", 135],
  ["client/src/lib/batch-watermark.ts", 120],
  ["client/src/lib/ui-flow.ts", 145],
  ["client/src/lib/shot-duration.ts", 85],
  ["client/src/lib/voice-script.ts", 100],
  // v1.3.2 splits + domain modules stay split.
  ["client/src/components/chrome/GanttBoard.tsx", 285], // v1.3.3 critical path + milestones
  ["client/src/components/chrome/MultiSelectBatchGroups.tsx", 65],
  ["client/src/components/panels/BatchEditDialog.tsx", 280], // v1.4.6 extend/AI-rename wiring, sections split to BatchEditExtras
  ["client/src/components/panels/PromptTranslate.tsx", 115],
  ["client/src/components/panels/UiVariantMatrix.tsx", 60],
  ["client/src/components/panels/UiReviewBar.tsx", 120],
  ["client/src/components/panels/TimelineCheck.tsx", 215],
  ["client/src/lib/card-gantt.ts", 165],
  ["client/src/lib/card-deps.ts", 120],
  ["client/src/lib/prompt-translate.ts", 60],
  ["client/src/lib/style-unify.ts", 55],
  ["client/src/lib/smart-name.ts", 130],
  ["client/src/lib/project-templates.ts", 30],
  ["client/src/lib/ui-variant-matrix.ts", 70],
  ["client/src/lib/ui-review.ts", 105],
  ["client/src/lib/shot-check.ts", 130],
  ["client/src/lib/subtitle-timing.ts", 65],
  ["server/src/project-templates.ts", 140],
  ["server/src/actions/library.ts", 360],
  ["client/src/hooks/useBatchGeneration.ts", 135],
  // v1.3.3 review splits: the four largest files under 800 lines.
  ["client/src/components/panels/ImageEditor.tsx", 520], // v1.3.9 text-panel split
  ["client/src/components/panels/CutoutSlider.tsx", 50],
  ["client/src/components/chrome/TopBarExportMenu.tsx", 420],
  ["client/src/components/chrome/TopBarMoreMenu.tsx", 360],
  ["client/src/hooks/useExports.ts", 590], // v1.6.35 auto-backup split (was 600)
  ["client/src/hooks/useAutoBackup.ts", 110], ["client/src/lib/prefs-payloads.ts", 215],
  ["client/src/hooks/useExportDocs.ts", 340],
  ["client/src/hooks/useExportCode.ts", 200],
  ["client/src/hooks/useBoardActions.ts", 90],
  ["client/src/hooks/useBoardMutations.ts", 420],
  ["client/src/hooks/useBoardLayout.ts", 340],
  ["client/src/hooks/useBoardFocus.ts", 340],
  ["client/src/hooks/useImageEditor.ts", 600],
  ["client/src/lib/card-critical.ts", 170],
  // v1.3.4 review splits: every file under 800 lines, new modules
  // ratcheted at birth so the split cannot regrow.
  ["client/src/hooks/useCanvasPointer.ts", 600], // v1.3.9 aux-hooks split
  ["client/src/hooks/useCanvasZoom.ts", 75],
  ["client/src/hooks/useUiDesignEditor.ts", 250],
  ["client/src/lib/canvas-snap.ts", 180],
  ["client/src/lib/zip.ts", 100],
  ["client/src/lib/ui-design-io.ts", 140],
  ["client/src/lib/prompt-structured.ts", 85],
  ["client/src/lib/smart-album.ts", 90],
  ["client/src/components/panels/LibraryPanel.tsx", 235],
  ["client/src/components/panels/LayerSwatches.tsx", 90],
  ["client/src/components/panels/LayersPanel.tsx", 380], // v1.3.9 LayerEditor split
  ["client/src/components/panels/PromptStructured.tsx", 60],
  ["client/src/components/panels/SmartAlbumGrid.tsx", 80],
  ["server/src/shared.ts", 560], // v1.3.9 shared-generation split
  ["server/src/shared-ops.ts", 170],
  // v1.3.9 review splits: the ten >700-line files split under the
  // new 700 cap; new modules ratcheted at birth.
  ["client/src/lib/reliability.ts", 405],
  ["client/src/lib/ui-components.ts", 380],
  ["server/src/shared-generation.ts", 250],
  ["client/src/components/panels/AnimSections.tsx", 465],
  ["client/src/components/panels/AnimLottieSections.tsx", 280],
  ["client/src/hooks/usePngExport.ts", 380],
  ["client/src/components/panels/ImageTextPanel.tsx", 295],
  ["client/src/components/panels/LayerEditor.tsx", 435],
  ["client/src/components/panels/UiDesignLeftPanel.tsx", 140],
  ["client/src/components/chrome/CanvasWorld.tsx", 510],
  ["client/src/components/chrome/CanvasEdgeLayer.tsx", 245],
  // v1.3.9 features: reference annotations + batch compress.
  ["client/src/lib/reference-annotations.ts", 135],
  ["client/src/lib/batch-compress.ts", 215],
  ["client/src/components/chrome/BatchCompressDialog.tsx", 145],
  // v1.4.0 review splits + features: 600 cap, new modules ratcheted.
  ["client/src/lib/anim-encode.ts", 335],
  ["client/src/lib/video-audio.ts", 155],
  ["client/src/lib/ui-critique-fix.ts", 375],
  ["client/src/lib/kind-meta-adapter.tsx", 295],
  ["client/src/lib/brush-paint.ts", 40],
  ["client/src/lib/perf-profile.ts", 75],
  ["client/src/components/panels/CardTemplatesPanel.tsx", 235],
  ["client/src/components/panels/TimelinePreview.tsx", 230],
  ["client/src/components/panels/OpsTab.tsx", 430],
  ["client/src/components/panels/AssetRow.tsx", 135],
  ["client/src/components/panels/UiDesignAiTab.tsx", 70],
  ["client/src/components/panels/AiChatResult.tsx", 160],
  ["client/src/components/canvas/cards/CardTopBarProps.ts", 55],
  ["server/src/actions/ai-ui.ts", 240],
  ["server/src/generation-stats.ts", 90],
  ["client/src/hooks/useCanvasPointerAux.ts", 285],
  // v1.4.1 chat template library: catalogue + panel module ratcheted.
  ["client/src/lib/chat-templates.ts", 200],
  ["client/src/components/panels/ChatTemplateLibrary.tsx", 190],
  // v1.4.2 Lottie playback policy: pure lib + wiring hook.
  ["client/src/lib/lottie-playback.ts", 110],
  ["client/src/hooks/useLottiePlayback.ts", 95],
  // v1.4.2 image refinement batch 1: pure lib + dialog.
  ["client/src/lib/image-refine.ts", 175],
  ["client/src/components/panels/ImageRefineDialog.tsx", 480],
  // v1.4.4 batch 2: subject bundles + @mention + style reference.
  ["client/src/lib/at-mention.ts", 95],
  ["client/src/lib/subject-asset.ts", 60],
  ["client/src/components/panels/MentionPicker.tsx", 105],
  ["client/src/components/panels/SubjectPanel.tsx", 150],
  ["client/src/hooks/useAtMention.ts", 85],
  ["server/src/actions/subject-assets.ts", 190],
  // v1.4.5 video batch splits + new modules stay split.
  ["client/src/lib/video-batch.ts", 160],
  ["client/src/lib/subtitle-align.ts", 90],
  ["client/src/components/panels/TextToFilmDialog.tsx", 125],
  ["client/src/components/panels/TimelineShotControls.tsx", 190],
  ["server/src/shared-style.ts", 55],
  // v1.4.6 batch 4: size extension + gen reuse + AI rename.
  ["client/src/lib/size-extend.ts", 155],
  ["client/src/lib/gen-reuse.ts", 60],
  ["server/src/ai-rename.ts", 85],
  ["client/src/components/panels/BatchEditExtras.tsx", 85],
  // v1.4.7 polish round: unified feedback rules stay a small lib.
  ["client/src/lib/polish.ts", 60],
  // v1.4.9 UI round + v1.5.0 task lists: new modules ratcheted.
  ["client/src/components/ui/DateField.tsx", 95],
  ["client/src/lib/task-list.ts", 70],
  // v1.6.26 bilingual UI: core + glossary parts stay split.
  ["client/src/lib/i18n.ts", 285],
  ["client/src/lib/i18n-dom.ts", 265], // v1.6.34 zh observer disconnect + attr guard (translateAttr split to i18n-attr.ts; observer state stays one module)
  ["client/src/components/chrome/TopBarLanguageMenu.tsx", 45],
  ["client/src/hooks/useLocale.ts", 20],
];
// v1.4.0: the review split list is done again at the tighter cap —
// every source file is under 600 lines (largest 599), so every
// directory cap is 600. A file that wants to grow past 600 splits
// into a new module.
const DIR_CAPS = [
  ["client/src/components/", 600],
  ["client/src/hooks/", 600],
  ["client/src/lib/", 600],
  ["server/src/actions/", 600],
  ["server/src/", 600],
];

for (const file of srcFiles) {
  const text = readFileSync(join(root, file), "utf8");
  const lines = text.split("\n");
  let inBlockComment = false;
  lines.forEach((line, i) => {
    // Comments and string literals may mention banned words (docs,
    // placeholder-copy detection lists); only code counts. Secret
    // patterns still scan the raw line.
    let code = line;
    if (inBlockComment) {
      const end = code.indexOf("*/");
      if (end === -1) code = "";
      else {
        code = code.slice(end + 2);
        inBlockComment = false;
      }
    }
    const blockStart = code.indexOf("/*");
    if (blockStart !== -1 && code.indexOf("*/", blockStart) === -1) {
      code = code.slice(0, blockStart);
      inBlockComment = true;
    }
    code = code
      .replace(/\/\/.*$/, "")
      .replace(/"(?:[^"\\]|\\.)*"/g, '""')
      .replace(/'(?:[^'\\]|\\.)*'/g, "''")
      .replace(/`(?:[^`\\]|\\.)*`/g, "``");
    if (/(api[_-]?key|secret|password|passwd|access[_-]?token)\s*[:=]\s*["'][^"']{8,}["']/i.test(line) ||
        /\b(AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,})\b/.test(line)) {
      fail(file, i + 1, "no-secret", "疑似硬编码密钥");
    }
    for (const [re, rule, detail] of BANNED) {
      if (re.test(code)) fail(file, i + 1, rule, detail);
    }
    if (/from\s+["']recharts["']/.test(line)) {
      fail(file, i + 1, "no-unused-dep", "recharts 未使用，已移除依赖");
    }
    if (/from\s+["']zod["']/.test(line)) {
      fail(file, i + 1, "sdk-zod", "z 统一从 @hatch/space-sdk 导入");
    }
    const iconImport = line.match(/from\s+"([^"]*(?:icon|Icon)[^"]*)"/);
    if (iconImport && iconImport[1] !== "lucide-react") {
      fail(file, i + 1, "lucide-only", `图标只用 lucide-react，发现 ${iconImport[1]}`);
    }
  });

  // Every <img> needs alt (a11y) and decoding="async" (perf: never
  // block the main thread decoding a thumbnail).
  for (const m of text.matchAll(/<img\b[\s\S]*?\/>/g)) {
    const tag = m[0];
    const line = text.slice(0, m.index).split("\n").length;
    if (!/\balt=/.test(tag)) fail(file, line, "img-alt", "<img> 缺 alt");
    if (!/\bdecoding=/.test(tag)) fail(file, line, "img-decoding", '<img> 缺 decoding="async"');
    if (!/\bloading=/.test(tag)) fail(file, line, "img-loading", '<img> 缺 loading（lazy/eager）');
  }

  const cap =
    RATCHETS.find(([f]) => f === file)?.[1] ??
    DIR_CAPS.find(([d]) => file.startsWith(d))?.[1];
  if (cap && lines.length > cap) {
    fail(file, lines.length, "file-size", `${lines.length} 行超过上限 ${cap}，拆模块而不是继续堆`);
  }
}

// Interaction-state gate (v1.3.4, anti-slop 8-state + HIG walk):
// the global state rules must stay defined once in the stylesheets
// — visible keyboard focus, disabled, loading (aria-busy), error
// (aria-invalid), reduced motion and coarse-pointer 44px targets.
const stylesText = ["base", "motion", "components", "chrome"]
  .map((name) => readFileSync(join(root, `client/src/styles/${name}.css`), "utf8"))
  .join("\n");
for (const [needle, detail] of [
  [":focus-visible", "键盘焦点环"],
  ["button:disabled", "禁用态"],
  ['[aria-busy="true"]', "加载态"],
  ['[aria-invalid="true"]', "错误态"],
  ["prefers-reduced-motion", "减动效"],
  ["pointer: coarse", "粗指针触控区"],
  ["min-height: 44px", "44px 触控目标"],
]) {
  if (!stylesText.includes(needle)) {
    fail("client/src/styles", 0, "interaction-states", `缺少${detail}全局规则（${needle}）`);
  }
}

// Native-control ratchet (v1.6.22, component-engineering batch 1):
// raw <button>/<input>/<select>/<textarea> outside components/ui
// may only shrink, batch by batch, as surfaces move to the ui
// library (Button/IconButton/MenuItem, Input/Textarea/Select/
// ColorInput/Slider/Checkbox/Radio/Switch, Chip/Segmented).
// Caps are the measured counts when each batch landed; lower a
// cap in the same change that removes controls, never raise one.
// select + type="color" reached zero in batch 1 (Select /
// ColorInput); input/textarea reached zero in batch 2
// (v1.6.23: Input/Textarea variants + Slider + FileInput, the
// per-file inputCls strings and their prop chain deleted).
// Batch 3 (v1.6.24) moved the 169 static-class pill buttons
// to Button (primary/ghost/surface/danger x sm/md). Batch 4
// (v1.6.25) moved the remaining 259 icon-square / row /
// template-class buttons to the completed button family
// (IconButton variants+sizes, ToggleChip, RowButton,
// SwatchButton, TileButton, TextButton, Pressable for one-off
// canvas geometry) and deleted the chipBtn/segBtn/iconBtn/
// tabBtn/chipCls class strings and their prop chains. Every
// native control outside components/ui is now zero; the
// ratchet stays as a zero-tolerance guard. main.tsx
// error-boundary buttons are out of scope: they must render
// when the app itself has crashed.
const NATIVE_CAPS = [
  ["button", 0], // v1.6.25 batch 4: all 259 -> button family
  ["input", 0], // v1.6.23 batch 2: all -> Input/Slider/FileInput
  ["textarea", 0], // v1.6.23 batch 2: all -> Textarea
  ["select", 0], // v1.6.22: all 18 -> Select
];
const nativeScope = srcFiles.filter(
  (f) =>
    (f.startsWith("client/src/components/") &&
      !f.startsWith("client/src/components/ui/")) ||
    f === "client/src/App.tsx",
);
for (const [tag, cap] of NATIVE_CAPS) {
  const re = new RegExp(`<${tag}\\b`, "g");
  let count = 0;
  for (const file of nativeScope) {
    count += (readFileSync(join(root, file), "utf8").match(re) ?? []).length;
  }
  if (count > cap) {
    fail(
      "client/src/components",
      0,
      "native-control-ratchet",
      `原生 <${tag}> ${count} 处超过棘轮上限 ${cap}，用 components/ui 组件，不要新增原生控件`,
    );
  }
}
for (const [type, component] of [
  ["color", "ColorInput"],
  ["range", "Slider"],
  ["file", "FileInput"],
]) {
  let count = 0;
  for (const file of nativeScope) {
    count += (
      readFileSync(join(root, file), "utf8").match(
        new RegExp(`type="${type}"`, "g"),
      ) ?? []
    ).length;
  }
  if (count > 0) {
    fail(
      "client/src/components",
      0,
      "native-control-ratchet",
      `原生 type="${type}" ${count} 处，统一用 ui 的 ${component}`,
    );
  }
}

// Bilingual coverage gate (v1.6.26): every hard-coded Chinese
// UI string must be translatable by the shared glossary
// (lib/i18n-glossary*.ts), so switching to English never
// leaves a surface half-Chinese. New copy that the dictionary
// cannot compose fails here — add the phrase to the glossary
// (or write the copy as a t() message) in the same change.
// Floors are the measured v1.6.26 values, only ever raised:
// 95.0% of strings fully clean, 99.2% of characters translated.
{
  const dict = new Map();
  let maxPhrase = 0;
  for (const file of srcFiles.filter((f) => /i18n-glossary\d*\.ts$/.test(f))) {
    const packed = readFileSync(join(root, file), "utf8");
    for (const pair of packed.split(/[|\n]/)) {
      const eq = pair.indexOf("=");
      if (eq <= 0) continue;
      const zh = pair.slice(0, eq).trim();
      if (!/^[\u4e00-\u9fff]/.test(zh) || dict.has(zh)) continue;
      dict.set(zh, pair.slice(eq + 1).trim());
      if (zh.length > maxPhrase) maxPhrase = zh.length;
    }
  }
  const translate = (text) => {
    if (dict.has(text.trim())) return dict.get(text.trim());
    let out = "";
    let i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (/[\u4e00-\u9fff]/.test(ch)) {
        let hit = "";
        for (let len = Math.min(maxPhrase, text.length - i); len >= 1; len--) {
          const cand = text.slice(i, i + len);
          if (dict.has(cand)) { hit = cand; break; }
        }
        if (hit) { out += dict.get(hit); i += hit.length; }
        else { out += ch; i += 1; }
      } else { out += ch; i += 1; }
    }
    return out;
  };
  const strings = new Set();
  for (const file of srcFiles) {
    if (!file.startsWith("client/src/") || /i18n/.test(file)) continue;
    const text = readFileSync(join(root, file), "utf8");
    for (const m of text.matchAll(/"([^"\n]*[\u4e00-\u9fff][^"\n]*)"|'([^'\n]*[\u4e00-\u9fff][^'\n]*)'|`([^`\n]*[\u4e00-\u9fff][^`\n]*)`/g)) {
      const v = m[1] ?? m[2] ?? m[3] ?? "";
      if (!v.includes("${")) strings.add(v);
    }
    for (const m of text.matchAll(/>\s*([^<>{}\n]*[\u4e00-\u9fff][^<>{}\n]*)\s*</g)) {
      strings.add(m[1].trim());
    }
  }
  let clean = 0;
  let zhBefore = 0;
  let zhAfter = 0;
  for (const s of strings) {
    const out = translate(s);
    const before = (s.match(/[\u4e00-\u9fff]/g) ?? []).length;
    const after = (out.match(/[\u4e00-\u9fff]/g) ?? []).length;
    zhBefore += before;
    zhAfter += after;
    if (after === 0) clean += 1;
  }
  const cleanPct = (clean / strings.size) * 100;
  const charPct = 100 - (zhAfter / zhBefore) * 100;
  // Item 33: the percentage floors tolerate a residue of
  // half-Chinese strings in English mode. Ratchet the absolute
  // dirty-string count too (measured when this landed, only
  // ever lowered) so the residue can only shrink to zero.
  const dirty = strings.size - clean;
  const DIRTY_CAP = 1;
  if (dirty > DIRTY_CAP) {
    fail(
      "client/src/lib/i18n-glossary.ts",
      0,
      "i18n-dirty-ratchet",
      `未全译文案 ${dirty} 条超过棘轮上限 ${DIRTY_CAP}，补词典或走 t()，不要新增半中文文案`,
    );
  }
  if (cleanPct < 95 || charPct < 99) {
    fail(
      "client/src/lib/i18n-glossary.ts",
      0,
      "i18n-coverage",
      `双语覆盖下降：文案全译 ${cleanPct.toFixed(1)}%（≥95%）、字符 ${charPct.toFixed(1)}%（≥99%），新文案先补词典或走 t()`,
    );
  }
}


// ---- Review ratchets (items 15/24/25/27/29/30/33/35/36/38) ----
// Every cap below is the measured value when the gate landed and
// may only ever be lowered (raise the i18n floor / lower a cap in
// the same change that improves the count). They exist so known
// debt cannot silently grow while it is being paid down.
{
  const readSrc = (f) => readFileSync(join(root, f), "utf8");
  const clientFiles = srcFiles.filter((f) => f.startsWith("client/src/"));
  const clientText = clientFiles.map(readSrc).join("\n");
  const cssFiles = walk("client/src/styles").filter((f) => f.endsWith(".css"));
  const cssText = cssFiles.map(readSrc).join("\n");
  const count = (text, re) => (text.match(re) ?? []).length;
  const ratchet = (rule, actual, cap, hint) => {
    if (actual > cap) {
      fail("client/src", 0, rule, `${actual} 处超过棘轮上限 ${cap}：${hint}`);
    }
  };

  // Item 27: CSS files join the line-count ratchet at their
  // current sizes (components.css is the largest source file;
  // split by domain to lower its cap, never raise it).
  const CSS_CAPS = {
    "client/src/styles/base.css": 104, // item 10 rotate/translate overrides
    "client/src/styles/chrome.css": 255,
    "client/src/styles/glass.css": 80, // item 40: glass downgrade split from chrome.css
    "client/src/styles/components.css": 955,
    "client/src/styles/index.css": 11,
    "client/src/styles/motion.css": 342,
    "client/src/styles/tokens.css": 315, // item 33: media dark copies deleted
  };
  for (const file of cssFiles) {
    const cap = CSS_CAPS[file];
    const lines = readSrc(file).split("\n").length - 1;
    if (cap === undefined) {
      fail(file, 0, "css-size", "新 CSS 文件先在 lint.mjs 登记行数棘轮");
    } else if (lines > cap) {
      fail(file, lines, "css-size", `${lines} 行超过棘轮上限 ${cap}，按域拆分而不是继续堆`);
    }
  }
  // components.css split assessment (item 37): ui-primitive
  // specs in one @layer block, 12 tests read it by path;
  // splitting must land without parallel style edits.

  // Item 37: gate scripts join the line-count ratchet too —
  // lint.mjs itself was the largest unmeasured file (862 lines
  // when measured, outside every cap). Splitting lint rules
  // into modules is deferred for the same reason as
  // components.css (tests pin rule names in this file);
  // caps are current sizes plus small headroom, only down.
  const SCRIPT_CAPS = {
    "scripts/check-bundle.mjs": 220,
    "scripts/check-coverage.mjs": 200,
    "scripts/check-deps.mjs": 90,
    "scripts/check-migrations.mjs": 75,
    "scripts/check-tokens.mjs": 225,
    "scripts/check-typecheck.mjs": 105,
    "scripts/check-version.mjs": 100,
    "scripts/check-workflows.mjs": 115,
    "scripts/check.mjs": 50,
    "scripts/format-check.mjs": 90,
    "scripts/gen-api-docs.mjs": 100,
    "scripts/lint.mjs": 990,
    "scripts/sdk-stub.mjs": 65,
  };
  for (const file of walk("scripts").filter((f) => f.endsWith(".mjs"))) {
    const cap = SCRIPT_CAPS[file];
    const lines = readSrc(file).split("\n").length - 1;
    if (cap === undefined) {
      fail(file, 0, "script-size", "新门禁脚本先在 lint.mjs 登记行数棘轮");
    } else if (lines > cap) {
      fail(file, lines, "script-size", `${lines} 行超过棘轮上限 ${cap}，拆规则模块而不是继续堆`);
    }
  }

  // Item 15: modern CSS that old WebViews silently drop.
  // color-mix/:has are decorative-only at these counts; dvh must
  // keep a vh fallback (checked per file below).
  ratchet("css-compat", count(cssText, /color-mix/g), 1,
    "color-mix 老 WebView 静默失效，关键布局用 rgba/var 回退");
  ratchet("css-compat", count(cssText, /:has\(/g), 0,
    ":has 老 WebView 静默失效，不要新增");
  ratchet("css-compat", count(clientText, /dvh/g), 0,
    "tsx 内联 dvh 无 vh 回退，改用带回退的 CSS 类");
  for (const file of cssFiles) {
    const text = readSrc(file);
    if (/dvh/.test(text) && !/(?<![a-z])vh/.test(text.replace(/dvh/g, ""))) {
      fail(file, 0, "css-compat", "用了 dvh 但同文件无 vh 回退");
    }
  }

  // Item 30: :hover outside @media (hover: hover) sticks after a
  // tap on touch WebViews. One legacy rule remains in motion.css.
  let hoverOutside = 0;
  for (const file of cssFiles) {
    let text = readSrc(file).replace(/\/\*[\s\S]*?\*\//g, "");
    let rest = "";
    for (;;) {
      const m = text.match(/@media[^{]*hover\s*:\s*hover[^{]*\{/);
      if (!m) { rest += text; break; }
      rest += text.slice(0, m.index);
      let depth = 1;
      let i = m.index + m[0].length;
      while (i < text.length && depth > 0) {
        if (text[i] === "{") depth += 1;
        else if (text[i] === "}") depth -= 1;
        i += 1;
      }
      text = text.slice(i);
    }
    hoverOutside += count(rest, /:hover/g);
  }
  ratchet("hover-media", hoverOutside, 1,
    ":hover 必须在 @media (hover: hover) 内，触摸端会粘滞高亮");

  // Item 35: raw rgba()/hsla() strings bypass the token gate
  // (category colours must follow the theme via --cat-*).
  ratchet("rgba-token", count(clientText, /rgba?\(|hsla?\(/g), 33,
    "原始 rgba/hsla 改用 var(--cat-*/--overlay/…) 令牌；动态用户色需注释说明");

  // Item 38: 11px caption is for badges/labels, not body copy.
  ratchet("caption-ratchet", count(clientText, /text-caption/g), 164,
    "text-caption 只给徽章/角标，表单标签与说明用 text-xs/text-label");

  // Item 36: truncated text needs a title with the full text
  // nearby (heuristic: title= within 400 chars of truncate).
  let truncateNoTitle = 0;
  for (const file of clientFiles) {
    const text = readSrc(file);
    for (const m of text.matchAll(/\btruncate\b/g)) {
      const near = text.slice(Math.max(0, m.index - 400), m.index + 400);
      if (!near.includes("title=")) truncateNoTitle += 1;
    }
  }
  // Cap lowered 82 -> 20 after the title= sweep (measured 13;
  // margin for in-flight parallel work, recalibrate at merge).
  ratchet("truncate-title", truncateNoTitle, 20,
    "truncate 容器加 title=全文，截断后看不到全称");

  // Review item 10: Tailwind v4 translate/rotate utilities use
  // the independent `translate`/`rotate` properties, which old
  // WebViews drop and modern browsers compose WITH transform.
  // base.css overrides must switch the independent property off
  // or the offset/rotation applies twice. Asserted on the
  // source stylesheet (the compiled bundle is a build artifact
  // CI cannot produce; the override rules are unlayered and
  // pass through verbatim, so source is the honest check).
  {
    const baseCss = readSrc("client/src/styles/base.css");
    for (const [selector, off, redo] of [
      [".-translate-x-1\\/2", "translate: none", "transform: translateX(-50%)"],
      [".-translate-y-1\\/2", "translate: none", "transform: translateY(-50%)"],
      [".rotate-45", "rotate: none", "transform: rotate(45deg)"],
      [".rotate-180", "rotate: none", "transform: rotate(180deg)"],
    ]) {
      const at = baseCss.indexOf(`${selector} {`);
      const rule = at === -1 ? "" : baseCss.slice(at, baseCss.indexOf("}", at));
      if (!rule.includes(off) || !rule.includes(redo)) {
        fail("client/src/styles/base.css", 0, "translate-compat",
          `${selector} 覆盖须同时含「${off}」与「${redo}」，否则现代浏览器双重偏移/旋转`);
      }
    }
  }

  // Review item 13: every menu trigger declares
  // aria-haspopup="menu" (screen readers otherwise announce
  // only expanded/collapsed). Floor is dynamic: at least as
  // many haspopup declarations as role="menu" surfaces.
  {
    // Scoped to components: lib/hooks mention role="menu" only
    // inside querySelector strings, not as rendered surfaces.
    const componentText = clientFiles
      .filter((f) => f.startsWith("client/src/components/"))
      .map(readSrc)
      .join("\n");
    const menus = count(componentText, /role="menu"/g);
    const haspopup = count(componentText, /aria-haspopup="menu"/g);
    if (haspopup < menus) {
      fail("client/src", 0, "aria-haspopup",
        `aria-haspopup="menu" ${haspopup} 处少于 role="menu" ${menus} 处，菜单触发器须声明 aria-haspopup`);
    }
  }

  // Review item 34: focus-visible:outline-none without a
  // compensating ring on the same element weakens the global
  // 2px focus ring to a background change. Zero tolerance;
  // the one remaining use (NodeCard) carries ring-2 alongside.
  {
    let uncompensated = 0;
    for (const file of clientFiles) {
      for (const line of readSrc(file).split("\n")) {
        if (
          line.includes("focus-visible:outline-none") &&
          !line.includes("focus-visible:ring")
        ) {
          uncompensated += 1;
        }
      }
    }
    ratchet("focus-ring", uncompensated, 0,
      "focus-visible:outline-none 须同元素带 focus-visible:ring-* 补偿，或删掉保留全局焦点环");
  }

  // Review item 36: lib/core is a 13-module barrel; new code
  // imports the concrete submodule instead. Existing references
  // are ratcheted (measured 97 when this landed; cap carries a
  // small margin for in-flight parallel work — main agent
  // recalibrates to the merged count, then only down).
  ratchet("core-barrel",
    count(clientText, /from "(?:\.\/core|(?:\.\.\/)+lib\/core)"/g), 100,
    "不要从 lib/core barrel 导入，改引具体子模块（primitives/card-layers/reliability…）");

  // Review item 17: source-string assertions (readFileSync in
  // tests) may only shrink; new coverage is behaviour tests.
  // Measured 90 at round start, 101 mid-round from parallel
  // fix batches adding wiring assertions; cap 105 is a merge
  // recalibration point — main agent resets it to the merged
  // count, then only down.
  {
    const testFiles = walk("tests").filter((f) => /\.tsx?$/.test(f));
    const reads = testFiles.reduce(
      (n, f) => n + count(readSrc(f), /readFileSync/g), 0);
    ratchet("source-assertions", reads, 105,
      "tests 里 readFileSync 源码断言只降不升，新覆盖写行为测试（tests/behavior-*.test.tsx）");
  }

  // Item 24: no eslint-plugin-react-hooks is installed and CI
  // cannot install file: dependencies, so the 24 dead
  // exhaustive-deps disable comments were deleted and this
  // heuristic guards the deps arrays instead: useCallback/
  // useMemo without a deps array are pointless (zero tolerance),
  // duplicate deps are always a mistake, useEffect without deps
  // is capped at the one intentional every-render effect, and
  // the dead disable comment must not come back.
  ratchet("hooks-deps", count(clientText, /exhaustive-deps/g), 0,
    "无 react-hooks 插件在查，这条禁用注释是死注释，不要加回");
  const stripCode = (text) =>
    text
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/[^\n]*/g, "")
      .replace(/"(?:[^"\\]|\\.)*"/g, '""')
      .replace(/'(?:[^'\\]|\\.)*'/g, "''")
      .replace(/`(?:[^`\\]|\\.)*`/g, "``");
  let effectNoDeps = 0;
  for (const file of clientFiles) {
    const text = stripCode(readSrc(file));
    for (const name of ["useEffect", "useCallback", "useMemo"]) {
      for (const m of text.matchAll(new RegExp(`\\b${name}\\s*\\(`, "g"))) {
        let depth = 1;
        let i = m.index + m[0].length;
        const start = i;
        while (i < text.length && depth > 0) {
          if (text[i] === "(") depth += 1;
          else if (text[i] === ")") depth -= 1;
          i += 1;
        }
        const body = text.slice(start, i - 1).trim();
        const deps = body.match(/,\s*\[([^\]]*)\]\s*,?\s*$/s);
        if (!deps) {
          if (name === "useEffect") effectNoDeps += 1;
          else fail(file, 0, "hooks-deps", `${name} 缺依赖数组（无意义的 memo）`);
        } else {
          const items = deps[1].split(",").map((s) => s.trim()).filter(Boolean);
          if (new Set(items).size !== items.length) {
            fail(file, 0, "hooks-deps", `${name} 依赖数组有重复项`);
          }
        }
      }
    }
  }
  ratchet("hooks-deps", effectNoDeps, 1,
    "useEffect 无依赖数组每帧都跑，新增需写明理由并下调棘轮");

  // Item 25: value-import cycles (type-only imports are erased
  // and do not count). Zero tolerance: extract a leaf module
  // (like lib/ui-layout.ts) instead of cycling.
  {
    const graph = new Map();
    const resolveRel = (from, spec) => {
      const parts = from.split("/").slice(0, -1);
      for (const seg of spec.split("/")) {
        if (seg === "..") parts.pop();
        else if (seg !== ".") parts.push(seg);
      }
      const base = parts.join("/");
      for (const cand of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) {
        if (srcFiles.includes(cand)) return cand;
      }
      return null;
    };
    for (const file of srcFiles) {
      const text = readSrc(file);
      const deps = new Set();
      const specs = [];
      for (const m of text.matchAll(
        /import\s+(type\s+)?(?:\{([^}]*)\}|[\w$]+|\*\s+as\s+[\w$]+)?\s*(?:,\s*\{([^}]*)\})?\s*from\s+"(\.[^"]+)"/g,
      )) {
        if (m[1]) continue;
        const named = `${m[2] ?? ""},${m[3] ?? ""}`
          .split(",").map((s) => s.trim()).filter(Boolean);
        if (named.length > 0 && named.every((s) => s.startsWith("type "))) continue;
        specs.push(m[4]);
      }
      for (const m of text.matchAll(
        /export\s+(type\s+)?\{([^}]*)\}\s*from\s+"(\.[^"]+)"/g,
      )) {
        if (m[1]) continue;
        const named = m[2].split(",").map((s) => s.trim()).filter(Boolean);
        if (named.length > 0 && named.every((s) => s.startsWith("type "))) continue;
        specs.push(m[3]);
      }
      for (const spec of specs) {
        const target = resolveRel(file, spec);
        if (target && target !== file) deps.add(target);
      }
      graph.set(file, [...deps]);
    }
    // Tarjan SCC; any component with >1 file is a value cycle.
    const index = new Map();
    const low = new Map();
    const onStack = new Set();
    const stack = [];
    let counter = 0;
    const strongConnect = (v) => {
      index.set(v, counter);
      low.set(v, counter);
      counter += 1;
      stack.push(v);
      onStack.add(v);
      for (const w of graph.get(v) ?? []) {
        if (!index.has(w)) {
          strongConnect(w);
          low.set(v, Math.min(low.get(v), low.get(w)));
        } else if (onStack.has(w)) {
          low.set(v, Math.min(low.get(v), index.get(w)));
        }
      }
      if (low.get(v) === index.get(v)) {
        const scc = [];
        let w;
        do {
          w = stack.pop();
          onStack.delete(w);
          scc.push(w);
        } while (w !== v);
        if (scc.length > 1) {
          fail(scc[0], 0, "import-cycle",
            `值导入循环：${scc.sort().join(" <-> ")}，抽叶子模块断环`);
        }
      }
    };
    for (const file of srcFiles) {
      if (!index.has(file)) strongConnect(file);
    }
  }

  // Item 29: unused value exports in lib + server (outside the
  // action registry, whose exports are the API surface). A name
  // referenced only by its own definition is dead; tests count
  // as usage. Zero tolerance after the 7 dead exports were cut.
  {
    const testFiles = walk("tests").filter((f) => /\.tsx?$/.test(f));
    const wordFiles = new Map();
    const ownCount = new Map();
    for (const file of [...srcFiles, ...testFiles]) {
      const counts = new Map();
      for (const word of readSrc(file).match(/[A-Za-z_$][\w$]*/g) ?? []) {
        counts.set(word, (counts.get(word) ?? 0) + 1);
      }
      ownCount.set(file, counts);
      for (const word of counts.keys()) {
        if (!wordFiles.has(word)) wordFiles.set(word, new Set());
        wordFiles.get(word).add(file);
      }
    }
    for (const file of srcFiles) {
      const inScope =
        file.startsWith("client/src/lib/") ||
        (file.startsWith("server/src/") && !file.includes("/actions"));
      if (!inScope) continue;
      const text = readSrc(file);
      const names = [];
      for (const m of text.matchAll(
        /export\s+(?:const|function|class|let)\s+([A-Za-z_$][\w$]*)/g,
      )) names.push(m[1]);
      for (const m of text.matchAll(/export\s*\{([^}]+)\}(?!\s*from)/g)) {
        for (const part of m[1].split(",")) {
          const name = part.trim();
          if (name && !name.startsWith("type ")) {
            names.push(name.split(" as ").pop().trim());
          }
        }
      }
      for (const name of names) {
        const users = wordFiles.get(name) ?? new Set();
        if (users.size === 1 && (ownCount.get(file)?.get(name) ?? 0) <= 1) {
          fail(file, 0, "unused-export", `导出 ${name} 零引用，删掉或接上使用方`);
        }
      }
    }
  }
}

if (problems.length > 0) {
  console.error(`lint 未通过（${problems.length} 处）：`);
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(`lint 通过：${srcFiles.length} 个源文件，0 处违规`);
