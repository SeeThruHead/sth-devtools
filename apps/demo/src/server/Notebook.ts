import { Effect, Option, Ref, Schema } from "effect"
import { Entity } from "effect/cluster"
import { Rpc } from "effect/rpc"
import { Note, NoteId, NoteRefused } from "../shared/contract.ts"

export const Notebook = Entity.make("Notebook", [
  Rpc.make("List", { success: Schema.Array(Note) }),
  Rpc.make("Add", { payload: { text: Schema.String }, success: Note, error: NoteRefused }),
  Rpc.make("Star", { payload: { id: NoteId }, success: Note, error: NoteRefused })
])

const blankRefused = new NoteRefused({ words: "A note needs some words. Type something, then add it." })

const missing = (id: NoteId) => new NoteRefused({ words: `There is no note ${id} in this notebook. Reload the list.` })

const shelf = Effect.gen(function* () {
  const notes = yield* Ref.make<ReadonlyArray<Note>>([])

  const add = Effect.fn("Notebook.write")(function* (text: string) {
    yield* Effect.sleep("20 millis")

    const now = yield* Ref.get(notes)
    const note = { id: NoteId.make(now.length + 1), text, starred: false }

    yield* Ref.set(notes, [...now, note])

    return note
  })

  const star = Effect.fn("Notebook.star")(function* (id: NoteId) {
    const now = yield* Ref.get(notes)
    const found = Option.fromNullishOr(now.find((note) => note.id === id))

    if (Option.isNone(found)) return yield* missing(id)

    const starred = { ...found.value, starred: !found.value.starred }

    yield* Ref.set(
      notes,
      now.map((note) => (note.id === id ? starred : note))
    )

    return starred
  })

  return { list: Ref.get(notes), add, star }
})

export const NotebookLive = Notebook.toLayer(
  Effect.gen(function* () {
    const address = yield* Entity.CurrentAddress
    const notes = yield* shelf
    const tagged = Effect.annotateCurrentSpan("effect.cluster.entity.id", address.entityId)

    return Notebook.of({
      List: () => Effect.andThen(tagged, notes.list),
      Add: ({ payload }) => {
        const text = payload.text.trim()

        return Effect.andThen(tagged, text === "" ? Effect.fail(blankRefused) : notes.add(text))
      },
      Star: ({ payload }) => Effect.andThen(tagged, notes.star(payload.id))
    })
  })
)
