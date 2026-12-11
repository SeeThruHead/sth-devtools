import { Array as Arr, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { SessionSummary } from "../../contract.ts"
import type { Seq, SessionId } from "../../kernel/Ids.ts"
import type { Page, Row } from "../../timeline/Timeline.ts"
import type { Detail, Model } from "./Panel.ts"
import type { Unavailable } from "./Unavailable.ts"

export const onSession = (model: Model) =>
  model.session === null ? undefined : { session: model.session, revision: model.revision }

export const onEntry = (model: Model, detail: Detail) => {
  if (model.session === null) return undefined

  if (model.selected === null) return undefined

  return model.detail === detail ? { session: model.session, seq: model.selected, revision: model.revision } : undefined
}

export const rowsOf = (timeline: AsyncResult.AsyncResult<Page, Unavailable>): ReadonlyArray<Row> =>
  Option.match(AsyncResult.value(timeline), { onNone: () => [], onSome: (page) => page.rows })

export const selectedRow = (model: Model, rows: ReadonlyArray<Row>): Option.Option<Row> =>
  Arr.findFirst(rows, (row) => row.seq === model.selected)

export const onRun = (model: Model, rows: ReadonlyArray<Row>) => {
  if (model.detail !== "trace") return undefined

  const row = Option.getOrUndefined(selectedRow(model, rows))

  if (row?.traceId === undefined) return undefined

  return row.spanId === undefined ? undefined : { traceId: row.traceId, spanId: row.spanId, revision: model.revision }
}

export const firstLive = (model: Model, sessions: ReadonlyArray<SessionSummary>): Option.Option<SessionId> =>
  model.session === null
    ? Option.map(
        Arr.findLast(sessions, (summary) => summary.connected),
        (summary) => summary.session
      )
    : Option.none()

export const stepFrom = (
  model: Model,
  { rows, direction }: { readonly rows: ReadonlyArray<Row>; readonly direction: "earlier" | "later" }
): Option.Option<Seq> => {
  const index = rows.findIndex((row) => row.seq === model.selected)
  const next = direction === "earlier" ? index - 1 : index + 1

  return index === -1 ? Option.none() : Option.map(Option.fromNullishOr(rows[next]), (row) => row.seq)
}

export const chosenEntry = (model: Model): Option.Option<{ readonly session: SessionId; readonly seq: Seq }> => {
  if (model.session === null) return Option.none()

  return model.selected === null ? Option.none() : Option.some({ session: model.session, seq: model.selected })
}

export const travelNote = (at: Seq | null): string => (at === null ? "" : `Showing the page as it was at entry ${at}.`)
