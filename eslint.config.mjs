import { plugin as shadcn } from "@shadcn/lint";
import * as oxcParser from "eslint-parser-oxc";
import { defineConfig } from "eslint/config";

export default defineConfig([
  {
    ignores: [".next/**", "node_modules/**"],
  },
  {
    files: ["**/*.{js,mjs,cjs,jsx,ts,mts,cts,tsx}"],
    languageOptions: {
      parser: oxcParser,
      ecmaVersion: "latest",
      sourceType: "module",
    },
    plugins: { shadcn },
    rules: {
      "shadcn/no-restyle": [
        "error",
        {
          allow: ["layout"],
          contracts: [
            { pattern: "^CardHeader$", allow: ["layout", "spacing"] },
            { pattern: "^CardTitle$", allow: ["layout", "typography"] },
            { pattern: "^CardDescription$", allow: ["layout", "typography"] },
            { pattern: "^CardContent$", allow: ["layout", "spacing", "typography"] },
            { pattern: "^CardFooter$", allow: ["layout", "spacing"] },
            { pattern: "^DialogTitle$", allow: ["layout", "typography"] },
            { pattern: "^DialogFooter$", allow: ["layout", "spacing"] },
            { pattern: "^Label$", allow: ["layout", "typography"] },
          ],
        },
      ],
      "shadcn/no-raw-colors": "error",
      "shadcn/no-arbitrary-values": ["error", { allow: ["layout"] }],
      "shadcn/no-inline-styles": "error",
      "shadcn/require-static-classes": "error",
      "shadcn/no-unknown-classes": "error",
    },
  },
  {
    files: ["src/components/ui/**"],
    rules: {
      "shadcn/no-restyle": "off",
      "shadcn/no-arbitrary-values": "off",
      "shadcn/require-static-classes": "off",
    },
  },
]);
