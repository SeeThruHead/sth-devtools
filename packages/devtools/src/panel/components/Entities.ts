import type { Html } from "effect/ui/html"
import type { Entity } from "../../entities/Entities.ts"

export const Entities = <M>(h: Html.H<M>, entities: ReadonlyArray<Entity>) =>
  entities.length === 0
    ? h.p
        .class("note soft")
        .children(
          "No cluster entities yet. Backend spans show here when the server reports to sth-devtools and its entities run."
        )
    : h.div.class("entities").children(
        ...entities.map((entity) =>
          h.section
            .key(`${entity.type}/${entity.id}`)
            .class("card")
            .attr("aria-label", `${entity.type} ${entity.id}`)
            .children(
              h.h3.children(entity.type, " ", h.span.class("soft").children(entity.id)),
              h.table.children(
                h.thead.children(h.tr.children(h.th.children("Call"), h.th.children("Took"), h.th.children("Outcome"))),
                h.tbody.children(
                  ...entity.calls.map((call, index) =>
                    h.tr
                      .key(String(index))
                      .children(
                        h.td.children(call.name),
                        h.td.children(call.durationMs === undefined ? "running" : `${call.durationMs.toFixed(1)} ms`),
                        h.td.class(`outcome-${call.outcome}`).children(call.outcome)
                      )
                  )
                )
              )
            )
        )
      )
