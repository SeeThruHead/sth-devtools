import { defineConfig, devices } from "@playwright/test"

const devtoolsPort = 4810

const demoPort = 4910

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { ...devices["Desktop Chrome"], trace: "retain-on-failure" },
  webServer: [
    {
      command: `bun ../../packages/devtools/src/cli/main.ts serve --port ${devtoolsPort}`,
      url: `http://localhost:${devtoolsPort}/healthz`,
      reuseExistingServer: false,
      timeout: 20_000
    },
    {
      command: "bun src/server/main.ts",
      url: `http://localhost:${demoPort}/healthz`,
      env: { PORT: String(demoPort), CLIENT_DIR: "dist", DEVTOOLS_URL: `http://localhost:${devtoolsPort}` },
      reuseExistingServer: false,
      timeout: 20_000
    }
  ]
})
