import { Schema } from "effect"
import { InstanceNumber, Seq, SessionId } from "../kernel/Ids.ts"

export const RequestId = Schema.Int.pipe(Schema.brand("RequestId"))

export type RequestId = typeof RequestId.Type

export const TimeTravel = Schema.TaggedStruct("TimeTravel", {
  id: RequestId,
  session: SessionId,
  seq: Schema.optionalKey(Seq)
})

export const Dispatch = Schema.TaggedStruct("Dispatch", {
  id: RequestId,
  session: SessionId,
  instance: InstanceNumber,
  message: Schema.Json
})

export const Request = Schema.Union([TimeTravel, Dispatch])

export type Request = typeof Request.Type

export const Painted = Schema.Struct({ fellBack: Schema.Array(Schema.String), skipped: Schema.Array(Schema.String) })

export type Painted = typeof Painted.Type

export const Updated = Schema.TaggedStruct("Updated", { seq: Seq })

export const Failed = Schema.TaggedStruct("Failed", { seq: Seq })

export const Ignored = Schema.TaggedStruct("Ignored", {
  reason: Schema.Literals(["closed", "waiting", "frozen", "unchanged"])
})

export const InstanceGone = Schema.TaggedStruct("InstanceGone", {})

export const MessageRefused = Schema.TaggedStruct("MessageRefused", { problem: Schema.String })

export const Dispatched = Schema.Union([Updated, Failed, Ignored, InstanceGone, MessageRefused])

export type Dispatched = typeof Dispatched.Type

export const Travelled = Schema.TaggedStruct("Travelled", { painted: Painted })

export const Resumed = Schema.TaggedStruct("Resumed", {})

export const Sent = Schema.TaggedStruct("Sent", { dispatched: Dispatched })

export const RootGone = Schema.TaggedStruct("RootGone", {})

export const Broken = Schema.TaggedStruct("Broken", { problem: Schema.String })

export const Answer = Schema.Union([Travelled, Resumed, Sent, RootGone, Broken])

export type Answer = typeof Answer.Type
