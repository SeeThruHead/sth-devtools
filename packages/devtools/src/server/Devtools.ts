import {
  Array as Arr,
  Clock,
  Context,
  Effect,
  HashMap,
  Layer,
  Match,
  Option,
  Ref,
  Stream,
  SubscriptionRef
} from "effect"
import type { Schema } from "effect"
import type * as MessageLog from "effect/ui/MessageLog"
import * as Control from "../control/Control.ts"
import { NothingThere, PageGone, SessionUnknown, TraceUnknown } from "../contract.ts"
import type { SessionSummary, Step } from "../contract.ts"
import * as Entities from "../entities/Entities.ts"
import * as Frame from "../kernel/Frame.ts"
import { Seq, SessionId } from "../kernel/Ids.ts"
import type { AppName, InstanceNumber, PageId, SpanId, TraceId } from "../kernel/Ids.ts"
import type { Span } from "../kernel/Span.ts"
import * as SessionLog from "../log/SessionLog.ts"
import * as ComponentMap from "../map/ComponentMap.ts"
import * as State from "../state/State.ts"
import * as Timeline from "../timeline/Timeline.ts"
import * as Waterfall from "../trace/Waterfall.ts"
import { Pages } from "./Pages.ts"
import * as Recorded from "./Recorded.ts"

type OnSession = { readonly session: SessionId }

type Direction = "earlier" | "later"

const defaultPage = 200

export class Devtools extends Context.Service<
  Devtools,
  {
    readonly listSessions: Effect.Effect<ReadonlyArray<SessionSummary>>
    readonly timeline: (
      input: OnSession & { readonly from?: number; readonly limit?: number }
    ) => Effect.Effect<Timeline.Page, SessionUnknown>
    readonly state: (
      input: OnSession & { readonly seq?: Seq }
    ) => Effect.Effect<ReadonlyArray<State.Instance>, SessionUnknown>
    readonly diff: (
      input: OnSession & { readonly seq: Seq }
    ) => Effect.Effect<ReadonlyArray<State.Change>, SessionUnknown>
    readonly trace: (input: {
      readonly traceId: TraceId
      readonly spanId?: SpanId
    }) => Effect.Effect<Waterfall.Waterfall, TraceUnknown>
    readonly step: (
      input: OnSession & { readonly seq: Seq; readonly direction: Direction }
    ) => Effect.Effect<Step, SessionUnknown | NothingThere>
    readonly componentMap: (input: OnSession) => Effect.Effect<ReadonlyArray<ComponentMap.Node>, SessionUnknown>
    readonly entities: Effect.Effect<ReadonlyArray<Entities.Entity>>
    readonly exportLog: (input: OnSession) => Effect.Effect<SessionLog.SessionLog, SessionUnknown>
    readonly dispatch: (
      input: OnSession & { readonly instance: InstanceNumber; readonly message: Schema.Json }
    ) => Effect.Effect<Control.Dispatched, SessionUnknown | PageGone>
    readonly timeTravel: (
      input: OnSession & { readonly seq?: Seq }
    ) => Effect.Effect<Control.Answer, SessionUnknown | PageGone>
    readonly loadLog: (input: { readonly log: SessionLog.SessionLog }) => Effect.Effect<OnSession>
    readonly branchHere: (input: OnSession & { readonly seq: Seq }) => Effect.Effect<OnSession, SessionUnknown>
    readonly report: (input: {
      readonly page: PageId
      readonly app: AppName
      readonly frames: ReadonlyArray<MessageLog.Wire>
      readonly spans: ReadonlyArray<Span>
    }) => Effect.Effect<void>
    readonly control: (input: { readonly page: PageId }) => Stream.Stream<Control.Request>
    readonly answer: (input: { readonly id: Control.RequestId; readonly answer: Control.Answer }) => Effect.Effect<void>
    readonly changes: Stream.Stream<number>
  }
