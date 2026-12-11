import { Cause, Exit, Formatter, Match, Option, Predicate, Schema } from "effect"
import type { Tracer } from "effect"
import { SpanId, TraceId } from "./Ids.ts"

export const Outcome = Schema.Literals(["running", "succeeded", "failed", "interrupted"])

export type Outcome = typeof Outcome.Type

export const Origin = Schema.Literals(["page", "server"])

export type Origin = typeof Origin.Type

export const Span = Schema.Struct({
  spanId: SpanId,
  traceId: TraceId,
  parentSpanId: Schema.optionalKey(SpanId),
  name: Schema.String,
  origin: Origin,
  startMs: Schema.Number,
  endMs: Schema.optionalKey(Schema.Number),
  outcome: Outcome,
  attributes: Schema.Record(Schema.String, Schema.String)
})

export type Span = typeof Span.Type

const millisOf = (nanos: bigint): number => Number(nanos / 1000n) / 1000

const outcomeOf = (exit: Exit.Exit<unknown, unknown>): Outcome => {
  if (Exit.isSuccess(exit)) return "succeeded"

  return Cause.hasInterruptsOnly(exit.cause) ? "interrupted" : "failed"
}

const textOf = (value: unknown): string => (Predicate.isString(value) ? value : Formatter.format(value))

const ended: (status: Tracer.SpanStatus) => { readonly endMs?: number; readonly outcome: Outcome } =
  Match.typeTags<Tracer.SpanStatus>()({
    Started: () => ({ outcome: Outcome.make("running") }),
    Ended: (status) => ({ endMs: millisOf(status.endTime), outcome: outcomeOf(status.exit) })
  })

export const fromTracer = (span: Tracer.Span, origin: Origin): Span => ({
  spanId: SpanId.make(span.spanId),
  traceId: TraceId.make(span.traceId),
  ...Option.match(span.parent, {
    onNone: () => ({}),
    onSome: (parent) => ({ parentSpanId: SpanId.make(parent.spanId) })
  }),
  name: span.name,
  origin,
  startMs: millisOf(span.status.startTime),
  ...ended(span.status),
  attributes: Object.fromEntries(Array.from(span.attributes, ([key, value]) => [key, textOf(value)]))
})

export const isEnded = (span: Span): boolean => span.outcome !== "running"
