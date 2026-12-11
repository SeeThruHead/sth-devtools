import { HashMap, MutableRef } from "effect"
import type { Option } from "effect"
import type { BrowserHost } from "effect/ui/html"
import type { SessionId } from "../kernel/Ids.ts"

export type Roots = {
  readonly controllables: BrowserHost.Controllables
  readonly find: (session: SessionId) => Option.Option<BrowserHost.Controllable>
}

export const make = (): Roots => {
  const mounted = MutableRef.make(HashMap.empty<string, BrowserHost.Controllable>())

  return {
    controllables: {
      register: (root) => {
        MutableRef.update(mounted, HashMap.set(root.session, root))

        return () => MutableRef.update(mounted, HashMap.remove(root.session))
      }
    },
    find: (session) => HashMap.get(MutableRef.get(mounted), session)
  }
}
