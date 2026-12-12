import { describe, expect, it } from "@effect/vitest"
import { Array as Arr, Effect, Exit, Layer, Option, Schema, Scope } from "effect"
import { Query, UiSchema } from "effect/ui"
import { BrowserHost, Html } from "effect/ui/html"
import type { Connection } from "../client/Connection.ts"
import { InstanceNumber, Seq } from "../kernel/Ids.ts"
import type { SessionId } from "../kernel/Ids.ts"
import type { Row } from "../timeline/Timeline.ts"
import { connected, running, until } from "../test/servers.ts"
import * as Page from "./Page.ts"

class Greeting extends Query.Service<Greeting>()("test/Greeting", {
  args: Schema.Struct({}),
  success: Schema.String,
  staleTime: "Infinity"
}) {
  static readonly layer = this.toLayer(Effect.succeed(() => Effect.succeed("hello")))
}

const CounterMessage = UiSchema.TaggedEnum({ Clicked: {}, Broke: {} })

const broken = new Error("the counter broke")

const Label = Html.component({ name: "Label", model: Schema.Null, message: Schema.Never }).make({
  init: () => null,
  update: {},
  view: (h) => h.span.children("Counter")
})

const Counter = Html.component({
  name: "Counter",
  model: Schema.Struct({ count: Schema.Number }),
  message: CounterMessage,
  queries: { greeting: { query: Greeting, args: () => ({}) } }
}).make({
  init: () => ({ count: 0 }),
  update: {
    Clicked: ($) => $.evolve({ count: $.model.count + 1 }),
    Broke: () => {
      throw broken
    }
  },
  view: (h, model) =>
    h.div.children(Label(h, {}), h.button.on("click", CounterMessage.Clicked()).children(`Count ${model.count}`))
})

const isVisible = (button: HTMLButtonElement) => button.closest('[style*="display: none"]') === null

const shown = () => Array.from(document.querySelectorAll("button")).find(isVisible)?.textContent ?? ""

const showing = (text: string) =>
  Effect.sync(shown).pipe(
    Effect.repeat(until((now: string) => now === text)),
    Effect.timeoutOrElse({
      duration: "2 seconds",
      orElse: () => Effect.die(`The page never showed "${text}"; it shows "${shown()}".`)
    })
  )

const mounted = Effect.fn("mounted")(function* (url: string) {
  const page = yield* Layer.build(Layer.merge(Page.layer({ url, app: "counter" }), Greeting.layer))
  const target = document.createElement("div")
  const app = yield* Scope.make()

  document.body.replaceChildren(target)

  yield* Layer.buildWithScope(
    BrowserHost.mount(Counter, {}, target).pipe(Layer.provide(Layer.succeedContext(page))),
    app
  )

  return {
    unmount: Scope.close(app, Exit.void),
    traced: <A, E>(effect: Effect.Effect<A, E>) => Effect.provideContext(effect, page)
  }
})

const sessionOf = Effect.fn("sessionOf")(function* (reader: Connection["Service"]) {
  const sessions = yield* reader
    .list_sessions({})
    .pipe(
      Effect.repeat(until((all: ReadonlyArray<{ readonly connected: boolean }>) => all.some((each) => each.connected)))
    )

  return Option.getOrThrow(Arr.findFirst(sessions, (each) => each.connected)).session
})

const updatesOf = Effect.fn("updatesOf")(function* ({
  reader,
  session,
  count
}: {
  readonly reader: Connection["Service"]
  readonly session: SessionId
  readonly count: number
}) {
  const timeline = yield* reader
    .get_timeline({ session })
    .pipe(
      Effect.repeat(
        until(
          (page: { readonly rows: ReadonlyArray<Row> }) =>
            page.rows.filter((row) => row.label === "Clicked").length >= count
        )
      )
    )

  return timeline.rows.filter((row) => row.label === "Clicked")
})

const click = Effect.sync(() => document.querySelector("button")?.click())

describe("Page", () => {
  it.live("reports what the page did, paints an earlier state on request, and takes messages", () =>
    Effect.gen(function* () {
      const url = yield* running
      const reader = yield* connected(url)
      const app = yield* mounted(url)
      const session = yield* sessionOf(reader).pipe(Effect.timeout("3 seconds"))

      yield* showing("Count 0")
      yield* click
      yield* showing("Count 1")
      yield* click
      yield* showing("Count 2")

      const [first] = yield* updatesOf({ reader, session, count: 2 }).pipe(Effect.timeout("3 seconds"))
      const instance = InstanceNumber.make(first?.instance ?? 0)
      const send = (message: object) => reader.dispatch({ session, instance, message })

      expect((yield* reader.time_travel({ session, seq: Seq.make(first?.seq ?? 0) }))._tag).toBe("Travelled")
      yield* showing("Count 1")
      expect((yield* send({ _tag: "Clicked" }))._tag).toBe("Updated")
      yield* showing("Count 1")
      expect(yield* reader.time_travel({ session })).toEqual({ _tag: "Resumed" })
      yield* showing("Count 3")

      expect((yield* send({ _tag: "Jumped" }))._tag).toBe("MessageRefused")
      expect((yield* send({ _tag: "Broke" }))._tag).toBe("Failed")
      expect(yield* reader.dispatch({ session, instance: InstanceNumber.make(99), message: {} })).toEqual({
        _tag: "InstanceGone"
      })

      yield* app.traced(
        Effect.withSpan(Effect.void, "Notebook/List", {
          attributes: { "effect.cluster.entity.type": "Notebook", "effect.cluster.entity.id": "inbox" }
        })
      )

      const entities = yield* reader
        .list_entities({})
        .pipe(Effect.repeat(until((all: ReadonlyArray<unknown>) => all.length > 0)), Effect.timeout("2 seconds"))

      expect(entities.map((entity) => entity.id)).toEqual(["inbox"])

      yield* app.unmount

      expect(yield* reader.time_travel({ session })).toEqual({ _tag: "RootGone" })
    }).pipe(Effect.scoped)
  )

  it.live("keeps the app running when no devtools server is listening", () =>
    Effect.gen(function* () {
      yield* mounted("http://localhost:1")
      yield* showing("Count 0")
      yield* click

      expect(yield* showing("Count 1")).toBe("Count 1")
    }).pipe(Effect.scoped)
  )
})
