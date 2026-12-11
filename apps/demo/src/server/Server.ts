import { BunHttpServer, BunServices } from "@effect/platform-bun"
import { Config, Effect, Layer, Option } from "effect"
import { Entity, ShardingConfig } from "effect/cluster"
import { HttpRouter, HttpServerResponse, HttpStaticServer } from "effect/http"
import { RpcSerialization, RpcServer } from "effect/rpc"
import { reporter } from "sth-devtools/server"
import { NotesRpcs, rpcPath } from "../shared/contract.ts"
import { Notebook, NotebookLive } from "./Notebook.ts"

export const Settings = Config.all({
  port: Config.Port("PORT").pipe(Config.withDefault(4900)),
  clientRoot: Config.String("CLIENT_DIR").pipe(Config.withDefault("dist")),
  devtools: Config.option(Config.String("DEVTOOLS_URL"))
})

export type Settings = Config.Success<typeof Settings>

const handlers = NotesRpcs.toLayer(
  Effect.gen(function* () {
    const notebookAt = yield* Entity.makeTestClient(Notebook, NotebookLive)

    return {
      ListNotes: ({ notebook }) => Effect.flatMap(notebookAt(notebook), (client) => client.List()),
      AddNote: ({ notebook, text }) => Effect.flatMap(notebookAt(notebook), (client) => client.Add({ text })),
      StarNote: ({ notebook, id }) => Effect.flatMap(notebookAt(notebook), (client) => client.Star({ id }))
    }
  })
).pipe(Layer.provide(ShardingConfig.layer()))

const rpc = RpcServer.layerHttp({ group: NotesRpcs, path: rpcPath, protocol: "http" }).pipe(
  Layer.provide([handlers, RpcSerialization.layerNdjson])
)

const health = HttpRouter.add("GET", "/healthz", HttpServerResponse.text("ok"))

const client = (root: string) => HttpStaticServer.layer({ root, spa: true, cacheControl: "no-cache" })

const telemetry = (devtools: Option.Option<string>) =>
  Option.match(devtools, { onNone: () => Layer.empty, onSome: (url) => reporter({ url, app: "notes-server" }) })

export const server = Layer.unwrap(
  Effect.map(Settings, (settings) =>
    HttpRouter.serve(Layer.mergeAll(health, rpc, client(settings.clientRoot)), { disableLogger: true }).pipe(
      Layer.provide(BunServices.layer),
      Layer.provideMerge(BunHttpServer.layer({ port: settings.port })),
      Layer.provide(telemetry(settings.devtools))
    )
  )
)
