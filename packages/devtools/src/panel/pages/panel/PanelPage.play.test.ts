import { describe, expect, it } from "@effect/vitest"
import { Array as Arr, Effect, Layer, Match, Option, Schema, Stream } from "effect"
import { HtmlFiles } from "effect/ui/html"
import { HtmlLocator, HtmlPlay, TestFiles } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { Connection } from "../../../client/Connection.ts"
import * as Control from "../../../control/Control.ts"
import * as Frame from "../../../kernel/Frame.ts"
import { AppName, PageId, SessionId, SpanId, TraceId } from "../../../kernel/Ids.ts"
import * as SessionLog from "../../../log/SessionLog.ts"
import { runSpans, span, wires } from "../../../test/fixtures.ts"
import { connected, running } from "../../../test/servers.ts"
import { commands } from "../../app/commands.ts"
import { PanelMessage } from "../../app/Panel.ts"
import { queries } from "../../app/queries.ts"
import { PanelPage } from "./PanelPage.ts"

const page = PageId.make("p1")

const button = (name: string | RegExp) => HtmlLocator.role("button", { name })

const sessionPicker = HtmlLocator.role("combobox", { name: "Session" })

const answered = Control.Travelled.make({ painted: { fellBack: [], skipped: [] } })

const travelAnswers: Record<number, Control.Answer> = {
  3: Control.RootGone.make({}),
  4: Control.Sent.make({ dispatched: Control.InstanceGone.make({}) }),
  5: Control.Broken.make({ problem: "the paint threw" })
}

const travelledTo = (seq: number): Control.Answer => travelAnswers[seq] ?? answered

const answerTo = Match.type<Control.Request>().pipe(
  Match.tagsExhaustive({
    TimeTravel: ({ seq }) => (seq === undefined ? Control.Resumed.make({}) : travelledTo(seq)),
    Dispatch: () => answered
  })
)

const odd = Schema.decodeUnknownSync(Frame.Frames)([
  {
    _tag: "Mounted",
    seq: 1,
    at: 1,
    session: "odd",
    path: "/Odd",
    instance: 1,
    component: "Odd",
    props: {},
    model: { flags: [true, null, 2] },
    commands: [],
    events: [],
    adopted: false
  },
  {
    _tag: "CommandStarted",
    seq: 2,
    at: 2,
    session: "odd",
    path: "/Odd",
    instance: 1,
    component: "Odd",
    name: "demo/Quick",
    spanId: "quick",
    traceId: "trace-quick",
    issued: { seq: 1, index: 0 }
  },
  {
    _tag: "CommandStarted",
    seq: 3,
    at: 3,
    session: "odd",
    path: "/Odd",
    instance: 1,
    component: "Odd",
    name: "demo/Lost",
    spanId: "lost",
    traceId: "trace-lost",
    issued: { seq: 1, index: 1 }
  },
  {
    _tag: "Update",
    seq: 4,
    at: 4,
    session: "odd",
    path: "/Odd",
    instance: 1,
    component: "Odd",
    source: { _tag: "DomEvent", name: "click" },
    message: { _tag: "Cleared" },
    props: {},
    model: {},
    commands: [],
    events: [],
    lists: [],
    sends: []
  },
  {
    _tag: "Mounted",
    seq: 5,
    at: 5,
    session: "odd",
    path: "/Odd/Count[2]",
    instance: 2,
    component: "Count",
    props: {},
    model: 1,
    commands: [],
    events: [],
    adopted: false
  },
  {
    _tag: "Update",
    seq: 6,
    at: 6,
    session: "odd",
    path: "/Odd/Count[2]",
    instance: 2,
    component: "Count",
    source: { _tag: "DomEvent", name: "click" },
    message: { _tag: "Counted" },
    props: {},
    model: 2,
    commands: [],
    events: [],
    lists: [],
    sends: []
  }
])

