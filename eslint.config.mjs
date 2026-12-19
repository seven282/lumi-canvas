// Editor-side ESLint flat config (v1.1.0). The authoritative gate
// is scripts/lint.mjs (zero-dependency: CI cannot install the
// file: Space SDK, so it cannot run ESLint). This config mirrors
// the same rules for editors that have ESLint + typescript-eslint
// installed; keep the two in sync when adding a rule.
export default [
  {
    files: ["client/src/**/*.{ts,tsx}", "server/src/**/*.ts"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/ban-ts-comment": [
        "error",
        { "ts-ignore": true, "ts-nocheck": true },
      ],
      "no-console": "error",
      "no-debugger": "error",
      "no-eval": "error",
      "no-new-func": "error",
      "react/no-danger": "error",
      "no-warning-comments": [
        "error",
        { terms: ["todo", "fixme", "xxx", "hack"], location: "anywhere" },
      ],
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "recharts",
              message: "未使用依赖，已移除（v1.1.0）",
            },
            {
              name: "zod",
              message: "z 统一从 @hatch/space-sdk 导入",
            },
          ],
        },
      ],
    },
  },
];
