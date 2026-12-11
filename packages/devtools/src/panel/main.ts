import { Effect, Layer } from "effect"
import { BrowserHost } from "effect/ui/html"
import { Connection } from "../client/Connection.ts"
import { commands } from "./app/commands.ts"
import { queries } from "./app/queries.ts"
import { PanelPage } from "./pages/panel/PanelPage.ts"
import "./styles.css"

const services = Layer.mergeAll(queries, commands).pipe(
  Layer.provideMerge(Connection.layer(globalThis.location.origin))
)

const program = Effect.gen(function* () {
  const target = yield* Effect.fromNullishOr(document.getElementById("panel"))

  return yield* Layer.launch(BrowserHost.mount(PanelPage, {}, target).pipe(Layer.provide(services)))
})

Effect.runFork(program)