const oddLog = SessionLog.make({
  app: AppName.make("odd"),
  frames: Frame.onlyFrames(odd),
  spans: [
    span({
      spanId: SpanId.make("quick"),
      traceId: TraceId.make("trace-quick"),
      name: "demo/Quick",
      startMs: 5,
      endMs: 5
    }),
    span({
      spanId: SpanId.make("busy"),
      traceId: TraceId.make("trace-busy"),
      name: "Notebook/Add",
      startMs: 5,
      outcome: "running",
      attributes: { "effect.cluster.entity.type": "Notebook", "effect.cluster.entity.id": "busy" }
    })
  ]
})

const panelOn = (url: string) =>
  Layer.mergeAll(queries, commands).pipe(
    Layer.provideMerge(Connection.layer(url)),
    Layer.provideMerge(TestFiles.layer),
    Layer.provideMerge(TestHost.layer())
  )

const withLiveSession = Effect.gen(function* () {
  const url = yield* running
  const reader = yield* connected(url)

  yield* reader.report({ page, app: AppName.make("notes"), frames: wires, spans: runSpans })
  yield* reader.control({ page }).pipe(
    Stream.runForEach((request) => reader.answer({ id: request.id, answer: answerTo(request) })),
    Effect.forkScoped
  )

  return url
})

const withClosedSession = Effect.gen(function* () {
  const url = yield* running
  const reader = yield* connected(url)

  yield* reader.report({ page, app: AppName.make("notes"), frames: wires, spans: [] })

  return url
})

