import { describe, expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import type { BrowserHost } from "effect/ui/html"
import * as Control from "../control/Control.ts"
import { InstanceNumber, SessionId } from "../kernel/Ids.ts"
import * as Answering from "./Answering.ts"
import * as Roots from "./Roots.ts"

const session = SessionId.make("s1")

const frozenRoot = (dispatched: BrowserHost.Dispatched): BrowserHost.Controllable => ({
  session,
  path: "/Counter",
  pause: () => Effect.succeed({ fellBack: [], fallbacks: [], skipped: [], topLayer: false }),
  resume: Effect.void,
  instance: (instance) => ({
    instance,
    path: "/Counter",
    component: "Counter",
    message: Schema.Struct({ _tag: Schema.Literal("Clicked") }),
    dispatch: () => Effect.succeed(dispatched)
  })
})

const sentTo = (root: BrowserHost.Controllable) => {
  const roots = Roots.make()

  roots.controllables.register(root)

  return Answering.answer({ roots, entries: () => [] })(
    Control.Dispatch.make({
      id: Control.RequestId.make(1),
      session,
      instance: InstanceNumber.make(0),
      message: { _tag: "Clicked" }
    })
  )
}

describe("Answering", () => {
  it.effect("passes on why the page ignored a message", () =>
    Effect.gen(function* () {
      expect(yield* sentTo(frozenRoot({ _tag: "Ignored", reason: "frozen" }))).toEqual(
        Control.Sent.make({ dispatched: Control.Ignored.make({ reason: "frozen" }) })
      )
    })
  )
})
