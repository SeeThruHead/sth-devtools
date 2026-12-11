import { Array as Arr, Match, Option } from "effect"
import type { BrowserHost } from "effect/ui/html"
import type * as MessageLog from "effect/ui/MessageLog"
import type { Seq, SessionId } from "../kernel/Ids.ts"

type At = { readonly session: SessionId; readonly seq: Seq }

const recordedOf: (entry: MessageLog.Entry) => Option.Option<BrowserHost.Recorded> =
  Match.type<MessageLog.Entry>().pipe(
    Match.tag("Mounted", "Waiting", "Update", (held) =>
      Option.some({
        model: held.model,
        props: held.props,
        ...(held.queries === undefined ? {} : { queries: held.queries })
      })
    ),
    Match.orElse(() => Option.none())
  )

const pathOf: (entry: MessageLog.Entry) => Option.Option<string> = Match.type<MessageLog.Entry>().pipe(
  Match.tag("SessionStarted", "FetchStarted", () => Option.none()),
  Match.orElse((entry) => Option.some(entry.path))
)

const isBefore =
  ({ session, seq }: At) =>
  (entry: MessageLog.Entry): boolean =>
    entry.session === session && entry.seq <= seq

export const recordedAt =
  (entries: ReadonlyArray<MessageLog.Entry>, at: At) =>
  (path: string): BrowserHost.Recorded | undefined =>
    Option.getOrUndefined(
      Arr.last(
        Arr.getSomes(
          entries
            .filter(isBefore(at))
            .filter((entry) => Option.contains(pathOf(entry), path))
            .map(recordedOf)
        )
      )
    )
