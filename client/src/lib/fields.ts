// Component engineering round 3 (v0.11.0): the actionFields macro
// result, shared by App and the extracted panels — one definition,
// so form limits always mirror the server schemas.
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";

export const FIELDS = actionFields<typeof Actions>();
