import { Array as Arr, Match, Option, Order, Schema } from "effect"
import * as Frame from "../kernel/Frame.ts"
import { ComponentName } from "../kernel/Ids.ts"

export const Node = Schema.Struct({
  component: ComponentName,
  instances: Schema.Int,
  messages: Schema.Array(Schema.String),
  commands: Schema.Array(Schema.String),
  subscriptions: Schema.Array(Schema.String),
  queries: Schema.Array(Schema.String),
  mounts: Schema.Array(Schema.String),
  children: Schema.Array(ComponentName)
})

export type Node = typeof Node.Type

type Kind = "message" | "command" | "subscription" | "query" | "mount"

type Fact = { readonly component: string; readonly kind: Kind; readonly name: string }

const fact =
  (kind: Kind, component: string) =>
  (name: string): Fact => ({ component, kind, name })

const factsOf: (frame: Frame.Frame) => ReadonlyArray<Fact> = Match.type<Frame.Frame>().pipe(
  Match.tag("Update", (update) => [
    ...Option.toArray(Option.map(Frame.tagOf(update.message), fact("message", update.component))),
    ...update.commands.map((command) => fact("command", update.component)(command.name))
  ]),
  Match.tag("Mounted", (mounted) =>
    mounted.commands.map((command) => fact("command", mounted.component)(command.name))
  ),
  Match.tag("SubscriptionStarted", (started) => [fact("subscription", started.component)(started.name)]),
  Match.tag("QueryChanged", (changed) => [fact("query", changed.component)(changed.name)]),
  Match.tag("MountStarted", (started) => [fact("mount", started.component)(started.name)]),
  Match.orElse(() => [])
)

const sortedUnique = <A extends string>(names: ReadonlyArray<A>): ReadonlyArray<A> =>
  Arr.sort(Arr.dedupe(names), Order.String)

const parentPathOf = (path: string): string => path.slice(0, path.lastIndexOf("/"))

export const of = (frames: ReadonlyArray<Frame.Frame>): ReadonlyArray<Node> => {
  const places = Arr.getSomes(frames.map(Frame.placeOf))
  const componentAt = new Map<string, ComponentName>(places.map((place) => [place.path, place.component]))
  const facts = frames.flatMap(factsOf)

  const edges = places.flatMap((place) =>
    Option.toArray(
      Option.map(Option.fromNullishOr(componentAt.get(parentPathOf(place.path))), (parent) => ({
        parent,
        child: place.component
      }))
    )
  )

  const nodeOf = (component: ComponentName): Node => {
    const own = facts.filter((each) => each.component === component)
    const namesOf = (kind: Kind) => sortedUnique(own.filter((each) => each.kind === kind).map((each) => each.name))

    return {
      component,
      instances: Arr.dedupe(places.filter((place) => place.component === component).map((place) => place.instance))
        .length,
      messages: namesOf("message"),
      commands: namesOf("command"),
      subscriptions: namesOf("subscription"),
      queries: namesOf("query"),
      mounts: namesOf("mount"),
      children: sortedUnique(
        edges.filter((edge) => edge.parent === component && edge.child !== component).map((edge) => edge.child)
      )
    }
  }

  return sortedUnique(places.map((place) => place.component)).map(nodeOf)
}
