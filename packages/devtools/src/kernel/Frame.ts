import { Match, Option, Predicate, Schema } from "effect"
import * as MessageLog from "effect/ui/MessageLog"
import { AppName, ComponentName, InstanceNumber, InstancePath, Seq, SessionId, SpanId, TraceId } from "./Ids.ts"

export type Frame = MessageLog.WireEntry

export type Run = { readonly traceId: TraceId; readonly spanId: SpanId }

export const Frames = Schema.Array(MessageLog.Wire)

export const isFrame = (wire: MessageLog.Wire): wire is Frame => !Predicate.isTagged(wire, "Hello")

export const onlyFrames = (wires: ReadonlyArray<MessageLog.Wire>): ReadonlyArray<Frame> => wires.filter(isFrame)

export const tagOf = (value: Schema.Json): Option.Option<string> =>
  Predicate.hasProperty(value, "_tag") ? Option.liftPredicate(value._tag, Predicate.isString) : Option.none()

const runFrom = (traceId: string | null, spanId: string | null): Option.Option<Run> =>
  traceId === null || spanId === null
    ? Option.none()
    : Option.some({ traceId: TraceId.make(traceId), spanId: SpanId.make(spanId) })

export const runOf: (frame: Frame) => Option.Option<Run> = Match.type<Frame>().pipe(
  Match.tag("CommandStarted", "CommandEnded", "CommandInterrupted", (frame) => runFrom(frame.traceId, frame.spanId)),
  Match.tag("Update", (frame) =>
    Predicate.isTagged(frame.source, "Command") ? runFrom(frame.source.traceId, frame.source.spanId) : Option.none()
  ),
  Match.orElse(() => Option.none())
)

export const label: (frame: Frame) => string = Match.type<Frame>().pipe(
  Match.tag("Update", (frame) => Option.getOrElse(tagOf(frame.message), () => "Update")),
  Match.tag("CommandStarted", (frame) => `${frame.name} started`),
  Match.tag("CommandEnded", (frame) => `${frame.name} ended`),
  Match.tag("CommandInterrupted", (frame) => `${frame.name} interrupted (${frame.reason})`),
  Match.tag("Failed", (frame) => `Failed in ${frame.in}`),
  Match.tag("QueryChanged", (frame) => `${frame.name} changed`),
  Match.tag("FetchStarted", (frame) => `${frame.query} fetching (${frame.trigger})`),
  Match.tag("SessionStarted", (frame) => `${frame.app} started`),
  Match.orElse((frame) => frame._tag)
)

const Placed = Schema.Struct({ path: Schema.String, component: Schema.String, instance: Schema.Number })

export type Place = {
  readonly path: InstancePath
  readonly component: ComponentName
  readonly instance: InstanceNumber
}

export const placeOf = (frame: Frame): Option.Option<Place> =>
  Option.map(Schema.decodeUnknownOption(Placed)(frame), (placed) => ({
    path: InstancePath.make(placed.path),
    component: ComponentName.make(placed.component),
    instance: InstanceNumber.make(placed.instance)
  }))

export const seqOf = (frame: Frame): Seq => Seq.make(frame.seq)

export const sessionOf = (frame: Frame): SessionId => SessionId.make(frame.session)

export const appOf: (frame: Frame) => Option.Option<AppName> = Match.type<Frame>().pipe(
  Match.tag("SessionStarted", (started) => Option.some(AppName.make(started.app))),
  Match.orElse(() => Option.none())
)
