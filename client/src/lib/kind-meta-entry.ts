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
