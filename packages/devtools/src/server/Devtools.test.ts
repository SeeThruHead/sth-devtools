import { describe, expect, it } from "@effect/vitest"
import { Effect, Fiber, Layer, Match, Ref, Stream } from "effect"
import { TestClock } from "effect/testing"
import * as Control from "../control/Control.ts"
import { AppName, InstanceNumber, PageId, Seq, SessionId, SpanId, TraceId } from "../kernel/Ids.ts"
import { runSpans, span, wires } from "../test/fixtures.ts"
import { Devtools } from "./Devtools.ts"
import { Pages } from "./Pages.ts"

const page = PageId.make("p1")

const session = SessionId.make("s1")

const traceId = TraceId.make("trace-1")

const services = Devtools.layer.pipe(Layer.provideMerge(Pages.layer))

const reported = Effect.gen(function* () {
  const devtools = yield* Devtools

  yield* devtools.report({ page, app: AppName.make("notes"), frames: wires, spans: runSpans })

  return devtools
})

const painted = Control.Travelled.make({ painted: { fellBack: [], skipped: [] } })

const politePage = Match.type<Control.Request>().pipe(
  Match.tagsExhaustive({
    TimeTravel: (travel) => (travel.seq === undefined ? Control.Resumed.make({}) : painted),
    Dispatch: () => Control.Sent.make({ dispatched: Control.Updated.make({ seq: Seq.make(20) }) })
  })
)

const pageAnswering = Effect.fn("pageAnswering")(function* (reply: (request: Control.Request) => Control.Answer) {
  const devtools = yield* Devtools
  const pages = yield* Pages
  const asked = yield* Ref.make<ReadonlyArray<Control.Request>>([])

  yield* devtools.control({ page }).pipe(
    Stream.runForEach((request) =>
      Effect.andThen(
        Ref.update(asked, (all) => [...all, request]),
        devtools.answer({ id: request.id, answer: reply(request) })
      )
    ),
    Effect.forkScoped
  )

  yield* pages.isConnected(page).pipe(Effect.repeat({ until: (connected) => connected }))

  return asked
})

const typed = { session, instance: InstanceNumber.make(1), message: { _tag: "Typed", text: "hi" } }

