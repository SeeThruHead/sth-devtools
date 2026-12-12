import { Schema } from "effect"
import * as Control from "./control/Control.ts"
import * as Entities from "./entities/Entities.ts"
import * as Action from "./kernel/Action.ts"
import * as Frame from "./kernel/Frame.ts"
import { AppName, InstanceNumber, PageId, Seq, SessionId, SpanId, TraceId } from "./kernel/Ids.ts"
import { Span } from "./kernel/Span.ts"
import { SessionLog } from "./log/SessionLog.ts"
import * as ComponentMap from "./map/ComponentMap.ts"
import * as State from "./state/State.ts"
import * as Timeline from "./timeline/Timeline.ts"
import * as Waterfall from "./trace/Waterfall.ts"

export const rpcPath = "/rpc"

export const mcpPath = "/mcp"

export class SessionUnknown extends Schema.TaggedError<SessionUnknown, { readonly brand: unique symbol }>()(
  "SessionUnknown",
  { session: SessionId }
) {
  override get message() {
    return `No session ${this.session} is recorded. Call list_sessions for the sessions there are.`
  }
}

export class TraceUnknown extends Schema.TaggedError<TraceUnknown, { readonly brand: unique symbol }>()(
  "TraceUnknown",
  { traceId: TraceId }
) {
  override get message() {
    return `No spans of trace ${this.traceId} were recorded. Spans are kept for the most recent traces only; run the action again.`
  }
}

export class NothingThere extends Schema.TaggedError<NothingThere, { readonly brand: unique symbol }>()(
  "NothingThere",
  { seq: Seq, direction: Schema.Literals(["earlier", "later"]) }
) {
  override get message() {
    return `There is no entry ${this.direction} than ${this.seq} in this session. Read get_timeline for the entries there are.`
  }
}

export class PageGone extends Schema.TaggedError<PageGone, { readonly brand: unique symbol }>()("PageGone", {
  session: SessionId
}) {
  override get message() {
    return `The page that recorded session ${this.session} is not connected or did not answer in time. It may be closed, reloaded or stuck, or this is a loaded log. Open the app again and use its new session.`
  }
}

export const SessionKind = Schema.Literals(["live", "loaded", "branch"])

export type SessionKind = typeof SessionKind.Type

export const SessionSummary = Schema.Struct({
  session: SessionId,
  app: AppName,
  kind: SessionKind,
  connected: Schema.Boolean,
  entries: Schema.Int,
  lastSeq: Schema.optionalKey(Seq)
})

export type SessionSummary = typeof SessionSummary.Type

export const Step = Schema.Struct({
  row: Timeline.Row,
  waterfall: Schema.optionalKey(Waterfall.Waterfall)
})

export type Step = typeof Step.Type

const OnSession = Schema.Struct({ session: SessionId })

export const listSessions = Action.query("list_sessions", {
  description: "Lists the recorded sessions: one per mounted Effect UI root, plus loaded logs and branches.",
  input: Action.noInput,
  success: Schema.Array(SessionSummary),
  failure: Schema.Never
})

export const getTimeline = Action.query("get_timeline", {
  description:
    "Reads a session's log entries in order, a page at a time: each entry's seq, what happened, the instance it is about and the Command run it belongs to.",
  input: Schema.Struct({
    session: SessionId,
    from: Schema.optionalKey(Schema.Int),
    limit: Schema.optionalKey(Schema.Int)
  }),
  success: Timeline.Page,
  failure: SessionUnknown
})

export const getState = Action.query("get_state", {
  description:
    "Reads every mounted instance's Model, props and query results, as of an entry (seq) or now when seq is left out.",
  input: Schema.Struct({ session: SessionId, seq: Schema.optionalKey(Seq) }),
  success: Schema.Array(State.Instance),
  failure: SessionUnknown
})

