import { Effect, Layer, Schedule, Tracer } from "effect"
import { Connection, quietly } from "../client/Connection.ts"
import { AppName, PageId } from "../kernel/Ids.ts"
import * as SpanRecorder from "../trace/SpanRecorder.ts"

export const flushEvery = "250 millis"

export const layer = ({ url, app }: { readonly url: string; readonly app: string }) =>
  Layer.effect(
    Tracer.Tracer,
    Effect.gen(function* () {
      const connection = yield* Connection
      const inner = yield* Tracer.Tracer
      const recorder = SpanRecorder.make("server")
      const page = PageId.make(`server:${app}`)

      const flush = Effect.suspend(() => {
        const spans = recorder.drain()

        return spans.length === 0 ? Effect.void : connection.report({ page, app: AppName.make(app), frames: [], spans })
      }).pipe(
        Effect.timeout(flushEvery),
        quietly,
        Effect.catchCause((cause) => Effect.logDebug("sth-devtools: could not report spans", cause))
      )

      yield* Effect.addFinalizer(() => flush)
      yield* flush.pipe(Effect.repeat(Schedule.spaced(flushEvery)), Effect.forkScoped)

      return recorder.tracer(inner)
    })
  ).pipe(Layer.provide(Connection.layer(url)))
