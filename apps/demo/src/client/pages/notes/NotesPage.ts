import { Option, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Html } from "effect/ui/html"
import { Note } from "../../../shared/contract.ts"
import { AddNote, inbox, NotesMessage, NotesQuery, RowMessage, StarNote } from "../../app/Notes.ts"
import { AddForm, Row, Status } from "../../components/Notes.ts"

export const NoteRow = Html.component({
  name: "NoteRow",
  props: Schema.Struct({ note: Note }),
  model: Schema.Struct({ problem: Schema.String }),
  message: RowMessage
}).make({
  init: () => ({ problem: "" }),
  update: {
    ClickedStar: ($) => $.run(StarNote.make({ notebook: inbox, id: $.props.note.id })),
    Starred: ($) => $.evolve({ problem: "" }),
    Refused: ($, { words }) => $.evolve({ problem: words })
  },
  view: (h, model) =>
    Row(h, {
      text: model.problem === "" ? h.props.note.text : `${h.props.note.text} (${model.problem})`,
      starred: h.props.note.starred,
      onStar: RowMessage.ClickedStar()
    })
})

export const NotesPage = Html.component({
  name: "NotesPage",
  model: Schema.Struct({ draft: Schema.String, status: Schema.String }),
  message: NotesMessage,
  queries: { notes: { query: NotesQuery, args: () => ({ notebook: inbox }) } }
}).make({
  init: () => ({ draft: "", status: "" }),
  update: {
    Typed: ($, { text }) => $.evolve({ draft: text }),
    Submitted: ($) => $.evolve({ draft: "" }).run(AddNote.make({ notebook: inbox, text: $.model.draft })),
    Added: ($, { note }) => $.evolve({ status: `Added "${note.text}".` }),
    Refused: ($, { words }) => $.evolve({ status: words })
  },
  view: (h, model) => {
    const notes = Option.getOrElse(AsyncResult.value(h.queries.notes), () => [])

    return h.main.class("notes").children(
      h.h1.children("Notes"),
      AddForm(h, {
        draft: model.draft,
        onType: (text) => NotesMessage.Typed({ text }),
        onAdd: NotesMessage.Submitted()
      }),
      Status(h, model.status),
      h.ul
        .attr("aria-label", "Notes")
        .children(...notes.map((note) => NoteRow(h, { key: String(note.id), props: { note } })))
    )
  }
})
