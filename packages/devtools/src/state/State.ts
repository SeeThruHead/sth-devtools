import { Array as Arr, HashMap, JsonPatch, Match, Option, Order, Schema } from "effect"
import type { Frame } from "../kernel/Frame.ts"
import { ComponentName, InstanceNumber, InstancePath } from "../kernel/Ids.ts"
import type { Seq } from "../kernel/Ids.ts"

export const Instance = Schema.Struct({
  path: InstancePath,
  component: ComponentName,
  instance: InstanceNumber,
  model: Schema.Json,
  props: Schema.Json,
  queries: Schema.optionalKey(Schema.Json)
})

export type Instance = typeof Instance.Type

export const Change = Schema.Struct({
  op: Schema.Literals(["add", "remove", "replace"]),
  path: Schema.String,
  value: Schema.optionalKey(Schema.Json)
})

export type Change = typeof Change.Type

type Instances = HashMap.HashMap<string, Instance>

type Holding = {
  readonly path: string
  readonly component: string
  readonly instance: number
  readonly model: Schema.Json
  readonly props: Schema.Json
  readonly queries?: Schema.Json
}

const instanceOf = (frame: Holding): Instance => ({
  path: InstancePath.make(frame.path),
  component: ComponentName.make(frame.component),
  instance: InstanceNumber.make(frame.instance),
  model: frame.model,
  props: frame.props,
  ...(frame.queries === undefined ? {} : { queries: frame.queries })
})

const step = (instances: Instances, frame: Frame): Instances =>
  Match.type<Frame>().pipe(
    Match.tag("Mounted", "Waiting", "Update", (held) => HashMap.set(instances, held.path, instanceOf(held))),
    Match.tag("PropsChanged", (changed) =>
      HashMap.modify(instances, changed.path, (instance) => ({ ...instance, props: changed.props }))
    ),
    Match.tag("Unmounted", (gone) => HashMap.remove(instances, gone.path)),
    Match.orElse(() => instances)
  )(frame)

const byPath = Order.mapInput(Order.String, (instance: Instance) => instance.path)

export const at = (frames: ReadonlyArray<Frame>, seq: Option.Option<Seq>): ReadonlyArray<Instance> => {
  const upTo = Option.match(seq, {
    onNone: () => frames,
    onSome: (last) => frames.filter((frame) => frame.seq <= last)
  })

  return Arr.sort(HashMap.toValues(Arr.reduce(upTo, HashMap.empty<string, Instance>(), step)), byPath)
}

const changeOf = (operation: JsonPatch.JsonPatchOperation): Change =>
  Match.value(operation).pipe(
    Match.when({ op: "remove" }, ({ op, path }) => ({ op, path })),
    Match.orElse(({ op, path, value }) => ({ op, path, value }))
  )

const modelHeld = (frame: Frame): Option.Option<{ readonly instance: number; readonly model: Schema.Json }> =>
  Match.type<Frame>().pipe(
    Match.tag("Mounted", "Waiting", "Update", (held) => Option.some({ instance: held.instance, model: held.model })),
    Match.orElse(() => Option.none())
  )(frame)

export const changesAt = (frames: ReadonlyArray<Frame>, seq: Seq): ReadonlyArray<Change> => {
  const index = frames.findIndex((frame) => frame.seq === seq)
  const current = Option.flatMap(Option.fromNullishOr(frames[index]), modelHeld)

  return Option.match(current, {
    onNone: () => [],
    onSome: (now) => {
      const before = Arr.findLast(
        Arr.getSomes(frames.slice(0, index).map(modelHeld)),
        (held) => held.instance === now.instance
      )

      return Option.match(before, {
        onNone: () => [],
        onSome: (then) => JsonPatch.get(then.model, now.model).map(changeOf)
      })
    }
  })
}
