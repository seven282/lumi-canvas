// actionFields macro result, shared by App and panels — one
// definition, so form limits mirror the server schemas.
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../../server/src/actions";

export const FIELDS = actionFields<typeof Actions>();
