import { Clock, Context, Effect, Layer, Random, Schedule, Stream, Tracer } from "effect"
import { BrowserHost } from "effect/ui/html"
import * as MessageLog from "effect/ui/MessageLog"
import { Connection, quietly } from "../client/Connection.ts"
import { AppName, PageId } from "../kernel/Ids.ts"
import type { Span } from "../kernel/Span.ts"
import * as SpanRecorder from "../trace/SpanRecorder.ts"
import * as Answering from "./Answering.ts"
import * as Roots from "./Roots.ts"

export type Options = {
  readonly url: string
  readonly app: string
  readonly history?: number
}

const flushEvery = "250 millis"

const reconnectEvery = "1 second"

const reportWithin = "5 seconds"

const defaultHistory = 2000

const newPageId = Effect.gen(function* () {
  const now = yield* Clock.currentTimeMillis
  const salt = yield* Random.nextIntBetween(0, 2 ** 31)

  return PageId.make(`page-${now.toString(36)}-${salt.toString(36)}`)
})

export const layer = (options: Options) =>
  Layer.effectContext(
    Effect.gen(function* () {
      const connection = yield* Connection
      const inner = yield* Tracer.Tracer
      const page = yield* newPageId
      const app = AppName.make(options.app)
      const recorder = SpanRecorder.make("page")
      const roots = Roots.make()
      const memory = MessageLog.makeMemory({ size: options.history ?? defaultHistory })

      const report = (frames: ReadonlyArray<MessageLog.WireEntry>, spans: ReadonlyArray<Span>) =>
        connection
          .report({ page, app, frames, spans })
          .pipe(
            Effect.timeout(reportWithin),
            quietly,
            Effect.ignoreCause({ log: "Debug", message: "sth-devtools: could not report" })
          )

      const encoded = yield* MessageLog.makeEncoded((frames) => report(frames, recorder.drain()))

      const flushSpans = Effect.suspend(() => {
        const spans = recorder.drain()

        return spans.length === 0 ? Effect.void : report([], spans)
      })

      yield* Effect.forkScoped(Effect.repeat(flushSpans, Schedule.spaced(flushEvery)))

      const answer = Answering.answer({ roots, entries: memory.entries })

      const listen = connection.control({ page }).pipe(
        Stream.runForEach((request) =>
          Effect.flatMap(answer(request), (answered) => connection.answer({ id: request.id, answer: answered }))
        ),
        quietly
      )

      yield* listen.pipe(
        Effect.ignoreCause({ log: "Debug", message: "sth-devtools: control channel dropped" }),
        Effect.repeat(Schedule.spaced(reconnectEvery)),
        Effect.forkScoped
      )

      return Context.make(MessageLog.MessageLog, MessageLog.fanoutAll([encoded, memory])).pipe(
        Context.add(BrowserHost.Controllables, roots.controllables),
        Context.add(Tracer.Tracer, recorder.tracer(inner))
      )
    })
  ).pipe(Layer.provide(Connection.layer(options.url)))
