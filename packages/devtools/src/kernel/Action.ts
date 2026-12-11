import type { Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import { Rpc, RpcGroup } from "effect/rpc"

type Codec = Schema.Top

type Options<Input extends Codec, Success extends Codec, Failure extends Codec> = {
  readonly description: string
  readonly input: Input
  readonly success: Success
  readonly failure: Failure
}

type Kind = "command" | "query"

const define = <const Name extends string, Input extends Codec, Success extends Codec, Failure extends Codec>(
  kind: Kind,
  name: Name,
  options: Options<Input, Success, Failure>
) => ({
  name,
  rpc: Rpc.make(name, { payload: options.input, success: options.success, error: options.failure }),
  tool: Tool.make(name, {
    description: options.description,
    parameters: options.input,
    success: options.success,
    failure: options.failure,
    failureMode: "return"
  })
    .annotate(Tool.Readonly, kind === "query")
    .annotate(Tool.Destructive, false)
    .annotate(Tool.Idempotent, kind === "query")
    .annotate(Tool.OpenWorld, false)
})

export const command = <const Name extends string, Input extends Codec, Success extends Codec, Failure extends Codec>(
  name: Name,
  options: Options<Input, Success, Failure>
) => define("command", name, options)

export const query = <const Name extends string, Input extends Codec, Success extends Codec, Failure extends Codec>(
  name: Name,
  options: Options<Input, Success, Failure>
) => define("query", name, options)

export const channel = <const Name extends string, Input extends Codec, Success extends Codec>(
  name: Name,
  options: { readonly input: Input; readonly success: Success }
) => ({ name, rpc: Rpc.make(name, { payload: options.input, success: options.success }) })

export const feed = <const Name extends string, Input extends Codec, Success extends Codec>(
  name: Name,
  options: { readonly input: Input; readonly success: Success }
) => ({ name, rpc: Rpc.make(name, { payload: options.input, success: options.success, stream: true }) })

export const rpcs = <const Actions extends ReadonlyArray<{ readonly rpc: Rpc.Any }>>(...actions: Actions) =>
  RpcGroup.make(...actions.map((action): Actions[number]["rpc"] => action.rpc))

export const tools = <const Actions extends ReadonlyArray<{ readonly tool: Tool.Any }>>(...actions: Actions) =>
  Toolkit.make(...actions.map((action): Actions[number]["tool"] => action.tool))

export const noInput = Tool.EmptyParams
