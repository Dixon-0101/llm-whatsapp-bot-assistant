import { defineConfig } from "vitest/config";

// Pruebas contra un PostgreSQL real. Se corren con scripts/test-integration.sh.
export default defineConfig({
  test: {
    include: ["tests/integration/**/*.test.ts"],
    // Comparten la misma base: una a la vez.
    fileParallelism: false,
  },
});
