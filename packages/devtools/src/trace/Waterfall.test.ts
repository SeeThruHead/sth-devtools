import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { SpanId, TraceId } from "../kernel/Ids.ts"
import { runSpans, span } from "../test/fixtures.ts"
import * as Waterfall from "./Waterfall.ts"

const traceId = TraceId.make("trace-1")

describe("Waterfall", () => {
  it("nests a run's spans under it, offset from its start and sized by duration", () => {
    const laid = Option.getOrThrow(Waterfall.underRun(runSpans, { traceId, spanId: SpanId.make("run-1"), nowMs: 200 }))

    expect(laid.totalMs).toBe(100)
    expect(laid.bars.map((bar) => [bar.name, bar.depth, bar.offsetMs, bar.durationMs])).toEqual([
      ["demo/AddNote", 0, 0, 80],
      ["AddNote", 1, 10, 60],
      ["Notebook.write", 2, 20, 20],
      ["decode", 1, 75, undefined]
    ])
    expect(laid.bars[2]?.origin).toBe("server")
  })

  it("has nothing to show for a run whose spans were not kept", () => {
    expect(Waterfall.underRun(runSpans, { traceId, spanId: SpanId.make("gone"), nowMs: 0 })).toEqual(Option.none())
  })

  it("lays out a whole trace from its roots, including spans whose parent is elsewhere", () => {
    const orphan = span({
      spanId: SpanId.make("orphan"),
      parentSpanId: SpanId.make("missing"),
      name: "late",
      startMs: 90,
      endMs: 95
    })

    const laid = Option.getOrThrow(Waterfall.ofTrace([...runSpans, orphan], { traceId, nowMs: 185 }))

    expect(laid.bars.map((bar) => bar.name)).toEqual(["late", "demo/AddNote", "AddNote", "Notebook.write", "decode"])
    expect(laid.totalMs).toBe(95)
  })
})
