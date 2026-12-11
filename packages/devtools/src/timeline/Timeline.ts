import { Option, Schema } from "effect"
import * as Frame from "../kernel/Frame.ts"
import { ComponentName, InstanceNumber, InstancePath, Seq, SessionId, SpanId, TraceId } from "../kernel/Ids.ts"

export const Row = Schema.Struct({
  seq: Seq,
  atMs: Schema.Number,
  session: SessionId,
  tag: Schema.String,
  label: Schema.String,
  path: Schema.optionalKey(InstancePath),
  component: Schema.optionalKey(ComponentName),
  instance: Schema.optionalKey(InstanceNumber),
  traceId: Schema.optionalKey(TraceId),
  spanId: Schema.optionalKey(SpanId),
  causedBy: Schema.optionalKey(Seq)
})

export type Row = typeof Row.Type

export const rowOf = (frame: Frame.Frame): Row => ({
  seq: Frame.seqOf(frame),
  atMs: frame.at,
  session: Frame.sessionOf(frame),
  tag: frame._tag,
  label: Frame.label(frame),
  ...Option.getOrElse(Frame.placeOf(frame), () => ({})),
  ...Option.getOrElse(Frame.runOf(frame), () => ({})),
  ...(frame.causedBy === undefined ? {} : { causedBy: Seq.make(frame.causedBy) })
})

export const Page = Schema.Struct({
  rows: Schema.Array(Row),
  total: Schema.Int
})

export type Page = typeof Page.Type

export const page = (
  frames: ReadonlyArray<Frame.Frame>,
  { from, limit }: { readonly from: number; readonly limit: number }
): Page => ({
  rows: frames.slice(from, from + limit).map(rowOf),
  total: frames.length
})

export const neighbour = (
  frames: ReadonlyArray<Frame.Frame>,
  { seq, direction }: { readonly seq: Seq; readonly direction: "earlier" | "later" }
): Option.Option<Frame.Frame> => {
  const index = frames.findIndex((frame) => frame.seq === seq)
  const step = direction === "earlier" ? -1 : 1

  return index === -1 ? Option.none() : Option.fromNullishOr(frames[index + step])
}
