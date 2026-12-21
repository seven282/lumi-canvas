// Card-kind registry entry type (leaf module, review #350
// v1.6.54: breaks kind-meta <-> kind-meta-adapter type cycle).
import type { ReactNode } from "react";
import type { FieldDef } from "./types";

export interface KindMetaEntry {
label: string;
icon: ReactNode;
w: number;
h: number;
color: string;
defaultTitle: string;
defaultData?: Record<string, string>;
fields: FieldDef[];
}

/** Field literal shorthand F(key, label, placeholder, extra)
 *  for the registry entries (bundle/source budget, v1.6.55). */
export const F = (
  key: string, label: string, placeholder: string,
  extra?: Partial<FieldDef>,
): FieldDef => ({ key, label, placeholder, ...extra });

/** Shared "unset" select option (v1.6.55 dedupe). */
export const UNSET = { value: "", label: "未定" };
