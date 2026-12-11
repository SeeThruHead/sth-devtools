import { Array as Arr, Option, Schema } from "effect"
import * as Frame from "../kernel/Frame.ts"
import { SpanId, TraceId } from "../kernel/Ids.ts"
import type { Span } from "../kernel/Span.ts"

export const session = "s1"

const at = (seq: number) => ({ seq, at: 1000 + seq, session })

const notes = (instance: number, path = "/NotesPage") => ({ path, instance, component: "NotesPage" })

const row = (instance: number) => ({ path: `/NotesPage/NoteRow[${instance}]`, instance, component: "NoteRow" })

const run = { spanId: "run-1", traceId: "trace-1", issued: { seq: 3, index: 0 } }

export const wires = Schema.decodeUnknownSync(Frame.Frames)([
  { _tag: "Hello", version: 2, host: "browser" },
  { _tag: "SessionStarted", ...at(1), app: "notes" },
  {
    _tag: "Mounted",
    ...at(2),
    ...notes(1),
    props: {},
    model: { draft: "", status: "" },
    commands: [{ _tag: "Effect", name: "demo/Welcome", group: null, args: {} }],
    events: [],
    adopted: false
  },
  {
    _tag: "Update",
    ...at(3),
    ...notes(1),
    source: { _tag: "DomEvent", name: "submit" },
    message: { _tag: "Submitted" },
    props: {},
    model: { draft: "", status: "" },
    commands: [{ _tag: "Effect", name: "demo/AddNote", group: null, args: { text: "milk" } }],
    events: [],
    lists: [],
    sends: []
  },
  { _tag: "CommandStarted", ...at(4), ...notes(1), name: "demo/AddNote", ...run },
  { _tag: "CommandEnded", ...at(5), ...notes(1), name: "demo/AddNote", ...run, silent: false },
  {
    _tag: "Update",
    ...at(6),
    ...notes(1),
    source: { _tag: "Command", name: "demo/AddNote", issued: run.issued, spanId: run.spanId, traceId: run.traceId },
    message: { _tag: "Added", note: { id: 1, text: "milk" } },
    props: {},
    model: { draft: "", status: "Added milk" },
    queries: { notes: [] },
    commands: [],
    events: [],
    lists: [],
    sends: []
  },
  {
    _tag: "Mounted",
    ...at(7),
    ...row(2),
    props: { id: 1 },
    model: { problem: "" },
    commands: [],
    events: [],
    adopted: false
  },
  { _tag: "PropsChanged", ...at(8), ...row(2), props: { id: 2 } },
  { _tag: "SubscriptionStarted", ...at(9), ...row(2), key: "k", name: "clock", deps: null },
  { _tag: "QueryChanged", ...at(10), ...notes(1), name: "notes", result: [] },
  { _tag: "MountStarted", ...at(11), ...row(2), name: "chart", args: {} },
  {
    _tag: "Update",
    ...at(12),
    ...row(2),
    causedBy: 3,
    source: { _tag: "DomEvent", name: "click" },
    message: "not tagged",
    props: { id: 2 },
    model: { problem: "" },
    commands: [{ _tag: "Effect", name: "demo/StarNote", group: null, args: {} }],
    events: [],
    lists: [],
    sends: []
  },
  {
    _tag: "Failed",
    ...at(13),
    ...row(2),
    props: {},
    in: "update",
    name: null,
    cause: { pretty: "boom", reasons: [] }
  },
  {
    _tag: "CommandInterrupted",
    ...at(14),
    ...notes(1),
    name: "demo/AddNote",
    issued: run.issued,
    spanId: null,
    traceId: null,
    reason: "switch"
  },
  {
    _tag: "FetchStarted",
    ...at(15),
    query: "demo/Notes",
    logKey: "k",
    trigger: "watch",
    restart: false,
    inWindow: true,
    stored: false
  },
  { _tag: "Unmounted", ...at(16), ...row(2) },
  { _tag: "Waiting", ...at(17), ...notes(3, "/Other"), component: "Other", props: {}, model: 1 }
])

export const frames = Frame.onlyFrames(wires)

export const entry = (seq: number): Frame.Frame =>
  Option.getOrThrow(Arr.findFirst(frames, (frame) => frame.seq === seq))

export const span = (fields: Partial<Span> & Pick<Span, "spanId" | "name" | "startMs">): Span => ({
  traceId: TraceId.make("trace-1"),
  origin: "page",
  outcome: "succeeded",
  attributes: {},
  ...fields
})

export const runSpans: ReadonlyArray<Span> = [
  span({ spanId: SpanId.make("run-1"), name: "demo/AddNote", startMs: 100, endMs: 180 }),
  span({ spanId: SpanId.make("rpc"), parentSpanId: SpanId.make("run-1"), name: "AddNote", startMs: 110, endMs: 170 }),
  span({
    spanId: SpanId.make("write"),
    parentSpanId: SpanId.make("rpc"),
    name: "Notebook.write",
    origin: "server",
    startMs: 120,
    endMs: 140,
    attributes: { "effect.cluster.entity.type": "Notebook", "effect.cluster.entity.id": "inbox" }
  }),
  span({
    spanId: SpanId.make("late"),
    parentSpanId: SpanId.make("run-1"),
    name: "decode",
    startMs: 175,
    outcome: "running"
  })
]
