import type { Html } from "effect/ui/html"
import type { Bar, Waterfall } from "../../trace/Waterfall.ts"

const percent = (part: number, whole: number): string => `${whole === 0 ? 0 : (part / whole) * 100}%`

const durationText = (bar: Bar): string =>
  bar.durationMs === undefined ? "running" : `${bar.durationMs.toFixed(1)} ms`

export const TraceView = <M>(h: Html.H<M>, waterfall: Waterfall) =>
  h.div.class("waterfall").children(
    h.p
      .class("soft")
      .children(`${waterfall.bars.length} spans over ${waterfall.totalMs.toFixed(1)} ms in trace ${waterfall.traceId}`),
    h.ol
      .class("bars")
      .attr("aria-label", "Spans")
      .children(
        ...waterfall.bars.map((bar) =>
          h.li
            .key(bar.spanId)
            .class("bar-row", `outcome-${bar.outcome}`, `origin-${bar.origin}`)
            .attr("aria-label", `${bar.name}, ${bar.origin}, ${durationText(bar)}, ${bar.outcome}`)
            .children(
              h.span
                .class("bar-name")
                .style({ "--depth": String(bar.depth) })
                .children(bar.name),
              h.span.class("bar-track").children(
                h.span.class("bar").style({
                  "--left": percent(bar.offsetMs, waterfall.totalMs),
                  "--width": percent(bar.durationMs ?? waterfall.totalMs - bar.offsetMs, waterfall.totalMs)
                })
              ),
              h.span.class("bar-time").children(durationText(bar))
            )
        )
      )
  )
