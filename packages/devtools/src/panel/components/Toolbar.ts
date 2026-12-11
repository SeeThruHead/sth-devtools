import type { Html } from "effect/ui/html"
import type { SessionSummary } from "../../contract.ts"
import type { SessionId } from "../../kernel/Ids.ts"
import type { Tab } from "../app/Panel.ts"

const tabs: ReadonlyArray<{ readonly tab: Tab; readonly label: string }> = [
  { tab: "timeline", label: "Timeline" },
  { tab: "map", label: "How it works" },
  { tab: "entities", label: "Entities" }
]

const statusOf = (summary: SessionSummary): string => {
  if (summary.kind !== "live") return summary.kind

  return summary.connected ? "live" : "closed"
}

const sessionLabel = (summary: SessionSummary): string =>
  `${summary.app} · ${statusOf(summary)} · ${summary.entries} entries`

export const Toolbar = <M>(
  h: Html.H<M>,
  props: {
    readonly sessions: ReadonlyArray<SessionSummary>
    readonly session: SessionId | null
    readonly tab: Tab
    readonly onSession: (session: string) => M
    readonly onTab: (tab: Tab) => M
    readonly onSave: M
    readonly onLoad: M
  }
) =>
  h.header.class("toolbar").children(
    h.strong.class("brand").children("sth-devtools"),
    h.label.class("session").children(
      h.span.class("soft").children("Session"),
      h.select
        .attr("aria-label", "Session")
        .value(props.session ?? "")
        .on("change", ({ value }) => props.onSession(value))
        .children(
          h.option.attrs({ value: "", disabled: "" }).children("Pick a session"),
          ...props.sessions.map((summary) =>
            h.option.key(summary.session).attr("value", summary.session).children(sessionLabel(summary))
          )
        )
    ),
    h.nav
      .class("tabs")
      .attr("aria-label", "Views")
      .children(
        ...tabs.map(({ tab, label }) =>
          h.button
            .key(tab)
            .attrs({ type: "button", "aria-pressed": tab === props.tab ? "true" : "false" })
            .on("click", props.onTab(tab))
            .children(label)
        )
      ),
    h.div.class("actions").children(
      h.button
        .attrs({ type: "button", disabled: props.session === null ? "" : undefined })
        .on("click", props.onSave)
        .children("Save log"),
      h.button.attr("type", "button").on("click", props.onLoad).children("Load log")
    )
  )
