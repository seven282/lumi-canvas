// Leaf card-kind enum (review #419), kinds from ./kinds (#501).
import { z } from "@hatch/space-sdk";
import { NODE_KINDS } from "./kinds";
export { NODE_KINDS, type NodeKind } from "./kinds";
export const kindSchema = z.enum(NODE_KINDS);
