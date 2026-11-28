import { removeConfirmedGuardTargets } from './attentionLoadGuardZones.ts'
import type { MotEngine } from '../pretests/main/motEngine.ts'
import type { FixedGuardEvent } from './dualAnchorRunConfig'

export const CLASSIFICATION_RULE_VERSION = 'mot-guard-classification-v1'
export const SINGLE_RESPONSE_RULE_VERSION = 'single-response-v2'

type MouseButton = 'left' | 'right'
type TaskPhase = 'pre_uav' | 'during_uav' | 'post_uav'
type ClassificationClick = { button: MouseButton; atMs: number; correct: boolean; phase?: TaskPhase }
type ClassificationEvent = {
  eventId: string
  ballId: number
  zoneId: string
  isTarget: boolean
  entryTimeMs: number
  exitTimeMs: number
  windowEndMs: number
  windowEndReason: 'correct' | 'clicked' | 'left_zone' | 'mot_ended'
  clicks: ClassificationClick[]
}
export type GuardClassification = { ruleVersion: typeof CLASSIFICATION_RULE_VERSION | typeof SINGLE_RESPONSE_RULE_VERSION; events: ClassificationEvent[] }

// All times use the same active trial clock, including the memory phase.
export function createGuardClassification(script: readonly FixedGuardEvent[], memorySeconds: number, trackingSeconds: number, framesPerSecond = 60, ruleVersion: GuardClassification['ruleVersion'] = CLASSIFICATION_RULE_VERSION): GuardClassification {
  const trialMs = (trackingTime: number) => (memorySeconds + Math.round(trackingTime * framesPerSecond) / framesPerSecond) * 1000
  return {
    ruleVersion,
    events: script.map(event => ({
      eventId: event.id, ballId: event.ballId + 1, zoneId: event.zoneId, isTarget: event.ballType === 'target',
      entryTimeMs: trialMs(event.enteredAtSeconds), exitTimeMs: trialMs(event.exitedAtSeconds),
      windowEndMs: trialMs(Math.min(event.exitedAtSeconds, trackingSeconds)),
      windowEndReason: event.exitedAtSeconds <= trackingSeconds ? 'left_zone' : 'mot_ended', clicks: [],
    })),
  }
}

export function classifyGuardClick(record: GuardClassification, ballId: number, button: MouseButton, atMs: number, phase?: TaskPhase) {
  const event = record.events.find(item => item.ballId === ballId && item.entryTimeMs <= atMs && atMs < item.windowEndMs)
  if (!event) return null
  const correct = event.isTarget === (button === 'right')
  event.clicks.push({ button, atMs, correct, phase })
  if (record.ruleVersion === SINGLE_RESPONSE_RULE_VERSION || correct) {
    event.windowEndMs = atMs
    event.windowEndReason = record.ruleVersion === SINGLE_RESPONSE_RULE_VERSION ? 'clicked' : 'correct'
  }
  return correct
}

export function classifyAndRemoveGuardBall(engine: MotEngine, record: GuardClassification, id: number, button: MouseButton, atMs: number, phase?: TaskPhase) {
  if (record.ruleVersion !== SINGLE_RESPONSE_RULE_VERSION || !engine.targets.some(ball => ball.id === id)) return null
  const result = classifyGuardClick(record, id + 1, button, atMs, phase)
  if (result !== null) removeConfirmedGuardTargets(engine, [id])
  return result
}

export function guardClassificationTiming(event: ClassificationEvent) {
  const first = event.clicks[0]
  const correct = event.clicks.find(click => click.correct)
  return {
    first, correct,
    firstResponseSeconds: first ? (first.atMs - event.entryTimeMs) / 1000 : null,
    correctResponseSeconds: correct ? (correct.atMs - event.entryTimeMs) / 1000 : null,
  }
}

export function singleResponseMetrics(events: readonly ClassificationEvent[]) {
  const responses = events.flatMap(event => event.clicks.slice(0, 1).map(click => ({
    correct: click.correct, seconds: (click.atMs - event.entryTimeMs) / 1000,
  })))
  const correct = responses.filter(response => response.correct)
  const average = (items: typeof responses) => items.length ? items.reduce((sum, item) => sum + item.seconds, 0) / items.length : null
  const targets = events.filter(event => event.isTarget).length
  return {
    guard_event_count: events.length, guard_target_count: targets, guard_other_count: events.length - targets,
    classification_correct_count: correct.length, classification_wrong_count: responses.length - correct.length,
    unanswered_classification_count: events.length - responses.length,
    classification_accuracy_pct: events.length ? correct.length / events.length * 100 : null,
    classification_response_pct: events.length ? responses.length / events.length * 100 : null,
    classification_mean_s: average(responses), correct_classification_mean_s: average(correct),
    response_sample_count: responses.length, correct_response_sample_count: correct.length,
  }
}

export function guardClassificationMetrics(events: readonly ClassificationEvent[]) {
  const timings = events.map(guardClassificationTiming)
  const first = timings.filter(item => item.firstResponseSeconds !== null)
  const correct = timings.filter(item => item.correctResponseSeconds !== null)
  const firstCorrect = first.filter(item => item.first?.correct).length
  const average = (values: number[]) => values.length ? values.reduce((sum, time) => sum + time, 0) / values.length : null
  const targets = events.filter(event => event.isTarget).length
  return {
    guard_event_count: events.length,
    guard_target_count: targets,
    guard_other_count: events.length - targets,
    first_classification_correct_count: firstCorrect,
    first_classification_accuracy_pct: events.length ? firstCorrect / events.length * 100 : null,
    final_classification_correct_count: correct.length,
    final_classification_completion_pct: events.length ? correct.length / events.length * 100 : null,
    wrong_classification_click_count: events.reduce((sum, event) => sum + event.clicks.filter(click => !click.correct).length, 0),
    first_response_mean_s: average(first.map(item => item.firstResponseSeconds!)),
    correct_classification_mean_s: average(correct.map(item => item.correctResponseSeconds!)),
    first_response_sample_count: first.length,
    correct_response_sample_count: correct.length,
    unsuccessful_classification_count: events.length - correct.length,
    first_classification_wrong_count: first.length - firstCorrect,
    unanswered_classification_count: events.length - first.length,
  }
}
