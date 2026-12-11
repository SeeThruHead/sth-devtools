import { Context, Effect, Layer } from "effect"
import { RpcClient, RpcSerialization } from "effect/rpc"
import type { RpcClientError } from "effect/rpc"
import { Socket } from "effect/socket"
import { DevtoolsRpcs, rpcPath } from "../contract.ts"

export class Connection extends Context.Service<
  Connection,
  RpcClient.FromGroup<typeof DevtoolsRpcs, RpcClientError.RpcClientError>
>()("sth-devtools/client/Connection") {
  static readonly layer = (url: string) =>
    Layer.effect(Connection, RpcClient.make(DevtoolsRpcs)).pipe(
      Layer.provide(RpcClient.layerProtocolSocket({ retryTransientErrors: true })),
      Layer.provide(Socket.layerWebSocket(`${url.replace(/^http/, "ws")}${rpcPath}`)),
      Layer.provide([RpcSerialization.layerJson, Socket.layerWebSocketConstructorGlobal])
    )
}

export const quietly = <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.withTracerEnabled(effect, false)
