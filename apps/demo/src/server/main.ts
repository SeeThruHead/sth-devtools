import { BunRuntime } from "@effect/platform-bun"
import { Layer } from "effect"
import { server } from "./Server.ts"

BunRuntime.runMain(Layer.launch(server))
