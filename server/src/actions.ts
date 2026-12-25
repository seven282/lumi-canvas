// Server actions split by domain under ./actions/ (87 actions;
// review 163 split out nodes-edges / generation-place /
// ops-trash). This entry only merges them — docs/COMPONENTS.md.
import type { ActionsModule } from "@hatch/space-sdk";
import { boardActions } from "./actions/boards";
import { boardViewportActions } from "./actions/boards-viewport";
import { boardSnapshotActions } from "./actions/boards-snapshots";
import { nodeActions } from "./actions/nodes";
import { nodeEdgeActions } from "./actions/nodes-edges";
import { nodeFlowActions } from "./actions/nodes-flow";
import { nodeCloneActions } from "./actions/nodes-clone";
import { mediaActions } from "./actions/media";
import { generationActions } from "./actions/generation";
import { generationPlaceActions } from "./actions/generation-place";
import { libraryActions } from "./actions/library";
import { aiActions } from "./actions/ai";
import { opsActions } from "./actions/ops";
import { opsTrashActions } from "./actions/ops-trash";
import { bookmarkActions } from "./actions/bookmarks";
import { subjectAssetActions } from "./actions/subject-assets";
import { aiModelActions } from "./actions/ai-models";
import { importCardActions } from "./actions/import-cards";
import { videoGenActions } from "./actions/video-gen";
import { videoFinalActions } from "./actions/video-final";
import { i18nActions } from "./actions/i18n";
import { guardActions } from "./viewer-guard";

// Viewer-role guard (item 64): view-role connections are
// refused write actions server-side; see viewer-guard.ts.
export const Actions = guardActions({
  ...boardActions, ...boardViewportActions, ...boardSnapshotActions, ...nodeActions, ...nodeEdgeActions,
  ...nodeCloneActions, ...nodeFlowActions, ...mediaActions, ...generationActions,
  ...generationPlaceActions, ...libraryActions, ...aiActions,
  ...opsActions, ...opsTrashActions, ...bookmarkActions,
  ...subjectAssetActions, ...aiModelActions, ...importCardActions,
  ...videoGenActions, ...videoFinalActions, ...i18nActions,
}) satisfies ActionsModule;
