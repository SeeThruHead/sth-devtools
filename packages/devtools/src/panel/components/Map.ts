import { Array as Arr, Option } from "effect"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { ComponentName } from "../../kernel/Ids.ts"
import type { Node } from "../../map/ComponentMap.ts"

const Facts = <M>(h: Html.H<M>, { name, items }: { readonly name: string; readonly items: ReadonlyArray<string> }) =>
  items.length === 0
    ? ""
    : h.div
        .class("facts")
        .children(
          h.span.class("fact-name soft").children(name),
          ...items.map((item) => h.code.key(item).children(item))
        )

const Card = <M>(
  h: Html.H<M>,
  {
    node,
    byName,
    seen
  }: { readonly node: Node; readonly byName: ReadonlyMap<string, Node>; readonly seen: ReadonlySet<string> }
): View.Input<M> =>
  h.li.key(node.component).children(
    h.section
      .class("card")
      .attr("aria-label", node.component)
      .children(
        h.h3.children(node.component, " ", h.span.class("soft").children(`${node.instances} seen`)),
        Facts(h, { name: "Messages", items: node.messages }),
        Facts(h, { name: "Commands", items: node.commands }),
        Facts(h, { name: "Subscriptions", items: node.subscriptions }),
        Facts(h, { name: "Queries", items: node.queries }),
        Facts(h, { name: "Element mounts", items: node.mounts })
      ),
    Tree(h, {
      names: node.children.filter((child) => !seen.has(child)),
      byName,
      seen: new Set([...seen, node.component])
    })
  )

const Tree = <M>(
  h: Html.H<M>,
  {
    names,
    byName,
    seen
  }: {
    readonly names: ReadonlyArray<ComponentName>
    readonly byName: ReadonlyMap<string, Node>
    readonly seen: ReadonlySet<string>
  }
): View.Input<M> =>
  h.ul
    .class("tree")
    .children(
      ...Arr.getSomes(names.map((name) => Option.fromNullishOr(byName.get(name)))).map((node) =>
        Card(h, { node, byName, seen })
      )
    )

export const ComponentMap = <M>(h: Html.H<M>, nodes: ReadonlyArray<Node>) => {
  const children = new Set(nodes.flatMap((node) => node.children))
  const roots = nodes.filter((node) => !children.has(node.component)).map((node) => node.component)

  return h.div
    .class("map")
    .children(
      h.p
        .class("soft")
        .children(
          "Drawn from what this session did: each component with the messages it handled and what it ran, nested under the component that renders it."
        ),
      Tree(h, { names: roots, byName: new Map(nodes.map((node) => [node.component, node])), seen: new Set() })
    )
}