>()("sth-devtools/server/Devtools") {
  static readonly layer = Layer.effect(
    Devtools,
    Effect.gen(function* () {
      const pages = yield* Pages
      const recorded = yield* SubscriptionRef.make(Recorded.empty)
      const copies = yield* Ref.make(0)

      const sessionFor = Effect.fn("Devtools.sessionFor")(function* (session: SessionId) {
        const all = yield* SubscriptionRef.get(recorded)

        return yield* Effect.fromOption(HashMap.get(all.sessions, session)).pipe(
          Effect.mapError(() => new SessionUnknown({ session }))
        )
      })

      const framesOf = (session: SessionId) => Effect.map(sessionFor(session), (found) => found.frames)

      const spansOf = (traceId: TraceId) =>
        Effect.map(SubscriptionRef.get(recorded), (all) => Option.getOrElse(HashMap.get(all.traces, traceId), () => []))

      const summaryOf = Effect.fnUntraced(function* (session: Recorded.Session) {
        const connected = yield* Option.match(session.page, {
          onNone: () => Effect.succeed(false),
          onSome: pages.isConnected
        })

        return Recorded.summaryOf({ session, connected })
      })

      const trace = Effect.fn("Devtools.trace")(function* ({
        traceId,
        spanId
      }: {
        readonly traceId: TraceId
        readonly spanId?: SpanId
      }) {
        const spans = yield* spansOf(traceId)
        const nowMs = yield* Clock.currentTimeMillis

        const laid =
          spanId === undefined
            ? Waterfall.ofTrace(spans, { traceId, nowMs })
            : Waterfall.underRun(spans, { traceId, spanId, nowMs })

        return yield* Effect.fromOption(laid).pipe(Effect.mapError(() => new TraceUnknown({ traceId })))
      })

      const pageOf = Effect.fn("Devtools.pageOf")(function* (session: SessionId) {
        const found = yield* sessionFor(session)

        return yield* Effect.fromOption(found.page).pipe(Effect.mapError(() => new PageGone({ session })))
      })

      const ask = Effect.fn("Devtools.ask")(function* (
        session: SessionId,
        request: (id: Control.RequestId) => Control.Request
      ) {
        const page = yield* pageOf(session)

        return yield* pages.ask(page, request).pipe(Effect.mapError(() => new PageGone({ session })))
      })

      const openCopy = Effect.fn("Devtools.openCopy")(function* ({
        session,
        label
      }: {
        readonly session: Omit<Recorded.Session, "id">
        readonly label: string
      }) {
        const number = yield* Ref.updateAndGet(copies, (last) => last + 1)
        const id = SessionId.make(`${label} #${number}`)

        yield* SubscriptionRef.update(recorded, (all) => Recorded.withSession(all, { ...session, id }))

        return { session: id }
      })

      return Devtools.of({
        listSessions: Effect.flatMap(SubscriptionRef.get(recorded), (all) =>
          Effect.forEach(HashMap.toValues(all.sessions), summaryOf)
        ),
        timeline: Effect.fn("Devtools.timeline")(function* ({ session, from, limit }) {
          const frames = yield* framesOf(session)

          return Timeline.page(frames, { from: from ?? 0, limit: limit ?? defaultPage })
        }),

        state: Effect.fn("Devtools.state")(function* ({ session, seq }) {
          return State.at(yield* framesOf(session), Option.fromNullishOr(seq))
        }),

        diff: Effect.fn("Devtools.diff")(function* ({ session, seq }) {
          return State.changesAt(yield* framesOf(session), seq)
        }),

        trace,
        step: Effect.fn("Devtools.step")(function* ({ session, seq, direction }) {
          const frames = yield* framesOf(session)

          const next = yield* Effect.fromOption(Timeline.neighbour(frames, { seq, direction })).pipe(
            Effect.mapError(() => new NothingThere({ seq, direction }))
          )

          const waterfall = yield* Option.match(Frame.runOf(next), {
            onNone: () => Effect.succeed(Option.none<Waterfall.Waterfall>()),
            onSome: (run) => Effect.option(trace(run))
          })

          return {
            row: Timeline.rowOf(next),
            ...Option.match(waterfall, { onNone: () => ({}), onSome: (laid) => ({ waterfall: laid }) })
          }
        }),
        componentMap: Effect.fn("Devtools.componentMap")(function* ({ session }) {
          return ComponentMap.of(yield* framesOf(session))
        }),

        entities: Effect.map(SubscriptionRef.get(recorded), (all) => Entities.of(Recorded.allSpans(all))),
        exportLog: Effect.fn("Devtools.exportLog")(function* ({ session }) {
          const found = yield* sessionFor(session)
          const traceIds = new Set<string>(Arr.getSomes(found.frames.map(Frame.runOf)).map((run) => run.traceId))
          const all = yield* SubscriptionRef.get(recorded)

          return SessionLog.make({
            app: found.app,
            frames: found.frames,
            spans: Recorded.allSpans(all).filter((span) => traceIds.has(span.traceId))
          })
        }),
        dispatch: Effect.fn("Devtools.dispatch")(function* ({ session, instance, message }) {
          const answer = yield* ask(session, (id) => Control.Dispatch.make({ id, session, instance, message }))

          return Match.valueTags(answer, {
            Sent: (sent) => sent.dispatched,
            RootGone: () => Control.InstanceGone.make({}),
            Travelled: () => Control.MessageRefused.make({ problem: "the page answered a time travel request" }),
            Resumed: () => Control.MessageRefused.make({ problem: "the page answered a time travel request" }),
            Broken: ({ problem }) => Control.MessageRefused.make({ problem })
          })
        }),
        timeTravel: Effect.fn("Devtools.timeTravel")(function* ({ session, seq }) {
          return yield* ask(session, (id) =>
            Control.TimeTravel.make({ id, session, ...(seq === undefined ? {} : { seq }) })
          )
        }),

        loadLog: Effect.fn("Devtools.loadLog")(function* ({ log }) {
          const frames = Frame.onlyFrames(log.frames)

          yield* SubscriptionRef.update(recorded, (all) => Recorded.withSpans(all, log.spans))

          return yield* openCopy({
            session: { app: log.app, kind: "loaded", page: Option.none(), frames },
            label: `${log.app} log`
          })
        }),

        branchHere: Effect.fn("Devtools.branchHere")(function* ({ session, seq }) {
          const found = yield* sessionFor(session)
          const upToSeq = found.frames.filter((frame) => frame.seq <= seq)

          return yield* openCopy({
            session: { app: found.app, kind: "branch", page: Option.none(), frames: upToSeq },
            label: `${session} at ${seq}`
          })
        }),
        report: Effect.fn("Devtools.report")(function* ({ page, app, frames, spans }) {
          const entries = Frame.onlyFrames(frames)

          yield* SubscriptionRef.update(recorded, (all) =>
            Recorded.withSpans(Recorded.withFrames(all, { page, app, frames: entries }), spans)
          )
        }),

        control: ({ page }) => pages.connect(page),

        answer: Effect.fn("Devtools.answer")(function* ({ id, answer }) {
          yield* pages.answer(id, answer)
        }),

        changes: Stream.map(SubscriptionRef.changes(recorded), (all) => all.revision)
      })
    })
  )
}
