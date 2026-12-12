import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { Seq } from "../kernel/Ids.ts"
import { frames } from "../test/fixtures.ts"
import * as Timeline from "./Timeline.ts"

const seqOf = (found: Option.Option<{ readonly seq: number }>) => Option.map(found, (frame) => frame.seq)

describe("Timeline", () => {
  it("turns an entry into a row with its place, run and cause", () => {
    const rows = Timeline.page(frames, { from: 0, limit: 50 }).rows

    expect(rows.find((row) => row.seq === 6)).toEqual({
      seq: 6,
      atMs: 1006,
      session: "s1",
      tag: "Update",
      label: "Added",
      path: "/NotesPage",
      component: "NotesPage",
      instance: 1,
      run: { traceId: "trace-1", spanId: "run-1" }
    })
    expect(rows.find((row) => row.seq === 12)?.causedBy).toBe(3)
    expect(rows.find((row) => row.seq === 1)).toEqual({
      seq: 1,
      atMs: 1001,
      session: "s1",
      tag: "SessionStarted",
      label: "notes started"
    })
  })

  it("pages through the entries and says how many there are", () => {
    const page = Timeline.page(frames, { from: 2, limit: 3 })

    expect(page.rows.map((row) => row.seq)).toEqual([3, 4, 5])
    expect(page.total).toBe(frames.length)
  })

  it("steps to the entry before or after, and stops at the ends", () => {
    expect(seqOf(Timeline.neighbour(frames, { seq: Seq.make(3), direction: "later" }))).toEqual(Option.some(4))
    expect(seqOf(Timeline.neighbour(frames, { seq: Seq.make(3), direction: "earlier" }))).toEqual(Option.some(2))
    expect(Timeline.neighbour(frames, { seq: Seq.make(1), direction: "earlier" })).toEqual(Option.none())
    expect(Timeline.neighbour(frames, { seq: Seq.make(99), direction: "later" })).toEqual(Option.none())
  })
})
