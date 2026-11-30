/** Run: cd packages/shared && npx vitest run --config ../../docs/content-audit/tools/vitest.audit.config.mjs */
export default {
  test: {
    include: ["../../docs/content-audit/tools/check-*.ts"],
  },
};
