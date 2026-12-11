import { Schema } from "effect"
import { Rpc, RpcGroup } from "effect/rpc"

export const NotebookId = Schema.String.pipe(Schema.brand("NotebookId"))

export type NotebookId = typeof NotebookId.Type

export const NoteId = Schema.Int.pipe(Schema.brand("NoteId"))

export type NoteId = typeof NoteId.Type

export const Note = Schema.Struct({ id: NoteId, text: Schema.String, starred: Schema.Boolean })

export type Note = typeof Note.Type

export class NoteRefused extends Schema.TaggedError<NoteRefused, { readonly brand: unique symbol }>()("NoteRefused", {
  words: Schema.String
}) {
  override get message() {
    return this.words
  }
}

export const ListNotes = Rpc.make("ListNotes", { payload: { notebook: NotebookId }, success: Schema.Array(Note) })

export const AddNote = Rpc.make("AddNote", {
  payload: { notebook: NotebookId, text: Schema.String },
  success: Note,
  error: NoteRefused
})

export const StarNote = Rpc.make("StarNote", {
  payload: { notebook: NotebookId, id: NoteId },
  success: Note,
  error: NoteRefused
})

export const NotesRpcs = RpcGroup.make(ListNotes, AddNote, StarNote)

export const rpcPath = "/rpc"
