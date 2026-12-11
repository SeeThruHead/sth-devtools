import { Schema } from "effect"

export const PageId = Schema.String.pipe(Schema.brand("PageId"))

export type PageId = typeof PageId.Type

export const SessionId = Schema.String.pipe(Schema.brand("SessionId"))

export type SessionId = typeof SessionId.Type

export const Seq = Schema.Int.pipe(Schema.brand("Seq"))

export type Seq = typeof Seq.Type

export const InstanceNumber = Schema.Int.pipe(Schema.brand("InstanceNumber"))

export type InstanceNumber = typeof InstanceNumber.Type

export const InstancePath = Schema.String.pipe(Schema.brand("InstancePath"))

export type InstancePath = typeof InstancePath.Type

export const ComponentName = Schema.String.pipe(Schema.brand("ComponentName"))

export type ComponentName = typeof ComponentName.Type

export const TraceId = Schema.String.pipe(Schema.brand("TraceId"))

export type TraceId = typeof TraceId.Type

export const SpanId = Schema.String.pipe(Schema.brand("SpanId"))

export type SpanId = typeof SpanId.Type

export const AppName = Schema.String.pipe(Schema.brand("AppName"))

export type AppName = typeof AppName.Type
