import { Array as Arr, HashMap, Option } from "effect"
import type { SessionKind, SessionSummary } from "../contract.ts"
import * as Frame from "../kernel/Frame.ts"
import { AppName } from "../kernel/Ids.ts"
import type { PageId, SessionId, TraceId } from "../kernel/Ids.ts"
import type { Span } from "../kernel/Span.ts"

export type Session = {
  readonly id: SessionId
  readonly app: AppName
  readonly kind: SessionKind
  readonly page: Option.Option<PageId>
  readonly frames: ReadonlyArray<Frame.Frame>
}

export const summaryOf = ({
  session,
  connected
}: {
  readonly session: Session
  readonly connected: boolean
}): SessionSummary => ({
  session: session.id,
  app: session.app,
  kind: session.kind,
  connected,
  entries: session.frames.length,
  ...Option.match(Arr.last(session.frames), {
    onNone: () => ({}),
    onSome: (frame) => ({ lastSeq: Frame.seqOf(frame) })
  })
})

export type Recorded = {
  readonly sessions: HashMap.HashMap<SessionId, Session>
  readonly traces: HashMap.HashMap<TraceId, ReadonlyArray<Span>>
  readonly traceOrder: ReadonlyArray<TraceId>
  readonly revision: number
}

export const limits = { framesPerSession: 5000, traces: 500, spansPerTrace: 500 }

export const empty: Recorded = { sessions: HashMap.empty(), traces: HashMap.empty(), traceOrder: [], revision: 0 }

const keepNewest = <A>(items: ReadonlyArray<A>, most: number): ReadonlyArray<A> => items.slice(-most)

const sessionFrom =
  ({ page, app }: { readonly page: PageId; readonly app: AppName }) =>
  (existing: Option.Option<Session>, frames: Arr.NonEmptyReadonlyArray<Frame.Frame>): Session =>
    Option.match(existing, {
      onNone: () => ({
        id: Frame.sessionOf(Arr.headNonEmpty(frames)),
        app,
        kind: "live",
        page: Option.some(page),
        frames: keepNewest(frames, limits.framesPerSession)
      }),
      onSome: (session) => ({
        ...session,
        page: Option.some(page),
        frames: keepNewest([...session.frames, ...frames], limits.framesPerSession)
      })
    })

export const withFrames = (
  recorded: Recorded,
  { page, app, frames }: { readonly page: PageId; readonly app: AppName; readonly frames: ReadonlyArray<Frame.Frame> }
): Recorded => {
  const bySession = Object.values(Arr.groupBy(frames, (frame) => frame.session))

  const sessions = Arr.reduce(bySession, recorded.sessions, (all, group) => {
    const id = Frame.sessionOf(Arr.headNonEmpty(group))

    return HashMap.set(all, id, sessionFrom({ page, app })(HashMap.get(all, id), group))
  })

  return { ...recorded, sessions, revision: recorded.revision + 1 }
}

const mergeSpans = (known: ReadonlyArray<Span>, arriving: ReadonlyArray<Span>): ReadonlyArray<Span> => {
  const arrivingIds = new Set(arriving.map((span) => span.spanId))

  return keepNewest([...known.filter((span) => !arrivingIds.has(span.spanId)), ...arriving], limits.spansPerTrace)
}

export const withSpans = (recorded: Recorded, spans: ReadonlyArray<Span>): Recorded => {
  const byTrace = Object.values(Arr.groupBy(spans, (span) => span.traceId))
  const arrivingTraces = byTrace.map((group) => Arr.headNonEmpty(group).traceId)
  const arrivingSet = new Set<string>(arrivingTraces)
  const traceOrder = [...recorded.traceOrder.filter((traceId) => !arrivingSet.has(traceId)), ...arrivingTraces]
  const dropped = traceOrder.slice(0, Math.max(0, traceOrder.length - limits.traces))

  const merged = Arr.reduce(byTrace, recorded.traces, (traces, group) => {
    const traceId = Arr.headNonEmpty(group).traceId

    return HashMap.set(
      traces,
      traceId,
      mergeSpans(
        Option.getOrElse(HashMap.get(traces, traceId), () => []),
        group
      )
    )
  })

  return {
    ...recorded,
    traces: HashMap.removeMany(merged, dropped),
    traceOrder: traceOrder.slice(dropped.length),
    revision: recorded.revision + 1
  }
}

export const withSession = (recorded: Recorded, session: Session): Recorded => ({
  ...recorded,
  sessions: HashMap.set(recorded.sessions, session.id, session),
  revision: recorded.revision + 1
})

export const allSpans = (recorded: Recorded): ReadonlyArray<Span> => Arr.flatten(HashMap.toValues(recorded.traces))
