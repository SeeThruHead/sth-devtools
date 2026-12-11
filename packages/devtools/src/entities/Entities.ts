import { Array as Arr, Option, Order, Schema } from "effect"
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

type Addressed = { readonly type: string; readonly id: string; readonly span: Span }

const unknownId = "unknown"

const addressOf = (span: Span): Option.Option<Addressed> =>
  Option.map(Option.fromNullishOr(span.attributes[entityTypeKey]), (type) => ({
    type,
    id: span.attributes[entityIdKey] ?? unknownId,
    span
  }))

const callOf = ({ span }: Addressed): Call => ({
  name: span.name,
  traceId: span.traceId,
  startMs: span.startMs,
  ...(span.endMs === undefined ? {} : { durationMs: span.endMs - span.startMs }),
  outcome: span.outcome
})

const byStart = Order.mapInput(Order.Number, (call: Call) => call.startMs)

const byAddress = Order.combine(
  Order.mapInput(Order.String, (entity: Entity) => entity.type),
  Order.mapInput(Order.String, (entity: Entity) => entity.id)
)

const entityOf = (calls: Arr.NonEmptyReadonlyArray<Addressed>): Entity => {
  const { type, id } = Arr.headNonEmpty(calls)

  return { type, id, calls: Arr.sort(calls.map(callOf), byStart) }
}

export const of = (spans: ReadonlyArray<Span>): ReadonlyArray<Entity> => {
  const addressed = Arr.getSomes(spans.map(addressOf))
  const byEntity = Arr.groupBy(addressed, ({ type, id }) => `${type}\u0000${id}`)

  return Arr.sort(Object.values(byEntity).map(entityOf), byAddress)
}
