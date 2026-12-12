import { defineConfig } from "vitest/config"

const everything = { lines: 100, branches: 100, functions: 100, statements: 100 }

export default defineConfig({
  test: {
    testTimeout: 30_000,
    maxWorkers: 8,
    projects: [
      { extends: true, test: { name: "logic", include: ["src/**/*.test.ts"], exclude: ["src/**/*.page.test.ts"] } },
      {
        extends: true,
        test: {
          name: "page",
          include: ["src/**/*.page.test.ts"],
          environment: "happy-dom",
          setupFiles: ["src/test/websocket.ts"]
        }
      }
    ],
    coverage: {
      enabled: true,
      provider: "istanbul",
      include: ["src/**/*.ts"],
      exclude: ["**/*.test.ts", "**/*.d.ts", "src/test/**", "src/cli/main.ts", "src/panel/main.ts"],
      reporter: ["text"],
      thresholds: everything
    }
  }
})
