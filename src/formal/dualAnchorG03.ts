import type { MotTargetState } from '../pretests/main/motEngine.ts'
import type { GuardZone } from './attentionLoadGuardZones.ts'
import { G02_VISUAL_GUIDANCE, g02BoundaryGap } from './continuityRevisitG02.ts'

export const G03_EVENT_WARNING = {
  approachDistanceInBallRadii: G02_VISUAL_GUIDANCE.approachDistanceInBallRadii,
  exitHysteresisInBallRadii: 0.4,
  pulseSeconds: 1.35,
} as const

export type WarningVisit = { zoneId: string; ballId: number; isTarget: boolean; entryTimeMs: number; exitTimeMs: number | null }
export type VisualWarning = { zoneId: string; startTimeMs: number; endTimeMs: number | null }
export type G03EventAnchorState = {
  activePairs: Map<string, number>
  activeZones: Map<string, number>
  visits: WarningVisit[]
  visuals: VisualWarning[]
}

export function createG03EventAnchorState(): G03EventAnchorState {
  return { activePairs: new Map(), activeZones: new Map(), visits: [], visuals: [] }
}

export function advanceG03EventAnchor(state: G03EventAnchorState, targets: readonly MotTargetState[], zones: readonly GuardZone[], width: number, height: number, ballRadius: number, atMs: number) {
  const occupied = new Set<string>()
  const present = new Set<string>()
  const enteringDistance = ballRadius * G03_EVENT_WARNING.approachDistanceInBallRadii
  const leavingDistance = enteringDistance + ballRadius * G03_EVENT_WARNING.exitHysteresisInBallRadii

  for (const zone of zones) for (const ball of targets) {
    const key = `${zone.id}:${ball.id}`
    present.add(key)
    const existing = state.activePairs.get(key)
    const gap = g02BoundaryGap(ball, zone, width, height)
    if (gap <= (existing === undefined ? enteringDistance : leavingDistance)) {
      occupied.add(zone.id)
      if (existing === undefined) {
        state.activePairs.set(key, state.visits.length)
        state.visits.push({ zoneId: zone.id, ballId: ball.id, isTarget: ball.isTarget, entryTimeMs: atMs, exitTimeMs: null })
      }
    } else if (existing !== undefined) {
      state.visits[existing].exitTimeMs = atMs
      state.activePairs.delete(key)
    }
  }
  for (const [key, index] of state.activePairs) if (!present.has(key)) {
    state.visits[index].exitTimeMs = atMs
    state.activePairs.delete(key)
  }
  for (const zone of zones) {
    const current = state.activeZones.get(zone.id)
    if (occupied.has(zone.id) && current === undefined) {
      state.activeZones.set(zone.id, state.visuals.length)
      state.visuals.push({ zoneId: zone.id, startTimeMs: atMs, endTimeMs: null })
    } else if (!occupied.has(zone.id) && current !== undefined) {
      state.visuals[current].endTimeMs = atMs
      state.activeZones.delete(zone.id)
    }
  }
  return [...state.activeZones.keys()]
}

export function endG03EventAnchor(state: G03EventAnchorState, atMs: number) {
  for (const index of state.activePairs.values()) state.visits[index].exitTimeMs = atMs
  for (const index of state.activeZones.values()) state.visuals[index].endTimeMs = atMs
  state.activePairs.clear()
  state.activeZones.clear()
}
