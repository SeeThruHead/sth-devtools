import { expect, test } from "@playwright/test"
import type { APIRequestContext } from "@playwright/test"
import { Array as Arr, Option, Schema } from "effect"
import { demo, devtools } from "./places.ts"

const ToolReply = Schema.Struct({
  result: Schema.Struct({ content: Schema.NonEmptyArray(Schema.Struct({ text: Schema.String })) })
})

const Sessions = Schema.Array(Schema.Struct({ session: Schema.String, app: Schema.String, connected: Schema.Boolean }))

const Row = Schema.Struct({ seq: Schema.Number, label: Schema.String, instance: Schema.optional(Schema.Number) })

const Timeline = Schema.Struct({ rows: Schema.Array(Row) })

const Stepped = Schema.Struct({ row: Row })

const Dispatched = Schema.Struct({ _tag: Schema.String })

const mcpHeaders = { accept: "application/json, text/event-stream" }

const callTool = async <A>(
  request: APIRequestContext,
  call: { readonly session: string; readonly name: string; readonly args: object; readonly reply: Schema.Codec<A> }
): Promise<A> => {
  const response = await request.post(`${devtools}/mcp`, {
    headers: { ...mcpHeaders, "mcp-session-id": call.session },
    data: { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: call.name, arguments: call.args } }
  })

  const [first] = Schema.decodeUnknownSync(ToolReply)(await response.json()).result.content

  return Schema.decodeUnknownSync(Schema.fromJsonString(call.reply))(first.text)
}

const startSession = async (request: APIRequestContext) => {
  const response = await request.post(`${devtools}/mcp`, {
    headers: mcpHeaders,
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "e2e", version: "1" } }
    }
  })

  return response.headers()["mcp-session-id"] ?? ""
}

test("an agent can step through the timeline and send the app a message", async ({ page, request }) => {
  await page.goto(demo)
  await page.getByRole("textbox", { name: "New note" }).fill("from the page")
  await page.getByRole("button", { name: "Add note" }).click()
  await expect(page.getByRole("status")).toHaveText('Added "from the page".')

  const session = await startSession(request)
  const sessions = await callTool(request, { session, name: "list_sessions", args: {}, reply: Sessions })
  const notes = Option.getOrThrow(Arr.findFirst(sessions, (each) => each.app === "notes" && each.connected))

  const timeline = await callTool(request, {
    session,
    name: "get_timeline",
    args: { session: notes.session },
    reply: Timeline
  })

  const submitted = Option.getOrThrow(Arr.findFirst(timeline.rows, (row) => row.label === "Submitted"))

  const stepped = await callTool(request, {
    session,
    name: "step",
    args: { session: notes.session, seq: submitted.seq, direction: "later" },
    reply: Stepped
  })

  expect(stepped.row.seq).toBeGreaterThan(submitted.seq)

  const answer = await callTool(request, {
    session,
    name: "dispatch",
    args: {
      session: notes.session,
      instance: submitted.instance,
      message: { _tag: "Typed", text: "typed by an agent" }
    },
    reply: Dispatched
  })

  expect(answer._tag).toBe("Updated")
  await expect(page.getByRole("textbox", { name: "New note" })).toHaveValue("typed by an agent")
})
