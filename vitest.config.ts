import { defineConfig } from "vitest/config";

// Pruebas unitarias: sin red ni base de datos. Las de integración van aparte (vitest.integration.config.ts).
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["tests/integration/**"],
  },
});
