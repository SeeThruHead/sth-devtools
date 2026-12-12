import { describe, expect, it } from "@effect/vitest"
import { Effect, Schema } from "effect"
import type { BrowserHost } from "effect/ui/html"
import * as Control from "../control/Control.ts"
import { InstanceNumber, Seq, SessionId } from "../kernel/Ids.ts"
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

const travelTo = (root: BrowserHost.Controllable) => {
  const roots = Roots.make()

  roots.controllables.register(root)

  return Answering.answer({ roots, entries: () => [] })(
    Control.TimeTravel.make({ id: Control.RequestId.make(2), session, seq: Seq.make(1) })
  )
}

describe("Answering", () => {
  it.effect("still answers when painting the earlier state dies", () =>
    Effect.gen(function* () {
      const crashing = { ...frozenRoot({ _tag: "Ignored", reason: "frozen" }), pause: () => Effect.die("no paint") }
      const answered = yield* travelTo(crashing)

      expect(answered._tag).toBe("Broken")
      expect(answered).toMatchObject({ problem: expect.stringContaining("no paint") })
    })
  )

  it.effect("passes on why the page ignored a message", () =>
    Effect.gen(function* () {
      expect(yield* sentTo(frozenRoot({ _tag: "Ignored", reason: "frozen" }))).toEqual(
        Control.Sent.make({ dispatched: Control.Ignored.make({ reason: "frozen" }) })
      )
    })
  )
})
