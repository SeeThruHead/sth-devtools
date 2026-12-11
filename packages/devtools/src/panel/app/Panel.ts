import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import { SessionSummary } from "../../contract.ts"
import { Seq, SessionId } from "../../kernel/Ids.ts"

export const Tab = Schema.Literals(["timeline", "map", "entities"])

export type Tab = typeof Tab.Type

export const Detail = Schema.Literals(["state", "changes", "trace"])

export type Detail = typeof Detail.Type

export const Model = Schema.Struct({
  tab: Tab,
  detail: Detail,
  session: Schema.NullOr(SessionId),
  selected: Schema.NullOr(Seq),
  travelling: Schema.Boolean,
  note: Schema.String,
  revision: Schema.Int
})

export type Model = typeof Model.Type

export const empty: Model = {
  tab: "timeline",
  detail: "state",
  session: null,
  selected: null,
  travelling: false,
  note: "",
  revision: 0
}

export const PanelMessage = UiSchema.TaggedEnum({
  Revised: { revision: Schema.Int },
  Listed: { sessions: Schema.Array(SessionSummary) },
  ChoseSession: { session: SessionId },
  ChoseTab: { tab: Tab },
  ChoseDetail: { detail: Detail },
  Selected: { seq: Seq },
  Stepped: { direction: Schema.Literals(["earlier", "later"]) },
  AskedTravel: {},
  AskedLive: {},
  AskedBranch: {},
  AskedSave: {},
  AskedLoad: {},
  Travelled: { at: Schema.NullOr(Seq) },
  Opened: { session: SessionId },
  Told: { note: Schema.String }
})

export type PanelMessage = typeof PanelMessage.Type
