# Data Plan

## Context provenance
- `我如何创建空间，做一个无限画布的工作台` + `想做视频生成的人物资产` (verbatim request; defines the whole product: an infinite-canvas workspace whose cards are character assets for video generation)
- No prior characters, projects, or assets were supplied, so the canvas starts empty with a guided first step; nothing is seeded as the user's own work.

## Tested sources
### ctx.inference.complete (runtime model, server action only)
**Used by**: `expandPrompt` action — turns a character card's Chinese fields （外貌/服装/气质） into an English video-generation prompt + negative prompt the user can edit before saving.
**Test command**: `bun /opt/muse/assets/spaces/ts-runtime/dist/probe-ctx.js` with snippet calling `ctx.inference.complete("把这句人物设定扩写成一句英文视频生成提示词：短发少女，橙色卫衣，站在雨夜街道。", { schema: z.object({ prompt: z.string() }) })`
**Sample output**: `{"prompt":"A young girl with short hair wearing a vibrant orange hoodie stands alone on a rain-soaked city street at night, with neon lights reflecting in puddles around her as rain falls gently, cinematic lighting and a moody atmosphere, slow camera push-in."}`
**Processing**: Result is shown in the inspector as an editable draft; it only persists when the user saves the card.

### ctx.tool.generate_media (runtime image generation, server action only)
**Used by**: `generateImage` action — generates a character reference image from the card's prompt, stored as an owned blob (`blobKey` persisted, own-origin `url` rendered).
**Test command**: SDK contract inspected in `node_modules/@hatch/space-sdk/dist/verticals.d.ts` (`generate_media(prompt, {orientation}) -> {blobKey, url, contentType, bytes}`, image already stored in this Space's `ctx.blobs`); live generation will be exercised once in Verify against the sandbox DB.
**Processing**: Generated image attaches to the selected character/image card; user can regenerate or replace by upload. Uploads go through `ctx.blobs.put` with the file's MIME type; only the blob key is stored in DB.

## Long-term data behavior
- **Refresh policy**: None — all content is user-created; no external feed, no schedule.
- **Growth**: Boards （项目） contain nodes （人物/参考图/提示词/镜头/便签） and edges （连线）; positions, sizes, fields, and image blob keys persist in `ctx.db`/`ctx.blobs`.
- **Ordering**: Nodes render by z-order (bring-to-front on select/drag); boards list by last updated.
- **Time semantics**: `created_at`/`updated_at` are instants rendered viewer-local; no event-time fields.

## Rejected approaches
- **Tried**: Seeding example characters so the canvas looks full on first open.
  **Why rejected**: The user supplied no characters; invented assets would read as their work. Empty state instead teaches the first three moves （建人物卡 → 生成/上传参考图 → 连到镜头卡复制提示词）.

## UI redesign reference (2026-12-16 edit)
- User said the UI looked ugly and pointed at Jimeng AI's infinite-canvas workspace and GitHub, offering to download a skill if one exists. Skill search found no infinite-canvas/UI-design skill, so nothing was downloaded; the redesign is hand-built CSS/React in the existing stack (no new packages, no copied code or assets).
- Jimeng canvas sits behind login (checked jimeng.jianying.com — login wall), so its layout was taken from public write-ups: top bar with project name + saved status + export, left "new" tool rail, dot-grid canvas, right layers/history panel, node cards joined by connectors, smart layout/search. Sources: https://www.ithome.com/1/035/872.htm and https://www.dbyun.net/tutorial/9998
- GitHub canvas conventions (floating pill toolbars, minimap, zoom cluster, connection ports, contextual node toolbar) follow tldraw / Excalidraw / React Flow patterns: https://github.com/excalidraw/excalidraw
- Borrowed layout/patterns only — no Jimeng branding, copy, icons, or assets. Orange accent kept from the user's own IP character direction.

## IP-Adapter / InstantID nodes + ComfyUI workflow export (2026-12-17 edit)
- User request: add IP-Adapter and InstantID nodes to the canvas and be able to export a workflow. These are SD/SDXL model plugins that run in ComfyUI (GPU), not in this Space; the canvas stores their parameters and exports a ComfyUI workflow JSON the user imports into their own ComfyUI. Upstream repos named by the user: https://github.com/tencent-ailab/IP-Adapter and https://github.com/InstantID/InstantID
- ComfyUI node packs targeted by the export: https://github.com/cubiq/ComfyUI_IPAdapter_plus (IPAdapterUnifiedLoader presets + IPAdapterAdvanced weight/weight_type/combine_embeds/start_at/end_at/embeds_scaling) and https://github.com/cubiq/ComfyUI_InstantID (InstantIDModelLoader, InstantIDFaceAnalysis provider, ApplyInstantIDAdvanced ip_weight/cn_strength/start_at/end_at/noise/combine_embeds; SDXL only, CFG 4-5, 1016x1016). Widget order/defaults verified against the pack source: https://raw.githubusercontent.com/cubiq/ComfyUI_InstantID/main/InstantID.py
- Export shape: standard ComfyUI workflow JSON (nodes/links/widgets_values, version 0.4) — CheckpointLoaderSimple + positive/negative CLIPTextEncode (from character/prompt/shot cards wired to adapters, else whole canvas) + each adapter chained left-to-right by canvas x + KSampler + VAEDecode + SaveImage, plus a MarkdownNote with install/model-placement instructions. Reference images are referenced by filename (LoadImage), since workflow JSON cannot embed the canvas uploads; the note tells the user to place/reselect them in ComfyUI's input directory. Checkpoint name is user-editable per adapter node with a placeholder default.
- Node kinds `ipadapter` / `instantid` added to the existing `nodes.kind` text column (no migration needed; no CHECK constraint), parameters stored in the existing JSON `data` column, reference image via the existing blob upload. Existing boards/cards untouched.

## Motion design pass (2026-12-17 edit)
- User installed the LottieFiles motion-design skill (https://github.com/LottieFiles/motion-design-skill, MIT, Markdown guidance only — no code copied into the artifact) and asked to optimise the canvas motion with it. Skill lives at `~/workspace/custom-skills/motion-design/`; principles applied from SKILL.md + patterns/entrance-exit.md + patterns/state-feedback.md.
- Motion identity: Corporate archetype (pro tool) — signature easing cubic-bezier(0.2,0,0,1), entrance decelerate cubic-bezier(0.05,0.7,0.1,1), exit accelerate cubic-bezier(0.3,0,1,1); durations 120/220/320ms, exits ~180ms (65-75% rule). Cards are "paper" material: only new-card entrances and the toast get a ~3% overshoot settle.
- Implemented: motion tokens + keyframes in theme.css (transform/opacity/box-shadow only, older-WebView safe); press feedback (scale 0.97) on buttons; directional menu/panel/sheet entrances with matching exits via a `usePresence` hook; inspector bottom-sheet on phones / side panel on desktop; new-card pop, first-open stagger (35ms apart, capped 280ms), tidy-up card glide, drag lift + settle, connect-port pulse + new-edge draw-in, toast/banner in-out, empty-state choreography, save-dot pulse.
- JS motion: interval-driven viewport glides (timestamp progress, so a throttled WebView still lands the move) (fit/tidy/focus/zoom buttons/minimap/reveal) with the same cubic-bezier solved in code, log-space zoom interpolation, distance-scaled duration; pan flick inertia with exponential decay; direct manipulation (wheel/pinch/drag) cancels glides instantly. `prefers-reduced-motion` disables CSS animations and JS glides/inertia.
- No data, schema, or action changes; existing boards/cards untouched.

## Export menu optimisation (2026-12-18 edit)
- User approved the proposed scheme (modelled on Jimeng/Liblib/Figma export menus): fix the export dropdown card (right-aligned, width capped to viewport, no clipped text) and add export formats grouped by purpose.
- Formats, all generated client-side from the already-loaded board (no new packages, no server round-trip except import): 资产包 ZIP (store-only ZIP writer with CRC32 in App.tsx; images/ per card fetched from their blob URLs + 人物资产包.md + 提示词.txt + 资产清单.csv + 项目数据.json + ComfyUI工作流.json + 说明.txt), 画布 PNG (board redrawn on an offscreen canvas — dot grid, edges, cards, images — up to 2x, capped 4096px/side), Markdown 资产包 (existing, now also covers 参考图/便签), CSV 清单 (UTF-8 BOM for Excel), ComfyUI 工作流 JSON (existing), 项目数据 JSON (`format: "infinite-canvas-project"`, nodes/edges/positions; imageFile names reference the ZIP's images/).
- Import: 导入项目 JSON in the same menu parses that format client-side and calls the new `importBoard` server action, which creates a new board and restores nodes/edges (images are not embedded in JSON; the ZIP's images/ folder is the image backup, re-uploaded per card). Existing boards/cards untouched.
- Filenames carry project name + date (e.g. 小鹿lumi-资产包-20261218.zip); ZIP/PNG/import show progress/busy state and the completion notice names the exported file. Asset-list footer now leads with the ZIP export.

## Big-factory canvas optimisation, all three batches (2026-12-18 edit)
- User approved the full proposal modelled on Jimeng/Liblib/Figma/Miro. No new packages or external sources; all client interaction + existing server actions, plus the schema additions below.
- Batch 1 (basics): marquee multi-select (mouse drag on blank; space/middle/touch pans; Shift adds), batch toolbar (copy/frame/favorite/align/distribute/delete), shortcuts (space pan, Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y, Ctrl+C/V incl. pasting clipboard images, Ctrl+D, Ctrl+A, Delete, arrows nudge, F frame, 0 fit, +/- zoom), undo/redo (client history of observed board states, bursts coalesce ~900ms; restore via new `replaceBoardState` action preserving node/edge ids and image blob keys, so deleted cards return with pictures), alignment snapping with guide lines while dragging/resizing, double-click blank opens a create menu at that spot, right-click context menus for blank/card/edge.
- Batch 2 (asset management): `frame` node kind (group box; membership = card centre inside frame; dragging frame moves members; frame-only or whole-group delete; group-scoped ZIP/PNG/Markdown export; tidy skips framed cards), asset-list filters (type chips, tag chips, favorites) with fly-to + highlight pulse, tags + favorite on every card (`data.tags` / `data.favorite`, star badges, list quick-toggle), image preview modal (double-click card / inspector image / list button; prev-next, arrow keys, copy prompt, download, locate).
- Batch 3 (generation workflow): one-click prompt copy everywhere (card toolbar, inspector, preview), shot inspector live composed-prompt preview now including linked prompt cards plus a copy-composed button, edge relation labels (`edges.label` column, defaults by kind pair e.g. character->shot 出场， click label to edit/delete; labels flow into Markdown relations, project JSON import/export, PNG export), version history (`snapshots` table; auto snapshot on open throttled hourly + every 5 min while changing, deduped server-side, newest 30 autos kept; manual named versions; restore auto-backs-up current state first).
- Schema: migration 0003 adds `edges.label` and `snapshots` table; `frame` reuses `nodes.kind` text column. New actions: updateEdgeLabel, batchUpdateNodes, deleteNodes, cloneNodes, replaceBoardState, listSnapshots, createSnapshot, restoreSnapshot, deleteSnapshot. `nodeOut` now also returns `imageBlobKey` so undo/redo/clone can preserve image references. Existing boards/cards untouched.

## Big-factory optimisation round 2 (2026-12-18 edit)
- User approved the full second proposal (generation, performance, templates, collaboration/share, smart organisation). No new packages or external sources.
- Generation: `generateFromCard` composes the prompt server-side (character consistency prompt / shot linked characters + prompt cards + scene fields / image & prompt cards), generates via `ctx.tool.generate_media`, lands the result as a new image card beside the source with a 生成结果 edge, and records it in the new `generations` table. `generateImage` (replace reference) also records history. Inspector shows per-card generation history with side-by-side compare, place-back, set-as-card-image and delete (`listGenerations`/`placeGeneration`/`applyGeneration`/`deleteGeneration`). Honest limit surfaced in UI: the generation channel takes text prompts only, no reference-image input, so consistency comes from the card's prompt text.
- Performance: uploads are downscaled/compressed client-side (max 1920px, WebP q0.88; transparent PNGs stay PNG; GIFs keep animation) with a 480px thumbnail stored as `nodes.thumb_blob_key` (migration 0004); cards/list render thumbnails with lazy loading, previews load full images. Viewport culling skips rendering off-screen cards/edges when a board has >60 cards.
- Templates: project templates (`createBoardFromTemplate`: 短剧项目 / IP 表情包 nine-grid / 人物 IP) seed generic card structures + edges; card templates (`card_templates` table, save/apply/delete/list) reuse any card incl. image reference across projects from the project menu.
- Collaboration/share: shell owns in-app sharing, so instead of a share link: read-only presentation mode (pan/zoom/preview/export only, editing chrome hidden, shortcuts guarded), comment cards (`comment` kind, 待处理/已解决, linked 批注 edges, included in Markdown/CSV/list filters), and a standalone read-only HTML export (images embedded as data URLs) to send to others.
- Smart organisation: 整理 menu — 按类型分列 / 按类型横排 (one row per type) / 网格排版 (type then numeric title), plus duplicate-image detection (shared-blob grouping + 8x8 perceptual average-hash, hamming ≤4) with a cleanup panel (locate, keep-first delete-rest).
- Schema: migration 0004 adds `nodes.thumb_blob_key`, `generations`, `card_templates`; `comment` reuses `nodes.kind` text. Existing boards/cards untouched; sandbox test board/template/generation rows do not ship.

## Video-workflow optimisation round 3 (2026-12-18 edit)
- User approved the full third proposal (video generation workflow, character consistency, asset library, detail experience). No new packages or external sources.
- Video: shot cards gain 镜号 seq / 景别 shotSize / 音效 sound / 转场 transition / 负面 negative fields (existing 时长/运镜/台词 kept); `shotVideoPrompt` composes all of them plus first/last frame titles. Storyboard order = seq then reading position; 整理 menu 一键编号 writes seq. First/last frames reference image cards (`data.firstFrameId/lastFrameId`, inspector selects + thumbnails, generation history can set them). Exports: 分镜表 CSV + 逐镜提示词包 TXT in the export menu （视频制作 group) and inside the ZIP; Markdown/prompt text list shots in storyboard order with total duration.
- Consistency: character lock (`data.locked`) — inspector disables prompt/negative editing, reference upload/remove/AI-generate and prompt expansion while locked; server `updateNode` rejects prompt/negative changes on a locked card until unlocked; generation (character + shot) always carries locked characters' consistency rules + negative prompt. Multi-angle slots （正面/侧面/背面/表情集 in `data.slot*`) with inspector selects/thumbnails, one-click creation of missing slot cards wired with labelled edges, completeness badge on the card and in Markdown.
- Asset library: new `listLibrary` action aggregates character/image/prompt/shot/adapter cards across all boards with category (`data.category`, new select fields on character/image/prompt: 背景/道具/场景/表情/服装…), tags and thumbnails; `insertFromLibrary` clones a card into the current board (image blob shared, board-local references stripped). Library panel: search + category chips + 放入画布 button + HTML5 drag onto the canvas (drop position honoured).
- Details: minimap click already existed — now drag-to-pan too; viewport bookmarks (`view_bookmarks` table, migration 0005; list/create/delete actions; menu on the zoom cluster); card cover image (`data.coverNodeId` select in inspector, rendered on card) and pin-to-top (`data.pinned`, render order + z boost, inspector/batch/context-menu toggles; colour swatches already existed); offline cache — last workspace+board saved to localStorage, network loss or load failure falls back to read-only cached canvas with a banner, auto-refetch and unlock on reconnect.
- Existing boards/cards untouched; new fields live in the existing JSON `data` column.

## AI / batch / image-edit / data-safety / mobile optimisation round 4 (2026-12-18 edit)
- User approved the full fourth proposal (AI in canvas, batch generation, image editing, data & safety, mobile gestures). No new packages or external sources.
- AI assistant: `aiAssist` action (ctx.inference.complete with card + linked-card context) — rewrite prompt / dialogue / split into shots / ask; result is a draft the user writes back (prompt field, dialogue field, character 标志台词 `data.lines`, note text), split-shots creates linked shot cards, ask can save as a note card. `createProjectFromStory` turns a one-sentence synopsis into a new board: character cards (appearance/outfit/vibe/style + English consistency prompt + negative) in a left column, shot cards in a grid with seq/shotSize/scene/action/camera/dialogue/sound/duration, character->shot 出场 edges by name match, plus a synopsis note. Entries: project menu, empty state, blank-canvas menu.
- Batch generation: client queue over selected generatable cards (or all shots from the tidy menu), sequential `generateFromCard`, progress panel with cancel and failed-retry. Multi-variant: `generateVariant` reuses the extracted `composeGeneration` prompt composer, generates one candidate into generation history without landing a card (variation twist per index); picker modal generates 4/9 sequentially with per-slot retry, select, place back (grid), apply as card image, or place all. Honest limit unchanged: text-prompt generation, no reference-image input.
- Image editing (client-side canvas, results uploaded via existing `uploadImage` or saved as a new linked image card; locked cards can only save-as-new): crop with aspect presets and drag/resize box, background removal by border flood-fill against corner colour with tolerance + feather (plain/light backgrounds; transparent PNG out), 2x upscale with high-quality smoothing + unsharp convolution, ellipse annotations with notes stored in `data.annotations` (badge on card) and optional comment-card creation.
- Data & safety: migration 0006 adds `trash_items` + `activity_log`. Card/board deletes move to trash first (payload = full nodes/edges incl. image blob keys; board delete keeps blobs/snapshots/generations/bookmarks for restore); restore recreates with new ids, remaps edges (edges to surviving cards reconnect), reattaches board history; purge deletes only blobs unreferenced by nodes/templates/generations/other trash. Activity log records create/edit/duplicate/delete/restore/generate/upload/AI/export/backup/import/restore-version (pruned to newest ~500), viewable per-board or all. Auto-backup: localStorage setting (default on, 15/30/60 min); while the canvas is open, if the board changed since the last backup and the interval passed, the asset ZIP downloads to the device and the event is logged; manual backup button in the same panel. Entries: export menu 数据与安全 group, project menu footer, blank-canvas menu.
- Mobile: pinch zoom already existed; added long-press (550ms, haptic tick) context menu on cards and blank canvas, edge auto-scroll while dragging a card against the screen edge (viewport pans, card world position accumulates), and bottom-dock ordering by per-tool usage counts in localStorage (mobile only; desktop rail order unchanged).
- Existing boards/cards untouched; sandbox test boards/generation do not ship.

## Single-image PNG export + fine cutout (2026-12-18 edit)
- User approved the proposal: per-card PNG export (original / transparent), fine cutout edge (feather 1-3px, white-halo removal, solid interior), checker/dark/light preview, local brush repair, batch transparent ZIP.
- No new packages or external sources; all client-side canvas pixel work in App.tsx. Fine cutout engine (`computeCutout`): backdrop colour = border median, auto tolerance from border spread; flood from borders only (enclosed eye whites/highlights stay opaque); uncertain band alpha solved by colour matting (nearest subject/backdrop colours propagated BFS, C = a·F + (1-a)·B); speckle cleanup; edge shrink （收边） + feather （羽化）; colour decontamination un-blends backdrop from semi-transparent pixels (no white halo on dark backgrounds). Work resolution capped at long edge 1800px; original mode exports at natural size.
- Entry points: card context menu, inspector 导出 PNG button, image-preview header; dialog offers mode （透明/原图）, size （原尺寸/1024/512 long edge), trim transparent margins, sliders （去除强度 auto/manual, 羽化， 收边， 去白边强度）, erase/restore brush (override layer survives slider recomputes), save-as-transparent-card, download with card-name filename; exports logged to activity log. Multi-select toolbar + context menu batch-export transparent PNGs as ZIP (auto tolerance per image, trimmed, progress notices). (The image editor's old 去背景 tab was removed 2026-12-18; this dialog is the single cutout entry.)
- Verified in audit probe on the user's 小鹿定稿-治愈乖巧 card (sandbox copy): checkerboard and dark previews show clean fur edge, solid eye whites, no white halo; a faint ground-shadow remnant under the feet remains by design (semi-transparent) and is removable with the erase brush or higher tolerance. Existing boards/cards untouched.

## Inspector slimming (2026-12-18 edit)
- User approved the redundancy proposal from their screenshots of a single reference-image card. No new packages, sources, schema, or server actions; client-only restructure of the Inspector + node toolbar in App.tsx.
- One prompt box: the separate "AI 生成参考图的提示词" textarea (unpersisted local state) is gone; AI reference generation now reads the card's persisted 提示词 field, falling back to appearance/outfit/vibe/style/caption when empty (character cards still get the reference-sheet suffix). Prompt field gains an inline 复制 button.
- Panel opens on core content only: name, image + 上传/移除/编辑/导出 PNG, primary fields per kind (image: 说明+提示词； character: 外貌/服装/气质/一致性提示词； shot: 镜号/景别/场景/动作/运镜/台词…), then one compact row: 素材分类 select + 标签 input + 收藏/置顶 icon toggles. Everything else folds into default-closed `InspectorSection`s: 更多设定 (secondary fields, filled-count hint), 一致性锁定与多角度槽， 首尾帧与视频提示词， AI 生成与助手 (generate-from-card + history, AI 生成参考图， AI 扩写， AI 助手）, 外观 （标记色/封面图）. Adapters keep all parameters visible; frame group actions stay visible.
- Bottom duplicate button bar removed (连线/复制卡/复制提示词 live on the card's floating toolbar only). 存为模板 + 删除 moved into the inspector header ⋯ menu, delete two-step confirm; the floating toolbar's 删除 likewise moved into its own ⋯ menu with two-step confirm.
- Auto-save replaces the big save button: edits debounce-save after 900ms, header shows 待保存/保存中/已保存/保存失败·重试； flushSave() is awaited before generate / variants / save-template / workflow export / AI assistant / angle-slot creation and on close/unmount, so server-side readers never see stale card data. Title only rides along when changed (activity log not spammed per burst). Outside changes (toolbar favourite, annotations) are adopted when no local edit is pending. Panel narrowed 348px -> 320px desktop, phone sheet 68% -> 64% max height.
- Verified in audit probe on the user's 小鹿表情动作九宫格-短手版 card (sandbox copy): panel shows image ops + 说明 + one 提示词 + 分类/标签 row + folded AI/外观； editing 说明 flipped header 待保存 -> 已保存 and persisted across viewport reload (sandbox only); AI section expands; ⋯ menu shows 存为模板/删除. Existing boards/cards untouched.

## Polish / onboarding / search / stability round 5 (2026-12-18 edit)
- User approved the full fifth proposal (onboarding, visual unity, feedback, findability, stability). No new packages, sources, schema, or server actions; client-only.
- Onboarding: three-step guide （建卡 → 连线 → 生成/导出） auto-shows once after first successful open (`canvas-guide-v1` in localStorage; skip/finish marks done), reopenable from help and the empty canvas. Empty states unified (`EmptyState`: medallion + hint + next-step action) for canvas (existing, plus guide entry), asset list (create character / clear filters), asset library (close-and-create / clear search), and global search no-results.
- Visual spec: theme.css gains radius scale (10/14/20/24), semantic status tokens (--danger/--success/--warning/--info + soft tints, dark variants), shared .ui-btn/.ui-chip/.ui-icon-btn/.kbd styles, visible keyboard focus ring. Card type colours desaturated/deepened so badges sort rather than shout; light-only status chips (emerald/rose/sky-100) and text-red-500 replaced with tokens that adapt to dark mode. Boot error screen follows system theme.
- Feedback: notice becomes a typed toast (success/error/info) with optional action button and close; delete node(s)/edge toasts carry 撤销 (waits for the history stack to observe the deletion, then undoes); key mutation failures (create/save/delete/duplicate/connect/upload/generate/batch/clone/label/snapshot/restore) show error toasts with working 重试. Dangerous ops keep their existing two-step confirms everywhere (card, board, trash purge/empty, snapshot restore/delete), now in the unified danger colour.
- Findability: global search palette (header button + Ctrl/Cmd+K, works while typing and in read-only) searches current-board cards (title/tags/kind/all fields incl. prompts, ranked, snippet shown), other projects' assets via existing `listLibrary` (jump to original card cross-board via pending-focus, or 放入画布）, and projects; keyboard ↑↓/Enter/Esc. Empty query shows 最近使用 (localStorage `canvas-recent-cards`, recorded on selection, cap 12) and 常用卡片 (favourite/pinned) plus projects.
- Stability: `SafeImage` auto-retries failed images twice with cache-busting backoff, then offers manual 重新加载 (card, inspector, preview, list/library/search thumbs). Opening shows skeleton cards instead of a lone spinner (slow-open retry kept). Asset list renders in 150-card slices and library in 60-item slices with 显示更多， on top of existing viewport culling/lazy thumbs. Boot error boundary adds 清除本地缓存并重载 (offline cache/tool usage only; server data untouched).
- Verified in audit probe (sandbox copy of 小鹿lumi, mobile viewport): guide steps 1→3 and finish; search 定稿 finds both 定稿 cards with thumbnails and jumps/focuses the card; deleting 小鹿定稿-治愈乖巧 via inspector ⋯ two-step confirm shows 已移入回收站 toast with 撤销， clicking it restores the card （已撤销）; reopening search with empty query lists the card under 最近使用. Existing boards/cards untouched.

## Jimeng-style card top bar (2026-12-18 edit)
- User supplied a Jimeng screenshot (selected image card with a dark floating toolbar above it) and approved the proposed scheme. No new packages, sources, schema, or server actions; client-only (App.tsx + theme.css `.dark-bar` / `.dark-menu` spec, `--selection` blue outline token).
- Single-card top bar: dark translucent capsule above the selected card, icon + text in one row — 生成 / 多角度 / 抠图 / 超清 / 编辑 / 导出 / 更多 (preview icon at the right end). Every button maps to an existing capability: 抠图 opens the fine-cutout dialog in transparent mode, 导出 opens it in original-PNG mode, 超清 opens the image editor on its upscale tab, 编辑 on crop; 多角度 creates a character's angle-slot cards or, on an image card, opens the variant picker preset to different viewpoints. Character cards add 锁定/解锁 (same `data.locked` as the inspector), shot cards get 出图 / 首尾帧 / 复制 (首尾帧 expands + scrolls the inspector to its first/last-frame group). Low-frequency actions （复制卡 / 连线 / 收藏 / 复制提示词 / 替换·移除图片 / 存模板 / 置顶 / 删除 two-step) live in the dark 更多 menu; frame and adapter cards keep their group/workflow export on the bar.
- Card name label sits above the top-left corner (selected card always, every card when zoomed out), selection outline is blue (`--selection`) on cards, frames, drag state, minimap and the search-locate pulse. The bar counter-scales against canvas zoom (readable down to fit-all), shifts sideways at canvas edges, flips below the card when it hugs the top, and scrolls sideways on phones with 更多 pinned at the right end; the phone property sheet caps at 62% and locate/search centres the card in the strip above it so the bar stays reachable.
- Multi-selection: the same dark capsule floats above the selection bounding box and follows it — 已选 N 张 / 批量出图 / 批量导出（透明 PNG ZIP) / 分组 / 对齐 (left/top/distribute dropdown) / 删除 (trash + undo toast) / 更多 （复制 / 收藏 / 置顶） / 取消， replacing the old bottom-centre batch pill.
- Verified in audit probe on the sandbox copy of 小鹿lumi: image-card bar + 更多 menu, 抠图 opens transparent mode (clean edge), 超清 opens the upscale tab, 导出 opens original mode; a sandbox character card shows 生成/多角度/上传/锁定 and lock toggles to 已锁定； a sandbox shot card shows 出图/首尾帧/复制 and 首尾帧 expands the inspector frame group; Ctrl+A shows the batch bar above the selection with a working 对齐 dropdown; phone viewport shows the bar above the tapped card with the sheet below. Sandbox test cards do not ship; existing boards/cards untouched.

## Jimeng immersive layout (2026-12-18 edit)
- User supplied two Jimeng screenshots (full-screen dark canvas + asset-management panel) and approved the proposed scheme, replacing the Figma three-column layout from the previous round. No new packages, sources, schema, or server actions; client-only (App.tsx + theme.css round 10). Layout patterns borrowed only — no Jimeng branding, copy, icons, or assets.
- Immersive full-screen dot canvas, dark theme by default (near-black, remembered per device in `canvas-theme`), light theme one tap in the top bar (phone: top 更多 menu); theme class on `<html>` so canvas PNG export follows. No docked left/right columns.
- Top thin bar: project name (menu: switch/rename/create/templates/story/trash) + 资产管理 + node count + saved status on the left; search / history / theme / export / more on the right.
- Left floating vertical icon rail (pure icons, hover tooltip names): select, text/prompt, image, character, shot, connect, frame, upload, more-tools (note/comment/IP-Adapter/InstantID). Rail glides right beside the asset drawer on desktop.
- 资产管理 drawer slides from the left: 画布资产 (search nodes, kind/tag/favorite filters, frame groups with indented member thumbnails + names, click to locate, eye hide/show — the old Layers function) and 全部资产 (cross-project library, drag/放入画布); collapsible back to full-screen canvas. Its old export footer was removed (top export menu is the single entry).
- Property editing is a floating rounded panel on the right only while a card is selected (drag-resizable, collapsible to a pill, bottom sheet on phones); project-settings panel removed — fit/bookmarks live in the bottom-left zoom capsule, minimap toggle in top 更多, export in the top bar.
- Bottom-left zoom capsule (undo/redo, −, %, +, fit, bookmarks; compact on phones with undo/redo in 更多）, bottom-right 与 AI 对话 capsule (selected card: opens the panel AI assistant and focuses its input; no selection: one-sentence AI project), minimap above the zoom capsule.
- Edges stay thin curves with relation labels; the selected edge (or an edge touching the selected card) shows a Jimeng-style "+" at its midpoint that inserts a prompt/shot/image/note card between the two ends (old edge replaced by two). Frame groups keep title + member count; card name label above the top-left and the dark card top bar are unchanged from the previous round.

## Docked asset column + on-demand panels (2026-12-18 edit)
- User supplied Jimeng screenshots (asset panel as its own left column; their canvas with top bar + property panel both popped on selection) and approved the scheme. No new packages, sources, schema, or server actions; client-only (App.tsx + theme.css round 11).
- 资产管理 is now a separate docked column left of the canvas (flex layout, canvas shrinks, push-in margin animation; full-screen on phones, tap a card closes it then flies there). Tool rail / top bar / zoom / AI capsule live inside the remaining canvas area; context-menu and minimap coordinates account for the column offset.
- Selecting a card shows only the blue outline + icon-only top bar (names on hover/aria-label; batch bar likewise). Panels appear only when their function is picked, one at a time: 属性 icon in the top bar opens the property panel (properties only — generation section and resident AI assistant removed; double-click a text card also opens it), 生成 icon opens a generate panel (instruction, orientation, generate, 多版本 / 换到本卡 / 扩写提示词， generation history with compare/place/apply/首尾帧/delete), 与 AI 对话 capsule is the AI assistant's only entry (改提示词 / 想台词 / 拆镜头 / ask, write-back saves directly). Clicking blank canvas or Esc closes the panel; the property panel retargets when another card is clicked while open, generate/AI close when selection moves. Desktop panels stop above the AI capsule so it stays tappable; on phones the capsule hides while a bottom-sheet panel is open.
- Correct cutout icon: 抠图 uses ScissorsLineDashed (scissors along a dashed cut line) in the top bar, 更多 menu, preview header and PNG-export dialog; 编辑 uses SquarePen (Crop stays on the 裁剪 tab), 多角度 unified to Rotate3d, 属性 is SlidersHorizontal.
- Verified in audit probe on the sandbox copy of 小鹿lumi: desktop selecting 小鹿表情动作九宫格-3D毛绒版 shows only the icon bar, no panel; 属性 opens the properties-only panel; 生成 replaces it with the generate panel; the AI capsule (initially covered by the generate panel, fixed by the bottom offset above) replaces it with the AI panel; 资产管理 opens the docked column with the canvas shrunk beside it （画布资产 list and 全部资产 thumbnail grid). Phone: asset column full-screen, tapping 小鹿定稿-治愈乖巧 closes it, flies there and shows only the icon bar (rail-avoidance shift keeps it clear of the tool rail, 属性 pinned outside the scrolling actions, preview moved into 更多 so the bar fits one row); 属性 opens the properties-only bottom sheet with the AI capsule hidden; 抠图 opens the transparent-PNG dialog with the dashed-scissors icon and a clean edge. Ctrl+A batch bar is icon-only with the 已选 count. Existing boards/cards untouched.

## Slim edit dialog (2026-12-18 edit)
- User said the edit dialog was redundant and approved the proposed scheme. Client-only (App.tsx); no packages, sources, schema, or server actions.
- 编辑 dialog now holds only 裁剪 / 圈注 (two-tool icon row, params only under the active tool, preview stage enlarged to 50-54vh, header title + close, footer exactly 应用 / 存为新卡 — 圈注: 应用 / 生成批注卡; cancel via X or backdrop, no 预览效果 button).
- 去背景 tab deleted (抠图 only via top-bar scissors → PNG export dialog, incl. save-as-transparent-card); 超清 tab deleted from 编辑 — top-bar 超清 opens the same dialog in single-tool mode (title 超清, no tab row, size before → after, 应用 / 存为新卡). One function, one entry.

## Shapes / layers / audio / timeline / subjects (2026-12-18 edit)
- User approved the full five-block proposal (Figma/Jimeng-style). No new packages or external sources; three new node kinds (`shape`, `audio`, `subject`) reuse the `nodes.kind` text column (no migration, no CHECK constraint), style/reference fields live in the JSON `data` column.
- Shapes: rect/ellipse/triangle/diamond/line/arrow rendered as inline SVG; fill/stroke/width/radius/opacity/rotation/label in `data`; top-bar + inspector style controls; drawn in canvas-PNG export, simplified block in read-only HTML; tidy-up skips shapes.
- Layers: explicit z-order (selecting no longer auto-brings-to-front), top-bar 更多 layer actions, docked layers column (drag reorder desktop, up/down buttons touch, hide/show, layer lock `data.layerLocked` blocks drag/resize/delete). `batchUpdateNodes` extended with optional `z`/`data` (also rewrites timeline `seq`).
- Audio: `uploadAudio` action (audio/*, ≤20MB) stores the file as the card's media blob (`image_blob_key` reused; client `hasCardImage` keeps audio out of image paths, library returns null imageUrl); client decodes waveform peaks (56 buckets) + duration with metadata fallback; card plays/pauses with progress; drag-drop/paste audio onto canvas; linked to shots by edge, flows into Markdown/CSV/prompt pack/ZIP (`audio/` folder)/read-only HTML `<audio controls>`/generation sound context.
- Timeline: bottom panel over shot cards ordered by `data.seq`; clip width ∝ parsed duration, drag or arrow reorder rewrites seq 1..n, total duration, click locates card; preview plays shot images + dialogue subtitles in order with linked audio. Preview per-shot time = parsed duration clamped 2-10s (default 3s).
- Subjects: dedicated card kind mirroring character consistency fields + multi reference images (`data.refIds`, board-local image-card ids; stripped on cross-board insert) + consistency lock; 资产管理 gains 主体库 tab (cross-project subject/character list, insert, or one-tap 引用到镜头 when a shot is selected); shot inspector chips toggle subject/audio edges; generation/export composition includes subjects like characters. Honest limit unchanged: generation is text-prompt based, subject references travel as prompt/negative/consistency text + reference list, not image conditioning.
- Verified in audit probe on a sandbox test board （主体/箭头/音频/两镜头 + edges, tiny WAV via uploadAudio): timeline panel + preview with subtitle and audio label, layers column order/lock/eye controls, shape selection outline + style top bar, subject library tab listing and insert entry. Sandbox rows do not ship; existing boards/cards untouched.

## AI composer with sensed picture references (2026-12-18 edit)
- User supplied a Jimeng screenshot (selected 商品图 appears as a reference chip inside the AI input box) and approved the scheme: no separate "send" step. The 发到对话 confirm dialog and the AI-assistant side panel are replaced by one floating 与 AI 对话 composer (bottom-right, dark, Jimeng-style).
- Selecting picture(s) is sensed immediately: the capsule carries the first thumbnail (+ count when multi), and the composer opens with the selected pictures as removable reference chips above the input; changing the selection updates chips live, multi-select carries several (max 12 sent), deselecting forgets a chip removal. Typing + send (Enter or ↑) hands words + referenced originals to the main chat together via `sendToChat`; sent lines stay as bubbles in the composer for follow-ups. Card top-bar / batch-bar 发到对话 now just opens this composer with the reference already attached.
- `sendToChat` extended: `nodeIds` may be empty (plain message to the main chat when nothing is referenced), instruction cap 500 → 2000 chars. 改提示词 / 想台词 / 拆镜头 quick tags and write-back moved into the composer when one card is selected; one-sentence AI project remains in the project menu / empty canvas.

## Shipwright quality audit + tests (2026-12-18 edit)
- User asked for a GitHub software-design skill, then approved installing shipwright (https://github.com/saadjangda/shipwright, markdown skill installed by the main agent at `~/workspace/custom-skills/shipwright/`) and optimising the canvas per its Ship Mode with unit + security tests to big-factory standard. Full report: `TEST-REPORT.md` in the artifact root.
- Pure logic extracted for testability, behaviour unchanged: `client/src/lib/core.ts` (cutout pixel engine `cutoutFromPixels`, card-internal layers, shape styles, ZIP/CRC32, filename/HTML/CSV/colour guards, tag/duration parsing) and `server/src/core.ts` (upload magic-byte sniffing, strict base64, coordinate/data/blob-key bound schemas, parseData, edge labels). App.tsx keeps DOM wrappers; actions.ts wires validation into handlers.
- Security fixes: image/audio uploads verify magic bytes against the declared type (audio allowlist + canonical stored content type), invalid base64 returns a readable error, request coordinates/deltas/z bounded, card data key count/length capped (response schema stays loose), blob keys reject traversal, shape/layer colours whitelisted (closes style injection into exported read-only HTML via imported JSON), CSV formula-injection guard, filename sanitiser hardened (control chars, leading/trailing dots, Windows reserved names), escapeHtml covers single quotes, upload kind guards (no image on audio cards and vice versa), client infers audio MIME from extension when the picker reports none.
- Performance: migration 0007 adds board/blob indexes (schema.ts declares them too). Dead code: 3 unused vars removed; client+server typecheck now clean.
- Tests: `tests/` (bun test, 38 tests, 145 assertions, all passing; core modules 93.9% functions / 86.2% lines). `bun run test` / `test:coverage` scripts added. No new packages, no schema/data changes beyond indexes; existing boards/cards untouched.

## Shipwright reliability / security / observability round (2026-12-18 edit)
- User approved the full shipwright-scheme list (reliability, performance,
  security, accessibility, testing, observability). No new packages or
  external sources. Full report appended to `TEST-REPORT.md`.
- Reliability: core edits (update/batch/delete/edge/label) auto-retry with
  backoff, then persist to a local offline queue (coalesced per card,
  capped, crafted entries rejected on parse) replayed on reconnect/open;
  queued deletes hide locally. Optimistic locking via `expectedUpdatedAt`
  on content saves (updateNode/batchUpdateNodes) — stale saves are refused
  with a refresh prompt instead of overwriting another device's edit.
  Inspector crash drafts persist locally and restore on reopen when the
  card baseline still matches (7-day expiry).
- Security/observability: migration 0008 adds `ops_log` (rate hits,
  rejections, conflicts, client errors, slow ops; pruned, no card content).
  Rate limits on generate/AI (60/min, 300/h) and upload (120/min, 600/h).
  Audit log completed for edges/clone/undo/snapshots/templates/bookmarks/
  library/generation-history/batch edits/conflicts/rate rejections.
  New actions: `reportOps`, `listOps`, `getHealth`; client 运行状态 panel
  in 更多. Dependency scan script `audit:deps` added; this round's run was
  refused by the npm registry (403), recorded honestly in TEST-REPORT.
- Performance/a11y: shared prebuilt search index for global search + asset
  list; thumbnail-first lazy images with fetch priority split (preview
  eager); listener/timer/object-URL cleanup audited; toast aria-live;
  44px touch targets on coarse pointers; error+retry states for trash/
  activity/ops/templates/bookmarks/history panels.
- Tests: 72 pass (17 new reliability tests), coverage 95.7% functions /
  90.2% lines on pure-logic modules; sandbox integration verified health,
  optimistic-lock refusal without overwrite, ops/conflict logging.
  Existing boards/cards untouched; sandbox test board deleted.

## UI design mode (2026-12-18 edit, ui-designer skill)
- User asked whether the canvas can generate Figma-like App/Web UI designs, approved installing the ui-designer skill (https://github.com/freeheart/ui-designer, installed by the main agent at `~/workspace/custom-skills/ui-designer/`, markdown + references only) and adding UI design per the scheme. open-pencil was considered and rejected as too heavy to embed.
- Model follows the skill's design.json (frames / theme tokens / flat nodes) adapted to one canvas card: new node kind `ui` (existing text column, no migration), the whole design stored as JSON in `data.uiDesign` (bounded 120k chars server-side, other fields stay 4000; client `parseDesign` sanitises types/colours/coords, max 200 elements).
- Pure logic in `client/src/lib/ui-design.ts` (frame presets phone 390×844 / tablet / desktop 1440×900, 4 theme-token presets, 16 element types, 30-component library, rubric critique with one-tap fixes, HTML / React+Tailwind / tokens.css / skill-format design.json export); editor UI in `client/src/UiDesign.tsx` (component library, layer tree, drag/resize, inspector, tokens, AI, export; mobile tab views). Entry: 更多工具 → UI 设计 / AI 生成 UI, card top bar, double-click, context menu, Ctrl+K commands.
- AI via `ctx.inference.complete` server actions `generateUiDesign` / `reviseUiDesign` / `critiqueUiDesign` (rate-limited `ai` bucket; bounded element-plan schema; server clamps elements inside the frame; revise preserves the card's theme tokens). No new packages; existing boards/cards untouched.
- Tests: `tests/ui-design.test.ts` (9 tests: round-trip, crafted-JSON sanitisation, 30 components insert in-frame, skill design.json shape, critique+fixes, export escaping, storage bound). Suite now 81 pass.

## iOS spec optimisation of UI design mode (2026-12-18 edit, apple-design skill)
- User supplied a health-App UI screenshot, asked for iOS-style refined/simple design aligned with big-factory standards, approved installing apple-design (https://github.com/tzzs/apple-design-skill, installed by the main agent at `~/workspace/custom-skills/apple-design/`, markdown HIG reference only) and optimising UI design per the iOS spec. Spec numbers grounded in the skill references (accessibility/typography/layout/materials-color/components): body 17pt, min 11pt, control 44×44pt, contrast 4.5:1 (3:1 at 18pt+/bold), semantic system colours with light/dark variants, Liquid Glass reserved for controls/navigation (not content), tab bar ≤5 with labels, one prominent button per view.
- Presets: `ios-light` / `ios-dark` theme presets (systemGroupedBackground #F2F2F7 / #000, surface #FFF / #1C1C1E, label/secondaryLabel/separator, systemBlue #007AFF / #0A84FF, systemGreen/Orange/Red, radius 12, body 17) listed first; new UI cards and AI generation default to iOS light. `IOS_TYPE_SCALE` (largeTitle 34 → caption2 11 with weights/leading) and `IOS_LAYOUT` (margin 16, safe areas 59/34, nav 44, tab bar 49+34=83, touch 44, radii card 12/button 14/search 10) exported from `client/src/lib/ui-design.ts`; element defaults follow (button 50/r14/17 semibold, input 44/r10, switch 51×31 system-green, hairline divider).
- Default phone design is now an iOS large-title page (34pt title below safe area, search field, grouped card, one prominent button, tab bar with icon+11pt labels + home indicator) and passes the HIG critique with zero findings in both iOS themes.
- Components: new iOS group (8 modules: large title, nav bar, grouped list with coloured icon squares/toggle/value+chevron/inset hairlines, tab bar, search field, segmented control, button group, health-style data card) ahead of the existing 30.
- Critique is now an HIG check: safe-area intrusion (top 59 / bottom 34, one-tap move), type-scale adherence (snap to nearest system style), tab count >5, single primary button, contrast per HIG tiers, 44pt targets (switch visual exempt), 11pt floor; editor property panel gains iOS type-scale quick-pick chips; chart bars render rounded with baseline + axis labels (no solid colour block).
- AI: `generateUiDesign`/`reviseUiDesign` prompt rewritten to the HIG spec (safe areas, margins, semantic tokens only, type scale, component metrics, tab-bar construction, chart rules) and the server enforces it on assembly (font sizes snapped to the type scale, system corner radii, 44pt minimum control height) regardless of model output; `critiqueUiDesign` reviews against the same HIG dimensions. Theme enum gains ios-light/ios-dark (default ios-light); revise detects iOS themes from stored bg.
- Export: tokens.css now carries iOS semantic colour aliases, the full type scale, layout/safe-area/touch-target constants; skill design.json fontSize map uses the iOS scale names.
- Tests: 5 new iOS tests (presets/contrast, default page HIG-clean, iOS components in-frame, HIG critique + fixes, token export); suite 86 pass. No new packages, no schema changes; existing boards/cards (incl. the user's health-App and 小鹿 App designs) untouched — iOS restyle applies to new/AI-generated designs and one-tap HIG fixes only.

## Anti-slop optimisation + token editor (2026-12-18 edit)
- User asked whether design tokens are editable and for UI/UX without AI flavour, referencing real big-product design; approved installing anti-slop-design (https://github.com/wwewtech/anti-slop-design, markdown skill installed by the main agent at `~/workspace/custom-skills/anti-slop-design/` — SKILL.md/README/LICENSE only, no scripts run) and optimising per the scheme. No new packages, no schema changes; existing boards/cards untouched.
- AI generation/revise (`uiDesignPrompt`): anti-slop rules added on top of the HIG spec — no indigo/purple gradients or default palette, no emoji icons, no screaming eyebrows, no cookie-cutter 3-card grids, no vanity stats/copy (99.9%/10x/赋能/一站式…), one metric once, 1-to-3 action rule, left-aligned reading axis, restrained radius; layout density referenced to Apple 健康 / 微信 / 支付宝 / Linear / Stripe. Server enforces on assembly (`deSlopText`/`isIndigoPurpleHex` in actions.ts): emoji + vanity/placeholder copy stripped from text/items/rows, a model-picked indigo-purple primary or element colour falls back to the theme primary/token (a user-chosen indigo preset still applies). `critiqueUiDesign` gained the anti-slop dimension.
- Rule critique (`critiqueDesign` in lib/ui-design.ts) is now HIG + anti-slop: findings carry `category: "hig" | "slop"` (editor chips HIG / AI 味， counts in the notice). Slop checks with one-tap fixes: emoji in copy (strip), indigo/purple primary/fills (back to system blue + tokens), ≥3 identical cards in a row (restack as full-width list rows when it fits), vanity/placeholder copy (strip phrase, drop element if nothing real remains), all-caps eyebrows (sentence case), >3 badges (keep 2), duplicated metric number (keep largest), over-rounding (theme ≤12, elements ≤16), >4 raw hex colours (nearest token), >4 buttons (demote extras to shallow), near-all-centred text (left-align). Fixes re-run the critique in the editor; all are ordinary edits covered by editor undo. Default iOS designs stay finding-free in both rubrics.
- Token editor (UiDesign.tsx 令牌 tab): live preview sample (card/button/badge/body following every token), colour rows with picker + editable #rrggbb input (validated), live contrast readouts （正文/次要/主按钮 vs 4.5/4.5/3), sliders for radius/base font size/spacing with pt values, spacing-scale bars, iOS type-scale visual list, preset active state, copy-tokens-CSS button (clipboard with download fallback). New `theme.space` spacing-base token (default 8 = 8pt grid, parse-clamped 2–16, legacy designs default 8): exported as `--space-unit` + derived `--space-xs…2xl` in tokens.css and the skill design.json space map; server themes carry it and revise preserves it.
- Tests: 4 new anti-slop tests (helpers, slop design flagged per trope + fixes clean it to zero slop findings, clean iOS design slop-free, spacing token parse/export); suite 103 pass.

## Big-factory round: operations / generation / assets / UI / performance (2026-12-18 edit)
- User asked what else to optimise aligned with big-factory products and approved the full scheme: (1) operations — multi-select align/distribute/equal-spacing, clearer snap guides with gap labels, smoother edge auto-scroll; (2) generation — visible queue (waiting/progress/cancel/retry) and side-by-side result comparison; (3) assets — version compare + restore preview, duplicate-image merge; (4) UI design — multi-board flow links + prototype jump preview, component variant states (default/pressed/disabled); (5) performance — open speed, progressive images, memory hints. Platform limits stated honestly: no true image-to-image, no cloud multi-user collaboration; neither is faked.
- No new packages, no schema/migration changes. Pure logic in `client/src/lib/core.ts`: `alignCards` (6-way align, horizontal/vertical distribute keeping span, fixed-gap row/column pack), `edgeScrollSpeed` (quadratic ease-in) + `smoothVelocity` (frame-rate-independent), `SNAP_GAPS`, `stableDataHash` (key-sorted FNV-1a; server copy must stay byte-identical), `diffBoardStates`, `mergeDuplicateData`/`duplicateKeeperScore`, `queueEtaMs` (null before first item finishes — no invented ETA), `perfAssessment` (only real browser signals: card/image/visible counts, `performance.memory` heap when present, `navigator.deviceMemory` when present; absent signals are never guessed).
- Operations (App.tsx): multi-select top-bar 对齐 menu groups 6-way align + distribute + 横排/竖排等距 24 (frame excluded, optimistic overrides + batchUpdateNodes). Snap guides are Figma-pink with counter-scaled capsule labels （对齐 / 间距 N), spacing snap to 8/16/24/32/40/48/64 against same-row/column neighbours, live gap measurement lines to nearest neighbour on each side. Edge auto-scroll rewritten from setInterval to requestAnimationFrame with eased target speed + smoothed velocity, glides to a stop.
- Generation: one queue runner (`runGenerationQueue`) shared by batch generate, multi-angle and failure retry; panel shows queue name, done/total, current item, elapsed + ETA (after first completion), per-item status （排队中/生成中/完成/失败/已取消）, cancel single waiting item, cancel whole queue, retry failed items individually or all with original instruction/orientation/reference preserved. Comparison: VariantPicker and GeneratePanel history both allow picking two results for side-by-side large view with 选这版/选这张/放回画布 actions.
- Assets: new read-only server action `getSnapshotPreview` (snapshot metadata + nodes with hash/image/thumb URLs, payload validated by existing fullNode/fullEdge schemas; never mutates). HistoryPanel: per-version 预览对比 (thumbnail strip + diff vs current board in restore-consequence wording, restore still auto-backs-up first) and two-version compare (old→new by createdAt). Duplicate merge: keeper selectable (auto-recommended by information/edges), tags union (≤12), keeper fields win, extras fill blanks, edges rewired to keeper (deduped, no self-loops), extras to trash; direct-delete path kept.
- UI design: `UiElement.state` (default/pressed/disabled) + `linkNodeId` stored inside existing `data.uiDesign` JSON (parse-sanitised; exports carry `data-state`/`data-prototype-target`, real `disabled`/`aria-pressed`; critique exempts disabled from contrast and non-default from primary-button counting). Editor property panel: state segmented control, one-tap three-state variant row (`addStateVariants`), 点击跳转 target picker. Prototype preview (`PrototypePreview` in UiDesign.tsx, entry = UI card top-bar 原型 + Ctrl+K command only): full-screen scaled board, blue hotspots jump to target boards with back stack, canvas edges between UI boards shown as flow chips, bottom board strip; locate returns to canvas.
- Performance: measured board-open ms (switch start → data ready) shown in 更多 → 运行状态 with card/image/rendered counts and heap/device-memory when the browser exposes them; `perfAssessment` level/reasons/suggestions, one-time high-load hint per board offering 流畅模式 (localStorage `canvas-smooth-mode`: earlier viewport culling 12 vs 36, smaller cull margin). Progressive images: `SafeImage` `placeholderSrc` blurred thumbnail under crossfading full image; cards load the original only when displayed large (>520px on screen), preview always progressive. Help copy updated for all five areas.
- Tests: `tests/big-factory.test.ts` (14 tests: align/distribute/pack, edge-scroll easing, hash+diff, duplicate merge/keeper, ETA/perf, UI state/link round-trip + sanitisation, variant row, export state/target); suite 117 pass, client+server typecheck clean. Existing boards/cards/assets untouched; test rows only in sandbox. Finger gestures / edge-scroll feel / dark mode on the user's older Android WebView still need the user's own check — reported as ready-to-check, not confirmed.

## Universal-video round: shots / audio / images / timeline / QC (2026-12-18 edit)
- User asked whether shot/audio/image features need optimising, referencing big-factory practice and open-source GitHub skills; approved installing universal-video-skills (https://github.com/svenkatreddy/universal-video-skills, ten markdown skills installed by the main agent at `~/workspace/custom-skills/`: story-and-shots, video-prompt-craft, cinematic-direction, character-consistency, dialogue-and-audio, model-adapters, video-qa, assembly-and-delivery, editing-existing-footage, muse-google-veo-web) and optimising per the scheme. No new packages, no schema/migration changes (new card fields live in existing `data` JSON); existing boards/cards untouched.
- Pure logic in `client/src/lib/video.ts`: model adapters （通用/即梦/可灵 Kling/Veo/Runway/Luma/海螺 — qualitative format guidance only, no volatile specs), dialogue speech-time estimate + fit levels, cumulative shot time ranges/timecodes, SRT builder, dB volume parse + mix hints, image consistency checks + frame-link draft, shot QC checklist (size/camera/lighting/duration/dialogue-fit/beats/subject/frames/negative + join checks: screen-direction flip, same-scene light change), edit-list （剪映-style three tracks) and QC-report builders.
- Shot cards: new fields 机位角度/光线/焦段/节拍/运动方向/目标模型/质检结论/质检备注； copy + 逐镜导出 + 单镜视频包 format prompts per target model; inspector gains 模型适配 preview and 镜头质检 section with one-tap verdict （通过/需修复/废弃， fix-one-variable guidance); card face shows model + verdict chips.
- Audio cards: 说话人/音色、开始偏移、音量 dB、淡入淡出、节拍点； inspector 混音与时间轴 section (mix hint, transcript-vs-duration fit); timeline preview applies dB volume.
- Image cards: 用途（首帧/尾帧/角色/场景/风格/道具参考）、一致性锚点（冻结描述）、首尾帧衔接提示； inspector 一致性与首尾帧衔接 checklist with one-tap draft write-in. Image cards still have no 说明/提示词 box in the sidebar (unchanged rule).
- Timeline: three aligned tracks (video clips with transition + QC badges and start timecodes, subtitle track flagging over-long dialogue, audio track with linked clips + dB), header QC counts, 字幕 SRT / 剪辑清单 export buttons; export menu 更多格式 gains 字幕 SRT / 剪辑清单（三轨） / 镜头质检报告； asset-pack ZIP also carries 字幕.srt / 剪辑清单.txt / 质检报告.md; storyboard CSV gains 机位/焦段/光线/节拍/运动方向/目标模型/质检结论 columns.
- AI: `aiAssist` split-shots and `createProjectFromStory` now also produce angle/lighting/beats per shot (one camera move per shot, dialogue must fit duration, no gratuitous direction flips); client write-back carries them onto the new shot cards.
- Tests: `tests/video.test.ts` (21 tests: adapters, dialogue timing/SRT, mix hints, image checks, QC + join warnings, edit list/QC report); suite 138 pass, client+server typecheck clean. Phone gestures/timeline feel on the user's older Android WebView still need the user's own check — reported as ready-to-check, not confirmed.

## Picture animation round: presets / preview / GIF·WebP·MP4 / stickers (2026-12-18 edit)
- User asked whether picture-animation is needed, referencing big-factory practice （即梦图生视频 / 剪映动画 / CapCut 动效）, and approved the scheme: presets on image cards, duration/speed/loop adjustable with preview, GIF/WebP/MP4 export, timeline alignment with audio/subtitles, one-click animated stickers for the deer expressions. Rendering is CSS/Canvas on-device, no GPU, no new packages, no schema/migration changes (settings live in the card's existing `data` JSON as `animPreset/animDuration/animSpeed/animLoop/animIntensity/animEasing/animBg/animSize`); existing boards/cards untouched, cards without settings stay static.
- Pure logic in `client/src/lib/animation.ts`: 12 presets （镜头： 推拉摇移/推近/拉远/摇移； 表情： 呼吸/浮动/弹跳/摇摆/心跳/抖动/旋转/闪烁） with per-preset loop+easing defaults and camera-cover vs sticker-contain fit; settings parse/clamp (malformed imported JSON falls back, never NaN); progress mapping for 循环/往返/单次； transform math (seamless cyclic presets, squash-and-stretch bounce); 20fps frame plan (capped 160 frames); hand-written GIF89a encoder (median-cut 255-colour palette + transparent index, disposal-to-background, NETSCAPE loop) and animated-WebP muxer (still-frame VP8L/ALPH+VP8 payloads wrapped in VP8X/ANIM/ANMF). Both encoders verified by decoding real output files with PIL (frames/loop/duration/transparency/colours correct).
- UI: card top-bar 播放 icon + 更多菜单「图片动画」on image/character/subject/shot cards with a picture, opening the inspector 图片动画 section (focus-scroll like 首尾帧）: live preview (play/pause/restart/scrub, checkerboard for transparent), preset grid grouped 镜头运动/表情动效， 时长/幅度 sliders, 速度/循环/缓动/背景/尺寸 segmented controls, shot-duration alignment hint. Selected or hovered cards animate on the canvas (direct DOM writes, no per-frame re-render; still board stays still; prefers-reduced-motion respected) with a 动效 badge.
- Export (all on-device canvas): GIF and animated WebP at 20fps with progress, MP4 via MediaRecorder where supported else WebM (filename/notice always name the real format; loop mode records two cycles, GIF/WebP loop in-file). One-click 动态表情包 applies 弹跳/透明/360 and exports GIF immediately; multi-select bar batch-exports selected pictures as a GIF ZIP (each card's own settings, unset cards use the sticker recipe and the notice says so).
- Timeline: clip meta line and preview header show the shot image's animation; preview plays it in sync with subtitle + linked audio (source = shot image, else first frame, else linked subject/character/image via `shotImageNode`); 剪辑清单 gains a 图片动画 line per shot.
- Tests: `tests/animation.test.ts` (21 tests: settings parse/round-trip, progress/loop mapping, frame plan, preset transforms incl. wrap seamlessness, GIF structure/delay, WebP payload extraction + mux structure); suite 159 pass, client typecheck clean. Phone export feel (GIF encode time, MediaRecorder MP4 vs WebM) on the user's older Android WebView still needs the user's own check — reported as ready-to-check, not confirmed.

## Lottie round: import/play, picture-preset export, UI placeholder, player reference (2026-12-18 edit)
- User asked whether Lottie is supported and approved the scheme: (1) import Lottie JSON and play on canvas with speed/loop controls, (2) picture-animation presets export as Lottie JSON keyframes, (3) UI-design export carries a Lottie placeholder component, (4) exported code references the lottie player. New card kind `lottie` (JSON stored as blob via existing `imageBlobKey` column like audio cards; meta + playback settings in card `data`); no DB migration (kind column has no CHECK constraint, Drizzle enum extended in `server/src/schema.ts` only). Existing boards/cards untouched; test card only in sandbox.
- Player dependency (external source, user-approved install): official `lottie-web` 5.12.2 from npm via `web_artifacts.add_dependencies`; canvas uses the light build (`lottie-web/build/player/lottie_light`, SVG renderer, no expression engine — the full build's eval is refused by the closed-bundle build), dynamically imported. AE-expression animations do not run expressions on canvas; exported JSON is lossless, and the inspector/help say so.
- Exported HTML player reference (external source): pinned CDN script `https://cdnjs.cloudflare.com/ajax/libs/bodymovin/5.12.2/lottie.min.js`, verified 2026-12-18 via web search results (multiple sources agreeing on the exact cdnjs path for bodymovin/lottie-web 5.12.2). Used in the Lottie-card HTML player page (animation JSON embedded, player referenced — needs network to play, copy says so) and UI-design HTML export when the frame contains a Lottie element (`data-lottie-src` + init script). React export instead generates a `LottiePlayer` component importing `lottie-web` (comment notes `npm i lottie-web`); code package ships a real playable placeholder `animation.json` (bouncing dot) beside it. Frames without a Lottie element export byte-identical to before.
- Pure logic in `client/src/lib/lottie.ts`: shape validation (v/fr/ip/op/w/h/layers; project/design JSON rejected client- and server-side in new `uploadLottie` action, 8MB cap), settings parse, summary line, `buildImageLottie` (preset sampled via the same `animTransform` as GIF export, 30fps keyframes, image embedded as data-URI asset), placeholder animation, HTML player page builder (script-escape safe).
- UI entry points follow the one-function-one-entry rule: 更多工具 → Lottie 动画 (import), drag `.json` onto canvas, right-click 新建 Lottie 动画卡， global-search command; card top bar replace/export; inspector Lottie 动画 section (preview, speed/loop, JSON/HTML export); export menu gains two selected-card items only when a Lottie card is selected; asset-pack ZIP collects animations under `lottie/`; picture-animation section gains Lottie JSON export button; UI editor gains Lottie 动画 element + component-library module.
- Tests: `tests/lottie.test.ts` (16 tests: parse/reject, settings round-trip, keyframe export incl. pingpong period and seamless return, HTML page CDN + escaping, selected-lottie export target, UI HTML/React/package with and without Lottie element); suite 175 pass. Sandbox probe: test card auto-played on canvas, inspector speed 2×/往返 applied and saved, export buttons present; audit pass, no console errors, mobile no overflow. Playback smoothness with several Lottie cards on the user's older Android WebView still needs the user's own check — reported as ready-to-check, not confirmed.

## Engineering + polish round v0.2.0 (2026-12-19 edit)
- User approved the full scheme: repo engineering (GitHub Actions
  auto-test, version tag + Release notes, Issue/PR templates,
  contributing guide, security policy, version/CHANGELOG sync),
  canvas polish (onboarding/empty state, shortcut + command palette
  completion, large-project virtual rendering / open speed), and
  assets/generation (batch import, folder drop, generation failure
  auto-retry + cost hint).
- Canvas: batch import (multi-select image/audio/Lottie, grid layout
  around drop point, cap 60, skipped counted), folder import (picker
  via webkitdirectory + recursive folder drop via webkitGetAsEntry,
  depth/size bounded, hidden files skipped), multi-file paste,
  generation queue auto-retries transient failures once (visible in
  queue) and shows generation-count cost hint (no invented money),
  command palette gains import/timeline/history/trash/ops/smooth/
  guide/about commands, 关于 shows APP_VERSION, empty state gains
  batch-import entry, viewport culling from 24 cards (was 36) with
  tighter margin on huge boards. Pure logic in `client/src/lib/core.ts`
  (classifyImportFile/planImportBatch/importGridSpot/
  generationCostHint/shouldAutoRetryGeneration/APP_VERSION).
- Repo files added in the artifact source for sync to the user's
  private lumi-canvas repo: VERSION, CHANGELOG.md, README.md,
  CONTRIBUTING.md, SECURITY.md, .github/workflows/{ci,release}.yml,
  .github/ISSUE_TEMPLATE/*, .github/pull_request_template.md,
  scripts/check-version.mjs (VERSION/package.json/APP_VERSION/
  CHANGELOG must agree; CI runs it + `bun test tests`, tag vX.Y.Z
  auto-releases with CHANGELOG notes). The builder cannot push to
  GitHub; the main agent syncs these files and tags v0.2.0.
- No schema/migration/package changes. Tests:
  `tests/engineering.test.ts` (6); suite 181 pass. Folder-drop and
  batch-import feel on the user's older Android WebView still needs
  the user's own check — ready-to-check, not confirmed.

## Search syntax round v0.5.0 (2026-12-19 edit)
- User said 现在优化一次 (the recurring auto-optimise round; repo sync
  stays with the main agent). One focused improvement: search syntax
  `#tag` (tags-field only in the ranked index) and `-term` exclusion,
  combinable with space-separated AND terms, shared by global search,
  node list and asset library via `parseSearchQuery` in
  `client/src/lib/core.ts`. Lone `#`/`-` ignored; exclusion-only
  queries list everything else. Placeholders + help show examples.
- Release-note text moved beside APP_VERSION as `APP_RELEASE_NOTE`
  (about/command palette had lagged a version behind). package.json
  `version` had been dropped by package management again; restored,
  all four version sources aligned at 0.5.0 (check-version passes).
- No schema/package changes. Tests: +2 search-syntax tests in
  `tests/reliability.test.ts`; suite 188 pass. Phone check of the new
  placeholders/search feel still the user's — ready-to-check.

## Component engineering round v0.8.0 (2026-12-19 edit)
- User approved the component-engineering scheme (HTML/CSS/JS
  separately unified, no reinvented wheels, big-factory alignment);
  behaviour unchanged, structure only. New `components/ui` library
  (Button/IconButton/DarkBarButton, Menu*, DialogShell, Input,
  Spinner/EmptyState/Toast, Segmented/AdvancedFold/HelpSection)
  with barrel export; 128 button call sites, 66 menu rows, 44 dark-bar
  buttons, 25 help folds, 9 dialog shells, 32 spinners migrated.
  `components/canvas` (SafeImage), `components/panels`
  (SidePanelHeader/OnboardingGuide/ExportMenuItem/UiDesign moved),
  `hooks/usePresence`, `lib/{tokens,types,motion,prefs}` extracted.
  App.tsx 26836 -> ~26070 lines.
- CSS: single `theme.css` (1046 lines) split into `styles/`
  tokens/base/motion/components/chrome + `index.css` entry in
  cascade order; tokens single-sourced in `styles/tokens.css`
  (JS mirror `lib/tokens.ts`); `.ui-input` spec added. Lucide is
  the only icon set; UI-design export tokens share naming.
- Docs `docs/COMPONENTS.md`; guardrails `tests/components.test.ts`
  (8 tests: no raw duplicated class strings at call sites, token
  single-source, Lucide-only, style layer order, App.tsx ratchet).
  No schema/package/server changes. package.json version restored
  again; four version sources aligned at 0.8.0.

## Dual license AGPL-3.0 + commercial (2026-12-20 edit)
- User request: `用 AGPL-3.0 + 商用授权` (after rejecting Apache-2.0
  because it auto-grants commercial use without their approval).
- `LICENSE` is the verbatim GNU AGPL v3.0 text. Canonical source:
  https://www.gnu.org/licenses/agpl-3.0.txt (returned 403 to curl
  from this VM, so the identical text was fetched from the
  choosealicense mirror found via search:
  https://git.lmao.ch/octocat/choosealicense.com/raw/commit/db18b5dfe6a8d788f6df2ab60cf95091e5f73e1d/_licenses/agpl-3.0.txt
  — frontmatter stripped, sections 0-17 verified present).
- SPDX identifier confirmed via search: `AGPL-3.0-only`
  (https://spdx.org/licenses/AGPL-3.0-only.html as cited at
  https://licenses.nuget.org/AGPL-3.0-only).
- `LICENSE-COMMERCIAL.md`, README license section, CONTRIBUTING
  contributor relicensing grant, package.json license field and
  the in-app about line are original text written for this edit;
  no price, email or contract terms were invented (contact is the
  user's known GitHub account seven282). Repo visibility change
  (private -> public) and repo sync are outside the artifact
  source and remain for the user/main agent on GitHub.

## FilmCraft handoff (v1.6.89, 2026-12-22)

- Source: https://github.com/storytold/filmcraft (user-supplied),
  official docs/web.md and packaging/web hosting guide read
  2026-12-22; latest release v0.21.1 (alpha) with
  filmcraft-web-0.21.1.zip verified via GitHub API.
- Same-origin hosting verification failed on this platform
  (single bundle, sandboxed blobs; see docs/FILMCRAFT.md), so
  link mode ships: OTIO/FCPXML/SRT/media handoff pack, official
  release link, final MP4/WebM import back to the final card.
  No FilmCraft code or assets are bundled or redistributed;
  attribution in NOTICE.

## Editor layout references (v1.7.1, 2026-12-23)

- Read-only layout research named in the approved brief:
  https://github.com/OpenCut-app/opencut-classic ,
  https://github.com/openvideodev/react-video-editor ,
  https://github.com/ncounterspecialist/twick ,
  https://github.com/omni-media/omniclip , WebAV (WebCodecs
  engine SDK). Only zone-layout logic was borrowed; the
  editor is an original implementation — no foreign editor
  embedded, no foreign code/UI/copy copied, no new dependency.
