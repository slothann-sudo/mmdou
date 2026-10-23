import type { MotTargetState } from '../pretests/main/motEngine.ts'
import type { N3Context } from './n3Trial.ts'

export const N2_TRACE_HIGHLIGHT_MS = 1500

export function n2TraceById(context: N3Context, targets: MotTargetState[], id: number) {
  const history = context.targets.find(trace => trace.id === id)
  const current = targets.find(target => target.id === id)
  if (!history || !current) return null
  return {
    start: { x: history.x, y: history.y },
    current: { x: current.x, y: current.y },
    points: [...history.path, { x: current.x, y: current.y }],
  }
}
