import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { entry, frames, wires } from "../test/fixtures.ts"
import * as Frame from "./Frame.ts"

const at = entry

describe("Frame", () => {
  it("drops the Hello frame and keeps every entry", () => {
    expect(wires.length).toBe(frames.length + 1)
    expect(frames.every(Frame.isFrame)).toBe(true)
  })

  it("names each entry by what happened", () => {
    expect([3, 4, 5, 1, 13, 10, 15, 14, 2].map((seq) => Frame.label(at(seq)))).toEqual([
      "Submitted",
      "demo/AddNote started",
      "demo/AddNote ended",
      "notes started",
      "Failed in update",
      "notes changed",
      "demo/Notes fetching (watch)",
      "demo/AddNote interrupted (switch)",
      "Mounted"
    ])
    expect(Frame.label(at(12))).toBe("Update")
  })

  it("finds the Command run an entry belongs to", () => {
    expect(Frame.runOf(at(4))).toEqual(Option.some({ traceId: "trace-1", spanId: "run-1" }))
    expect(Frame.runOf(at(6))).toEqual(Option.some({ traceId: "trace-1", spanId: "run-1" }))
    expect(Frame.runOf(at(3))).toEqual(Option.none())
    expect(Frame.runOf(at(14))).toEqual(Option.none())
    expect(Frame.runOf(at(2))).toEqual(Option.none())
  })

  it("places an instance entry, and nothing else", () => {
    expect(Frame.placeOf(at(7))).toEqual(
      Option.some({ path: "/NotesPage/NoteRow[2]", component: "NoteRow", instance: 2 })
    )
    expect(Frame.placeOf(at(15))).toEqual(Option.none())
  })

  it("reads a message's tag only when it has one", () => {
    expect(Frame.tagOf({ _tag: "Typed" })).toEqual(Option.some("Typed"))
    expect(Frame.tagOf({ _tag: 3 })).toEqual(Option.none())
    expect(Frame.tagOf("plain")).toEqual(Option.none())
  })
})
