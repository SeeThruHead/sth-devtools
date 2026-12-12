import { Context, Deferred, Effect, HashMap, Layer, Option, Queue, Ref, Schema, Stream } from "effect"
import * as Control from "../control/Control.ts"
import type { PageId } from "../kernel/Ids.ts"

export class PageUnreachable extends Schema.TaggedError<PageUnreachable, { readonly brand: unique symbol }>()(
  "PageUnreachable",
  { problem: Schema.String }
) {}

const answerWithin = "5 seconds"

export class Pages extends Context.Service<
  Pages,
  {
    readonly connect: (page: PageId) => Stream.Stream<Control.Request>
    readonly isConnected: (page: PageId) => Effect.Effect<boolean>
    readonly ask: (
      page: PageId,
      request: (id: Control.RequestId) => Control.Request
    ) => Effect.Effect<Control.Answer, PageUnreachable>
    readonly answer: (id: Control.RequestId, answer: Control.Answer) => Effect.Effect<void>
  }
>()("sth-devtools/server/Pages") {
  static readonly layer = Layer.effect(
    Pages,
    Effect.gen(function* () {
      const queues = yield* Ref.make(HashMap.empty<PageId, Queue.Queue<Control.Request>>())
      const waiting = yield* Ref.make(HashMap.empty<Control.RequestId, Deferred.Deferred<Control.Answer>>())
      const lastId = yield* Ref.make(0)

      const register = (page: PageId) =>
        Effect.acquireRelease(
          Effect.tap(Queue.unbounded<Control.Request>(), (queue) => Ref.update(queues, HashMap.set(page, queue))),
          () => Ref.update(queues, HashMap.remove(page))
        )

      const ask = Effect.fn("Pages.ask")(function* (page: PageId, request: (id: Control.RequestId) => Control.Request) {
        const queue = yield* Effect.flatMap(Ref.get(queues), (all) => Effect.fromOption(HashMap.get(all, page))).pipe(
          Effect.mapError(() => new PageUnreachable({ problem: "not connected" }))
        )

        const id = Control.RequestId.make(yield* Ref.updateAndGet(lastId, (last) => last + 1))
        const answered = yield* Deferred.make<Control.Answer>()

        yield* Ref.update(waiting, HashMap.set(id, answered))
        yield* Queue.offer(queue, request(id))

        return yield* Deferred.await(answered).pipe(
          Effect.timeout(answerWithin),
          Effect.mapError(() => new PageUnreachable({ problem: `no answer within ${answerWithin}` })),
          Effect.ensuring(Ref.update(waiting, HashMap.remove(id)))
        )
      })

      return Pages.of({
        connect: (page) => Stream.unwrap(Effect.map(register(page), Stream.fromQueue)),
        isConnected: Effect.fn("Pages.isConnected")(function* (page) {
          return HashMap.has(yield* Ref.get(queues), page)
        }),

        ask,

        answer: Effect.fn("Pages.answer")(function* (id, answer) {
          const asking = HashMap.get(yield* Ref.get(waiting), id)

          if (Option.isSome(asking)) yield* Deferred.succeed(asking.value, answer)
        })
      })
    })
  )
}
