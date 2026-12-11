import { Array as Arr, Order, Schema } from "effect"
import { TraceId } from "../kernel/Ids.ts"
import { Outcome } from "../kernel/Span.ts"
import type { Span } from "../kernel/Span.ts"

export const entityTypeKey = "effect.cluster.entity.type"

export const entityIdKey = "effect.cluster.entity.id"

export const Call = Schema.Struct({
  name: Schema.String,
  traceId: TraceId,
  startMs: Schema.Number,
  durationMs: Schema.optionalKey(Schema.Number),
  outcome: Outcome
})

export type Call = typeof Call.Type

export const Entity = Schema.Struct({
  type: Schema.String,
  id: Schema.String,
  calls: Schema.Array(Call)
})

export type Entity = typeof Entity.Type

const unknownId = "unknown"

const callOf = (span: Span): Call => ({
  name: span.name,
  traceId: span.traceId,
  startMs: span.startMs,
  ...(span.endMs === undefined ? {} : { durationMs: span.endMs - span.startMs }),
  outcome: span.outcome
})

const keyOf = (span: Span): string =>
  `${span.attributes[entityTypeKey]}\u0000${span.attributes[entityIdKey] ?? unknownId}`

const byStart = Order.mapInput(Order.Number, (call: Call) => call.startMs)

const byAddress = Order.combine(
  Order.mapInput(Order.String, (entity: Entity) => entity.type),
  Order.mapInput(Order.String, (entity: Entity) => entity.id)
)

const entityOf = (spans: Arr.NonEmptyReadonlyArray<Span>): Entity => {
  const first = Arr.headNonEmpty(spans)

  return {
    type: first.attributes[entityTypeKey] ?? unknownId,
    id: first.attributes[entityIdKey] ?? unknownId,
    calls: Arr.sort(spans.map(callOf), byStart)
  }
}

export const of = (spans: ReadonlyArray<Span>): ReadonlyArray<Entity> =>
  Arr.sort(
    Object.values(
      Arr.groupBy(
        spans.filter((span) => span.attributes[entityTypeKey] !== undefined),
        keyOf
      )
    ).map(entityOf),
    byAddress
  )
