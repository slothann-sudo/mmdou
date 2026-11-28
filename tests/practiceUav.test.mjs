import test from 'node:test'
import assert from 'node:assert/strict'
import { createPracticeUavTrial, practiceUavDuration } from '../src/pretest/practiceUav.ts'
import { dualAnchorRunConfig } from '../src/formal/dualAnchorRunConfig.ts'
import { advanceStabilityTo, pauseStabilityClock, pressStabilityKey, resumeStabilityClock, stabilityResult, stabilityTimeDisplay, startStabilityDisturbance } from '../src/formal/uavStabilityTrial.ts'

test('practice starts immediately and repeats a separate low-load script using the same strength and duration', () => {
  const first = createPracticeUavTrial(), reset = createPracticeUavTrial()
  const formal = dualAnchorRunConfig('G01').uavDriftScript
  assert.deepEqual(first.driftWindows, reset.driftWindows)
  assert.equal(reset.deviation, 0)
  assert.equal(stabilityTimeDisplay(reset).remainingSeconds, 20)
  assert.notDeepEqual(first.driftWindows.map(event => event.startSeconds), formal.map(event => event.startSeconds))
  for (const window of first.driftWindows) {
    assert.equal(window.strength, formal[0].strength)
    assert.equal(window.speedMultiplier, formal[0].speedMultiplier)
    assert.ok(Math.abs((window.endSeconds - window.startSeconds) - (formal[0].endSeconds - formal[0].startSeconds)) < 1e-9)
  }
  startStabilityDisturbance(first, 500)
  assert.equal(first.phase, 'disturbance')
  assert.equal(stabilityTimeDisplay(first).remainingSeconds, practiceUavDuration)
})

test('practice freezes on pause and applies both corrections without cancelling any of three disturbances', () => {
  const trial = createPracticeUavTrial()
  startStabilityDisturbance(trial, 0)
  advanceStabilityTo(trial, 3500)
  const first = trial.deviation
  assert.ok(pressStabilityKey(trial, 'A', 3500))
  assert.ok(trial.deviation < first)
  pauseStabilityClock(trial, 3500)
  const paused = stabilityTimeDisplay(trial)
  advanceStabilityTo(trial, 5500)
  assert.deepEqual(stabilityTimeDisplay(trial), paused)
  resumeStabilityClock(trial, 5500)
  advanceStabilityTo(trial, 11000)
  const second = trial.deviation
  assert.ok(pressStabilityKey(trial, 'D', 11000))
  assert.ok(trial.deviation > second)
  advanceStabilityTo(trial, 21999)
  assert.equal(trial.phase, 'disturbance')
  advanceStabilityTo(trial, 22000)
  assert.equal(trial.phase, 'recovered')
  assert.equal(stabilityTimeDisplay(trial).remainingSeconds, 0)
  assert.equal(pressStabilityKey(trial, 'D', 22001), false)
  const result = stabilityResult(trial)
  assert.equal(result.totalPressCount, 2)
  assert.ok(result.safeLaneRate >= 0 && result.safeLaneRate <= 100)
  assert.deepEqual(trial.driftWindows.map(window => window.eventId), [1, 2, 3])
  assert.ok(trial.driftWindows.every(window => window.endedAtMs > window.triggeredAtMs))
})

test('dual practice shares MOT tracking time and completes three independent UAV disturbances in 17 seconds', async () => {
  const { createPracticeMotEngine, practiceMot } = await import('../src/pretest/practiceMot.ts')
  const { advanceFixedDualAnchorMot } = await import('../src/formal/dualAnchorRunConfig.ts')
  const flight = createPracticeUavTrial('dual')
  const solo = createPracticeUavTrial()
  const mot = createPracticeMotEngine()
  assert.equal(practiceMot.highlightSeconds, 3)
  assert.equal(stabilityTimeDisplay(flight).remainingSeconds, 17)
  assert.equal(stabilityTimeDisplay(solo).remainingSeconds, 20)
  assert.notDeepEqual(flight.driftWindows, solo.driftWindows)
  const trackingStart = 3000
  startStabilityDisturbance(flight, trackingStart)
  for (let index = 1; index <= 1020; index++) {
    const trackingSeconds = index / 60
    const now = trackingStart + trackingSeconds * 1000
    advanceFixedDualAnchorMot(mot, practiceMot)
    advanceStabilityTo(flight, now, trackingSeconds)
    if (index === 160 || index === 470) {
      assert.ok(pressStabilityKey(flight, index === 160 ? 'A' : 'D', now))
    }
    if (index < 1020) assert.equal(flight.phase, 'disturbance')
  }
  assert.equal(mot.step, 1020)
  assert.equal(flight.phase, 'recovered')
  assert.equal(stabilityTimeDisplay(flight).remainingSeconds, 0)
  assert.equal(stabilityTimeDisplay(flight).progressPercent, 100)
  assert.equal(stabilityResult(flight).durationSeconds, 17)
  assert.ok(flight.driftWindows.every(window => window.endedAtMs > window.triggeredAtMs))
})
