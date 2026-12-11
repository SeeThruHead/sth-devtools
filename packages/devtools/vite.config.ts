import { defineConfig } from "vite"

export default defineConfig({
  root: "src/panel",
  base: "./",
  build: { outDir: "../../dist/panel", emptyOutDir: true }
})