describe("PanelPage", () => {
  it.live("shows a live session's entries, state, changes and trace, and travels in it", () =>
    Effect.gen(function* () {
      const url = yield* withLiveSession

      return yield* Effect.gen(function* () {
        const play = yield* HtmlPlay.make(PanelPage, {})

        yield* play.click(button("Entry 1: notes started"))
        yield* play.expect(HtmlLocator.role("heading", { name: "#1 notes started" })).toExist()
        yield* play.click(button("Entry 3: Submitted"))
        yield* play.expect(HtmlLocator.role("region", { name: "/NotesPage" })).toExist()

        yield* play.click(button("Changes"))
        yield* play.click(button("Entry 6: Added"))
        yield* play.expect(HtmlLocator.role("list", { name: "Changes" })).toHaveText(/status/)

        yield* play.click(button("Trace"))
        yield* play.expect(HtmlLocator.role("list", { name: "Spans" })).toHaveText(/Notebook\.write/)

        yield* play.click(button("Earlier entry"))
        yield* play.expect(HtmlLocator.role("heading", { name: "#5 demo/AddNote ended" })).toExist()
        yield* play.click(button("Show the page here"))
        yield* play.expect(HtmlLocator.role("status")).toHaveText("The page could not show that entry: the paint threw")
        yield* play.click(button("Entry 3: Submitted"))
        yield* play.expect(Locator.text("This entry is not part of a Command run, so it has no trace.")).toExist()

        yield* play.click(button("Show the page here"))
        yield* play.expect(HtmlLocator.role("status")).toHaveText("That page has unmounted its root.")
        yield* play.click(button("Later entry"))
        yield* play.click(button("Show the page here"))
        yield* play.expect(HtmlLocator.role("status")).toBeAbsent()

        yield* play.click(button("Later entry"))
        yield* play.click(button("Later entry"))
        yield* play.expect(HtmlLocator.role("heading", { name: "#6 Added" })).toExist()
        yield* play.click(button("Show the page here"))
        yield* play.expect(HtmlLocator.role("status")).toHaveText("Showing the page as it was at entry 6.")
        yield* play.click(button("Back to live"))
        yield* play.expect(button("Show the page here")).toExist()

        yield* play.click(button("Entry 17: Waiting"))
        yield* play.click(button("Later entry"))
        yield* play.expect(HtmlLocator.role("heading", { name: "#17 Waiting" })).toExist()

        yield* play.click(button("Save log"))

        const saved = Option.getOrThrow(Arr.head(yield* TestFiles.downloads))
        const log = yield* SessionLog.fromJson(yield* HtmlFiles.readAsText(saved))

        expect(log.frames.length).toBe(17)

        yield* play.click(button("Branch here"))
        yield* play.expect(sessionPicker).toHaveValue("s1 at 17 #1")

        yield* play.change(sessionPicker, "s1")
        yield* play.click(button("How it works"))
        yield* play.expect(HtmlLocator.role("region", { name: "NotesPage" })).toHaveText(/demo\/AddNote/)
        yield* play.click(button("Entities"))
        yield* play.expect(HtmlLocator.role("region", { name: "Notebook inbox" })).toHaveText(/Notebook\.write/)
      }).pipe(Effect.provide(panelOn(url)))
    }).pipe(Effect.scoped)
  )

  it.live("opens closed sessions and saved logs, and says when something is missing", () =>
    Effect.gen(function* () {
      const url = yield* withClosedSession

      return yield* Effect.gen(function* () {
        const play = yield* HtmlPlay.make(PanelPage, {})

        yield* play.expect(Locator.text("No session yet.")).toExist()
        yield* play.expect(sessionPicker).toHaveText(/notes · closed · 17 entries/)
        yield* Effect.sync(() => play.root.send(PanelMessage.AskedSave()))
        yield* Effect.sync(() => play.root.send(PanelMessage.AskedTravel()))
        yield* Effect.sync(() => play.root.send(PanelMessage.AskedBranch()))
        yield* Effect.sync(() => play.root.send(PanelMessage.AskedLive()))
        yield* Effect.sync(() => play.root.send(PanelMessage.Stepped({ direction: "later" })))

        yield* play.change(sessionPicker, "s1")
        yield* play.click(button("Entities"))
        yield* play.expect(Locator.text("No cluster entities yet.")).toExist()
        yield* play.click(button("Timeline"))

        yield* play.click(button("Entry 6: Added"))
        yield* play.click(button("Trace"))
        yield* play.expect(Locator.text("No spans of trace trace-1 were recorded.")).toExist()
        yield* play.click(button("Show the page here"))
        yield* play.expect(HtmlLocator.role("status")).toHaveText(/is not connected or did not answer in time/)

        yield* play.click(button("Load log"))
        yield* TestFiles.dismiss
        yield* play.click(button("Load log"))
        yield* TestFiles.choose([new File(["{}"], "broken.json")])
        yield* play.expect(HtmlLocator.role("status")).toHaveText(/This file is not a session log/)

        yield* play.click(button("Load log"))
        yield* TestFiles.choose([new File([yield* SessionLog.toJson(oddLog)], "odd.json")])
        yield* play.expect(sessionPicker).toHaveValue("odd log #1")

        yield* play.click(button("Entry 1: Mounted"))
        yield* play.click(button("State"))
        yield* play.expect(HtmlLocator.role("region", { name: "/Odd" })).toHaveText(/truenull2/)

        yield* play.click(button("Entry 2: demo/Quick started"))
        yield* play.click(button("Trace"))
        yield* play.expect(HtmlLocator.role("list", { name: "Spans" })).toHaveText("demo/Quick0.0 ms")
        yield* play.click(button("Entry 3: demo/Lost started"))
        yield* play.expect(Locator.text("No spans of trace trace-lost were recorded.")).toExist()

        yield* play.click(button("Changes"))
        yield* play.click(button("Entry 4: Cleared"))
        yield* play.expect(HtmlLocator.role("list", { name: "Changes" })).toHaveText("remove/flags")
        yield* play.click(button("Entry 6: Counted"))
        yield* play.expect(HtmlLocator.role("list", { name: "Changes" })).toHaveText("replace/2")

        yield* play.click(button("Entities"))
        yield* play.expect(HtmlLocator.role("region", { name: "Notebook busy" })).toHaveText(/running/)

        yield* Effect.sync(() => play.root.send(PanelMessage.ChoseSession({ session: SessionId.make("gone") })))
        yield* play.click(button("Save log"))
        yield* play.expect(HtmlLocator.role("status")).toHaveText(/gone/)
      }).pipe(Effect.provide(panelOn(url)))
    }).pipe(Effect.scoped)
  )
})
