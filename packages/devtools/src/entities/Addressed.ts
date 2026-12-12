import { Option } from "effect"
import type { Span } from "../kernel/Span.ts"

export const entityTypeKey = "effect.cluster.entity.type"

export const entityIdKey = "effect.cluster.entity.id"

export type Addressed = { readonly type: string; readonly id: Option.Option<string>; readonly span: Span }

const unknownId = "unknown"

export const fromSpan = (span: Span): Option.Option<Addressed> =>
  Option.map(Option.fromNullishOr(span.attributes[entityTypeKey]), (type) => ({
    type,
    id: Option.fromNullishOr(span.attributes[entityIdKey]),
    span
  }))

export const idOf = ({ id }: Addressed): string => Option.getOrElse(id, () => unknownId)

export const entityKey = (call: Addressed): string => `${call.type}\u0000${idOf(call)}`

export const withoutUnnamedCopies = (addressed: ReadonlyArray<Addressed>): ReadonlyArray<Addressed> => {
  const callInTrace = ({ type, span }: Addressed) => `${span.traceId}\u0000${type}`
  const namedCalls = new Set(addressed.filter((call) => Option.isSome(call.id)).map(callInTrace))
  const isUnnamedCopy = (call: Addressed) => Option.isNone(call.id) && namedCalls.has(callInTrace(call))

  return addressed.filter((call) => !isUnnamedCopy(call))
}
