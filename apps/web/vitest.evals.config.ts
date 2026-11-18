import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["lib/ai/evals/**/*.eval.ts"],
    exclude: ["node_modules", ".next"],
    fileParallelism: false,
    maxConcurrency: 1,
  },
});
