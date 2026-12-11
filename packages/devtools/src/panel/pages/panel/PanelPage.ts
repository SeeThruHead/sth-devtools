import { Match, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Html } from "effect/ui/html"
import { SessionId } from "../../../kernel/Ids.ts"
import type { Row } from "../../../timeline/Timeline.ts"
import { Branch, LoadLog, revisions, SaveLog, TimeTravel } from "../../app/commands.ts"
import { empty, Model, PanelMessage } from "../../app/Panel.ts"
import {
  ChangesQuery,
  EntitiesQuery,
  MapQuery,
  SessionsQuery,
  StateQuery,
  TimelineQuery,
  TraceQuery
} from "../../app/queries.ts"
import * as Shown from "../../app/Shown.ts"
import { Entities } from "../../components/Entities.ts"
import { Changes, Instances, Loaded, Note } from "../../components/Inspect.ts"
import { ComponentMap } from "../../components/Map.ts"
import { DetailTabs, EntryBar, Rows } from "../../components/Timeline.ts"
import { Toolbar } from "../../components/Toolbar.ts"
import { TraceView } from "../../components/Waterfall.ts"

export const PanelPage = Html.component({
  name: "PanelPage",
  model: Model,
  message: PanelMessage,
  queries: {
    sessions: {
      query: SessionsQuery,
      args: ({ model }) => ({ revision: model.revision }),
      onChange: (result) =>
        Option.match(AsyncResult.value(result), {
          onNone: () => undefined,
          onSome: (sessions) => PanelMessage.Listed({ sessions })
        })
    },
    timeline: { query: TimelineQuery, args: ({ model }) => Shown.onSession(model) },
    state: { query: StateQuery, args: ({ model }) => Shown.onEntry(model, "state") },
    changes: { query: ChangesQuery, args: ({ model }) => Shown.onEntry(model, "changes") },
    trace: { query: TraceQuery, args: ({ model, queries }) => Shown.onRun(model, Shown.rowsOf(queries.timeline)) },
    map: { query: MapQuery, args: ({ model }) => (model.tab === "map" ? Shown.onSession(model) : undefined) },
    entities: {
      query: EntitiesQuery,
      args: ({ model }) => (model.tab === "entities" ? { revision: model.revision } : undefined)
    }
  }
}).make({
  init: () => empty,
  update: {
    Revised: ($, { revision }) => $.evolve({ revision }),
    Listed: ($, { sessions }) =>
      Option.match(Shown.firstLive($.model, sessions), {
        onNone: () => $.model,
        onSome: (session) => $.evolve({ session })
      }),
    ChoseSession: ($, { session }) => $.evolve({ session, selected: null, travelling: false, note: "" }),
    ChoseTab: ($, { tab }) => $.evolve({ tab }),
    ChoseDetail: ($, { detail }) => $.evolve({ detail }),
    Selected: ($, { seq }) => $.evolve({ selected: seq }),
    Stepped: ($, { direction }) =>
      Option.match(Shown.stepFrom($.model, { rows: Shown.rowsOf($.queries.timeline), direction }), {
        onNone: () => $.model,
        onSome: (seq) => $.evolve({ selected: seq })
      }),
    AskedTravel: ($) =>
      Option.match(Shown.chosenEntry($.model), {
        onNone: () => $.model,
        onSome: (entry) => $.run(TimeTravel.make(entry))
      }),
    AskedLive: ($) =>
      $.model.session === null ? $.model : $.run(TimeTravel.make({ session: $.model.session, seq: null })),
    AskedBranch: ($) =>
      Option.match(Shown.chosenEntry($.model), { onNone: () => $.model, onSome: (entry) => $.run(Branch.make(entry)) }),
    AskedSave: ($) => ($.model.session === null ? $.model : $.run(SaveLog.make({ session: $.model.session }))),
    AskedLoad: ($) => $.run(LoadLog.make({})),
    Travelled: ($, { at }) => $.evolve({ travelling: at !== null, note: Shown.travelNote(at) }),
    Opened: ($, { session }) => $.evolve({ session, selected: null, travelling: false, note: "" }),
    Told: ($, { note }) => $.evolve({ note })
  },
  subscriptions: () => [revisions],
  view: (h, model) => {
    const rows = Shown.rowsOf(h.queries.timeline)

    const detailOf = (row: Row) =>
      Match.value(model.detail).pipe(
        Match.when("state", () =>
          Loaded(h, { result: h.queries.state, render: (instances) => Instances(h, instances) })
        ),
        Match.when("changes", () => Loaded(h, { result: h.queries.changes, render: (changes) => Changes(h, changes) })),
        Match.orElse(() =>
          row.traceId === undefined
            ? Note(h, "This entry is not part of a Command run, so it has no trace.")
            : Loaded(h, { result: h.queries.trace, render: (waterfall) => TraceView(h, waterfall) })
        )
      )

    const entry = (row: Row) => [
      EntryBar(h, {
        row,
        travelling: model.travelling,
        onEarlier: PanelMessage.Stepped({ direction: "earlier" }),
        onLater: PanelMessage.Stepped({ direction: "later" }),
        onTravel: PanelMessage.AskedTravel(),
        onLive: PanelMessage.AskedLive(),
        onBranch: PanelMessage.AskedBranch()
      }),
      DetailTabs(h, { detail: model.detail, onDetail: (detail) => PanelMessage.ChoseDetail({ detail }) }),
      detailOf(row)
    ]

    const timeline = () =>
      h.div.class("timeline").children(
        Rows(h, { rows, selected: model.selected, onSelect: (seq) => PanelMessage.Selected({ seq }) }),
        h.section
          .class("detail")
          .attr("aria-label", "Entry")
          .children(
            ...Option.match(Shown.selectedRow(model, rows), {
              onNone: () => [Note(h, "Pick an entry to see the state, what changed and its trace.")],
              onSome: entry
            })
          )
      )

    const body = Match.value(model.tab).pipe(
      Match.when("map", () => Loaded(h, { result: h.queries.map, render: (nodes) => ComponentMap(h, nodes) })),
      Match.when("entities", () =>
        Loaded(h, { result: h.queries.entities, render: (entities) => Entities(h, entities) })
      ),
      Match.orElse(timeline)
    )

    return h.div.class("panel").children(
      Toolbar(h, {
        sessions: Option.getOrElse(AsyncResult.value(h.queries.sessions), () => []),
        session: model.session,
        tab: model.tab,
        onSession: (session) => PanelMessage.ChoseSession({ session: SessionId.make(session) }),
        onTab: (tab) => PanelMessage.ChoseTab({ tab }),
        onSave: PanelMessage.AskedSave(),
        onLoad: PanelMessage.AskedLoad()
      }),
      model.note === "" ? "" : h.p.class("status").attr("role", "status").children(model.note),
      model.session === null
        ? Note(h, "No session yet. Open an app that loads sth-devtools/page, or load a saved log.")
        : body
    )
  }
})
