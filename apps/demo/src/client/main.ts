import { Effect, Layer, Option } from "effect"
import { BrowserHost } from "effect/ui/html"
import * as Devtools from "sth-devtools/page"
import { Api } from "./app/Api.ts"
import { services } from "./app/Notes.ts"
import { NotesPage } from "./pages/notes/NotesPage.ts"
import "./styles.css"

const devtoolsUrl = Option.getOrElse(
  Option.fromNullishOr(new URLSearchParams(globalThis.location.search).get("devtools")),
  () => "http://127.0.0.1:4800"
)

const app = Layer.mergeAll(services, Devtools.layer({ url: devtoolsUrl, app: "notes" })).pipe(
  Layer.provideMerge(Api.layer(globalThis.location.origin))
)

const program = Effect.gen(function* () {
  const target = yield* Effect.fromNullishOr(document.getElementById("app"))

  return yield* Layer.launch(BrowserHost.mount(NotesPage, {}, target).pipe(Layer.provide(app)))
})

Effect.runFork(program)
