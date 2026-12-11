import type { Html } from "effect/ui/html"

export const AddForm = <M>(
  h: Html.H<M>,
  props: { readonly draft: string; readonly onType: (text: string) => M; readonly onAdd: M }
) =>
  h.form
    .class("add")
    .on("submit", props.onAdd)
    .children(
      h.input
        .attrs({ name: "text", "aria-label": "New note", placeholder: "Write a note", autocomplete: "off" })
        .value(props.draft)
        .on("input", ({ value }) => props.onType(value)),
      h.button.attr("type", "submit").children("Add note")
    )

export const Row = <M>(h: Html.H<M>, props: { readonly text: string; readonly starred: boolean; readonly onStar: M }) =>
  h.li.class("note").children(
    h.span.children(props.text),
    h.button
      .attrs({
        type: "button",
        "aria-label": `${props.starred ? "Unstar" : "Star"} ${props.text}`,
        "aria-pressed": props.starred ? "true" : "false"
      })
      .on("click", props.onStar)
      .children(props.starred ? "★" : "☆")
  )

export const Status = <M>(h: Html.H<M>, words: string) =>
  words === "" ? "" : h.p.attr("role", "status").children(words)
