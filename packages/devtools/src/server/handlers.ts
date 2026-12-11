import { Effect } from "effect"
import { DevtoolsRpcs, DevtoolsTools } from "../contract.ts"
import { Devtools } from "./Devtools.ts"

const actionsOf = (devtools: Devtools["Service"]) => ({
  list_sessions: () => devtools.listSessions,
  get_timeline: devtools.timeline,
  get_state: devtools.state,
  diff_state: devtools.diff,
  get_trace: devtools.trace,
  step: devtools.step,
  get_component_map: devtools.componentMap,
  list_entities: () => devtools.entities,
  export_log: devtools.exportLog,
  dispatch: devtools.dispatch,
  time_travel: devtools.timeTravel,
  load_log: devtools.loadLog,
  branch_here: devtools.branchHere
})

export const RpcHandlers = DevtoolsRpcs.toLayer(
  Effect.gen(function* () {
    const devtools = yield* Devtools

    return {
      ...actionsOf(devtools),
      report: devtools.report,
      control: devtools.control,
      answer: devtools.answer,
      changes: () => devtools.changes
    }
  })
)

export const ToolHandlers = DevtoolsTools.toLayer(
  Effect.gen(function* () {
    return actionsOf(yield* Devtools)
  })
)
