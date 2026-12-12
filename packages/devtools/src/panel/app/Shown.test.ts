import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { AppName, Seq, SessionId } from "../../kernel/Ids.ts"
import { frames } from "../../test/fixtures.ts"
import * as Timeline from "../../timeline/Timeline.ts"
import { empty } from "./Panel.ts"
import * as Shown from "./Shown.ts"

const rows = Timeline.page(frames, { from: 0, limit: 50 }).rows

const session = SessionId.make("s1")

const onEntry = (seq: number) => ({ ...empty, session, selected: Seq.make(seq) })

const summary = (name: string, connected: boolean) => ({
  session: SessionId.make(name),
  app: AppName.make("notes"),
  kind: "live" as const,
  connected,
  entries: 0
})

describe("Shown", () => {
  it("asks for a session's views only once there is a session", () => {
    expect(Shown.onSession(empty)).toBeUndefined()
    expect(Shown.onSession({ ...empty, session, revision: 4 })).toEqual({ session, revision: 4 })
  })

  it("asks for an entry's detail only when that detail is open", () => {
    expect(Shown.onEntry(empty, "state")).toBeUndefined()
    expect(Shown.onEntry({ ...empty, session }, "state")).toBeUndefined()
    expect(Shown.onEntry(onEntry(3), "changes")).toBeUndefined()
    expect(Shown.onEntry(onEntry(3), "state")).toEqual({ session, seq: 3, revision: 0 })
  })

  it("asks for a trace only for an entry in a Command run with the trace open", () => {
    expect(Shown.onRun(onEntry(6), rows)).toBeUndefined()
    expect(Shown.onRun({ ...onEntry(3), detail: "trace" }, rows)).toBeUndefined()
    expect(Shown.onRun({ ...onEntry(6), detail: "trace" }, rows)).toEqual({
      traceId: "trace-1",
      spanId: "run-1",
      revision: 0
    })
  })

  it("opens the newest connected session only when none is chosen", () => {
    const sessions = [summary("old", true), summary("new", true), summary("closed", false)]

    expect(Shown.firstLive(empty, sessions)).toEqual(Option.some("new"))
    expect(Shown.firstLive({ ...empty, session }, sessions)).toEqual(Option.none())
    expect(Shown.firstLive(empty, [summary("closed", false)])).toEqual(Option.none())
  })

  it("steps to the next row, and nowhere past the ends or without a selection", () => {
    expect(Shown.stepFrom(onEntry(3), { rows, direction: "later" })).toEqual(Option.some(4))
    expect(Shown.stepFrom(onEntry(1), { rows, direction: "earlier" })).toEqual(Option.none())
    expect(Shown.stepFrom(empty, { rows, direction: "later" })).toEqual(Option.none())
  })

  it("names the chosen entry only when a session and an entry are chosen", () => {
    expect(Shown.chosenEntry(empty)).toEqual(Option.none())
    expect(Shown.chosenEntry({ ...empty, session })).toEqual(Option.none())
    expect(Shown.chosenEntry(onEntry(3))).toEqual(Option.some({ session, seq: 3 }))
  })

  it("describes time travel only while it is on", () => {
    expect(Shown.travelNote(null)).toBe("")
    expect(Shown.travelNote(Seq.make(6))).toBe("Showing the page as it was at entry 6.")
  })
})
