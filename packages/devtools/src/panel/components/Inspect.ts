import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { Change, Instance } from "../../state/State.ts"
import type { Unavailable } from "../app/Unavailable.ts"
import { Json } from "./Json.ts"

export const Note = <M>(h: Html.H<M>, words: string) => h.p.class("note soft").children(words)

export const Instances = <M>(h: Html.H<M>, instances: ReadonlyArray<Instance>) =>
  h.div.class("instances").children(
    ...instances.map((instance) =>
      h.section
        .key(instance.path)
        .class("instance")
        .attr("aria-label", instance.path)
        .children(
          h.h3.children(
            instance.component,
            " ",
            h.span.class("soft").children(`${instance.path} · #${instance.instance}`)
          ),
          h.div.class("json").children(Json(h, instance.model))
        )
    )
  )

export const Changes = <M>(h: Html.H<M>, changes: ReadonlyArray<Change>) =>
  changes.length === 0
    ? Note(h, "This entry changed nothing in the Model.")
    : h.ul
        .class("changes")
        .attr("aria-label", "Changes")
        .children(
          ...changes.map((change, index) =>
            h.li
              .key(String(index))
              .class(`op-${change.op}`)
              .children(
                h.span.class("op").children(change.op),
                h.code.children(change.path === "" ? "/" : change.path),
                change.value === undefined ? "" : h.div.class("json").children(Json(h, change.value))
              )
          )
        )

export const Loaded = <M, A>(
  h: Html.H<M>,
  {
    result,
    render
  }: { readonly result: AsyncResult.AsyncResult<A, Unavailable>; readonly render: (value: A) => View.Input<M> }
): View.Input<M> =>
  AsyncResult.match(result, {
    onInitial: () => Note(h, "Loading."),
    onFailure: (failure) =>
      Note(
        h,
        Option.match(AsyncResult.error(failure), {
          onNone: () => "This could not be read.",
          onSome: (error) => error.words
        })
      ),
    onSuccess: ({ value }) => render(value)
  })
