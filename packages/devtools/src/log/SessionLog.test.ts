import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { AppName } from "../kernel/Ids.ts"
import { frames, runSpans } from "../test/fixtures.ts"
import * as SessionLog from "./SessionLog.ts"

describe("SessionLog", () => {
  it.effect.prop("any saved log reads back and saves to the same file", [SessionLog.SessionLog], ([log]) =>
    Effect.gen(function* () {
      const json = yield* SessionLog.toJson(log)
      const read = yield* SessionLog.fromJson(json)

      expect(yield* SessionLog.toJson(read)).toBe(json)
    })
  )

  it.effect("keeps a recorded session's frames and spans", () =>
    Effect.gen(function* () {
      const log = SessionLog.make({ app: AppName.make("notes"), frames, spans: runSpans })
      const read = yield* SessionLog.fromJson(yield* SessionLog.toJson(log))

      expect(read.frames).toEqual(frames)
      expect(read.spans).toEqual(runSpans)
      expect(read.wireVersion).toBe(2)
    })
  )

  it.effect("refuses a file that is not a session log, saying what to do", () =>
    Effect.gen(function* () {
      const refused = yield* Effect.flip(SessionLog.fromJson('{"format":"something else"}'))

      expect(refused.message).toMatch(/^This file is not a session log saved by sth-devtools: .+ Save the log again/s)
    })
  )
})
