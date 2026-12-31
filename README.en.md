# lumi-canvas （无限画布工作台）

[简体中文](README.md) · **English**

An infinite-canvas workspace for organizing character assets for
video generation and for App/Web UI design: character, shot,
prompt, subject, UI artboard, Lottie and other cards arranged and
linked freely, with AI generation, card-face playback, asset packs
and code/workflow export in one place.

[![CI](https://github.com/seven282/lumi-canvas/actions/workflows/ci.yml/badge.svg)](https://github.com/seven282/lumi-canvas/actions/workflows/ci.yml)
![version](https://img.shields.io/badge/version-1.7.32-blue)
![runtime](https://img.shields.io/badge/runtime-Muse%20Space%20%2B%20Bun-lightgrey)
![license](https://img.shields.io/badge/license-AGPL--3.0%20%2B%20Commercial-orange)

> Dual-licensed open source: AGPL-3.0 + commercial license
> (see "License" below). The current version lives in `VERSION`
> and is kept in sync with the badges on this page and in
> [`README.md`](README.md), `package.json`, the in-canvas
> `APP_VERSION` and `CHANGELOG.md` by
> `scripts/check-version.mjs`; see
> [`CHANGELOG.md`](CHANGELOG.md) for release history.

> **Asset boundary**: this repository ships code only.
> Installing from GitHub opens an **empty canvas** — projects,
> cards, images and videos live in each Space's own database
> and blobs and are **not distributed with the repository**;
> no author assets are in the tree (`scripts/check-leak.mjs`
> gates database/blobs/.env/non-allowlisted media/secret
> shapes, locally and in CI). Closed-source or SaaS commercial
> use needs a separate written commercial license (see
> "License").
>
> **Two editions**: the shipped model config is empty — no
> one's key is prefilled. The original BYOK allows a custom
> base URL; the public edition, generated from the same code
> by `scripts/make-public.mjs`, keeps BYOK config (your own
> key, stored only in your own Space, masked server-side and
> never echoed, invisible to the author) but only preset
> vendors at fixed official addresses — no custom base URL —
> and sendToChat goes to your own chat. It opens on an empty
> canvas. See [`docs/PUBLIC.md`](docs/PUBLIC.md).

## Contents

- [Features](#features)
- [Quick start](#quick-start)
- [Architecture](#architecture)
- [Engineering](#engineering)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [Security](#security)
- [License](#license)

## Features

### Canvas

- Multi-project infinite canvas: pan/zoom, marquee multi-select,
  grouping, alignment snapping, view bookmarks, minimap, global
  search and a command palette
- AI assistant sheet: top grab bar removed, title moved up,
  invisible drag zone kept
- Card flip: image/shape cards flip horizontally/vertically
  (Shift+H/V; multi-selection mirrors around its centre, text
  never mirrors), consistent across canvas and PNG exports
- Align keys: Alt+A/D/W/S/H/V align a multi-selection left /
  right / top / bottom / centre horizontally / centre vertically
  (same logic as the align menu; locked cards stay put)
- Lock/hide keys: Ctrl/Cmd+Shift+L locks/unlocks and
  Ctrl/Cmd+Shift+H hides/shows the selected cards (same logic
  as the top-bar lock and eye; a mixed selection locks/hides all)
- Group/ungroup keys: Ctrl/Cmd+G groups and Ctrl/Cmd+Shift+G
  ungroups the selected cards (same logic as the multi-select
  menu; grouping needs 2+ cards, ungrouping dissolves the group)
- 15 card kinds: text, character, image, prompt, shot, note,
  subject, frame, shape, audio, UI artboard, Lottie, comment and
  reference-image cards, linked to express relationships;
  in-card layers (text/image/background/stroke/shapes)
- Views: canvas, kanban, calendar and Gantt (critical path,
  milestones, due dates, card dependencies)
- Safety nets: undo/redo, version snapshots (auto/manual/
  pre-restore backup), recycle bin and activity log; selecting
  a card shows only its outline and top bar, never an auto popup
- Data consistency: per-project optimistic locking (a stale
  device's whole-board restore is rejected atomically), foreign
  keys and enum CHECK constraints, capacity and byte-budget
  guards, explicit truncation notices
- Bilingual UI: one switch in the top-bar "…" menu toggles
  Chinese/English everywhere at once (menus, dialogs, panels,
  help, toasts), remembered across visits and following the
  system language on first run; user card content is never
  translated, dates and numbers format per language
- Performance profiling: a 3-second frame sample in the status
  panel reports FPS/P95/jank frames with a smooth-mode hint,
  next to canvas performance and generation-cost stats
- Full viewport loading for big boards: over 400 cards only the
  current viewport and its edges load; pan/zoom increments,
  far cards evict (900 resident cap; selected/editing/dragging
  kept). Export/select-all/undo page the whole board in on
  demand, cancellable, board switches abort stale requests,
  and there is no background whole-board fill; small boards
  keep the direct whole-board read. The status panel shows
  first-screen/pan/eviction/whole-page/cancel metrics

### AI generation

- Text-to-image generation with a queue, history, failure retry
  and batch generation
- Prompt engineering: structured editing (subject/scene/action/
  style/lighting/camera), version comparison, A/B tests,
  translation, scoring, templates and favorites
- Reference-image and subject-consistency cards (in-canvas
  generation turns a reference image into a text description
  first; the image itself is never sent and faces cannot be
  locked; strength and seed only change prompt wording), style
  presets/transfer/batch unification, outpaint presets and
  ComfyUI workflow export
- Reference annotation: circle-and-comment on a finalized image;
  numbered circles are burned into the copy sent for text
  description, comments join the prompt, and asset-pack exports
  list them too
- Generation-cost stats: counts for today / last 7 / last 30
  days, a 14-day trend, and orientation/project rankings in the
  status panel (no invented money figures)
- Chat template library: "Chat with AI" offers templates by
  referenced card type (image edit/shot/UI/prompt/general);
  picking one fills the composer for editing before sending,
  with favorites and recents stored locally
- Node separation & auto-linking: prompts live on their own
  cards (single source) across five node roles — prompt /
  subject reference / storyboard image / video clip / final
  film; generation backfill auto-links prompt/subject →
  still → clip → final (idempotent), manual links are
  type-checked with bilingual rejection, tap a link to delete
  or retarget it; Smart tidy → Node separation migrates
  existing boards idempotently, and regenerating after a
  prompt edit lands a new branch card, never overwriting
- Subject asset packs: a subject card's main image, up to 3
  auxiliary images, voice and @name saved as one pack in the
  subject library and placed whole into any project (auxiliary
  images re-linked automatically)
- @mentions in chat: type @ to reference a subject by @name
  (main and auxiliary images attached) or any card, sent over
  the existing reference channel
- Style-description strength: pick a style reference image, it
  is turned into a written style description that borrows only
  the look; the strength slider changes prompt wording and can
  combine with a subject reference

### UI design

- UI artboard editing: iOS/HIG and anti-slop design modes,
  review checks with auto-fix suggestions, safe-area / state /
  variant matrices
- Design-token management and export, component usage stats,
  prototype flow-jump checks
- Code export: exports only the selected card, icons inlined as
  SVG, output ready to edit

### Video

- Shot cards: sequence order, shot size/camera/action/dialogue/
  duration fields; shot roles (shot/reference/cover/final) count
  separately — reference and final cards stay out of storyboard
  export; images never backfill as video
- Card-face playback and download: shot and final cards play a
  single real clip right on the card, with a download button for
  that clip; the canvas does no editing or merging — films are
  generated shot by shot and merged outside, fine cuts happen in
  an external editor
- Image-to-video: generate per shot from the shot card top bar
  (your own video-model key); first/last frames and subject
  reference images ride along, state lives on the shot card
- Multi-keyframe shots: each frame describable, carried into
  generation prompts and edit lists; stored transition/keyframe/
  subtitle fields are kept and exported
- Export handoff: edit list, EDL, FCPXML, OTIO, FCP7 XML,
  SRT/ASS subtitles, video pack and storyboard batch ZIP all
  live under Export; subtitles have no background bar
  (outline/shadow only)
- Code-review execution: attach/download safety, snapshot
  rate limits, server-field protection, server-side search
  (see CHANGELOG 1.6.61)
- AI assistant bottom sheet (collapsed/half/full drag snap
  with remembered height, keyboard compresses without
  shifting); on Web its bottom edge shares the bottom bar's
  baseline, width-capped clear of the minimap/bottom-bar
  cluster, which stays visible while it is open; the mobile
  bottom bar keeps undo/redo/zoom/fit/AI/more
- Subtitle cue splitting: long lines export to SRT/ASS split
  into readable short cues
- Image animation: 12 presets, GIF/WebP/MP4 export; Lottie
  playback and export
- Shot-list checks, audio loudness checks, video asset packs

### Assets

- Asset column and cross-project library, card templates, smart
  albums, smart naming, smart search suggestions, duplicate
  cleanup, asset health checks
- Image tools: fine transparent-PNG cutout (auto white-fringe and
  ground-shadow removal, feather/shrink/expand, brush repair,
  three-backdrop preview, batch ZIP), batch watermarking, batch compression
  (preset/long edge/format/quality, with size savings reported),
  format conversion; exports can pick a save folder where the
  browser supports it
- Project archiving and templates, backup reminders, whole
  project JSON and JSON Canvas (.canvas) import/export

## Quick start

The canvas runs in the Muse Space runtime (React client +
typed server actions + SQLite + blob storage); there is no local
server to start. Locally you can run the full production gate
and the pure-logic tests (zero-dependency scripts, Bun only):

```bash
bun scripts/check.mjs   # full production gate (version + bilingual README sync/lint/format/deps/API docs/bundle/tests/coverage)
bun test tests          # tests only (count comes from the output, never hard-coded)
git config core.hooksPath .githooks   # enable the pre-commit gate (once per clone)
```

## Architecture

```
client/src/
  App.tsx              composition layer: hook calls + page assembly, no business logic
  components/ui/       base component library (buttons/menus/dialogs/inputs/feedback, written once)
  components/chrome/   app frame (top bar/left rail/zoom bar/context menu/canvas layer/views)
  components/canvas/   canvas components (cards/ split by kind)
  components/panels/   panels (inspector/generation/UI design…, inspector/ by field group)
  hooks/               state and logic hooks (drag/shortcuts/generation queue/export…)
  lib/                 pure logic, design tokens, types (unit-testable, mostly DOM-free)
  styles/              CSS layers: tokens/base/motion/components/chrome
server/src/
  actions.ts           entry: merges the twenty-two domain files in actions/ (boards/boards-viewport/boards-snapshots/nodes/
                       nodes-clone/nodes-edges/nodes-flow/media/generation/
                       generation-place/library/ai/ai-ui/bookmarks/
                       subject-assets/subject-aux/ops/ops-trash/
                       ai-models/import-cards/video-gen/video-final/i18n, 87 actions), viewer write guard
  schema.ts            Drizzle data model (below)
  shared*.ts / core.ts validation, rate limiting, log redaction, server pure logic
tests/                 unit + security + component-guard + behavior tests (bun:test)
scripts/               zero-dependency production gates (check.mjs runs them all)
drizzle/               database migrations (forward-only, applied ones never edited)
```

**Data model** (SQLite, `server/src/schema.ts`): `boards`
projects (with optimistic-lock `rev`), `nodes` cards (kind +
position/size + JSON fields + image blob key), `edges` links,
`snapshots` version snapshots, `generations` generation history,
`card_templates`, `view_bookmarks`, `trash_items`,
`activity_log`, `ops_log` for observability/rate limiting,
and `ai_models` for BYOK model configs (keys stored in plain
text server-side, excluded from exports/backups; see
SECURITY.md).
Cards and edges cascade with their project, and composite
foreign keys keep both edge endpoints on the same project;
snapshots, generations and bookmarks survive a project going to
the trash and reattach on restore. Image and audio bytes live in
blob storage; the database stores keys only. User data
(`app.db`, asset images) never enters the repository.

**Layering rules**: base components written once, design tokens
in one place, Lucide icons only, one entry point per feature
(Figma/Jimeng standard), pure logic in `lib/` with tests. See
[`docs/COMPONENTS.md`](docs/COMPONENTS.md) for details.

## Engineering

- **Gate**: `bun scripts/check.mjs` runs version consistency
  (including both READMEs' badges and action counts), lint (no
  any/console/secrets, image alt + lazy loading, interactive
  state styles, file-length ratchet), typecheck, design-token
  coverage, format, dependency hygiene, workflow guards,
  migration backup-table expiry, API-docs freshness, bundle
  budget, the full test suite and coverage gates. Any red fails
  the whole run.
- **File cap**: every source file ≤600 lines, directory guards
  tightened to match, ratchets only ever go down.
- **Type safety**: TypeScript strict with noUncheckedIndexedAccess
  and friends; all 87 actions carry Zod request/response
  schemas, called type-safely via `client/src/api.ts`.
- **Security**: upload magic-byte checks, coordinate/blob-key
  boundary validation, export escaping and CSV formula-injection
  neutralization, external-link policy (http/https/mail/phone
  only, unsafe schemes blocked), generation rate limiting, log
  redaction, and a server-side viewer-role write guard. See
  [`SECURITY.md`](SECURITY.md).
- **Versioning**: semantic versions, patch carries at 100
  (e.g. 1.6.99 → 1.7.0); every round syncs `VERSION`,
  `package.json`, `APP_VERSION`, `CHANGELOG.md` and both
  READMEs' version badges and feature lists, then tags
  `vX.Y.Z` once the gate agrees.
- **Workflows**: CI (full gate on push/PR, read-only
  permissions), Release (tag-checked, notes from the CHANGELOG)
  and Dependabot (weekly dependency PRs), all generated and
  guard-maintained; the remote workflows are already live
  (updated via the browser, since the GitHub App lacks
  Workflows permission and source sync excludes
  `.github/workflows/`) — see [`docs/WORKFLOWS.md`](docs/WORKFLOWS.md). Where CI
  cannot install the SDK (`file:` dependency), tests run the
  same suite against the `tests/sdk-shim.ts` stand-in (v1.3.8)
  while local runs use the real SDK; workflow file changes
  go to the remote via the browser per docs/WORKFLOWS.md.

## Documentation

Most documents are maintained in Chinese; this README and the
in-app UI are bilingual.

| Document | Contents |
| --- | --- |
| [`docs/ENGINEERING.md`](docs/ENGINEERING.md) | Production engineering overview (standards/types/coverage/budgets/security/observability) |
| [`docs/COMPONENTS.md`](docs/COMPONENTS.md) | Component engineering rules (layout, library, tokens, guards, split history) |
| [`docs/API.md`](docs/API.md) | API reference (generated, 87 actions, do not hand-edit) |
| [`docs/I18N.md`](docs/I18N.md) | Bilingual UI implementation and glossary maintenance |
| [`docs/MIGRATIONS.md`](docs/MIGRATIONS.md) | Database migration model (foreign keys/CHECK/optimistic locking) |
| [`docs/E2E.md`](docs/E2E.md) | End-to-end paths and behavior-test notes |
| [`docs/RUNBOOK.md`](docs/RUNBOOK.md) | Operations runbook (checks, incidents, release and rollback) |
| [`docs/WORKFLOWS.md`](docs/WORKFLOWS.md) | GitHub workflows (CI/Release/Dependabot and remote status) |
| [`CHANGELOG.md`](CHANGELOG.md) | Changelog (features, splits and measured gate results per release) |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Branch, test, version and release conventions |
| [`SECURITY.md`](SECURITY.md) | Security policy and existing protections |
| [`TEST-REPORT.md`](TEST-REPORT.md) | Quality audit and test report |

Issue/PR templates live under `.github/`.

## Contributing

Issues and pull requests are welcome. Please read
[`CONTRIBUTING.md`](CONTRIBUTING.md) first: branch naming, test
requirements, the production gate and release conventions are
all there. Its contributor grant is what makes dual licensing
possible — submitting a contribution means agreeing it may be
relicensed under both AGPL-3.0 and the commercial terms; if you
cannot grant that, open an issue to discuss first.

## Security

See [`SECURITY.md`](SECURITY.md) for how to report
vulnerabilities and what protections already exist. Please do
not post vulnerability details, secrets or user data in public
issues.

## License

Copyright (C) 2026 Junyu Ning (GitHub: seven282)

This project is **dual-licensed**; choose either:

- **AGPL-3.0-only** ([`LICENSE`](LICENSE)): use, modify and
  distribute freely, including commercially; distributing a
  modified version requires providing the complete corresponding
  source under AGPL-3.0, and offering a modified version over a
  network requires providing its corresponding source to users
  under section 13. Section 11 includes a contributor patent
  grant that terminates if you bring patent litigation.
- **Commercial license**
  ([`LICENSE-COMMERCIAL.md`](LICENSE-COMMERCIAL.md)): to
  distribute closed-source, embed in a proprietary product, or
  offer as SaaS without publishing corresponding source, obtain
  a separate written commercial license from the copyright
  holder first; patent and trademark terms are as agreed in the
  signed agreement, and neither license grants trademark rights.
