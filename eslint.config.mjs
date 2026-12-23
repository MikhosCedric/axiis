import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "next/cache",
              importNames: ["refresh"],
              message: "Next's refresh keeps showing a page that was fetched ahead. Use refresh from @/lib/refresh.",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "src-tauri/target/**",
    "src-tauri/gen/**",
    ".next-e2e/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "prototypes/**",
    ".agent/**",
    ".claude/**",
    ".cursor/**",
    ".gemini/**",
    ".opencode/**",
    ".impeccable/**",
  ]),
]);

export default eslintConfig;
