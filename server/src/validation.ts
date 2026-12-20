// Centralised request validation （服务端校验集中， v1.2.9): every
// action boundary schema that repeats across domains lives here —
// ids, names, titles, instructions, card geometry — so a limit
// changes in one place and the client FIELDS macro reads the same
// numbers. Domain-specific shapes stay in their action files;
// pure input guards (coords, blob keys, data bounds) stay in core.
import { z } from "@hatch/space-sdk";

/** Row id (board / node / edge / snapshot / bookmark). Positive
 *  only (item 58): id 0/negative used to pass validation and
 *  delete/update actions then reported false success. */
export const idSchema = z.number().int().positive();
export const optionalIdSchema = z.number().int().positive().nullable().default(null);

/** Board / project name. */
export const boardNameSchema = z.string().trim().min(1).max(60);
export const optionalBoardNameSchema = z.string().trim().max(60).default("");

/** Card / template title. */
export const titleSchema = z.string().max(80);
export const titleDefaultSchema = z.string().max(80).default("");

/** Short label (bookmark, collection, tag-like names). */
export const labelSchema = z.string().trim().min(1).max(40);

/** Generation / AI instruction text. */
export const instructionSchema = z.string().trim().max(500).default("");
export const longTextSchema = z.string().max(1000).default("");

/** Card geometry bounds, shared by create / update / batch. */
export const cardWidthSchema = z.number().min(40).max(3000);
export const cardHeightSchema = z.number().min(24).max(3000);

/** Generation orientation, one enum for every generate action. */
export const orientationSchema = z.enum(["square", "landscape", "portrait"]);
