import { advanceMot, scoreMotSelection, type MotEngine, type MotParams, type MotTargetState } from '../pretests/main/motEngine.ts'

export type GuardZone = { id: string; x: number; y: number; radiusX: number; radiusY: number }
export type GuardConfirmationClick = { objectId: number; atMs: number; motSeconds: number; scanSeconds: number | null; phase: 'pre_uav' | 'during_uav' | 'post_uav'; result: 'correct' | 'wrong' | 'invalid' }
export type GuardOpportunity = {
  targetId: number | null
  scheduledScanSeconds: number
  openedAtMs: number | null
  openedScanSeconds: number | null
  closedAtMs: number | null
  closedScanSeconds: number | null
  outcome: 'pending' | 'confirmed' | 'missed' | 'not_available'
  responseSeconds: number | null
  durationSeconds?: number | null
  clicks: GuardConfirmationClick[]
}
export type GuardMotionOpportunity = { targetId: number; zoneId: string; steerAtSeconds: number; entered: boolean; ended: boolean }

// Coordinates are fractions of the MOT field, so the same fixed regions work at every size.
export const LOW_LOAD_GUARD_ZONES: readonly GuardZone[] = [
  { id: 'G1', x: .23, y: .32, radiusX: .12, radiusY: .105 },
  { id: 'G2', x: .72, y: .27, radiusX: .115, radiusY: .095 },
  { id: 'G3', x: .54, y: .75, radiusX: .125, radiusY: .10 },
]

export function isGuardConfirmationActive(motPhase: string, paused: boolean) {
  return motPhase === 'tracking' && !paused
}

export function isInGuardZone(target: Pick<MotTargetState, 'x' | 'y'>, width: number, height: number, zones: readonly GuardZone[] = LOW_LOAD_GUARD_ZONES, marginPx = 0) {
  if (width <= 0 || height <= 0) return false
  return zones.some(zone => {
    const dx = (target.x - zone.x * width) / (zone.radiusX * width + marginPx)
    const dy = (target.y - zone.y * height) / (zone.radiusY * height + marginPx)
    return dx * dx + dy * dy <= 1
  })
}

export function isGuardTargetClickable(target: Pick<MotTargetState, 'x' | 'y'>, width: number, height: number, ballRadius: number, zoneHitPaddingPx: number, zones: readonly GuardZone[] = LOW_LOAD_GUARD_ZONES) {
  return isInGuardZone(target, width, height, zones, ballRadius + zoneHitPaddingPx)
}

export function nearestClickableGuardTarget(targets: readonly MotTargetState[], x: number, y: number, width: number, height: number, ballRadius: number, ballHitPaddingPx: number, zoneHitPaddingPx: number, zones: readonly GuardZone[] = LOW_LOAD_GUARD_ZONES, zoneMargin = ballRadius + zoneHitPaddingPx) {
  let nearestId: number | null = null
  let nearestDistance = ballRadius + ballHitPaddingPx
  for (const target of targets) {
    if (!isInGuardZone(target, width, height, zones, zoneMargin)) continue
    const distance = Math.hypot(target.x - x, target.y - y)
    if (distance <= nearestDistance) { nearestId = target.id; nearestDistance = distance }
  }
  return nearestId
}

function seededFraction(seed: number, salt: number) {
  let value = ((seed ^ salt) + 0x6D2B79F5) >>> 0
  value = Math.imul(value ^ value >>> 15, value | 1)
  value ^= value + Math.imul(value ^ value >>> 7, value | 61)
  return ((value ^ value >>> 14) >>> 0) / 4294967296
}

export function scheduleGuardMotionOpportunity(targets: readonly MotTargetState[], seed: number, width: number, height: number, triggerAtSeconds: number, zones: readonly GuardZone[] = LOW_LOAD_GUARD_ZONES): GuardMotionOpportunity {
  const candidates = zones.flatMap(zone => targets.filter(target => target.isTarget).map(target => ({ target, zone, distance: Math.hypot(target.x - zone.x * width, target.y - zone.y * height) }))).sort((a, b) => a.distance - b.distance)
  const choice = candidates[Math.floor(seededFraction(seed, 0x9aa73) * Math.min(3, candidates.length))]
  if (!choice) throw new Error('B-L guard opportunity requires an MOT target')
  return { targetId: choice.target.id, zoneId: choice.zone.id, steerAtSeconds: triggerAtSeconds + 1.5 + seededFraction(seed, 0x83e9b) * 2.5, entered: false, ended: false }
}

