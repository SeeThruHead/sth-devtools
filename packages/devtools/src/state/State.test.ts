import { describe, expect, it } from "@effect/vitest"
import { Match, Option } from "effect"
import type { Frame } from "../kernel/Frame.ts"
import { Seq } from "../kernel/Ids.ts"
import { frames } from "../test/fixtures.ts"
import * as State from "./State.ts"

describe("State", () => {
  it("holds every mounted instance's latest Model and props as of an entry", () => {
    const at8 = State.at(frames, Option.some(Seq.make(8)))

    expect(at8.map((instance) => instance.path)).toEqual(["/NotesPage", "/NotesPage/NoteRow[2]"])
    expect(at8[0]?.model).toEqual({ draft: "", status: "Added milk" })
    expect(at8[0]?.queries).toEqual({ notes: [] })
    expect(at8[1]?.props).toEqual({ id: 2 })
  })

  it("drops an instance once it unmounts, and reads now when no entry is given", () => {
    expect(State.at(frames, Option.none()).map((instance) => instance.path)).toEqual(["/NotesPage", "/Other"])
  })

  it("lists what an Update changed against the same instance's Model before it", () => {
    expect(State.changesAt(frames, Seq.make(6))).toEqual([{ op: "replace", path: "/status", value: "Added milk" }])
  })

  it("says nothing changed for the first Model or an entry with none", () => {
    expect(State.changesAt(frames, Seq.make(2))).toEqual([])
    expect(State.changesAt(frames, Seq.make(4))).toEqual([])
    expect(State.changesAt(frames, Seq.make(99))).toEqual([])
  })

  it("writes a removal without a value", () => {
    const withoutStatus = Match.type<Frame>().pipe(
      Match.tag("Update", (update) => ({ ...update, model: update.seq === 6 ? { draft: "" } : update.model })),
      Match.orElse((frame) => frame)
    )

    expect(State.changesAt(frames.map(withoutStatus), Seq.make(6))).toEqual([{ op: "remove", path: "/status" }])
  })
})
