import type { MotTargetState } from '../pretests/main/motEngine.ts'
import { isGuardTargetClickable, type GuardZone } from './attentionLoadGuardZones.ts'

export type GuardRecognitionEvent = {
  eventId: string
  ballId: number
  zoneId: string
  isTarget: boolean
  entryTimeMs: number
  responseTimeMs: number | null
  isCorrectlyResponded: boolean
  isMissed: boolean
}

type ActiveEntry = { eventIndex: number; outsideSinceMs: number | null }
export type GuardRecognitionTracker = { events: GuardRecognitionEvent[]; active: Map<string, ActiveEntry> }

// A short exit grace prevents boundary jitter from counting as repeated entries.
const EXIT_GRACE_MS = 150

export function createGuardRecognitionTracker(): GuardRecognitionTracker {
  return { events: [], active: new Map() }
}

export function advanceGuardRecognitionTracker(tracker: GuardRecognitionTracker, targets: readonly MotTargetState[], zones: readonly GuardZone[], width: number, height: number, ballRadius: number, zoneHitPaddingPx: number, atMs: number) {
  const present = new Set<string>()
  for (const zone of zones) for (const target of targets) {
    const pair = `${zone.id}:${target.id}`
    present.add(pair)
    const inside = isGuardTargetClickable(target, width, height, ballRadius, zoneHitPaddingPx, [zone])
    const active = tracker.active.get(pair)
    if (inside) {
      if (active) active.outsideSinceMs = null
      else {
        tracker.events.push({ eventId: `E${tracker.events.length + 1}`, ballId: target.id, zoneId: zone.id, isTarget: target.isTarget, entryTimeMs: atMs, responseTimeMs: null, isCorrectlyResponded: false, isMissed: false })
        tracker.active.set(pair, { eventIndex: tracker.events.length - 1, outsideSinceMs: null })
      }
    } else if (active) {
      if (active.outsideSinceMs === null) active.outsideSinceMs = atMs
      else if (atMs - active.outsideSinceMs >= EXIT_GRACE_MS) closeEntry(tracker, pair)
    }
  }
  for (const pair of tracker.active.keys()) if (!present.has(pair)) closeEntry(tracker, pair)
}

function closeEntry(tracker: GuardRecognitionTracker, pair: string) {
  const active = tracker.active.get(pair)
  if (!active) return
  const event = tracker.events[active.eventIndex]
  if (event.isTarget && !event.isCorrectlyResponded) event.isMissed = true
  tracker.active.delete(pair)
}

export function respondToGuardRecognitionEvent(tracker: GuardRecognitionTracker, ballId: number, atMs: number) {
  const entry = [...tracker.active.values()].map(active => tracker.events[active.eventIndex]).find(event => event.ballId === ballId && event.isTarget && !event.isCorrectlyResponded)
  if (!entry) return false
  entry.responseTimeMs = atMs
  entry.isCorrectlyResponded = true
  entry.isMissed = false
  return true
}

export function finalizeGuardRecognitionTracker(tracker: GuardRecognitionTracker) {
  for (const pair of tracker.active.keys()) closeEntry(tracker, pair)
}

export type ContinuityRevisitMotResult = {
  finalIdentification: {
    initialTargetCount: number
    removedTargetIds: number[]
    remainingTargetIds: number[]
    selectedBallIds: number[]
    remainingTargetCount: number
    correctIdentificationCount: number
    incorrectIdentificationCount: number
    identificationAccuracy: number | null
    identificationStartTimeMs: number | null
    identificationSubmitTimeMs: number | null
    identificationSeconds: number | null
  }
  guardRecognition: {
    requiredEventCount: number
    correctEventCount: number
    recognitionAccuracy: number | null
    correctClickCount: number
    missedCount: number
    wrongClickCount: number
    averageCorrectResponseSeconds: number | null
    events: GuardRecognitionEvent[]
  }
}

export function continuityRevisitMotResult(
  initialTargets: readonly Pick<MotTargetState, 'id' | 'isTarget'>[],
  removedIds: readonly number[], selectedIds: readonly number[],
  selectionStartMs: number | null, selectionSubmitMs: number | null,
  tracker: GuardRecognitionTracker, wrongClickCount: number,
): ContinuityRevisitMotResult {
  const originalTargetIds = new Set(initialTargets.filter(target => target.isTarget).map(target => target.id))
  const removed = new Set(removedIds.filter(id => originalTargetIds.has(id)))
  const remaining = new Set([...originalTargetIds].filter(id => !removed.has(id)))
  const selected = new Set(selectedIds)
  const correctIdentificationCount = [...selected].filter(id => remaining.has(id)).length
  const incorrectIdentificationCount = [...selected].filter(id => !originalTargetIds.has(id)).length
  const relevant = tracker.events.filter(event => event.isTarget)
  const correctEvents = relevant.filter(event => event.isCorrectlyResponded)
  const responseSeconds = correctEvents.map(event => ((event.responseTimeMs ?? event.entryTimeMs) - event.entryTimeMs) / 1000)
  return {
    finalIdentification: {
      initialTargetCount: originalTargetIds.size,
      removedTargetIds: [...removed].map(id => id + 1),
      remainingTargetIds: [...remaining].map(id => id + 1),
      selectedBallIds: [...selected].map(id => id + 1),
      remainingTargetCount: remaining.size,
      correctIdentificationCount,
      incorrectIdentificationCount,
      identificationAccuracy: remaining.size ? correctIdentificationCount / remaining.size * 100 : null,
      identificationStartTimeMs: selectionStartMs,
      identificationSubmitTimeMs: selectionSubmitMs,
      identificationSeconds: selectionStartMs === null || selectionSubmitMs === null ? null : Math.max(0, (selectionSubmitMs - selectionStartMs) / 1000),
    },
    guardRecognition: {
      requiredEventCount: relevant.length,
      correctEventCount: correctEvents.length,
      recognitionAccuracy: relevant.length ? correctEvents.length / relevant.length * 100 : null,
      correctClickCount: correctEvents.length,
      missedCount: relevant.filter(event => event.isMissed).length,
      wrongClickCount,
      averageCorrectResponseSeconds: responseSeconds.length ? responseSeconds.reduce((sum, seconds) => sum + seconds, 0) / responseSeconds.length : null,
      events: tracker.events.map(event => ({ ...event, ballId: event.ballId + 1 })),
    },
  }
}
