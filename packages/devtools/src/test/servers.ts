import { Context, Effect, Layer, Schedule } from "effect"
import { HttpServer } from "effect/http"
import { join } from "node:path"
import { Connection } from "../client/Connection.ts"
import * as Server from "../server/Server.ts"

const panelRoot = join(import.meta.dirname, "../panel")

export const running = Effect.gen(function* () {
  const context = yield* Layer.build(Server.layer({ host: "127.0.0.1", port: 0, panelRoot }))

  return yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(context))
})

export const connected = (url: string) => Effect.map(Layer.build(Connection.layer(url)), Context.get(Connection))

export const until = <A>(done: (value: A) => boolean) => ({
  until: done,
  schedule: Schedule.spaced("20 millis")
})
