// Leaf payload schemas (review #419): payload-repair imports
// these types instead of the shared barrel, breaking the SCC.
import { z } from "@hatch/space-sdk";
import { blobKeySchema, coordSchema, dataInSchema, zOrderSchema } from "./core";
import { idSchema, cardWidthSchema, cardHeightSchema, titleSchema } from "./validation";
import { kindSchema } from "./kind-schema";

/** A full node as carried by undo/redo, clone and snapshot payloads. */
export const fullNodeSchema = z.object({
  id: idSchema,
  kind: kindSchema,
  title: titleSchema,
  x: coordSchema,
  y: coordSchema,
  w: cardWidthSchema,
  h: cardHeightSchema,
  z: zOrderSchema,
  color: z.string().max(20),
  data: dataInSchema,
  imageBlobKey: blobKeySchema.nullable(),
  thumbBlobKey: blobKeySchema.nullable().optional().default(null),
});
export const fullEdgeSchema = z.object({
  id: idSchema,
  fromId: idSchema,
  toId: idSchema,
  label: z.string().max(60).default(""),
}).refine((e) => e.fromId !== e.toId, {
  message: "连线不能连接卡片自己。",
});
export type FullNode = z.infer<typeof fullNodeSchema>;
export type FullEdge = z.infer<typeof fullEdgeSchema>;
export interface BoardPayload {
  nodes: FullNode[];
  edges: FullEdge[];
}
