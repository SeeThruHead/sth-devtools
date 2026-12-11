import { MutableRef, Tracer } from "effect"
import * as Span from "../kernel/Span.ts"

export type SpanRecorder = {
  readonly tracer: (inner: Tracer.Tracer) => Tracer.Tracer
  readonly drain: () => ReadonlyArray<Span.Span>
}

type Held = { readonly spans: ReadonlyArray<Tracer.Span>; readonly sentRunning: ReadonlySet<string> }

export const make = (origin: Span.Origin): SpanRecorder => {
  const held = MutableRef.make<Held>({ spans: [], sentRunning: new Set() })

  const remember = (span: Tracer.Span): Tracer.Span => {
    MutableRef.update(held, (now) => ({ ...now, spans: [...now.spans, span] }))

    return span
  }

  const drain = (): ReadonlyArray<Span.Span> => {
    const now = MutableRef.get(held)
    const recorded = now.spans.map((span) => ({ span, record: Span.fromTracer(span, origin) }))
    const running = recorded.filter(({ record }) => !Span.isEnded(record))

    MutableRef.set(held, {
      spans: running.map(({ span }) => span),
      sentRunning: new Set(running.map(({ record }) => record.spanId))
    })

    return recorded
      .map(({ record }) => record)
      .filter((record) => Span.isEnded(record) || !now.sentRunning.has(record.spanId))
  }

  return {
    tracer: (inner) =>
      Tracer.make({
        span: (options) => remember(inner.span(options)),
        ...(inner.context === undefined ? {} : { context: inner.context })
      }),
    drain
  }
}
