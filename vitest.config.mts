import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: fileURLToPath(new URL("./", import.meta.url)) },
      // Next.js resolves this import itself; the package is not installed.
      {
        find: /^server-only$/,
        replacement: fileURLToPath(
          new URL(
            "./node_modules/next/dist/compiled/server-only/empty.js",
            import.meta.url,
          ),
        ),
      },
    ],
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    // A test that forgets to mock the database fails instead of reaching it.
    env: { MONGODB_URI: "" },
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      // Listed so that files without tests count as uncovered.
      include: [
        "app/**/*.{ts,tsx}",
        "lib/**/*.ts",
        "{auth,auth.config,proxy,instrumentation}.ts",
      ],
    },
  },
});
