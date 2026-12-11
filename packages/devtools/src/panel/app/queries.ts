import { Effect, Layer, Schema } from "effect"
import { Query } from "effect/ui"
import { Connection } from "../../client/Connection.ts"
import { SessionSummary } from "../../contract.ts"
import { Entity } from "../../entities/Entities.ts"
import { Seq, SessionId, SpanId, TraceId } from "../../kernel/Ids.ts"
import { Node } from "../../map/ComponentMap.ts"
import { Change, Instance } from "../../state/State.ts"
import { Page } from "../../timeline/Timeline.ts"
import { Waterfall } from "../../trace/Waterfall.ts"
import { asUnavailable, Unavailable } from "./Unavailable.ts"

const Revision = { revision: Schema.Int }

const OnSession = { session: SessionId, ...Revision }

export class SessionsQuery extends Query.Service<SessionsQuery>()("sth-devtools/panel/Sessions", {
  args: Schema.Struct(Revision),
  success: Schema.Array(SessionSummary),
  error: Unavailable,
  staleTime: "Infinity"
}) {
  static readonly layer = this.toLayer(
    Effect.map(Effect.service(Connection), (connection) => () => asUnavailable(connection.list_sessions({})))
  )
}

export class TimelineQuery extends Query.Service<TimelineQuery>()("sth-devtools/panel/Timeline", {
  args: Schema.Struct(OnSession),
  success: Page,
  error: Unavailable,
  staleTime: "Infinity"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Effect.service(Connection),
      (connection) =>
        ({ session }) =>
          asUnavailable(connection.get_timeline({ session, from: 0, limit: 5000 }))
    )
  )
}

export class StateQuery extends Query.Service<StateQuery>()("sth-devtools/panel/State", {
  args: Schema.Struct({ ...OnSession, seq: Seq }),
  success: Schema.Array(Instance),
  error: Unavailable,
  staleTime: "Infinity"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Effect.service(Connection),
      (connection) =>
        ({ session, seq }) =>
          asUnavailable(connection.get_state({ session, seq }))
    )
  )
}

export class ChangesQuery extends Query.Service<ChangesQuery>()("sth-devtools/panel/Changes", {
  args: Schema.Struct({ ...OnSession, seq: Seq }),
  success: Schema.Array(Change),
  error: Unavailable,
  staleTime: "Infinity"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Effect.service(Connection),
      (connection) =>
        ({ session, seq }) =>
          asUnavailable(connection.diff_state({ session, seq }))
    )
  )
}

export class TraceQuery extends Query.Service<TraceQuery>()("sth-devtools/panel/Trace", {
  args: Schema.Struct({ traceId: TraceId, spanId: SpanId, ...Revision }),
  success: Waterfall,
  error: Unavailable,
  staleTime: "Infinity"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Effect.service(Connection),
      (connection) =>
        ({ traceId, spanId }) =>
          asUnavailable(connection.get_trace({ traceId, spanId }))
    )
  )
}

export class MapQuery extends Query.Service<MapQuery>()("sth-devtools/panel/Map", {
  args: Schema.Struct(OnSession),
  success: Schema.Array(Node),
  error: Unavailable,
  staleTime: "Infinity"
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Effect.service(Connection),
      (connection) =>
        ({ session }) =>
          asUnavailable(connection.get_component_map({ session }))
    )
  )
}

export class EntitiesQuery extends Query.Service<EntitiesQuery>()("sth-devtools/panel/Entities", {
  args: Schema.Struct(Revision),
  success: Schema.Array(Entity),
  error: Unavailable,
  staleTime: "Infinity"
}) {
  static readonly layer = this.toLayer(
    Effect.map(Effect.service(Connection), (connection) => () => asUnavailable(connection.list_entities({})))
  )
}

export const queries = Layer.mergeAll(
  SessionsQuery.layer,
  TimelineQuery.layer,
  StateQuery.layer,
  ChangesQuery.layer,
  TraceQuery.layer,
  MapQuery.layer,
  EntitiesQuery.layer
)
