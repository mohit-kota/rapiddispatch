import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    env: { LOG_LEVEL: "silent" },
    include: ["tests/unit/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: [
        "src/lib/domain/*.ts",
        "src/server/queue/queue.ts",
        "src/server/queue/consumer.ts",
      ],
      exclude: ["src/lib/domain/types.ts"],
    },
  },
});
