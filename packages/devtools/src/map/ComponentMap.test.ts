import { describe, expect, it } from "@effect/vitest"
import { frames } from "../test/fixtures.ts"
import * as ComponentMap from "./ComponentMap.ts"

describe("ComponentMap", () => {
  it("lists each component with what it handled and ran, and what it renders", () => {
    expect(ComponentMap.of(frames)).toEqual([
      {
        component: "NoteRow",
        instances: 1,
        messages: [],
        commands: ["demo/StarNote"],
        subscriptions: ["clock"],
        queries: [],
        mounts: ["chart"],
        children: []
      },
      {
        component: "NotesPage",
        instances: 1,
        messages: ["Added", "Submitted"],
        commands: ["demo/AddNote", "demo/Welcome"],
        subscriptions: [],
        queries: ["notes"],
        mounts: [],
        children: ["NoteRow"]
      },
      {
        component: "Other",
        instances: 1,
        messages: [],
        commands: [],
        subscriptions: [],
        queries: [],
        mounts: [],
        children: []
      }
    ])
  })
})
