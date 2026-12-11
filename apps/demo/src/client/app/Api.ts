import { Context, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import { RpcClient, RpcSerialization } from "effect/rpc"
import type { RpcClientError } from "effect/rpc"
import { NotesRpcs, rpcPath } from "../../shared/contract.ts"

export class Api extends Context.Service<Api, RpcClient.FromGroup<typeof NotesRpcs, RpcClientError.RpcClientError>>()(
  "demo/client/Api"
) {
  static readonly layer = (origin: string): Layer.Layer<Api> =>
    Layer.effect(Api, RpcClient.make(NotesRpcs)).pipe(
      Layer.provide(RpcClient.layerProtocolHttp({ url: `${origin}${rpcPath}` })),
      Layer.provide([FetchHttpClient.layer, RpcSerialization.layerNdjson])
    )
}
