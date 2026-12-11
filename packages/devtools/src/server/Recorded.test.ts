import { describe, expect, it } from "@effect/vitest"
import { HashMap, Option } from "effect"
import { AppName, PageId, SessionId, SpanId, TraceId } from "../kernel/Ids.ts"
import { entry, frames, runSpans, span } from "../test/fixtures.ts"
import * as Recorded from "./Recorded.ts"

const page = PageId.make("p1")

const app = AppName.make("notes")

const sessionOf = (recorded: Recorded.Recorded) =>
  Option.getOrThrow(HashMap.get(recorded.sessions, SessionId.make("s1")))

describe("Recorded", () => {
  it("keeps each session's frames in arrival order, named by the app that reported it", () => {
    const first = Recorded.withFrames(Recorded.empty, { page, app, frames: frames.slice(0, 4) })
    const both = Recorded.withFrames(first, { page, app, frames: frames.slice(4) })

    expect(sessionOf(both).frames).toEqual(frames)
    expect(sessionOf(both).app).toBe("notes")
    expect(sessionOf(both).kind).toBe("live")
    expect(both.revision).toBe(2)
  })

  it("keeps only the newest frames of a long session", () => {
    const many = Array.from({ length: Recorded.limits.framesPerSession + 5 }, (_, index) => ({
      ...entry(3),
      seq: index
    }))

    const kept = sessionOf(Recorded.withFrames(Recorded.empty, { page, app, frames: many })).frames

    expect(kept.length).toBe(Recorded.limits.framesPerSession)
    expect(kept[0]?.seq).toBe(5)
  })

  it("replaces a span reported again when it ends", () => {
    const running = span({ spanId: SpanId.make("a"), name: "a", startMs: 1, outcome: "running" })
    const ended = { ...running, endMs: 3, outcome: "succeeded" as const }
    const recorded = Recorded.withSpans(Recorded.withSpans(Recorded.empty, [running, ...runSpans]), [ended])

    expect(Recorded.allSpans(recorded).filter((each) => each.spanId === "a")).toEqual([ended])
    expect(Recorded.allSpans(recorded).length).toBe(runSpans.length + 1)
  })

  it("forgets the oldest traces past the limit", () => {
    const traces = Array.from({ length: Recorded.limits.traces + 2 }, (_, index) =>
      span({ spanId: SpanId.make(`s${index}`), traceId: TraceId.make(`t${index}`), name: "x", startMs: index })
    )

    const recorded = Recorded.withSpans(Recorded.empty, traces)

    expect(recorded.traceOrder.length).toBe(Recorded.limits.traces)
    expect(HashMap.has(recorded.traces, TraceId.make("t0"))).toBe(false)
    expect(HashMap.has(recorded.traces, TraceId.make("t2"))).toBe(true)
  })
})
