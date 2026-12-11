import { expect, test } from "@playwright/test"
import type { APIRequestContext } from "@playwright/test"
import { demo, devtools } from "./places.ts"

type Content = { readonly type: string; readonly text: string }

const callTool = async (request: APIRequestContext, session: string, name: string, args: object) => {
  const response = await request.post(`${devtools}/mcp`, {
    headers: { "mcp-session-id": session, accept: "application/json, text/event-stream" },
    data: { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } }
  })

  const body = await response.json()
  const [first] = body.result.content as ReadonlyArray<Content>

  return JSON.parse(first?.text ?? "null")
}

const startSession = async (request: APIRequestContext) => {
  const response = await request.post(`${devtools}/mcp`, {
    headers: { accept: "application/json, text/event-stream" },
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
  const sessions = await callTool(request, session, "list_sessions", {})
  const notes = sessions.find((each: { app: string; connected: boolean }) => each.app === "notes" && each.connected)
  const timeline = await callTool(request, session, "get_timeline", { session: notes.session })
  const submitted = timeline.rows.find((row: { label: string }) => row.label === "Submitted")
  const stepped = await callTool(request, session, "step", {
    session: notes.session,
    seq: submitted.seq,
    direction: "later"
  })

  expect(stepped.row.seq).toBeGreaterThan(submitted.seq)

  const answer = await callTool(request, session, "dispatch", {
    session: notes.session,
    instance: submitted.instance,
    message: { _tag: "Typed", text: "typed by an agent" }
  })

  expect(answer._tag).toBe("Updated")
  await expect(page.getByRole("textbox", { name: "New note" })).toHaveValue("typed by an agent")
})
