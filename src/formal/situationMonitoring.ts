export type SituationParams = {
  mainTaskType: 'situation_monitoring'
  targetCount: number
  durationSeconds: number
  vehicleSpeedPercentPerSecond: number
  targetMovementSpeed: number
  stateUpdateRateSeconds: number
  anomalyEventCount: number
  anomalyResponseWindowSeconds: number
  anomalyThreshold: number
}

// Pilot values for A1. A2 can use the same event and confirmation rules with different parameters.
export const A1_SITUATION_PARAMS: SituationParams = {
  mainTaskType: 'situation_monitoring',
  targetCount: 4,
  durationSeconds: 60,
  vehicleSpeedPercentPerSecond: 1.25,
  targetMovementSpeed: 0.9,
  stateUpdateRateSeconds: 0.5,
  anomalyEventCount: 2,
  anomalyResponseWindowSeconds: 8,
  anomalyThreshold: 70,
}

export type SituationTarget = { id: string; x: number; y: number; speed: number; distance: number; riskBase: number; phase: number }
export type SituationEvent = {
  id: string; targetId: string; scheduledAtSeconds: number
  occurredAtMs: number | null; confirmedAtMs: number | null; missedAtMs: number | null
  responseMs: number | null; duringSecondary: boolean | null
}
export type SituationClick = { targetId: string; atMs: number; result: 'correct' | 'wrong'; eventId: string | null; duringSecondary: boolean }
export type SituationTrial = { seed: number; params: SituationParams; targets: SituationTarget[]; events: SituationEvent[]; clicks: SituationClick[] }

function random(seed: number) {
  let state = seed >>> 0
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296 }
}

export function createSituationTrial(seed: number, params: SituationParams = A1_SITUATION_PARAMS): SituationTrial {
  const next = random(seed ^ 0x2a79b17d)
  const positions = [{ x: 16, y: 30 }, { x: 39, y: 72 }, { x: 65, y: 24 }, { x: 82, y: 68 }]
  const targets = Array.from({ length: params.targetCount }, (_, index) => {
    const position = positions[index % positions.length]
    return { id: `T-${String(index + 1).padStart(2, '0')}`, x: position.x, y: position.y, speed: 8 + Math.round(next() * 6), distance: 310 + Math.round(next() * 180), riskBase: 22 + Math.round(next() * 15), phase: next() * Math.PI * 2 }
  })
  const chosen = [...targets]
  for (let index = chosen.length - 1; index > 0; index--) {
    const swap = Math.floor(next() * (index + 1)); [chosen[index], chosen[swap]] = [chosen[swap], chosen[index]]
  }
  const events = Array.from({ length: params.anomalyEventCount }, (_, index) => ({
    id: `ANOM-${index + 1}`,
    targetId: chosen[index % chosen.length].id,
    scheduledAtSeconds: index === 0 ? 10 + next() * 4 : 38 + next() * 8,
    occurredAtMs: null, confirmedAtMs: null, missedAtMs: null, responseMs: null, duringSecondary: null,
  }))
  return { seed, params, targets, events, clicks: [] }
}

export function advanceSituation(trial: SituationTrial, elapsedSeconds: number, atMs: number, secondaryActive: boolean) {
  for (const event of trial.events) {
    if (event.occurredAtMs === null && elapsedSeconds >= event.scheduledAtSeconds) {
      event.occurredAtMs = atMs
      event.duringSecondary = secondaryActive
    }
    if (event.occurredAtMs !== null && event.confirmedAtMs === null && event.missedAtMs === null && elapsedSeconds >= event.scheduledAtSeconds + trial.params.anomalyResponseWindowSeconds) event.missedAtMs = atMs
  }
}

export function confirmSituationTarget(trial: SituationTrial, targetId: string, atMs: number, secondaryActive: boolean): SituationClick {
  const event = trial.events.find(item => item.targetId === targetId && item.occurredAtMs !== null && item.confirmedAtMs === null && item.missedAtMs === null)
  if (event) {
    event.confirmedAtMs = atMs
    event.responseMs = Math.max(0, atMs - event.occurredAtMs!)
  }
  const click: SituationClick = { targetId, atMs, result: event ? 'correct' : 'wrong', eventId: event?.id ?? null, duringSecondary: secondaryActive }
  trial.clicks.push(click)
  return click
}

export function situationTargetStatus(trial: SituationTrial, targetId: string): 'normal' | 'pending' | 'confirmed' {
  const event = trial.events.find(item => item.targetId === targetId && item.occurredAtMs !== null)
  if (!event || event.missedAtMs !== null) return 'normal'
  return event.confirmedAtMs !== null ? 'confirmed' : 'pending'
}

export function situationReading(trial: SituationTrial, target: SituationTarget, elapsedSeconds: number) {
  const time = Math.floor(elapsedSeconds / trial.params.stateUpdateRateSeconds) * trial.params.stateUpdateRateSeconds
  const status = situationTargetStatus(trial, target.id)
  const drift = trial.params.targetMovementSpeed
  return {
    x: target.x + Math.sin(time * .14 + target.phase) * drift,
    y: target.y + Math.cos(time * .11 + target.phase) * drift,
    speed: Math.max(0, Math.round(target.speed + Math.sin(time * .25 + target.phase) * 1.5)),
    distance: Math.round(target.distance + Math.sin(time * .12 + target.phase) * 7),
    risk: status === 'pending' ? trial.params.anomalyThreshold + 9 + Math.round(Math.sin(time * .5 + target.phase) * 3) : Math.min(trial.params.anomalyThreshold - 1, target.riskBase + Math.round(Math.sin(time * .21 + target.phase) * 4)),
  }
}

export function situationMetrics(trial: SituationTrial, secondaryStartedAtMs: number | null, secondaryEndedAtMs: number | null) {
  const correct = trial.clicks.filter(click => click.result === 'correct').length
  const wrong = trial.clicks.filter(click => click.result === 'wrong').length
  const missed = trial.events.filter(event => event.missedAtMs !== null).length
  const during = (atMs: number | null) => atMs !== null && secondaryStartedAtMs !== null && secondaryEndedAtMs !== null && atMs >= secondaryStartedAtMs && atMs <= secondaryEndedAtMs
  const responses = trial.events.filter(event => event.responseMs !== null)
  const average = (items: SituationEvent[]) => items.length ? items.reduce((sum, item) => sum + item.responseMs!, 0) / items.length : null
  return {
    correct, wrong, missed, accuracy: correct / Math.max(1, correct + wrong + missed),
    anomalyDuringSecondary: trial.events.filter(event => during(event.occurredAtMs)).length,
    correctDuringSecondary: trial.events.filter(event => during(event.confirmedAtMs)).length,
    missedDuringSecondary: trial.events.filter(event => during(event.missedAtMs)).length,
    responseBeforeSecondaryMs: average(responses.filter(event => secondaryStartedAtMs !== null && event.occurredAtMs! < secondaryStartedAtMs)),
    responseAfterSecondaryMs: average(responses.filter(event => secondaryEndedAtMs !== null && event.occurredAtMs! >= secondaryEndedAtMs)),
    firstValidAfterSecondaryAtMs: trial.clicks.find(click => click.result === 'correct' && secondaryEndedAtMs !== null && click.atMs >= secondaryEndedAtMs)?.atMs ?? null,
  }
}
