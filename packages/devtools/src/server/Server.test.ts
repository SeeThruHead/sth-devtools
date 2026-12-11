import { describe, expect, it } from "@effect/vitest"
import { Context, Effect, Layer, Schedule, Schema, Stream } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpServer } from "effect/http"
import { fileURLToPath } from "node:url"
import { Connection } from "../client/Connection.ts"
import * as Control from "../control/Control.ts"
import { AppName, PageId, Seq, SessionId } from "../kernel/Ids.ts"
import { wires } from "../test/fixtures.ts"
import * as Reporter from "./Reporter.ts"
import * as Server from "./Server.ts"

const panelRoot = fileURLToPath(new URL("../panel", import.meta.url))

const ToolReply = Schema.Struct({
  result: Schema.Struct({ content: Schema.NonEmptyArray(Schema.Struct({ text: Schema.String })) })
})

const running = Effect.gen(function* () {
  const context = yield* Layer.build(Server.layer({ port: 0, panelRoot }))

  return yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(context))
})

const connected = (url: string) => Effect.map(Layer.build(Connection.layer(url)), Context.get(Connection))

const until = <A>(done: (value: A) => boolean) => ({ until: done, schedule: Schedule.spaced("20 millis") })

const post = ({ url, body, session }: { readonly url: string; readonly body: object; readonly session?: string }) => {
  const request = HttpClientRequest.post(`${url}/mcp`, {
    headers: {
      accept: "application/json, text/event-stream",
      ...(session === undefined ? {} : { "mcp-session-id": session })
    }
  })

  return HttpClient.execute(HttpClientRequest.bodyJsonUnsafe(request, body))
}

const textOf = (url: string, path: string) =>
  Effect.flatMap(HttpClient.get(`${url}${path}`), (response) => response.text)

describe("Server", () => {
  it.live("serves health, the panel, and every action over RPC", () =>
    Effect.gen(function* () {
      const url = yield* running
      const connection = yield* connected(url)
      const page = PageId.make("p1")
      const session = SessionId.make("s1")

      expect(yield* textOf(url, "/healthz")).toBe("ok")
      expect(yield* textOf(url, "/")).toContain('id="panel"')

      yield* connection.report({ page, app: AppName.make("notes"), frames: wires, spans: [] })

      yield* connection.control({ page }).pipe(
        Stream.runForEach((request) =>
          connection.answer({
            id: request.id,
            answer: Control.Travelled.make({ painted: { fellBack: [], skipped: [] } })
          })
        ),
        Effect.forkScoped
      )

      const sessions = yield* connection
        .list_sessions({})
        .pipe(
          Effect.repeat(
            until((all: ReadonlyArray<{ readonly connected: boolean }>) => all.some((each) => each.connected))
          )
        )

      expect(sessions.map((each) => each.session)).toEqual([session])
      expect((yield* connection.get_timeline({ session })).total).toBe(17)
      expect(yield* connection.list_entities({})).toEqual([])
      expect((yield* connection.time_travel({ session, seq: Seq.make(3) }))._tag).toBe("Travelled")
      expect(yield* Stream.runHead(connection.changes({}))).toEqual(expect.objectContaining({ _tag: "Some" }))
    }).pipe(Effect.scoped, Effect.provide(FetchHttpClient.layer))
  )

  it.live("answers MCP tool calls through the same actions", () =>
    Effect.gen(function* () {
      const url = yield* running

      const started = yield* post({
        url,
        body: {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } }
        }
      })

      const called = yield* post({
        url,
        body: { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "list_sessions", arguments: {} } },
        session: started.headers["mcp-session-id"] ?? ""
      })

      const reply = yield* Effect.flatMap(called.json, Schema.decodeUnknownEffect(ToolReply))

      expect(reply.result.content[0].text).toBe("[]")
    }).pipe(Effect.scoped, Effect.provide(FetchHttpClient.layer))
  )

  it.live("lets a backend shut down when no devtools server is listening", () =>
    Effect.void.pipe(
      Effect.withSpan("alone"),
      Effect.provide(Reporter.layer({ url: "http://localhost:1", app: "notes-server" })),
      Effect.timeout("3 seconds")
    )
  )

  it.live("takes a backend's spans through the reporter", () =>
    Effect.gen(function* () {
      const url = yield* running
      const connection = yield* connected(url)
      const attributes = { "effect.cluster.entity.type": "Notebook", "effect.cluster.entity.id": "inbox" }

      yield* Effect.provide(Effect.void, Reporter.layer({ url, app: "idle-server" }))

      yield* Effect.void.pipe(
        Effect.withSpan("Notebook/List", { attributes }),
        Effect.provide(Reporter.layer({ url, app: "notes-server" }))
      )

      const entities = yield* connection
        .list_entities({})
        .pipe(Effect.repeat(until((all: ReadonlyArray<unknown>) => all.length > 0)), Effect.timeout("3 seconds"))

      expect(entities.map((entity) => `${entity.type} ${entity.id}`)).toEqual(["Notebook inbox"])
    }).pipe(Effect.scoped)
  )
})
