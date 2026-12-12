import { describe, expect, it } from "@effect/vitest"
import { SpanId, TraceId } from "../kernel/Ids.ts"
import { runSpans, span } from "../test/fixtures.ts"
import * as Entities from "./Entities.ts"

describe("Entities", () => {
  it("groups the cluster's spans by entity type and id, each call in order", () => {
    const work = span({
      spanId: SpanId.make("w3"),
      name: "Notebook.List",
      startMs: 10,
      endMs: 12,
      attributes: { [Entities.entityTypeKey]: "Notebook", [Entities.entityIdKey]: "inbox" }
    })

    const unnamedCall = span({
      spanId: SpanId.make("w2"),
      traceId: TraceId.make("trace-2"),
      name: "Notebook.Add",
      startMs: 50,
      outcome: "running",
      attributes: { [Entities.entityTypeKey]: "Notebook" }
    })

    expect(Entities.of([...runSpans, unnamedCall, work])).toEqual([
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
        calls: [{ name: "Notebook.Add", traceId: "trace-2", startMs: 50, outcome: "running" }]
      }
    ])
  })

  it("leaves out the client's copy of a call when the same trace has the entity's own span with an id", () => {
    const clientCopy = span({
      spanId: SpanId.make("w4"),
      name: "Notebook.write",
      startMs: 118,
      endMs: 141,
      attributes: { [Entities.entityTypeKey]: "Notebook" }
    })

    expect(
      Entities.of([...runSpans, clientCopy]).map(({ type, id, calls }) => ({ type, id, calls: calls.length }))
    ).toEqual([{ type: "Notebook", id: "inbox", calls: 1 }])
  })
})
