// actionFields macro result, shared by App and panels — one
// definition, so form limits mirror the server schemas.
// Only actions whose fields a form actually spreads are
// picked: the macro table otherwise covers every action, and
// keeping the whole object in the bundle taxed first paint
// with ~67 unused field tables.
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";

const table = typeof actionFields === "function"
  ? actionFields<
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
  >()
  : undefined;

/** CI #408/#409: pinned CI bun (1.3.10) macro-evaluates the
 *  stub fields module to an incomplete table (missing actions
 *  / undefined leaves) even though the generated stub and the
 *  shim table both carry every key — FIELDS.renameBoard.name
 *  rendered undefined. Fill any missing action/field with
 *  empty attrs so spreads never read through undefined; the
 *  real macro table (production, local) passes through
 *  untouched, and server schemas still enforce the limits. */
export function withFieldDefaults<T extends Record<string, object>>(
  action: T | undefined,
  fields: readonly string[],
): T {
  const out: Record<string, object> = { ...(action ?? {}) };
  for (const field of fields) out[field] ??= {};
  return out as T;
}

const SPEC =
  "createBoard:name createBookmark:name createProjectFromStory:name,story " +
  "createSnapshot:name expandPrompt:name generateFromCard:instruction " +
  "generateUiDesign:instruction generateVariant:instruction " +
  "renameBoard:name renameBookmark:name reviseUiDesign:instruction " +
  "saveAiModel:name,baseUrl,model,apiKey sendToChat:instruction " +
  "updateEdgeLabel:label updateNode:title";

export const FIELDS = Object.fromEntries(
  SPEC.split(" ").map((entry) => {
    const [action = "", fields = ""] = entry.split(":");
    return [action, withFieldDefaults(
      (table as Record<string, Record<string, object>> | undefined)?.[action],
      fields.split(","),
    )];
  }),
) as NonNullable<typeof table>;
