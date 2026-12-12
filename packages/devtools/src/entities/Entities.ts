import { Array as Arr, Order, Schema } from "effect"
import { TraceId } from "../kernel/Ids.ts"
import { Outcome } from "../kernel/Span.ts"
import type { Span } from "../kernel/Span.ts"
import * as Addressed from "./Addressed.ts"

export const entityTypeKey = Addressed.entityTypeKey

export const entityIdKey = Addressed.entityIdKey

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

const callOf = ({ span }: Addressed.Addressed): Call => ({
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

const entityOf = (calls: Arr.NonEmptyReadonlyArray<Addressed.Addressed>): Entity => {
  const first = Arr.headNonEmpty(calls)

  return { type: first.type, id: Addressed.idOf(first), calls: Arr.sort(calls.map(callOf), byStart) }
}

export const of = (spans: ReadonlyArray<Span>): ReadonlyArray<Entity> => {
  const addressed = Addressed.withoutUnnamedCopies(Arr.getSomes(spans.map(Addressed.fromSpan)))
  const byEntity = Arr.groupBy(addressed, Addressed.entityKey)

  return Arr.sort(Object.values(byEntity).map(entityOf), byAddress)
}
