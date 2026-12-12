import { defineConfig } from "@playwright/test"
import base from "./playwright.config.ts"

export default defineConfig({
  ...base,
  testDir: "shots",
  use: { ...base.use, viewport: { width: 1280, height: 760 }, deviceScaleFactor: 2 }
})
