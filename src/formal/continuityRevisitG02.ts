import type { MotTargetState } from '../pretests/main/motEngine.ts'
import type { GuardZone } from './attentionLoadGuardZones.ts'

export const G02_VISUAL_GUIDANCE = {
  approachDistanceInBallRadii: 2.5,
  flashMs: 550,
  zoneCooldownMs: 1000,
} as const

function shuffledIndices(count: number, seed: number) {
  const indices = Array.from({ length: count }, (_, index) => index)
  let value = seed >>> 0
  for (let index = indices.length - 1; index > 0; index--) {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0
    const swap = value % (index + 1)
    ;[indices[index], indices[swap]] = [indices[swap], indices[index]]
  }
  return indices
}

export function g02IdentityNumbers(targets: readonly Pick<MotTargetState, 'id'>[], seed: number): Record<number, number> {
  if (targets.length !== 10 || new Set(targets.map(target => target.id)).size !== 10) throw new Error('G02 requires ten distinct MOT ball IDs')
  const shuffled = shuffledIndices(10, seed)
  return Object.fromEntries([...targets].sort((a, b) => a.id - b.id).map((target, index) => [target.id, shuffled[index] + 1]))
}

// Signed distance to an elliptical guard boundary along the ball's radial direction.
// Only balls outside the zone can cause an approach event.
export function g02BoundaryGap(target: Pick<MotTargetState, 'x' | 'y'>, zone: GuardZone, width: number, height: number) {
  if (width <= 0 || height <= 0) return Infinity
  const dx = target.x - zone.x * width
  const dy = target.y - zone.y * height
  const distance = Math.hypot(dx, dy)
  if (distance === 0) return -Math.min(zone.radiusX * width, zone.radiusY * height)
  const scaled = Math.hypot(dx / (zone.radiusX * width), dy / (zone.radiusY * height))
  return distance * (1 - 1 / scaled)
}

export type G02GuidanceState = { nearPairs: Set<string>; previousGap: Map<string, number>; lastFlashAt: Map<string, number>; flashingUntil: Map<string, number> }

export function createG02GuidanceState(): G02GuidanceState {
  return { nearPairs: new Set(), previousGap: new Map(), lastFlashAt: new Map(), flashingUntil: new Map() }
}

export function advanceG02Guidance(state: G02GuidanceState, targets: readonly Pick<MotTargetState, 'id' | 'x' | 'y'>[], zones: readonly GuardZone[], width: number, height: number, ballRadius: number, now: number) {
  const nearPairs = new Set<string>()
  const events: { zoneId: string; objectId: number; atMs: number }[] = []
  for (const zone of zones) for (const target of targets) {
    const pair = `${zone.id}:${target.id}`
    const gap = g02BoundaryGap(target, zone, width, height)
    const previousGap = state.previousGap.get(pair)
    state.previousGap.set(pair, gap)
    if (!(gap > 0 && gap <= ballRadius * G02_VISUAL_GUIDANCE.approachDistanceInBallRadii)) continue
    nearPairs.add(pair)
    if (state.nearPairs.has(pair) || previousGap === undefined || previousGap <= gap || now - (state.lastFlashAt.get(zone.id) ?? -Infinity) < G02_VISUAL_GUIDANCE.zoneCooldownMs) continue
    state.lastFlashAt.set(zone.id, now)
    state.flashingUntil.set(zone.id, now + G02_VISUAL_GUIDANCE.flashMs)
    events.push({ zoneId: zone.id, objectId: target.id, atMs: now })
  }
  state.nearPairs = nearPairs
  for (const pair of state.previousGap.keys()) if (!targets.some(target => pair.endsWith(`:${target.id}`))) state.previousGap.delete(pair)
  for (const [zoneId, until] of state.flashingUntil) if (now >= until) state.flashingUntil.delete(zoneId)
  return events
}
