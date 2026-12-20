// Component engineering (v1.0.0): server actions split by domain
// under ./actions/ — domain files, 74 actions: boards /
// nodes / nodes-clone / media / generation / library / ai
// (ai-ui merged inside ai.ts) / bookmarks / subject-assets /
// ops / ai-models (BYOK, v1.6.39). This entry only merges
// them into the Actions module the
// client types against — see docs/COMPONENTS.md and the
// generated docs/API.md (scripts/gen-api-docs.mjs).
import type { ActionsModule } from "@hatch/space-sdk";
import { boardActions } from "./actions/boards";
import { nodeActions } from "./actions/nodes";
import { nodeCloneActions } from "./actions/nodes-clone";
import { mediaActions } from "./actions/media";
import { generationActions } from "./actions/generation";
import { libraryActions } from "./actions/library";
import { aiActions } from "./actions/ai";
import { opsActions } from "./actions/ops";
import { bookmarkActions } from "./actions/bookmarks";
import { subjectAssetActions } from "./actions/subject-assets";
import { aiModelActions } from "./actions/ai-models";
import { guardActions } from "./viewer-guard";

// Viewer-role guard (item 64): view-role connections are
// refused write actions server-side; see viewer-guard.ts.
export const Actions = guardActions({
  ...boardActions,
  ...nodeActions,
  ...nodeCloneActions,
  ...mediaActions,
  ...generationActions,
  ...libraryActions,
  ...aiActions,
  ...opsActions,
  ...bookmarkActions,
  ...subjectAssetActions,
  ...aiModelActions,
}) satisfies ActionsModule;
