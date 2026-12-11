import { Effect, Layer, Schema } from "effect"
import { Command, Query, UiSchema } from "effect/ui"
import { Note, NotebookId, NoteId } from "../../shared/contract.ts"
import { Api } from "./Api.ts"

export const inbox = NotebookId.make("inbox")

export const NotesTag = Query.Tag("demo/notes")

export class Unreachable extends Schema.TaggedError<Unreachable, { readonly brand: unique symbol }>()("Unreachable", {
  words: Schema.String
}) {
  override get message() {
    return this.words
  }
}

export const NotesMessage = UiSchema.TaggedEnum({
  Typed: { text: Schema.String },
  Submitted: {},
  Added: { note: Note },
  Refused: { words: Schema.String }
})

export type NotesMessage = typeof NotesMessage.Type

export const RowMessage = UiSchema.TaggedEnum({
  ClickedStar: {},
  Starred: { note: Note },
  Refused: { words: Schema.String }
})

export type RowMessage = typeof RowMessage.Type

export class NotesQuery extends Query.Service<NotesQuery>()("demo/Notes", {
  args: Schema.Struct({ notebook: NotebookId }),
  success: Schema.Array(Note),
  error: Unreachable,
  staleTime: "Infinity",
  tags: [NotesTag]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api

      return ({ notebook }) =>
        api.ListNotes({ notebook }).pipe(Effect.mapError((error) => new Unreachable({ words: error.message })))
    })
  )
}

export class AddNote extends Command.Service<AddNote>()("demo/AddNote", {
  args: { notebook: NotebookId, text: Schema.String },
  success: NotesMessage,
  mode: "queue",
  invalidates: () => [NotesTag]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api

      return ({ notebook, text }) =>
        Effect.match(api.AddNote({ notebook, text }), {
          onFailure: (error) => NotesMessage.Refused({ words: error.message }),
          onSuccess: (note) => NotesMessage.Added({ note })
        })
    })
  )
}

export class StarNote extends Command.Service<StarNote>()("demo/StarNote", {
  args: { notebook: NotebookId, id: NoteId },
  success: RowMessage,
  mode: "queue",
  invalidates: () => [NotesTag]
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const api = yield* Api

      return ({ notebook, id }) =>
        Effect.match(api.StarNote({ notebook, id }), {
          onFailure: (error) => RowMessage.Refused({ words: error.message }),
          onSuccess: (note) => RowMessage.Starred({ note })
        })
    })
  )
}

export const services = Layer.mergeAll(NotesQuery.layer, AddNote.layer, StarNote.layer)
