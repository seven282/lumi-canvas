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
  ["client/src/components/chrome/TopBar.tsx", 275], // v1.3.3 export/more menu split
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
  ["client/src/hooks/useExports.ts", 600],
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
  ["client/src/lib/i18n-dom.ts", 220],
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
  if (cleanPct < 95 || charPct < 99) {
    fail(
      "client/src/lib/i18n-glossary.ts",
      0,
      "i18n-coverage",
      `双语覆盖下降：文案全译 ${cleanPct.toFixed(1)}%（≥95%）、字符 ${charPct.toFixed(1)}%（≥99%），新文案先补词典或走 t()`,
    );
  }
}

if (problems.length > 0) {
  console.error(`lint 未通过（${problems.length} 处）：`);
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(`lint 通过：${srcFiles.length} 个源文件，0 处违规`);
