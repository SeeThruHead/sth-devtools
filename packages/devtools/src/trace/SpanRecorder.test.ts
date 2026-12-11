import { describe, expect, it } from "@effect/vitest"
import { Deferred, Effect, Fiber, Tracer } from "effect"
import * as SpanRecorder from "./SpanRecorder.ts"

const recording = Effect.gen(function* () {
  const recorder = SpanRecorder.make("server")
  const tracer = recorder.tracer(yield* Tracer.Tracer)

  return { recorder, traced: <A, E>(effect: Effect.Effect<A, E>) => Effect.withTracer(effect, tracer) }
})

const context: Tracer.Tracer["context"] = (primitive, fiber) => primitive["~effect/Effect/evaluate"](fiber)

describe("SpanRecorder", () => {
  it.effect("records each span once it ends, with its parent, outcome and attributes as text", () =>
    Effect.gen(function* () {
      const { recorder, traced } = yield* recording

      const broken = Effect.withSpan(Effect.fail("no"), "broken")

      yield* traced(
        Effect.void.pipe(
          Effect.withSpan("child", { attributes: { count: 2, name: "inbox" } }),
          Effect.andThen(Effect.exit(broken)),
          Effect.withSpan("parent")
        )
      )

      const spans = recorder.drain()
      const parent = spans.find((span) => span.name === "parent")

      expect(spans.map((span) => [span.name, span.outcome, span.origin])).toEqual([
        ["parent", "succeeded", "server"],
        ["child", "succeeded", "server"],
        ["broken", "failed", "server"]
      ])
      expect(spans[1]?.parentSpanId).toBe(parent?.spanId)
      expect(spans[1]?.attributes).toEqual({ count: "2", name: "inbox" })
      expect(parent?.endMs).toBeGreaterThanOrEqual(parent?.startMs ?? Infinity)
      expect(recorder.drain()).toEqual([])
    })
  )

  it.effect("sends a running span once, then again when it ends", () =>
    Effect.gen(function* () {
      const { recorder, traced } = yield* recording
      const release = yield* Deferred.make<void>()
      const running = yield* Effect.forkChild(traced(Deferred.await(release).pipe(Effect.withSpan("slow"))))

      yield* Effect.yieldNow

      expect(recorder.drain().map((span) => span.outcome)).toEqual(["running"])
      expect(recorder.drain()).toEqual([])

      yield* Deferred.succeed(release, undefined)
      yield* Fiber.join(running)

      expect(recorder.drain().map((span) => span.outcome)).toEqual(["succeeded"])
    })
  )

  it.effect("marks an interrupted span as interrupted", () =>
    Effect.gen(function* () {
      const { recorder, traced } = yield* recording
      const running = yield* Effect.forkChild(traced(Effect.never.pipe(Effect.withSpan("stopped"))))

      yield* Effect.yieldNow
      yield* Fiber.interrupt(running)

      expect(recorder.drain().map((span) => span.outcome)).toEqual(["interrupted"])
    })
  )

  it.effect("keeps the inner tracer's context when it has one", () =>
    Effect.gen(function* () {
      const base = yield* Tracer.Tracer
      const inner = Tracer.make({ span: (options) => base.span(options), context })

      expect(SpanRecorder.make("page").tracer(inner).context).toBe(context)
    })
  )
})