describe("Devtools", () => {
  it.effect("summarises each reported session", () =>
    Effect.gen(function* () {
      const devtools = yield* reported

      expect(yield* devtools.listSessions).toEqual([
        { session, app: "notes", kind: "live", connected: false, entries: 17, lastSeq: 17 }
      ])
    }).pipe(Effect.provide(services))
  )

  it.effect("answers the timeline, state, changes and map of a session", () =>
    Effect.gen(function* () {
      const devtools = yield* reported

      expect((yield* devtools.timeline({ session })).rows.length).toBe(17)
      expect((yield* devtools.timeline({ session, from: 15, limit: 1 })).rows.map((row) => row.seq)).toEqual([16])
      expect((yield* devtools.state({ session, seq: Seq.make(2) })).map((instance) => instance.path)).toEqual([
        "/NotesPage"
      ])
      expect((yield* devtools.state({ session })).length).toBe(2)
      expect(yield* devtools.diff({ session, seq: Seq.make(6) })).toEqual([
        { op: "replace", path: "/status", value: "Added milk" }
      ])
      expect((yield* devtools.componentMap({ session })).map((node) => node.component)).toEqual([
        "NoteRow",
        "NotesPage",
        "Other"
      ])
    }).pipe(Effect.provide(services))
  )

  it.effect("refuses a session it has not seen, saying how to find one", () =>
    Effect.gen(function* () {
      const devtools = yield* Devtools
      const refused = yield* Effect.flip(devtools.timeline({ session: SessionId.make("nope") }))

      expect(refused._tag).toBe("SessionUnknown")
      expect(refused.message).toContain("list_sessions")
    }).pipe(Effect.provide(services))
  )

  it.effect("lays out a trace, whole or under one run, and refuses one it does not hold", () =>
    Effect.gen(function* () {
      const devtools = yield* reported

      expect((yield* devtools.trace({ traceId })).bars.length).toBe(4)
      expect((yield* devtools.trace({ traceId, spanId: SpanId.make("rpc") })).bars.length).toBe(2)

      const refused = yield* Effect.flip(devtools.trace({ traceId: TraceId.make("gone") }))

      expect(refused.message).toContain("gone")
    }).pipe(Effect.provide(services))
  )

  it.effect("steps to the next entry, with its run's trace when it has one", () =>
    Effect.gen(function* () {
      const devtools = yield* reported
      const intoRun = yield* devtools.step({ session, seq: Seq.make(5), direction: "later" })
      const plain = yield* devtools.step({ session, seq: Seq.make(1), direction: "later" })
      const atEnd = yield* Effect.flip(devtools.step({ session, seq: Seq.make(17), direction: "later" }))

      expect(intoRun.row.seq).toBe(6)
      expect(intoRun.waterfall?.bars[0]?.name).toBe("demo/AddNote")
      expect(plain).toEqual({ row: expect.objectContaining({ seq: 2 }) })
      expect(atEnd.message).toContain("no entry later than 17")
    }).pipe(Effect.provide(services))
  )

  it.effect("lists entities and exports a log holding only its own runs' spans", () =>
    Effect.gen(function* () {
      const devtools = yield* reported

      yield* devtools.report({
        page,
        app: AppName.make("notes"),
        frames: [],
        spans: [span({ spanId: SpanId.make("other"), traceId: TraceId.make("t2"), name: "other", startMs: 1 })]
      })

      const log = yield* devtools.exportLog({ session })

      expect((yield* devtools.entities).map((entity) => entity.id)).toEqual(["inbox"])
      expect(log.app).toBe("notes")
      expect(log.frames.length).toBe(17)
      expect(log.spans.map((each) => each.spanId)).toEqual(runSpans.map((each) => each.spanId))
    }).pipe(Effect.provide(services))
  )

  it.effect("opens a loaded log and a branch as their own read-only sessions", () =>
    Effect.gen(function* () {
      const devtools = yield* reported
      const log = yield* devtools.exportLog({ session })
      const loaded = yield* devtools.loadLog({ log })
      const branch = yield* devtools.branchHere({ session, seq: Seq.make(0) })
      const sessions = yield* devtools.listSessions

      expect(loaded.session).toBe("notes log #1")
      expect(branch.session).toBe("s1 at 0 #2")
      expect(sessions.find((each) => each.session === loaded.session)).toMatchObject({ kind: "loaded", entries: 17 })
      expect(sessions.find((each) => each.session === branch.session)).toEqual({
        session: branch.session,
        app: "notes",
        kind: "branch",
        connected: false,
        entries: 0
      })

      const refused = yield* Effect.flip(devtools.dispatch({ ...typed, session: loaded.session }))

      expect(refused._tag).toBe("PageGone")
    }).pipe(Effect.provide(services))
  )

  it.effect("asks the page to time travel and to take a message, and passes on its answer", () =>
    Effect.gen(function* () {
      const devtools = yield* reported
      const asked = yield* pageAnswering(politePage)

      expect(yield* devtools.timeTravel({ session, seq: Seq.make(3) })).toEqual(painted)
      expect(yield* devtools.timeTravel({ session })).toEqual(Control.Resumed.make({}))
      expect(yield* devtools.dispatch(typed)).toEqual(Control.Updated.make({ seq: Seq.make(20) }))
      expect((yield* Ref.get(asked)).map((request) => request._tag)).toEqual(["TimeTravel", "TimeTravel", "Dispatch"])
      expect((yield* devtools.listSessions)[0]?.connected).toBe(true)
    }).pipe(Effect.provide(services))
  )

  it.effect("says the instance is gone when the page has no root for the session", () =>
    Effect.gen(function* () {
      const devtools = yield* reported

      yield* pageAnswering(() => Control.RootGone.make({}))

      expect(yield* devtools.dispatch(typed)).toEqual(Control.InstanceGone.make({}))
    }).pipe(Effect.provide(services))
  )

  it.effect("refuses a message when the page answers it as a time travel", () =>
    Effect.gen(function* () {
      const devtools = yield* reported

      yield* pageAnswering(() => painted)

      expect((yield* devtools.dispatch(typed))._tag).toBe("MessageRefused")
    }).pipe(Effect.provide(services))
  )

  it.effect("refuses a message the page broke on, saying what broke", () =>
    Effect.gen(function* () {
      const devtools = yield* reported

      yield* pageAnswering(() => Control.Broken.make({ problem: "update threw" }))

      expect(yield* devtools.dispatch(typed)).toEqual(Control.MessageRefused.make({ problem: "update threw" }))
    }).pipe(Effect.provide(services))
  )

  it.effect("refuses a message when the page sends back a resume", () =>
    Effect.gen(function* () {
      const devtools = yield* reported

      yield* pageAnswering(() => Control.Resumed.make({}))

      expect((yield* devtools.dispatch(typed))._tag).toBe("MessageRefused")
    }).pipe(Effect.provide(services))
  )

  it.effect("gives up on a page that is not listening", () =>
    Effect.gen(function* () {
      const devtools = yield* reported
      const refused = yield* Effect.flip(devtools.dispatch(typed))

      expect(refused.message).toContain("s1")
    }).pipe(Effect.provide(services))
  )

  it.effect("gives up on a page that never answers", () =>
    Effect.gen(function* () {
      const devtools = yield* reported
      const pages = yield* Pages

      yield* pageAnswering(politePage).pipe(Effect.provideService(Devtools, { ...devtools, answer: () => Effect.void }))

      const waiting = yield* Effect.forkChild(Effect.flip(devtools.dispatch(typed)))

      yield* TestClock.adjust("5 seconds")

      expect((yield* Fiber.join(waiting))._tag).toBe("PageGone")

      yield* pages.answer(Control.RequestId.make(99), Control.Resumed.make({}))
    }).pipe(Effect.provide(services))
  )

  it.effect("tells readers when anything new is recorded", () =>
    Effect.gen(function* () {
      const devtools = yield* Devtools
      const revisions = yield* Effect.forkChild(Stream.runCollect(Stream.take(devtools.changes, 2)))

      yield* Effect.yieldNow
      yield* reported

      expect(yield* Fiber.join(revisions)).toEqual([0, 2])
    }).pipe(Effect.provide(services))
  )
})
