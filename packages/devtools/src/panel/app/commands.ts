import { Effect, Layer, Match, Schema, Stream } from "effect"
import { Command, Subscription } from "effect/ui"
import { HtmlFiles } from "effect/ui/html"
import { Connection } from "../../client/Connection.ts"
import { Seq, SessionId } from "../../kernel/Ids.ts"
import * as SessionLog from "../../log/SessionLog.ts"
import { PanelMessage } from "./Panel.ts"

const toldOf = (error: { readonly message: string }) => PanelMessage.Told({ note: error.message })

export class TimeTravel extends Command.Service<TimeTravel>()("sth-devtools/panel/TimeTravel", {
  args: { session: SessionId, seq: Schema.NullOr(Seq) },
  success: PanelMessage,
  mode: "switch"
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const connection = yield* Connection

      return ({ session, seq }) =>
        connection.time_travel({ session, ...(seq === null ? {} : { seq }) }).pipe(
          Effect.match({
            onFailure: toldOf,
            onSuccess: (answer) =>
              Match.valueTags(answer, {
                Travelled: () => PanelMessage.Travelled({ at: seq }),
                Resumed: () => PanelMessage.Travelled({ at: null }),
                RootGone: () => PanelMessage.Told({ note: "That page has unmounted its root." }),
                Broken: ({ problem }) => PanelMessage.Told({ note: `The page could not show that entry: ${problem}` }),
                Sent: () => PanelMessage.Told({ note: "" })
              })
          })
        )
    })
  )
}

export class Branch extends Command.Service<Branch>()("sth-devtools/panel/Branch", {
  args: { session: SessionId, seq: Seq },
  success: PanelMessage
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const connection = yield* Connection

      return ({ session, seq }) =>
        Effect.match(connection.branch_here({ session, seq }), {
          onFailure: toldOf,
          onSuccess: (branch) => PanelMessage.Opened({ session: branch.session })
        })
    })
  )
}

export class SaveLog extends Command.Service<SaveLog>()("sth-devtools/panel/SaveLog", {
  args: { session: SessionId },
  success: PanelMessage
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const connection = yield* Connection

      return Effect.fn("SaveLog")(
        function* ({ session }) {
          const files = yield* HtmlFiles.Files
          const log = yield* connection.export_log({ session })
          const json = yield* SessionLog.toJson(log)

          yield* files.download(new File([json], `${log.app}-session.json`, { type: "application/json" }))

          return PanelMessage.Told({ note: `Saved ${log.frames.length} entries.` })
        },
        Effect.catch((error) => Effect.succeed(toldOf(error)))
      )
    })
  )
}

export class LoadLog extends Command.Service<LoadLog>()("sth-devtools/panel/LoadLog", {
  args: {},
  success: PanelMessage
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const connection = yield* Connection

      return Effect.fn("LoadLog")(
        function* () {
          const files = yield* HtmlFiles.Files
          const picked = yield* files.pick({ accept: [".json", "application/json"] })
          const [file] = picked.files

          if (file === undefined) return PanelMessage.Told({ note: "" })

          const text = yield* HtmlFiles.readAsText(file)
          const log = yield* SessionLog.fromJson(text)
          const loaded = yield* connection.load_log({ log })

          return PanelMessage.Opened({ session: loaded.session })
        },
        Effect.catch((error) => Effect.succeed(toldOf(error)))
      )
    })
  )
}

export const revisions = Subscription.make(
  "revisions",
  Stream.unwrap(
    Effect.map(Effect.service(Connection), (connection) =>
      connection.changes({}).pipe(
        Stream.map((revision) => PanelMessage.Revised({ revision })),
        Stream.catchCause(() => Stream.empty)
      )
    )
  )
)

export const commands = Layer.mergeAll(TimeTravel.layer, Branch.layer, SaveLog.layer, LoadLog.layer)
