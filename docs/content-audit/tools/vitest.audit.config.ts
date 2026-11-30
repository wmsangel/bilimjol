import { defineConfig } from "vitest/config";

/** Run from packages/shared: npx vitest run --config ../../docs/content-audit/tools/vitest.audit.config.ts */
export default defineConfig({
  test: {
    include: ["../../docs/content-audit/tools/check-*.ts"],
  },
});
