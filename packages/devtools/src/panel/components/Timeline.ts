import type { Html } from "effect/ui/html"
import type { Seq } from "../../kernel/Ids.ts"
import type { Row } from "../../timeline/Timeline.ts"
import type { Detail } from "../app/Panel.ts"

export const Rows = <M>(
  h: Html.H<M>,
  props: { readonly rows: ReadonlyArray<Row>; readonly selected: Seq | null; readonly onSelect: (seq: Seq) => M }
) =>
  h.ol
    .class("rows")
    .attr("aria-label", "Entries")
    .children(
      ...props.rows.map((row) =>
        h.li.key(String(row.seq)).children(
          h.button
            .attrs({
              type: "button",
              "aria-current": row.seq === props.selected ? "true" : undefined,
              "aria-label": `Entry ${row.seq}: ${row.label}`
            })
            .class("row", row.traceId === undefined ? undefined : "has-run")
            .on("click", props.onSelect(row.seq))
            .children(
              h.span.class("seq").children(String(row.seq)),
              h.span.class("label").children(row.label),
              h.span.class("where soft").children(row.component ?? "")
            )
        )
      )
    )

export const EntryBar = <M>(
  h: Html.H<M>,
  props: {
    readonly row: Row
    readonly travelling: boolean
    readonly onEarlier: M
    readonly onLater: M
    readonly onTravel: M
    readonly onLive: M
    readonly onBranch: M
  }
) =>
  h.div
    .class("entry-bar")
    .children(
      h.button.attrs({ type: "button", "aria-label": "Earlier entry" }).on("click", props.onEarlier).children("◂"),
      h.button.attrs({ type: "button", "aria-label": "Later entry" }).on("click", props.onLater).children("▸"),
      h.h2.children(`#${props.row.seq} ${props.row.label}`),
      h.span.class("soft").children(props.row.path ?? ""),
      props.travelling
        ? h.button.attr("type", "button").class("live").on("click", props.onLive).children("Back to live")
        : h.button.attr("type", "button").on("click", props.onTravel).children("Show the page here"),
      h.button.attr("type", "button").on("click", props.onBranch).children("Branch here")
    )

const details: ReadonlyArray<{ readonly detail: Detail; readonly label: string }> = [
  { detail: "state", label: "State" },
  { detail: "changes", label: "Changes" },
  { detail: "trace", label: "Trace" }
]

export const DetailTabs = <M>(
  h: Html.H<M>,
  props: { readonly detail: Detail; readonly onDetail: (detail: Detail) => M }
) =>
  h.nav
    .class("tabs detail-tabs")
    .attr("aria-label", "About this entry")
    .children(
      ...details.map(({ detail, label }) =>
        h.button
          .key(detail)
          .attrs({ type: "button", "aria-pressed": detail === props.detail ? "true" : "false" })
          .on("click", props.onDetail(detail))
          .children(label)
      )
    )