export function advanceGuardedMot(engine: MotEngine, params: MotParams, width: number, height: number, dt: number, motSeconds: number, opportunity: GuardMotionOpportunity | null, zoneHitPaddingPx: number, zones: readonly GuardZone[] = LOW_LOAD_GUARD_ZONES) {
  advanceMot(engine, params, width, height, dt)
  const ballRadius = params.diameter / 2
  const plannedZone = zones.find(zone => zone.id === opportunity?.zoneId)
  const plannedTarget = engine.targets.find(target => target.id === opportunity?.targetId)
  if (opportunity && plannedZone && plannedTarget && !opportunity.entered && !opportunity.ended && motSeconds >= opportunity.steerAtSeconds) {
    const desired = Math.atan2(plannedZone.y * height - plannedTarget.y, plannedZone.x * width - plannedTarget.x)
    const current = Math.atan2(plannedTarget.vy, plannedTarget.vx)
    const turn = Math.atan2(Math.sin(desired - current), Math.cos(desired - current))
    const angle = current + Math.max(-2.2 * dt, Math.min(2.2 * dt, turn))
    plannedTarget.vx = Math.cos(angle) * params.speed
    plannedTarget.vy = Math.sin(angle) * params.speed
  }
  if (opportunity && plannedTarget && !opportunity.ended) {
    const inside = isGuardTargetClickable(plannedTarget, width, height, ballRadius, zoneHitPaddingPx, zones)
    if (inside) opportunity.entered = true
    else if (opportunity.entered) opportunity.ended = true
  }
  for (const target of engine.targets) {
    if (!target.isTarget || (opportunity && target.id === opportunity.targetId && !opportunity.ended && motSeconds >= opportunity.steerAtSeconds)) continue
    for (const zone of zones) {
      const centerX = zone.x * width, centerY = zone.y * height
      const radiusX = zone.radiusX * width + ballRadius + zoneHitPaddingPx + 1
      const radiusY = zone.radiusY * height + ballRadius + zoneHitPaddingPx + 1
      const dx = target.x - centerX, dy = target.y - centerY
      const distance = Math.hypot(dx / radiusX, dy / radiusY)
      if (distance >= 1) continue
      const scale = 1.002 / Math.max(distance, .001)
      target.x = centerX + dx * scale
      target.y = centerY + dy * scale
      const nx = dx / (radiusX * radiusX), ny = dy / (radiusY * radiusY)
      const norm = Math.hypot(nx, ny) || 1
      const normalX = nx / norm, normalY = ny / norm
      const towardZone = target.vx * normalX + target.vy * normalY
      if (towardZone < 0) { target.vx -= 2 * towardZone * normalX; target.vy -= 2 * towardZone * normalY }
    }
  }
}

export function placeOutsideGuardZones(engine: MotEngine, width: number, height: number, diameter: number, marginPx: number, zones: readonly GuardZone[] = LOW_LOAD_GUARD_ZONES) {
  const radius = diameter / 2
  const placed: MotTargetState[] = []
  for (const target of engine.targets) {
    let found = false
    for (let attempt = 0; attempt < 4000; attempt++) {
      const x = radius + engine.random() * (width - diameter)
      const y = radius + engine.random() * (height - diameter)
      if (isInGuardZone({ x, y }, width, height, zones, marginPx)) continue
      if (placed.some(other => Math.hypot(other.x - x, other.y - y) < diameter)) continue
      target.x = x; target.y = y
      placed.push(target)
      found = true
      break
    }
    if (!found) throw new Error('B-L MOT targets cannot be placed outside guard zones')
  }
}

export function classifyGuardConfirmation(inZone: boolean, isTarget: boolean, alreadyConfirmed: boolean): GuardConfirmationClick['result'] {
  if (!inZone) return 'invalid'
  if (!isTarget) return 'wrong'
  return alreadyConfirmed ? 'invalid' : 'correct'
}

export function scoreGuardMotSelection(targets: readonly MotTargetState[], confirmedIds: readonly number[], selectedIds: readonly number[]) {
  const confirmed = new Set(confirmedIds)
  const remaining = targets.map(target => confirmed.has(target.id) ? { ...target, isTarget: false } : target)
  const score = scoreMotSelection(remaining, [...selectedIds])
  return { ...score, correct: score.correct + targets.filter(target => target.isTarget && confirmed.has(target.id)).length, total: targets.filter(target => target.isTarget).length }
}

export function removeConfirmedGuardTargets(engine: MotEngine, confirmedIds: readonly number[]) {
  const removed = new Set(confirmedIds)
  engine.targets = engine.targets.filter(target => !removed.has(target.id))
}

export function enteringGuardTarget(targets: readonly MotTargetState[], previousInside: ReadonlySet<number>, width: number, height: number, hitMarginPx = 0) {
  return targets.find(target => target.isTarget && !previousInside.has(target.id) && isInGuardZone(target, width, height, LOW_LOAD_GUARD_ZONES, hitMarginPx))?.id ?? null
}
