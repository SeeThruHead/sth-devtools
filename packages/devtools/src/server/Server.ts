import { BunHttpServer, BunServices } from "@effect/platform-bun"
import { Layer } from "effect"
import { McpProtocol, McpServer } from "effect/ai"
import { HttpRouter, HttpServerResponse, HttpStaticServer } from "effect/http"
import { RpcSerialization, RpcServer } from "effect/rpc"
import { DevtoolsRpcs, DevtoolsTools, mcpPath, rpcPath } from "../contract.ts"
import { Devtools } from "./Devtools.ts"
import { RpcHandlers, ToolHandlers } from "./handlers.ts"
import { Pages } from "./Pages.ts"

export const name = "sth-devtools"

export const version = "0.1.0"

export type Settings = { readonly host: string; readonly port: number; readonly panelRoot: string }

const health = HttpRouter.add("GET", "/healthz", HttpServerResponse.text("ok"))

const rpc = RpcServer.layerHttp({ group: DevtoolsRpcs, path: rpcPath, protocol: "websocket" }).pipe(
  Layer.provide([RpcHandlers, RpcSerialization.layerJson])
)

const mcp = McpServer.toolkit(DevtoolsTools).pipe(
  Layer.provideMerge(
    McpServer.layerHttp({
      name,
      version,
      path: mcpPath,
      protocols: [McpProtocol.v2025_11_25, McpProtocol.v2025_06_18, McpProtocol.v2025_03_26]
    })
  ),
  Layer.provide(ToolHandlers)
)

const panel = (root: string) => HttpStaticServer.layer({ root, spa: true, cacheControl: "no-cache" })

export const routes = (settings: Pick<Settings, "panelRoot">) =>
  Layer.mergeAll(health, rpc, mcp, panel(settings.panelRoot)).pipe(
    Layer.provide(Devtools.layer),
    Layer.provide(Pages.layer)
  )

export const layer = (settings: Settings) =>
  HttpRouter.serve(routes(settings), { disableLogger: true }).pipe(
    Layer.provide(BunServices.layer),
    Layer.provideMerge(
      BunHttpServer.layer({ hostname: settings.host, port: settings.port, gracefulShutdownTimeout: "1 second" })
    )
  )
