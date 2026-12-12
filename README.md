# sth-devtools

Devtools for apps built with Effect UI (`effect/ui`, Effect 4.2). A page reports its message log and spans to a small local server. The server shows them in a panel in your browser and offers the same views to coding agents as MCP tools.

What you can do with it:

- read every entry the page logged: messages, Command runs, query changes, mounts
- see each component's Model and props at any entry, and what an Update changed
- see the spans of a Command run as a waterfall, including the backend spans it caused
- see how the app is built: which components render which, and the messages, Commands, queries and Subscriptions each one has
- see what each cluster entity did
- show the page as it was at an earlier entry, then go back to live
- save a session to a file and load it again later, on any machine
- let an agent do all of the above, step through entries and send the page a message

It plugs into Effect UI through its public modules only (`MessageLog`, `BrowserHost.Controllables` and the `Tracer`), so it needs no patched Effect.

## Screenshots

The demo notes app, with two notes added and one starred:

![The demo app](docs/screenshots/demo.png)

The timeline, with the Models of every instance at the selected entry:

![Timeline and state](docs/screenshots/timeline-state.png)

What an Update changed:

![Changes](docs/screenshots/changes.png)

A Command run's spans, from the page through the RPC call to the cluster entity on the server:

![Trace](docs/screenshots/trace.png)

How it works: the component tree, with what each component handles and runs:

![Component map](docs/screenshots/component-map.png)

The cluster entities and their calls:

![Entities](docs/screenshots/entities.png)

## Adding it to an app

Start the server from a checkout of this repo. It listens on `127.0.0.1:4800`:

```sh
bun install
bun run --cwd packages/devtools serve
```

In the app, add the page layer next to your other services when you mount:

```ts
import { Effect, Layer } from "effect"
import { BrowserHost } from "effect/ui/html"
import * as Devtools from "sth-devtools/page"
import { NotesPage } from "./pages/notes/NotesPage.ts"
import { services } from "./app/services.ts"

const app = Layer.mergeAll(services, Devtools.layer({ url: "http://127.0.0.1:4800", app: "notes" }))

const program = Effect.gen(function* () {
  const target = yield* Effect.fromNullishOr(document.getElementById("app"))

  return yield* Layer.launch(BrowserHost.mount(NotesPage, {}, target).pipe(Layer.provide(app)))
})

Effect.runFork(program)
```

To see backend spans in the same traces, add the reporter to the server's layers. Spans from an Effect RPC handler join the page's trace, because Effect RPC carries the trace context:

```ts
import { reporter } from "sth-devtools/server"

const telemetry = reporter({ url: "http://127.0.0.1:4800", app: "notes-server" })
```

Then open `http://127.0.0.1:4800/` for the panel.

`apps/demo` is a complete example: a notes app with Commands, a query, a child component, and a cluster entity behind Effect RPC.

## Agent tools

The server answers MCP over HTTP at `http://127.0.0.1:4800/mcp`. For Claude Code:

```sh
claude mcp add --transport http sth-devtools http://127.0.0.1:4800/mcp
```

| Tool | What it does |
| --- | --- |
| `list_sessions` | The recorded sessions: app, live or loaded, connected, number of entries |
| `get_timeline` | A page of a session's entries, each with its place, its Command run and what caused it |
| `get_state` | Every instance's Model, props and query results at an entry, or now |
| `diff_state` | What an Update changed, as JSON Patch operations |
| `get_trace` | A trace as a waterfall, whole or under one Command run |
| `step` | The entry before or after a given one, with its run's trace |
| `get_component_map` | The component tree with what each component handles and runs |
| `list_entities` | Cluster entities and their calls |
| `export_log` | A session as a session log, the same file the panel saves |
| `load_log` | Opens a session log as a new read-only session |
| `branch_here` | Copies a session up to an entry into a new read-only session |
| `time_travel` | Shows the page as it was at an entry, or goes back to live |
| `dispatch` | Sends an instance a message, given as JSON; the page decodes it with the component's message schema first |

The panel reads through the same actions, so an agent sees exactly what you see.

## How it is put together

- `sth-devtools/page` is the page layer. It sends the page's encoded message log and spans to the server, and answers time travel and dispatch requests from it, since only the page holds the live Models.
- `sth-devtools/server` runs the server: Effect RPC over a websocket for pages and the panel, MCP for agents, and the panel's files. Every view is computed from the recorded entries and spans when it is asked for.
- `sth-devtools/log` reads and writes session logs. A log holds the entries in Effect UI's wire format and the spans of the runs in it.

Everything the server receives is decoded with Schema before it is used.

## Limits

These come from what Effect UI's public modules offer today.

- **No continuing from an earlier entry.** Effect UI has no public way to set a live instance's Model, so the app can't carry on from a past state. "Branch here" makes a read-only copy of the session up to that entry instead.
- **Time travel shows a frozen copy.** `Controllable.pause` paints a copy of the page at that state. The live app keeps running underneath it, so a message sent while travelling updates the live app, and you see it when you go back to live.
- **Time travel reaches only what the page still holds.** The page keeps its last 2000 entries for this (the `history` option). The server keeps 5000 entries per session, the latest 500 traces, and 500 spans per trace.
- **Entity ids need the app's help.** Effect cluster puts the entity type on its spans but not the entity id. Annotate it in the entity so the Entities view can tell instances apart; without it they are grouped as `unknown`:

  ```ts
  const address = yield* Entity.CurrentAddress

  Effect.annotateCurrentSpan("effect.cluster.entity.id", address.entityId)
  ```

- **Spans go through the devtools tracer.** The page and backend layers wrap the current `Tracer`. A tracer provided over them, later in the layer chain, is not seen.
- **Backend spans join a trace only when the trace context travels.** Effect RPC carries it. Other transports have to send it themselves.
- **There is no sign-in.** Whoever can reach the server can read your sessions and send messages into your pages. It listens on `127.0.0.1` unless you pass `--host`.

## Developing

```sh
bun install
bun run check      # typecheck, lint, format and unit tests with 100% coverage, in every package
bun run e2e        # Playwright journeys against the built demo and a real devtools server
bun run --cwd apps/demo screenshots   # retakes the screenshots in docs/screenshots
```

## License

MIT
