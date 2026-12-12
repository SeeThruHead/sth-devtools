import { Cause, Effect, Match, Option, Schema } from "effect"
import type { BrowserHost } from "effect/ui/html"
import type * as MessageLog from "effect/ui/MessageLog"
import * as Control from "../control/Control.ts"
import { Seq } from "../kernel/Ids.ts"
import * as History from "./History.ts"
import type { Roots } from "./Roots.ts"

type Sources = { readonly roots: Roots; readonly entries: () => ReadonlyArray<MessageLog.Entry> }

const dispatchedOf = (dispatched: BrowserHost.Dispatched): Control.Dispatched =>
  Match.valueTags(dispatched, {
    Updated: ({ seq }) => Control.Updated.make({ seq: Seq.make(seq) }),
    Failed: ({ seq }) => Control.Failed.make({ seq: Seq.make(seq) }),
    Ignored: ({ reason }) => Control.Ignored.make({ reason })
  })

const travel = ({ roots, entries }: Sources) =>
  Effect.fn("Answering.travel")(function* (request: typeof Control.TimeTravel.Type) {
    const found = roots.find(request.session)

    if (Option.isNone(found)) return Control.RootGone.make({})

    if (request.seq === undefined) return yield* Effect.as(found.value.resume, Control.Resumed.make({}))

    const painted = yield* found.value.pause(
      History.recordedAt(entries(), { session: request.session, seq: request.seq })
    )

    return Control.Travelled.make({ painted: { fellBack: painted.fellBack, skipped: painted.skipped } })
  })

const send = ({ roots }: Sources) =>
  Effect.fn("Answering.send")(function* (request: typeof Control.Dispatch.Type) {
    const instance = Option.flatMapNullishOr(roots.find(request.session), (root) => root.instance(request.instance))

    if (Option.isNone(instance)) return Control.Sent.make({ dispatched: Control.InstanceGone.make({}) })

    const messageJson = Schema.make<Schema.Codec<unknown, Schema.Json>>(Schema.toCodecJson(instance.value.message).ast)

    const dispatched = yield* Schema.decodeUnknownEffect(messageJson)(request.message).pipe(
      Effect.matchEffect({
        onFailure: (issue) => Effect.succeed(Control.MessageRefused.make({ problem: issue.message })),
        onSuccess: (message) => Effect.map(instance.value.dispatch(message), dispatchedOf)
      })
    )

    return Control.Sent.make({ dispatched })
  })

const brokenBy = (cause: Cause.Cause<never>) => Effect.succeed(Control.Broken.make({ problem: Cause.pretty(cause) }))

export const answer = (sources: Sources) => (request: Control.Request) =>
  Match.valueTags(request, { TimeTravel: travel(sources), Dispatch: send(sources) }).pipe(Effect.catchCause(brokenBy))
