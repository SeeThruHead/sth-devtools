import { BunRuntime, BunServices } from "@effect/platform-bun"
import { Effect, Layer } from "effect"
import { Command, Flag } from "effect/cli"
import { fileURLToPath } from "node:url"
import * as Server from "../server/Server.ts"

const panelRoot = fileURLToPath(new URL("../../dist/panel", import.meta.url))

const portFlag = Flag.Int("port").pipe(Flag.withDescription("The port to listen on."), Flag.withDefault(4800))

const serve = Command.make("serve", { port: portFlag }, ({ port }) =>
  Effect.andThen(
    Effect.log(`sth-devtools: panel at http://localhost:${port}/, MCP at http://localhost:${port}/mcp`),
    Layer.launch(Server.layer({ port, panelRoot }))
  )
).pipe(Command.withDescription("Runs the devtools server: the panel, the page and backend reports, and the MCP tools."))

const cli = Command.make("sth-devtools").pipe(Command.withSubcommands([serve]))

Command.run(cli, { version: Server.version }).pipe(Effect.provide(BunServices.layer), BunRuntime.runMain)
