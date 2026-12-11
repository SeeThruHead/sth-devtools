import { describe, expect, it } from "@effect/vitest"
import { SpanId } from "../kernel/Ids.ts"
import { runSpans, span } from "../test/fixtures.ts"
import * as Entities from "./Entities.ts"

describe("Entities", () => {
  it("groups the cluster's spans by entity type and id, each call in order", () => {
    const another = span({
      spanId: SpanId.make("w2"),
      name: "Notebook.Add",
      startMs: 50,
      outcome: "running",
      attributes: { [Entities.entityTypeKey]: "Notebook" }
    })

    const work = span({
      spanId: SpanId.make("w3"),
      name: "Notebook.List",
      startMs: 10,
      endMs: 12,
      attributes: { [Entities.entityTypeKey]: "Notebook", [Entities.entityIdKey]: "inbox" }
    })

    expect(Entities.of([...runSpans, another, work])).toEqual([
      {
        type: "Notebook",
        id: "inbox",
        calls: [
          { name: "Notebook.List", traceId: "trace-1", startMs: 10, durationMs: 2, outcome: "succeeded" },
          { name: "Notebook.write", traceId: "trace-1", startMs: 120, durationMs: 20, outcome: "succeeded" }
        ]
      },
      {
        type: "Notebook",
        id: "unknown",
        calls: [{ name: "Notebook.Add", traceId: "trace-1", startMs: 50, outcome: "running" }]
      }
    ])
  })
})
