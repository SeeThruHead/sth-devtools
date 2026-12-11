import { Array as Arr, Option, Order, Schema } from "effect"
import { SpanId, TraceId } from "../kernel/Ids.ts"
import { Origin, Outcome } from "../kernel/Span.ts"
import type { Span } from "../kernel/Span.ts"

export const Bar = Schema.Struct({
  spanId: SpanId,
  name: Schema.String,
  origin: Origin,
  depth: Schema.Int,
  offsetMs: Schema.Number,
  durationMs: Schema.optionalKey(Schema.Number),
  outcome: Outcome
})

export type Bar = typeof Bar.Type

export const Waterfall = Schema.Struct({
  traceId: TraceId,
  totalMs: Schema.Number,
  bars: Schema.Array(Bar)
})

export type Waterfall = typeof Waterfall.Type

type Placed = { readonly span: Span; readonly depth: number }

const byStart = Order.mapInput(Order.Number, (span: Span) => span.startMs)

const childrenOf = (spans: ReadonlyArray<Span>, parent: SpanId): ReadonlyArray<Span> =>
  Arr.sort(
    spans.filter((span) => span.parentSpanId === parent),
    byStart
  )

const descend = (spans: ReadonlyArray<Span>, at: Placed): ReadonlyArray<Placed> => [
  at,
  ...childrenOf(spans, at.span.spanId).flatMap((child) => descend(spans, { span: child, depth: at.depth + 1 }))
]

const barOf =
  (startMs: number) =>
  ({ span, depth }: Placed): Bar => ({
    spanId: span.spanId,
    name: span.name,
    origin: span.origin,
    depth,
    offsetMs: span.startMs - startMs,
    ...(span.endMs === undefined ? {} : { durationMs: span.endMs - span.startMs }),
    outcome: span.outcome
  })

const lay = (
  spans: ReadonlyArray<Span>,
  { roots, traceId, nowMs }: { readonly roots: ReadonlyArray<Span>; readonly traceId: TraceId; readonly nowMs: number }
): Option.Option<Waterfall> =>
  Option.map(Arr.head(Arr.sort(roots, byStart)), (first) => {
    const placed = Arr.sort(roots, byStart).flatMap((root) => descend(spans, { span: root, depth: 0 }))
    const lastEnd = Math.max(first.startMs, ...placed.map(({ span }) => span.endMs ?? nowMs))

    return { traceId, totalMs: lastEnd - first.startMs, bars: placed.map(barOf(first.startMs)) }
  })

export const underRun = (
  spans: ReadonlyArray<Span>,
  { spanId, traceId, nowMs }: { readonly spanId: SpanId; readonly traceId: TraceId; readonly nowMs: number }
): Option.Option<Waterfall> => lay(spans, { roots: spans.filter((span) => span.spanId === spanId), traceId, nowMs })

export const ofTrace = (
  spans: ReadonlyArray<Span>,
  { traceId, nowMs }: { readonly traceId: TraceId; readonly nowMs: number }
): Option.Option<Waterfall> => {
  const known = new Set(spans.map((span) => span.spanId))
  const roots = spans.filter((span) => span.parentSpanId === undefined || !known.has(span.parentSpanId))

  return lay(spans, { roots, traceId, nowMs })
}
