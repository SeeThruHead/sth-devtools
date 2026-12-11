import { Predicate } from "effect"
import type { Schema } from "effect"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"

const isPlainRecord = (value: Schema.Json): value is { readonly [key: string]: Schema.Json } =>
  Predicate.isObject(value) && !Array.isArray(value)

export const Json = <M>(h: Html.H<M>, value: Schema.Json): View.Input<M> => {
  if (value === null) return h.span.class("j-null").children("null")

  if (Predicate.isString(value)) return h.span.class("j-string").children(JSON.stringify(value))

  if (Predicate.isNumber(value)) return h.span.class("j-number").children(String(value))

  if (Predicate.isBoolean(value)) return h.span.class("j-boolean").children(String(value))

  if (Array.isArray(value)) {
    return h.ol
      .class("j-array")
      .children(...value.map((item, index) => h.li.key(String(index)).children(Json(h, item))))
  }

  return isPlainRecord(value)
    ? h.dl
        .class("j-object")
        .children(
          ...Object.entries(value).flatMap(([key, item]) => [
            h.dt.key(`k-${key}`).class("j-key").children(key),
            h.dd.key(`v-${key}`).children(Json(h, item))
          ])
        )
    : h.span.children(String(value))
}
