import { Effect, Schema } from "effect"
import * as MessageLog from "effect/ui/MessageLog"
import * as Frame from "../kernel/Frame.ts"
import { AppName } from "../kernel/Ids.ts"
import { Span } from "../kernel/Span.ts"

export const SessionLog = Schema.Struct({
  format: Schema.Literal("sth-devtools/session-log"),
  version: Schema.Literal(1),
  app: AppName,
  wireVersion: Schema.Number,
  frames: Schema.Array(MessageLog.Wire),
  spans: Schema.Array(Span)
})

export type SessionLog = typeof SessionLog.Type

export class UnreadableLog extends Schema.TaggedError<UnreadableLog, { readonly brand: unique symbol }>()(
  "UnreadableLog",
  { problem: Schema.String }
) {
  override get message() {
    return `This file is not a session log saved by sth-devtools: ${this.problem}. Save the log again from the panel and load that file.`
  }
}

const SessionLogJson = Schema.fromJsonString(Schema.toCodecJson(SessionLog))

export const make = ({
  app,
  frames,
  spans
}: {
  readonly app: AppName
  readonly frames: ReadonlyArray<Frame.Frame>
  readonly spans: ReadonlyArray<Span>
}): SessionLog => ({
  format: "sth-devtools/session-log",
  version: 1,
  app,
  wireVersion: MessageLog.wireVersion,
  frames,
  spans
})

export const toJson = (log: SessionLog): Effect.Effect<string> =>
  Schema.encodeEffect(SessionLogJson)(log).pipe(Effect.orDie)

export const fromJson = (text: string): Effect.Effect<SessionLog, UnreadableLog> =>
  Schema.decodeEffect(SessionLogJson)(text).pipe(
    Effect.mapError((issue) => new UnreadableLog({ problem: issue.message }))
  )
