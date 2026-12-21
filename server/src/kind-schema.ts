// Leaf card-kind enum (review #419).
import { z } from "@hatch/space-sdk";

export const kindSchema = z.enum([
  "text",
  "character",
  "image",
  "prompt",
  "shot",
  "note",
  "ipadapter",
  "instantid",
  "frame",
  "comment",
  "shape",
  "audio",
  "subject",
  "ui",
  "lottie",
]);
