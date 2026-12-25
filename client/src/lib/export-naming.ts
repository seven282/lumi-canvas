// Export naming rules （导出命名规则): one per-device

export type ExportNamingKey =
  | "project-label-date"
  | "label-project-date"
  | "date-project-label"
  | "project-label"
  | "label-date";

export const EXPORT_NAMING_RULES: {
  key: ExportNamingKey;
  label: string;
  example: string;
}[] = [
  { key: "project-label-date", label: "项目-类型-日期", example: "小鹿lumi-分镜表-20261219.csv" },
  { key: "label-project-date", label: "类型-项目-日期", example: "分镜表-小鹿lumi-20261219.csv" },
  { key: "date-project-label", label: "日期-项目-类型", example: "20261219-小鹿lumi-分镜表.csv" },
  { key: "project-label", label: "项目-类型（无日期）", example: "小鹿lumi-分镜表.csv" },
  { key: "label-date", label: "类型-日期", example: "分镜表-20261219.csv" },
];

export function exportNamingOf(raw: string | null | undefined): ExportNamingKey {
  return EXPORT_NAMING_RULES.some((r) => r.key === raw) ? (raw as ExportNamingKey) : "project-label-date";
}

export function buildExportFileName(args: {
  project: string;
  label: string;
  ext: string;
  stamp: string;
  rule: ExportNamingKey;
}): string {
  const { project, label, ext, stamp, rule } = args;
  const parts =
    rule === "label-project-date"
      ? [label, project, stamp]
      : rule === "date-project-label"
        ? [stamp, project, label]
        : rule === "project-label"
          ? [project, label]
          : rule === "label-date" ? [label, stamp] : [project, label, stamp];
  return `${parts.filter(Boolean).join("-")}.${ext}`;
}

/** Export file base name: board name, scoped exports append the scope label. */
export function exportBaseName(board: { name: string }, scope?: { label: string } | null): string {
  return scope ? `${board.name}-${scope.label}` : board.name;
}
