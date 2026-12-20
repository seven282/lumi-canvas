// Component engineering (v1.0.0): server actions split by domain
// under ./actions/ (boards / nodes / media / generation / library /
// ai / ops / bookmarks); this entry only merges them into the Actions module
// the client types against — see docs/COMPONENTS.md.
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

export const Actions = {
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
} satisfies ActionsModule;
