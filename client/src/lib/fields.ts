// actionFields macro result, shared by App and panels — one
// definition, so form limits mirror the server schemas.
// Only actions whose fields a form actually spreads are
// destructured and re-exported (review #439): the macro table
// covers every action, and keeping the whole object in the
// bundle taxed first paint with ~67 unused field tables.
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";

const {
  createBoard,
  createBookmark,
  createProjectFromStory,
  createSnapshot,
  expandPrompt,
  generateFromCard,
  generateUiDesign,
  generateVariant,
  renameBoard,
  renameBookmark,
  reviseUiDesign,
  saveAiModel,
  sendToChat,
  updateEdgeLabel,
  updateNode,
} = actionFields<
  Pick<
    typeof Actions,
    | "createBoard"
    | "createBookmark"
    | "createProjectFromStory"
    | "createSnapshot"
    | "expandPrompt"
    | "generateFromCard"
    | "generateUiDesign"
    | "generateVariant"
    | "renameBoard"
    | "renameBookmark"
    | "reviseUiDesign"
    | "saveAiModel"
    | "sendToChat"
    | "updateEdgeLabel"
    | "updateNode"
  >
>();

export const FIELDS = {
  createBoard,
  createBookmark,
  createProjectFromStory,
  createSnapshot,
  expandPrompt,
  generateFromCard,
  generateUiDesign,
  generateVariant,
  renameBoard,
  renameBookmark,
  reviseUiDesign,
  saveAiModel,
  sendToChat,
  updateEdgeLabel,
  updateNode,
};