export const diffState = Action.query("diff_state", {
  description: "Lists what an Update entry changed in its instance's Model, as JSON Patch operations.",
  input: Schema.Struct({ session: SessionId, seq: Seq }),
  success: Schema.Array(State.Change),
  failure: SessionUnknown
})

export const getTrace = Action.query("get_trace", {
  description:
    "Reads the spans of a trace as a waterfall, in the page and in any backend that reports to sth-devtools. Give the spanId of a Command run to see only what that run did.",
  input: Schema.Struct({ traceId: TraceId, spanId: Schema.optionalKey(SpanId) }),
  success: Waterfall.Waterfall,
  failure: TraceUnknown
})

export const step = Action.query("step", {
  description:
    "Moves one entry earlier or later from seq, and returns that entry with the waterfall of its Command run.",
  input: Schema.Struct({ session: SessionId, seq: Seq, direction: Schema.Literals(["earlier", "later"]) }),
  success: Step,
  failure: Schema.Union([SessionUnknown, NothingThere])
})

export const getComponentMap = Action.query("get_component_map", {
  description:
    "Lists the components seen in a session, with the messages each handled, the Commands, Subscriptions, queries and element mounts it used, and the components it renders.",
  input: OnSession,
  success: Schema.Array(ComponentMap.Node),
  failure: SessionUnknown
})

export const listEntities = Action.query("list_entities", {
  description: "Lists the Effect cluster entities seen in backend spans, each with the calls it handled.",
  input: Action.noInput,
  success: Schema.Array(Entities.Entity),
  failure: Schema.Never
})

export const exportLog = Action.query("export_log", {
  description: "Returns a session as a session log that can be saved and loaded again.",
  input: OnSession,
  success: SessionLog,
  failure: SessionUnknown
})

export const dispatch = Action.command("dispatch", {
  description:
    "Sends a message to a mounted instance (by its instance number from get_timeline) as if the app had sent it. The message is checked against the component's message Schema.",
  input: Schema.Struct({ session: SessionId, instance: InstanceNumber, message: Schema.Json }),
  success: Control.Dispatched,
  failure: Schema.Union([SessionUnknown, PageGone])
})

export const timeTravel = Action.command("time_travel", {
  description:
    "Shows the page as it was at an entry (seq) without stopping it. Leave seq out to go back to the live page.",
  input: Schema.Struct({ session: SessionId, seq: Schema.optionalKey(Seq) }),
  success: Control.Answer,
  failure: Schema.Union([SessionUnknown, PageGone])
})

export const loadLog = Action.command("load_log", {
  description: "Loads a saved session log as a read-only session.",
  input: Schema.Struct({ log: SessionLog }),
  success: OnSession,
  failure: Schema.Never
})

export const branchHere = Action.command("branch_here", {
  description:
    "Copies a session up to an entry into a new read-only branch, so the original stays as it was while the app carries on.",
  input: Schema.Struct({ session: SessionId, seq: Seq }),
  success: OnSession,
  failure: SessionUnknown
})

export const report = Action.channel("report", {
  input: Schema.Struct({
    page: PageId,
    app: AppName,
    frames: Frame.Frames,
    spans: Schema.Array(Span)
  }),
  success: Schema.Void
})

export const control = Action.feed("control", { input: Schema.Struct({ page: PageId }), success: Control.Request })

export const answer = Action.channel("answer", {
  input: Schema.Struct({ id: Control.RequestId, answer: Control.Answer }),
  success: Schema.Void
})

export const changes = Action.feed("changes", { input: Action.noInput, success: Schema.Int })

const actions = [
  listSessions,
  getTimeline,
  getState,
  diffState,
  getTrace,
  step,
  getComponentMap,
  listEntities,
  exportLog,
  dispatch,
  timeTravel,
  loadLog,
  branchHere
] as const

export const DevtoolsRpcs = Action.rpcs(...actions, report, control, answer, changes)

export const DevtoolsTools = Action.tools(...actions)
