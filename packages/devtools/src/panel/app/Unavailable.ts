import { Effect, Schema } from "effect"

export class Unavailable extends Schema.TaggedError<Unavailable, { readonly brand: unique symbol }>()("Unavailable", {
  words: Schema.String
}) {
  override get message() {
    return this.words
  }
}

export const asUnavailable = <A, E extends { readonly message: string }, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.mapError(effect, (error) => new Unavailable({ words: error.message }))
