import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceMot, createMotEngine, defaultMotParams, scoreMotSelection } from '../src/pretests/main/motEngine.ts'
import { SubTaskQuestionBank, pickQuestions } from '../src/pretests/sub/SubTaskQuestionBank.ts'
import { N0_TIMING, n0MotParams, n0RadarTriggerAt, n0TriggerAt } from '../src/formal/n0Trial.ts'
import { experimentOneConditions, experimentOneSupport } from '../src/formal/experimentOneSupport.ts'
import { CROSS_MODAL_CUE_SECONDS, EXPERIMENT_ONE_BORDER_CUE_MS, usesCrossModalGuidance } from '../src/formal/attentionGuidance.ts'
import { N1_TIMING, n1MarkingDeadlineSeconds, toggleN1Marker } from '../src/formal/n1Trial.ts'
import { appendN3Frame, captureN3Context, n3BridgeOpacity, N3_BRIDGE_SECONDS, N3_HOLD_SECONDS, N3_SAMPLE_SECONDS } from '../src/formal/n3Trial.ts'
import { N2_TRACE_HIGHLIGHT_MS, n2TraceById } from '../src/formal/n2Trace.ts'
import { latestUniqueRecords, resultKey, statsForRecord, upsertFormalRecord } from '../src/formal/resultRecords.ts'
import { currentSessionRecords, hasUnexportedRecords } from '../src/formal/sessionResults.ts'
import { C1_SCAN_DEFAULTS, c1TriggerAt, classifyScanClick, createC1ScanTrial, isInScan, isScanTargetEligible, scanOrigin, scanResult } from '../src/formal/c1RadarTrial.ts'
import { ATTENTION_LOAD_LOW, attentionLoadLowSelectionAt, attentionLoadLowTriggerAt } from '../src/formal/attentionLoadLowTrial.ts'
import { advanceStabilityTo, advanceStabilityTrial, createStabilityTrial, pauseStabilityClock, pressStabilityKey, resumeStabilityClock, setStabilityCorridorWidth, stabilityCorridorPositionPercent, stabilityPositionLabel, stabilityReading, stabilityResult, stabilityTimeDisplay, startStabilityDisturbance, UAV_STABILITY_HIGH, UAV_STABILITY_LOW, UAV_STABILITY_MEDIUM, UAV_STABILITY_STABLE_INTERVAL } from '../src/formal/uavStabilityTrial.ts'
import { attentionLoadCondition, attentionLoadRunProfile } from '../src/formal/attentionLoadExperiment.ts'
import { advanceGuardedMot, classifyGuardConfirmation, enteringGuardTarget, isGuardConfirmationActive, isGuardTargetClickable, isInGuardZone, nearestClickableGuardTarget, placeOutsideGuardZones, removeConfirmedGuardTargets, scheduleGuardMotionOpportunity, scoreGuardMotSelection, LOW_LOAD_GUARD_ZONES } from '../src/formal/attentionLoadGuardZones.ts'
import { appendRollingMotionHistory, createRollingMotionHistory, createSpatialRegionAnchor, isPlanBN1S2TrailVisible, isPlanBN2S1ReturnMarkerReady, planBN1S2TrailOpacity, PLAN_B_N1_S2_HIDDEN_SECONDS, PLAN_B_N1_S2_HISTORY_SECONDS, PLAN_B_N1_S2_TRAIL, PLAN_B_N1_S2_VISIBLE_SECONDS, PLAN_B_N3_S1_REACTIVATION_MS, PLAN_B_PRE_HISTORY_SECONDS, PLAN_B_PRE_TRAIL_DISPLAY_SECONDS, planBCombination, planBCondition, planBConditions, planBConfigurations, snapshotPlanBN1S2Trail, snapshotPreTransferTrail, toggleFixedSpatialAnchor, usesPlanBIntermittentPreTrail, usesPlanBLiveReturnTrail } from '../src/formal/planB.ts'
import { configureExperimentTwoPlanB, defaultExperimentTwoPlanBSelection, initializeExperimentTwoPlanBTrial, matchedA1B1StimulusSeed } from '../src/formal/experimentTwoPlanB.ts'
import { EXPERIMENT_TWO_PLAN_B_LOW_MOT, EXPERIMENT_TWO_PLAN_B_LOW_MOT_SPEED, experimentTwoPlanBLowMotParams } from '../src/formal/experimentTwoPlanB.ts'
import { A1_SITUATION_PARAMS, advanceSituation, confirmSituationTarget, createSituationTrial, situationMetrics, situationReading, situationTargetStatus } from '../src/formal/situationMonitoring.ts'

function completeResponsiveStabilityTrial(trial) {
  startStabilityDisturbance(trial, 1000)
  let lastPressSeconds = -10
  for (let frame = 1; frame <= 1200; frame++) {
    const atMs = 1000 + frame * 1000 / 60
    advanceStabilityTrial(trial, 1 / 60, atMs)
    const event = trial.boundaryEvents.at(-1)
    if (trial.phase === 'disturbance' && stabilityReading(trial).state !== 'SAFE' && event?.returnedGreenAtMs === null &&
      atMs - event.leftGreenAtMs >= 650 && trial.elapsedSeconds - lastPressSeconds > .55) {
      pressStabilityKey(trial, event.correctKey, atMs)
      lastPressSeconds = trial.elapsedSeconds
    }
  }
  return stabilityResult(trial)
}

test('UAV countdown and elapsed progress share the task clock through pauses and delayed frames', () => {
  for (const load of ['low', 'high']) {
    const trial = createStabilityTrial(17, load)
    startStabilityDisturbance(trial, 1000)
    assert.deepEqual(stabilityTimeDisplay(trial), { remainingSeconds: 20, remainingLabel: '20.0', progressPercent: 0 })
    advanceStabilityTo(trial, 6000)
    assert.equal(trial.elapsedSeconds, 5)
    assert.equal(stabilityTimeDisplay(trial).remainingLabel, '15.0')
    assert.equal(stabilityTimeDisplay(trial).progressPercent, 25)
    pauseStabilityClock(trial, 6000)
    advanceStabilityTo(trial, 9000)
    assert.equal(trial.elapsedSeconds, 5)
    resumeStabilityClock(trial, 9000)
    advanceStabilityTo(trial, 14000)
    assert.ok(Math.abs(trial.elapsedSeconds - 10) < 1e-6)
    assert.equal(stabilityTimeDisplay(trial).remainingLabel, '10.0')
    assert.ok(Math.abs(stabilityTimeDisplay(trial).progressPercent - 50) < 1e-6)
    pressStabilityKey(trial, 'A', 14000)
    assert.equal(stabilityTimeDisplay(trial).remainingLabel, '10.0')
    advanceStabilityTo(trial, 23951)
    assert.equal(stabilityTimeDisplay(trial).remainingLabel, '0.1')
    advanceStabilityTo(trial, 24000)
    assert.equal(trial.phase, 'recovered')
    assert.equal(stabilityTimeDisplay(trial).remainingLabel, '0.0')
    assert.equal(stabilityTimeDisplay(trial).progressPercent, 100)
    assert.equal(stabilityResult(trial).durationSeconds, UAV_STABILITY_LOW.disturbanceDurationSeconds)
    advanceStabilityTo(trial, 26000)
    assert.equal(trial.elapsedSeconds, UAV_STABILITY_LOW.disturbanceDurationSeconds)
  }
})

test('B-L uses a 20-second low-load UAV takeover while retaining its MOT timing', () => {
  assert.equal(UAV_STABILITY_LOW.disturbanceDurationSeconds, 20)
  assert.equal(UAV_STABILITY_LOW.disturbanceDurationSeconds + UAV_STABILITY_LOW.automaticRecoverySeconds, 20)
  assert.ok(UAV_STABILITY_LOW.safeHalfWidth < UAV_STABILITY_LOW.mildHalfWidth && UAV_STABILITY_LOW.mildHalfWidth < UAV_STABILITY_LOW.corridorHalfWidth)
  assert.equal(attentionLoadLowSelectionAt(29.5), 32.5)
  for (const seed of [1201, 1202, 1203]) {
    assert.equal(LOW_LOAD_GUARD_ZONES.length, 3)
    assert.equal(ATTENTION_LOAD_LOW.motSpeedMultiplier, .59)
    assert.equal(n0MotParams(seed).total, 10)
    assert.equal(n0MotParams(seed).targets, 4)
    assert.ok(attentionLoadLowTriggerAt(seed) >= 8 && attentionLoadLowTriggerAt(seed) <= 11)
    assert.ok(attentionLoadLowTriggerAt(seed) + UAV_STABILITY_LOW.disturbanceDurationSeconds < ATTENTION_LOAD_LOW.trackingSeconds)
  }
})

test('S1-L1 pairs the B-L low-load task with participant-controlled identity marks', () => {
  assert.equal(attentionLoadCondition('S1-L1')?.load, attentionLoadCondition('B-L')?.load)
  assert.equal(attentionLoadCondition('S1-L1')?.strategy, '状态锚定')
  const baseline = createStabilityTrial(17, 'low')
  const supported = createStabilityTrial(17, 'low')
  assert.deepEqual(supported.driftWindows, baseline.driftWindows)
  const params = n0MotParams(17)
  params.speed *= ATTENTION_LOAD_LOW.motSpeedMultiplier
  assert.equal(params.total, 10)
  assert.equal(params.targets, 4)
  let marks = [0, 1, 2, 3]
  assert.equal(toggleN1Marker(marks, 4, params.targets), marks)
  marks = toggleN1Marker(marks, 1, params.targets)
  assert.deepEqual(toggleN1Marker(marks, 4, params.targets), [0, 2, 3, 4])
})

test('S1-L2 keeps S1-L1 main-task parameters and B-M medium-load flight parameters', () => {
  const supported = attentionLoadRunProfile('S1-L2')
  const lowState = attentionLoadRunProfile('S1-L1')
  const mediumBaseline = attentionLoadRunProfile('B-M')
  assert.equal(supported?.stateAnchor, lowState?.stateAnchor)
  assert.equal(supported?.stabilityLoad, mediumBaseline?.stabilityLoad)
  assert.equal(supported?.stabilityLoad, 'medium')
  assert.equal(mediumBaseline?.stateAnchor, false)
  assert.equal(attentionLoadRunProfile('S2-L1')?.stabilityLoad, 'low')
  for (const seed of [11, 47, 103]) {
    const supportedFlight = createStabilityTrial(seed, supported.stabilityLoad)
    const baselineFlight = createStabilityTrial(seed, mediumBaseline.stabilityLoad)
    assert.deepEqual(supportedFlight.driftWindows, baselineFlight.driftWindows)
    assert.deepEqual(supportedFlight.stableCooldownSeconds, baselineFlight.stableCooldownSeconds)
    assert.equal(supportedFlight.loadLevel, 'medium')
  }
})

test('S2-L1 uses B-L flight parameters and preserves real ID-linked paths for final tracing', () => {
  const supported = attentionLoadRunProfile('S2-L1')
  const baseline = attentionLoadRunProfile('B-L')
  assert.equal(supported.processAnchor, true)
  assert.equal(supported.stateAnchor, false)
  assert.equal(supported.stabilityLoad, baseline.stabilityLoad)
  const seed = 71
  assert.deepEqual(createStabilityTrial(seed, supported.stabilityLoad).driftWindows, createStabilityTrial(seed, baseline.stabilityLoad).driftWindows)
  const params = n0MotParams(seed)
  params.speed *= ATTENTION_LOAD_LOW.motSpeedMultiplier
  const engine = createMotEngine(params, 660, 470)
  const history = captureN3Context(engine.targets, 660, 470)
  for (let frame = 1; frame <= 180; frame++) {
    advanceMot(engine, params, 660, 470, 1 / 60)
    appendN3Frame(history, engine.targets, 660, 470, false, true)
  }
  assert.equal(history.targets.length, 10)
  assert.deepEqual(history.targets.map(trace => trace.id).sort((a, b) => a - b), engine.targets.map(target => target.id).sort((a, b) => a - b))
  assert.ok(history.targets.every(trace => trace.path.length > 1))
  const selectedId = history.targets[3].id
  const traced = n2TraceById(history, engine.targets, selectedId)
  assert.deepEqual(traced.start, { x: history.targets[3].x, y: history.targets[3].y })
  assert.deepEqual(traced.current, { x: engine.targets.find(target => target.id === selectedId).x, y: engine.targets.find(target => target.id === selectedId).y })
})

test('S2-L2 and S2-L3 share S2-L1 process anchoring with their matching baseline UAV loads', () => {
  const lowProcess = attentionLoadRunProfile('S2-L1')
  for (const [conditionId, baselineId, load] of [['S2-L2', 'B-M', 'medium'], ['S2-L3', 'B-H', 'high']]) {
    const supported = attentionLoadRunProfile(conditionId)
    const baseline = attentionLoadRunProfile(baselineId)
    assert.equal(supported.processAnchor, lowProcess.processAnchor)
    assert.equal(supported.stateAnchor, false)
    assert.equal(supported.stabilityLoad, baseline.stabilityLoad)
    assert.equal(supported.stabilityLoad, load)
    for (const seed of [11, 47, 103]) {
      const supportedFlight = createStabilityTrial(seed, supported.stabilityLoad)
      const baselineFlight = createStabilityTrial(seed, baseline.stabilityLoad)
      assert.deepEqual(supportedFlight.driftWindows, baselineFlight.driftWindows)
      assert.deepEqual(supportedFlight.stableCooldownSeconds, baselineFlight.stableCooldownSeconds)
    }
  }
})

test('S1-L3 shares S1 state anchoring and B-H high-load UAV drift including direction bias', () => {
  const supported = attentionLoadRunProfile('S1-L3')
  const lowState = attentionLoadRunProfile('S1-L1')
  const highBaseline = attentionLoadRunProfile('B-H')
  assert.equal(supported?.stateAnchor, lowState?.stateAnchor)
  assert.equal(supported?.stabilityLoad, highBaseline?.stabilityLoad)
  assert.equal(supported?.stabilityLoad, 'high')
  assert.equal(highBaseline?.stateAnchor, false)
  for (const seed of [11, 47, 103]) {
    const supportedFlight = createStabilityTrial(seed, supported.stabilityLoad)
    const baselineFlight = createStabilityTrial(seed, highBaseline.stabilityLoad)
    assert.deepEqual(supportedFlight.driftWindows, baselineFlight.driftWindows)
    assert.deepEqual(supportedFlight.stableCooldownSeconds, baselineFlight.stableCooldownSeconds)
    assert.equal(supportedFlight.driftWindows.length, 5)
  }
})

test('B-L flight status follows the same safe, mild, high, and boundary distances as the corridor', () => {
  assert.ok(UAV_STABILITY_LOW.safeHalfWidth < UAV_STABILITY_LOW.mildHalfWidth)
  assert.ok(UAV_STABILITY_LOW.mildHalfWidth < UAV_STABILITY_LOW.dangerHalfWidth)
  assert.ok(UAV_STABILITY_LOW.dangerHalfWidth < UAV_STABILITY_LOW.corridorHalfWidth)
  const trial = createStabilityTrial(1)
  trial.phase = 'disturbance'
  for (const [deviation, label] of [[0, '航线稳定'], [.4, '轻微偏移'], [-.58, '需要修正'], [.7, '危险边界'], [1.1, '偏移过大']]) {
    trial.deviation = deviation
    assert.equal(stabilityPositionLabel(trial), label)
  }
  assert.equal(stabilityCorridorPositionPercent(0), 50)
  assert.equal(stabilityCorridorPositionPercent(-.7), 15)
  assert.equal(stabilityCorridorPositionPercent(.7), 85)
})

test('all reference loads classify the visible UAV body, not only its center', () => {
  for (const load of ['low', 'medium', 'high']) {
    const trial = createStabilityTrial(3, load)
    trial.deviation = .12
    assert.equal(stabilityReading(trial).state, 'SAFE')
    trial.deviation = .14
    let reading = stabilityReading(trial)
    assert.equal(reading.state, 'WARNING')
    assert.ok(reading.uavCenterX < UAV_STABILITY_LOW.safeHalfWidth)
    assert.ok(reading.uavRight > UAV_STABILITY_LOW.safeHalfWidth)
    trial.deviation = -.14
    reading = stabilityReading(trial)
    assert.equal(reading.state, 'WARNING')
    assert.ok(reading.uavLeft < -UAV_STABILITY_LOW.safeHalfWidth)
    trial.deviation = .65
    assert.equal(stabilityReading(trial).state, 'WARNING')
    trial.deviation = .66
    reading = stabilityReading(trial)
    assert.equal(reading.state, 'DANGER')
    assert.ok(reading.uavCenterX < UAV_STABILITY_LOW.dangerHalfWidth)
    assert.ok(reading.uavRight > UAV_STABILITY_LOW.dangerHalfWidth)
    trial.deviation = .12
    setStabilityCorridorWidth(trial, 200, 900)
    assert.equal(stabilityReading(trial).state, 'WARNING', 'the same visible body spans more of a narrower corridor')
  }
})

test('body-edge departures share timestamps, correction direction, safe time, and danger time', () => {
  const trial = createStabilityTrial(3)
  trial.driftWindows = []
  startStabilityDisturbance(trial, 1000)
  trial.deviation = .14; trial.velocity = 0; advanceStabilityTrial(trial, .1, 1100)
  assert.equal(trial.boundaryEvents.length, 1)
  assert.equal(trial.boundaryEvents[0].leftGreenAtMs, 1100)
  assert.equal(trial.boundaryEvents[0].correctKey, 'A')
  assert.equal(trial.positions.at(-1).currentState, 'WARNING')
  assert.ok(trial.positions.at(-1).uavCenterX < UAV_STABILITY_LOW.safeHalfWidth)
  pressStabilityKey(trial, 'D', 1200)
  assert.equal(trial.boundaryEvents[0].firstCorrectKeyAtMs, null)
  pressStabilityKey(trial, 'A', 1300)
  assert.equal(trial.boundaryEvents[0].reactionTimeSeconds, .2)
  trial.deviation = .66; trial.velocity = 0; advanceStabilityTrial(trial, .1, 1400)
  assert.equal(trial.positions.at(-1).currentState, 'DANGER')
  trial.deviation = .14; trial.velocity = 0; advanceStabilityTrial(trial, .1, 1500)
  assert.equal(trial.boundaryEvents.length, 1, 'orange/red changes remain one departure')
  trial.deviation = .12; trial.velocity = 0; advanceStabilityTrial(trial, .1, 1600)
  assert.equal(trial.positions.at(-1).currentState, 'SAFE')
  assert.equal(trial.boundaryEvents[0].returnedGreenAtMs, 1600)
  trial.deviation = -.14; trial.velocity = 0; advanceStabilityTrial(trial, .1, 1700)
  const result = stabilityResult(trial)
  assert.equal(result.safeDepartureEventCount, 2)
  assert.equal(result.boundaryEvents[1].correctKey, 'D')
  assert.equal(result.boundaryEvents[1].missedResponse, true)
  assert.equal(result.unansweredBoundaryEventCount, 1)
  assert.equal(result.averageCorrectionRTSeconds, .2)
  assert.ok(result.greenDurationSeconds > 0)
  assert.ok(result.redDurationSeconds > 0)
  assert.ok(result.warningDurationSeconds > 0)
  assert.ok(Math.abs(result.deviationDurationSeconds - result.warningDurationSeconds - result.dangerDurationSeconds) < 1e-8)
  assert.ok(Math.abs(result.greenDurationSeconds + result.deviationDurationSeconds - result.taskDurationSeconds) < 1e-8)
  assert.ok(Math.abs(result.safeLaneRate + result.deviationRate - 100) < 1e-8)
  assert.ok(Math.abs(result.safeLaneRate - result.greenDurationSeconds / result.durationSeconds * 100) < 1e-8)
  assert.ok(Math.abs(result.dangerZoneRate - result.redDurationSeconds / result.durationSeconds * 100) < 1e-8)
})

test('deviation time includes the final still-deviating interval through task end', () => {
  const trial = createStabilityTrial(1)
  trial.driftWindows = []
  startStabilityDisturbance(trial, 1000)
  for (let frame = 1; frame <= 400; frame++) {
    trial.deviation = .42
    trial.velocity = 0
    advanceStabilityTrial(trial, .05, 1000 + frame * 50)
  }
  const result = stabilityResult(trial)
  assert.equal(trial.phase, 'recovered')
  assert.equal(result.boundaryEvents.length, 1)
  assert.equal(result.boundaryEvents[0].returnedGreenAtMs, null)
  assert.ok(Math.abs(result.taskDurationSeconds - 20) < 1e-8)
  assert.ok(Math.abs(result.deviationDurationSeconds - 20) < 1e-8)
  assert.ok(Math.abs(result.deviationRate - 100) < 1e-8)
})

test('B-L stability control drifts smoothly, accepts A/D, and records a complete disturbance', () => {
  const trial = createStabilityTrial(1)
  assert.equal(trial.phase, 'automatic')
  assert.equal(pressStabilityKey(trial, 'A', 900), false)
  trial.phase = 'disturbance'; trial.startedAtMs = 1000
  for (let frame = 1; frame <= 1200; frame++) {
    if (frame === 90) assert.equal(pressStabilityKey(trial, 'A', 2500), true)
    if (frame === 240) assert.equal(pressStabilityKey(trial, 'D', 5000), true)
    advanceStabilityTrial(trial, 1 / 60, 1000 + frame * 1000 / 60)
  }
  const result = stabilityResult(trial)
  assert.equal(trial.phase, 'recovered')
  assert.equal(result.totalPressCount, 2)
  assert.ok(Math.abs(result.firstCorrectionReactionMs - 89 / 60 * 1000) < .001)
  assert.equal(result.aPressCount, 1)
  assert.equal(result.dPressCount, 1)
  assert.ok(result.corridorTimeRatio >= 0 && result.corridorTimeRatio <= 1)
  assert.ok(result.safeTimeRatio >= 0 && result.safeTimeRatio <= 1)
  assert.ok(result.maximumDeviation >= result.meanAbsoluteDeviation)
  assert.equal(pressStabilityKey(trial, 'D', 22000), false)
  for (let frame = 0; frame < 120; frame++) advanceStabilityTrial(trial, 1 / 60, 22000 + frame)
  assert.ok(Math.abs(trial.deviation) < .001)
})

test('B-L result counts complete green departures, red time, and first correct correction only', () => {
  const trial = createStabilityTrial(7)
  trial.driftWindows = []
  startStabilityDisturbance(trial, 1000)
  advanceStabilityTrial(trial, .1, 1100)
  trial.deviation = .42; trial.velocity = 0; advanceStabilityTrial(trial, .1, 1200)
  trial.deviation = .9; trial.velocity = 0; advanceStabilityTrial(trial, .1, 1300)
  trial.deviation = .6; trial.velocity = 0; advanceStabilityTrial(trial, .1, 1400)
  pressStabilityKey(trial, 'D', 1450)
  pressStabilityKey(trial, 'A', 1500)
  trial.deviation = .1; trial.velocity = 0; advanceStabilityTrial(trial, .1, 1600)
  trial.deviation = -.4; trial.velocity = 0; advanceStabilityTrial(trial, .1, 1700)
  const result = stabilityResult(trial)
  assert.equal(result.boundaryEventCount, 2)
  assert.equal(result.unansweredBoundaryEventCount, 1)
  assert.equal(result.boundaryEvents[0].correctKey, 'A')
  assert.equal(result.boundaryEvents[0].reactionTimeSeconds, .3)
  assert.equal(result.boundaryEvents[0].returnedGreenAtMs, 1600)
  assert.equal(result.boundaryEvents[1].correctKey, 'D')
  assert.equal(result.boundaryEvents[1].reactionTimeSeconds, null)
  assert.equal(result.averageCorrectionRTSeconds, .3)
  assert.ok(Math.abs(result.safeLaneRate - 100 / 3) < .001)
  assert.ok(Math.abs(result.dangerZoneRate - 100 / 6) < .001)
  assert.equal(result.totalPressCount, 2)
  assert.ok(result.averageDeviation > 0)
  assert.deepEqual(result.zoneTransitions.map(item => `${item.from}->${item.to}`), ['green->orange', 'orange->red', 'red->orange', 'orange->red', 'red->orange', 'orange->green', 'green->orange'])
  trial.phase = 'recovered'
  assert.equal(pressStabilityKey(trial, 'D', 1800), false)
  advanceStabilityTrial(trial, 1, 2800)
  assert.equal(stabilityResult(trial).durationSeconds, result.durationSeconds)
  assert.equal(stabilityResult(trial).totalPressCount, 2)
})

test('B-L waits before one gentle drift and remains in bounds without input', () => {
  const trial = createStabilityTrial(1)
  trial.phase = 'disturbance'; trial.startedAtMs = 1000
  assert.equal(trial.driftWindows.length, 1)
  assert.ok(trial.driftWindows[0].startSeconds > 2)
  let previous = trial.deviation
  for (let frame = 1; frame <= 1200; frame++) {
    advanceStabilityTrial(trial, 1 / 60, 1000 + frame * 1000 / 60)
    assert.ok(Math.abs(trial.deviation - previous) < .01)
    previous = trial.deviation
    if (trial.elapsedSeconds >= 5 && trial.elapsedSeconds < 5.02) {
      assert.equal(trial.phase, 'disturbance')
      assert.ok(trial.maximumDeviation > UAV_STABILITY_LOW.safeHalfWidth)
    }
  }
  const result = stabilityResult(trial)
  assert.equal(result.boundaryCrossings, 0)
  assert.equal(result.outOfBoundsSeconds, 0)
  assert.ok(result.maximumDeviation > UAV_STABILITY_LOW.safeHalfWidth)
  assert.ok(result.maximumDeviation < UAV_STABILITY_LOW.corridorHalfWidth)
  assert.equal(trial.phase, 'recovered')
  assert.equal(result.endedAtMs, 21000)
})

test('B-L seeded disturbances remain low load across different trial seeds', () => {
  const starts = new Set()
  let secondEpisodes = 0
  let dangerEpisodes = 0
  for (let seed = 1; seed <= 100; seed++) {
    const trial = createStabilityTrial(seed)
    starts.add(trial.driftWindows[0].startSeconds.toFixed(2))
    assert.ok(trial.driftWindows.length === 1 || trial.driftWindows.length === 2)
    assert.ok(trial.driftWindows[0].startSeconds >= 2.2)
    if (trial.driftWindows.length === 2) {
      secondEpisodes++
      assert.ok(trial.driftWindows[1].startSeconds - trial.driftWindows[0].endSeconds > 4)
      assert.ok(trial.driftWindows[1].strength < trial.driftWindows[0].strength)
    }
    trial.phase = 'disturbance'; trial.startedAtMs = 1000
    for (let frame = 1; frame <= 1200; frame++) {
      advanceStabilityTrial(trial, 1 / 60, 1000 + frame * 1000 / 60)
      if (frame === 120) assert.equal(trial.deviation, 0, 'initial stable period should remain quiet')
    }
    assert.ok(trial.maximumDeviation > UAV_STABILITY_LOW.mildHalfWidth)
    assert.ok(trial.maximumDeviation < UAV_STABILITY_LOW.corridorHalfWidth)
    if (trial.maximumDeviation >= UAV_STABILITY_LOW.dangerHalfWidth) dangerEpisodes++
    assert.equal(trial.phase, 'recovered')
  }
  assert.ok(starts.size > 20)
  assert.ok(secondEpisodes > 10 && secondEpisodes < 40)
  assert.ok(dangerEpisodes > 0 && dangerEpisodes < 50)
})

test('B-M reuses B-L control physics with more separated disturbances and the same 20-second window', () => {
  assert.equal(attentionLoadCondition('B-M')?.name, '无支持 × 中负荷')
  assert.equal(UAV_STABILITY_LOW.disturbanceDurationSeconds, 20)
  assert.ok(UAV_STABILITY_STABLE_INTERVAL.lowSeconds[0] > UAV_STABILITY_STABLE_INTERVAL.mediumSeconds[1])
  assert.ok(UAV_STABILITY_MEDIUM.secondStartSeconds[0] > UAV_STABILITY_MEDIUM.firstStartSeconds[1] + UAV_STABILITY_MEDIUM.driftDurationSeconds[1])
  assert.ok(UAV_STABILITY_MEDIUM.thirdStartSeconds[0] > UAV_STABILITY_MEDIUM.secondStartSeconds[1] + UAV_STABILITY_MEDIUM.driftDurationSeconds[1])
  let lowEvents = 0
  let mediumEvents = 0
  let mediumDangerRate = 0
  const mediumDirections = new Set()
  const lowCooldowns = new Set()
  const mediumCooldowns = new Set()
  for (let seed = 1; seed <= 100; seed++) {
    const low = createStabilityTrial(seed)
    const medium = createStabilityTrial(seed, 'medium')
    assert.equal(low.loadLevel, 'low')
    assert.equal(medium.loadLevel, 'medium')
    assert.ok(low.stableCooldownSeconds[0] >= UAV_STABILITY_STABLE_INTERVAL.lowSeconds[0] && low.stableCooldownSeconds[0] < UAV_STABILITY_STABLE_INTERVAL.lowSeconds[1])
    assert.ok(medium.stableCooldownSeconds[0] >= UAV_STABILITY_STABLE_INTERVAL.mediumSeconds[0] && medium.stableCooldownSeconds[0] < UAV_STABILITY_STABLE_INTERVAL.mediumSeconds[1])
    lowCooldowns.add(low.stableCooldownSeconds[0].toFixed(2))
    mediumCooldowns.add(medium.stableCooldownSeconds[0].toFixed(2))
    assert.ok(low.driftWindows.length <= 2)
    assert.equal(medium.driftWindows.length, 3)
    assert.ok(medium.driftWindows[2].endSeconds < 20)
    mediumDirections.add(medium.driftWindows.map(window => window.direction).join(','))
    const lowResult = completeResponsiveStabilityTrial(low)
    const mediumResult = completeResponsiveStabilityTrial(medium)
    assert.equal(lowResult.durationSeconds, 20)
    assert.equal(mediumResult.durationSeconds, 20)
    for (const trial of [low, medium]) {
      for (let index = 1; index < trial.boundaryEvents.length; index++) {
        const previous = trial.boundaryEvents[index - 1]
        assert.ok(previous.returnedGreenAtMs !== null)
        assert.ok(trial.boundaryEvents[index].leftGreenAtMs - previous.returnedGreenAtMs >= trial.stableCooldownSeconds[index - 1] * 1000 - 20)
      }
    }
    lowEvents += stabilityResult(low).boundaryEventCount
    mediumEvents += stabilityResult(medium).boundaryEventCount
    mediumDangerRate += stabilityResult(medium).dangerZoneRate
  }
  assert.ok(mediumDirections.size > 2)
  assert.ok(lowCooldowns.size > 20 && mediumCooldowns.size > 20)
  assert.ok(mediumEvents > lowEvents)
  assert.ok(mediumDangerRate / 100 < 25)
})

test('B-H adds a third reference option and raises departure frequency without changing controls or duration', () => {
  assert.equal(attentionLoadCondition('B-H')?.name, '无支持 × 高负荷')
  assert.equal(attentionLoadCondition('B-H')?.baseline, true)
  assert.ok(UAV_STABILITY_HIGH.fifthStartSeconds[1] + UAV_STABILITY_HIGH.driftDurationSeconds[1] < UAV_STABILITY_LOW.disturbanceDurationSeconds)
  let lowEvents = 0
  let mediumEvents = 0
  let highEvents = 0
  let highRedRate = 0
  const highDirections = new Set()
  for (let seed = 1; seed <= 100; seed++) {
    for (const load of ['low', 'medium', 'high']) {
      const trial = createStabilityTrial(seed, load)
      if (load === 'high') {
        assert.equal(trial.driftWindows.length, 5)
        for (let index = 1; index < trial.driftWindows.length; index++) assert.ok(trial.driftWindows[index].startSeconds > trial.driftWindows[index - 1].endSeconds)
      }
      const result = completeResponsiveStabilityTrial(trial)
      assert.equal(result.durationSeconds, 20)
      if (load === 'low') lowEvents += result.boundaryEventCount
      if (load === 'medium') mediumEvents += result.boundaryEventCount
      if (load === 'high') {
        highEvents += result.boundaryEventCount
        highRedRate += result.dangerZoneRate
        highDirections.add(trial.driftWindows.map(window => window.direction).join(','))
      }
    }
  }
  assert.ok(lowEvents < mediumEvents && mediumEvents < highEvents)
  assert.ok(highDirections.size > 4)
  assert.ok(highRedRate / 100 < 20)

  const medium = createStabilityTrial(11, 'medium')
  const high = createStabilityTrial(11, 'high')
  for (const trial of [medium, high]) {
    startStabilityDisturbance(trial, 1000)
    trial.deviation = .5
    trial.velocity = 0
    assert.equal(pressStabilityKey(trial, 'A', 1200), true)
  }
  assert.equal(high.deviation, medium.deviation)
  assert.equal(high.velocity, medium.velocity)
})

test('B-H drift directions favor switching without becoming fixed alternation or long repeated runs', () => {
  let switches = 0
  let repeats = 0
  for (let seed = 1; seed <= 1000; seed++) {
    const directions = createStabilityTrial(seed, 'high').driftWindows.map(window => window.direction)
    assert.equal(directions.length, 5)
    for (let index = 1; index < directions.length; index++) {
      if (directions[index] === directions[index - 1]) repeats++
      else switches++
      if (index >= 2) assert.ok(directions[index] !== directions[index - 1] || directions[index - 1] !== directions[index - 2])
    }
  }
  assert.ok(switches / (switches + repeats) > .7)
  assert.ok(repeats > 0, 'occasional same-direction events remain possible')
})

test('B-L A/D presses start visible movement in the selected direction without teleporting', () => {
  const trial = createStabilityTrial(1)
  trial.phase = 'disturbance'; trial.startedAtMs = 1000; trial.deviation = .4; trial.velocity = .28
  pressStabilityKey(trial, 'A', 1500)
  assert.ok(trial.deviation <= .32 && trial.deviation >= .29)
  const beforeLeft = trial.deviation
  advanceStabilityTrial(trial, 1 / 60, 1517)
  assert.ok(trial.deviation < beforeLeft)
  assert.ok(beforeLeft - trial.deviation < .01)
  pressStabilityKey(trial, 'D', 1600)
  assert.ok(trial.deviation > beforeLeft + .08)
  const beforeRight = trial.deviation
  advanceStabilityTrial(trial, 1 / 60, 1617)
  assert.ok(trial.deviation > beforeRight)
  assert.ok(trial.deviation - beforeRight < .01)
})

test('B-L records an out-of-bounds episode without prematurely ending manual control', () => {
  const trial = createStabilityTrial(1)
  trial.phase = 'disturbance'; trial.startedAtMs = 1000; trial.deviation = .99; trial.velocity = .25
  for (let frame = 0; frame < 30; frame++) advanceStabilityTrial(trial, 1 / 60, 1000 + frame * 1000 / 60)
  assert.ok(trial.outside)
  assert.equal(trial.phase, 'disturbance')
  pressStabilityKey(trial, 'A', 1500)
  for (let frame = 30; frame < 1200; frame++) advanceStabilityTrial(trial, 1 / 60, 1000 + frame * 1000 / 60)
  const result = stabilityResult(trial)
  assert.ok(result.boundaryCrossings >= 1)
  assert.ok(result.outOfBoundsSeconds > 0)
  assert.equal(result.aPressCount, 1)
  assert.equal(trial.phase, 'recovered')
})

test('B-L hit detection accepts visible guard overlap and chooses the nearest eligible ball', () => {
  const width = 800, height = 500, zone = LOW_LOAD_GUARD_ZONES[0]
  const edgeX = (zone.x + zone.radiusX) * width
  const nearEdge = { id: 1, x: edgeX + 7, y: zone.y * height, isTarget: false }
  const deeper = { id: 2, x: edgeX - 6, y: zone.y * height, isTarget: true }
  const outside = { id: 3, x: edgeX + 45, y: zone.y * height, isTarget: true }
  assert.equal(isInGuardZone(nearEdge, width, height), false)
  assert.equal(isGuardTargetClickable(nearEdge, width, height, 10, ATTENTION_LOAD_LOW.zoneHitPaddingPx), true)
  assert.equal(isGuardTargetClickable(outside, width, height, 10, ATTENTION_LOAD_LOW.zoneHitPaddingPx), false)
  assert.equal(nearestClickableGuardTarget([deeper, nearEdge, outside], edgeX + 5, zone.y * height, width, height, 10, ATTENTION_LOAD_LOW.ballHitPaddingPx, ATTENTION_LOAD_LOW.zoneHitPaddingPx), 1)
  assert.equal(nearestClickableGuardTarget([deeper, nearEdge, outside], 0, 0, width, height, 10, ATTENTION_LOAD_LOW.ballHitPaddingPx, ATTENTION_LOAD_LOW.zoneHitPaddingPx), null)
})

test('B-L guard zones use actual positions and keep target identity separate from distractors', () => {
  const zone = LOW_LOAD_GUARD_ZONES[0]
  const inside = { id: 3, x: zone.x * 800, y: zone.y * 500, isTarget: true }
  const distractor = { id: 7, x: zone.x * 800, y: zone.y * 500, isTarget: false }
  assert.equal(isInGuardZone(inside, 800, 500), true)
  assert.equal(isInGuardZone({ x: 0, y: 0 }, 800, 500), false)
  assert.equal(enteringGuardTarget([distractor, inside], new Set(), 800, 500), inside.id)
  assert.equal(enteringGuardTarget([inside], new Set([inside.id]), 800, 500), null)
  assert.equal(classifyGuardConfirmation(false, true, false), 'invalid')
  assert.equal(classifyGuardConfirmation(true, false, false), 'wrong')
  assert.equal(classifyGuardConfirmation(true, true, false), 'correct')
  assert.equal(classifyGuardConfirmation(true, true, true), 'invalid')
})

test('B-L guard confirmation follows MOT tracking rather than the UAV clock', () => {
  assert.equal(isGuardConfirmationActive('tracking', false), true)
  assert.equal(isGuardConfirmationActive('highlight', false), false)
  assert.equal(isGuardConfirmationActive('selection', false), false)
  assert.equal(isGuardConfirmationActive('tracking', true), false)
})

test('B-L starts all ten balls outside every guard zone while preserving four target IDs', () => {
  for (const [width, height] of [[660, 470], [880, 690]]) {
    for (let seed = 1; seed <= 100; seed++) {
      const params = n0MotParams(seed)
      params.speed *= ATTENTION_LOAD_LOW.motSpeedMultiplier
      const engine = createMotEngine(params, width, height)
      const targetIds = engine.targets.filter(target => target.isTarget).map(target => target.id)
      placeOutsideGuardZones(engine, width, height, params.diameter, ATTENTION_LOAD_LOW.initialZoneMarginPx)
      assert.equal(engine.targets.length, 10)
      assert.deepEqual(engine.targets.filter(target => target.isTarget).map(target => target.id), targetIds)
      assert.equal(targetIds.length, 4)
      assert.ok(engine.targets.every(target => !isInGuardZone(target, width, height, LOW_LOAD_GUARD_ZONES, ATTENTION_LOAD_LOW.initialZoneMarginPx)))
      for (let frame = 0; frame < 6; frame++) advanceMot(engine, params, width, height, 1 / 60)
      assert.ok(engine.targets.every(target => !isInGuardZone(target, width, height)))
    }
  }
})

test('B-L confirmed target can leave the scene while final accuracy still uses the original four IDs', () => {
  const params = n0MotParams(481)
  const engine = createMotEngine(params, 660, 470)
  const original = engine.targets.map(target => ({ ...target }))
  const targetIds = original.filter(target => target.isTarget).map(target => target.id)
  removeConfirmedGuardTargets(engine, [targetIds[0]])
  const score = scoreGuardMotSelection(original, targetIds.slice(0, 2), targetIds.slice(2))
  assert.equal(engine.targets.length, 9)
  assert.equal(engine.targets.filter(target => target.isTarget).length, 3)
  assert.deepEqual(score, { total: 4, correct: 4, wrong: 0, missed: 0 })
  assert.deepEqual(scoreGuardMotSelection(original, targetIds, []), { total: 4, correct: 4, wrong: 0, missed: 0 })
  assert.equal(scoreGuardMotSelection(original, targetIds.slice(0, 2), targetIds.slice(0, 2)).correct, 2)
})

test('B-L schedules at most one naturally moving target opportunity during UAV while distractors remain free', () => {
  const width = 660, height = 470, dt = 1 / 60
  const chosenTargets = new Set(), chosenZones = new Set()
  for (let seed = 1; seed <= 300; seed++) {
    const params = n0MotParams(seed)
    params.speed *= ATTENTION_LOAD_LOW.motSpeedMultiplier
    params.movement = '连续随机运动'
    const engine = createMotEngine(params, width, height)
    placeOutsideGuardZones(engine, width, height, params.diameter, ATTENTION_LOAD_LOW.initialZoneMarginPx)
    const triggerAt = attentionLoadLowTriggerAt(seed)
    let opportunity = null, enteredAt = null, entryEpisodes = 0, previouslyInside = false
    for (let frame = 0; frame < 38 * 60; frame++) {
      const seconds = frame * dt
      if (!opportunity && seconds >= triggerAt) opportunity = scheduleGuardMotionOpportunity(engine.targets, seed, width, height, seconds)
      advanceGuardedMot(engine, params, width, height, dt, seconds, opportunity, ATTENTION_LOAD_LOW.zoneHitPaddingPx)
      const inside = engine.targets.filter(target => target.isTarget && isGuardTargetClickable(target, width, height, params.diameter / 2, ATTENTION_LOAD_LOW.zoneHitPaddingPx))
      assert.ok(inside.every(target => target.id === opportunity?.targetId), `unexpected target in zone for seed ${seed}`)
      if (inside.length && !previouslyInside) entryEpisodes++
      previouslyInside = inside.length > 0
      if (inside.length && enteredAt === null) enteredAt = seconds
    }
    assert.ok(enteredAt !== null && enteredAt >= triggerAt && enteredAt <= triggerAt + UAV_STABILITY_LOW.disturbanceDurationSeconds + UAV_STABILITY_LOW.automaticRecoverySeconds, `planned opportunity missed for seed ${seed}`)
    assert.equal(entryEpisodes, 1, `repeated target entry for seed ${seed}`)
    assert.equal(opportunity.ended, true)
    chosenTargets.add(opportunity.targetId); chosenZones.add(opportunity.zoneId)
  }
  assert.ok(chosenTargets.size > 1)
  assert.ok(chosenZones.size > 1)
})

test('B-L opportunity remains reachable in a larger MOT field', () => {
  const width = 880, height = 690, dt = 1 / 60
  for (let seed = 1; seed <= 100; seed++) {
    const params = n0MotParams(seed)
    params.speed *= ATTENTION_LOAD_LOW.motSpeedMultiplier
    params.movement = '连续随机运动'
    const engine = createMotEngine(params, width, height)
    placeOutsideGuardZones(engine, width, height, params.diameter, ATTENTION_LOAD_LOW.initialZoneMarginPx)
    const triggerAt = attentionLoadLowTriggerAt(seed)
    let opportunity = null, enteredAt = null
    for (let frame = 0; frame < 35 * 60; frame++) {
      const seconds = frame * dt
      if (!opportunity && seconds >= triggerAt) opportunity = scheduleGuardMotionOpportunity(engine.targets, seed, width, height, seconds)
      advanceGuardedMot(engine, params, width, height, dt, seconds, opportunity, ATTENTION_LOAD_LOW.zoneHitPaddingPx)
      if (opportunity?.entered && enteredAt === null) enteredAt = seconds
    }
    assert.ok(enteredAt !== null && enteredAt <= triggerAt + UAV_STABILITY_LOW.disturbanceDurationSeconds + UAV_STABILITY_LOW.automaticRecoverySeconds, `large-field opportunity missed for seed ${seed}`)
  }
})

test('B-L result keys preserve separate trials under the same condition', () => {
  const base = { participantId: 'BL-test', stage: 'attention-load', conditionId: 'B-L', trialId: '001' }
  assert.notEqual(resultKey(base), resultKey({ ...base, trialId: '002' }))
  assert.notEqual(resultKey(base), resultKey({ ...base, conditionId: 'B-M' }))
})

test('PB-A1-B1-C1 situation task has four changing targets and two seeded, unpredictable anomalies', () => {
  const first = createSituationTrial(2401)
  const repeat = createSituationTrial(2401)
  const other = createSituationTrial(2402)
  assert.equal(first.targets.length, 4)
  assert.deepEqual(first.targets.map(target => target.id), ['T-01', 'T-02', 'T-03', 'T-04'])
  assert.deepEqual(first.events, repeat.events)
  assert.notDeepEqual(first.events, other.events)
  assert.equal(new Set(first.events.map(event => event.targetId)).size, 2)
  assert.ok(first.events.every(event => event.scheduledAtSeconds > 0 && event.scheduledAtSeconds + A1_SITUATION_PARAMS.anomalyResponseWindowSeconds < A1_SITUATION_PARAMS.durationSeconds))
  const target = first.targets[0]
  assert.notDeepEqual(situationReading(first, target, 0), situationReading(first, target, 5))
  assert.ok(first.targets.every(item => situationReading(first, item, 0).risk < A1_SITUATION_PARAMS.anomalyThreshold))
  assert.equal(situationTargetStatus(first, first.events[0].targetId), 'normal')
})

test('PB-A1-B1-C2 changes only intervention configuration for matched A1 and T2 stimuli', () => {
  const guided = configureExperimentTwoPlanB({ mainTaskDemand: 'low', secondaryTimeSensitivity: 'low', interventionStrategy: 'crossmodal_guidance' })
  const direct = configureExperimentTwoPlanB({ mainTaskDemand: 'low', secondaryTimeSensitivity: 'low', interventionStrategy: 'direct_intervention' })
  assert.equal(guided.conditionId, 'PB-A1-B1-C1')
  assert.equal(direct.conditionId, 'PB-A1-B1-C2')
  assert.equal(guided.mainTaskDemand, direct.mainTaskDemand)
  assert.equal(guided.secondaryTimeSensitivity, direct.secondaryTimeSensitivity)
  assert.equal(usesCrossModalGuidance('two-plan-b', 'S1'), true)
  assert.equal(usesCrossModalGuidance('two-plan-b', 'S2'), false)
  const seed = 9142
  assert.deepEqual(createSituationTrial(seed), createSituationTrial(seed))
  assert.deepEqual(createC1ScanTrial(seed, { targetRetention: true }), createC1ScanTrial(seed, { targetRetention: true }))
  assert.equal(c1TriggerAt(seed), c1TriggerAt(seed))
  const t2 = createC1ScanTrial(seed, { targetRetention: true })
  assert.equal(t2.params.durationSeconds, C1_SCAN_DEFAULTS.durationSeconds)
  assert.equal(t2.params.targetRetention, true)
  const directResult = scanResult(t2, 100, null, 100, 15100, [], t2.targets.map(target => ({ targetId: target.id, enteredAtMs: null, exitedAtMs: null, capturedAtMs: null, missedAtMs: null })), 100, true)
  assert.equal(directResult.cueAtMs, null)
  assert.equal(directResult.workspaceExpansionStartedAtMs, 100)
  assert.equal(directResult.workspaceFullyPresentedAtMs, 100)
  const completed = [{ conditionId: 'PB-A1-B1-C1', seed: 9142 }, { conditionId: 'PB-A1-B1-C1', seed: 8191 }]
  assert.equal(matchedA1B1StimulusSeed('PB-A1-B1-C2', 1, completed, 7), 9142)
  assert.equal(matchedA1B1StimulusSeed('PB-A1-B1-C2', 2, completed, 7), 8191)
  assert.equal(matchedA1B1StimulusSeed('PB-A1-B1-C2', 3, completed, 7), 7)
  assert.equal(matchedA1B1StimulusSeed('PB-A1-B1-C1', 1, [{ conditionId: 'PB-A1-B1-C2', seed: 123 }], 7), 123)
})

test('situation confirmations, false clicks and independent eight-second omissions are scored', () => {
  const trial = createSituationTrial(743)
  const first = trial.events[0]
  const second = trial.events[1]
  const wrongTarget = trial.targets.find(target => target.id !== first.targetId).id
  advanceSituation(trial, first.scheduledAtSeconds - .1, 1000, true)
  assert.equal(first.occurredAtMs, null)
  assert.equal(confirmSituationTarget(trial, wrongTarget, 1100, true).result, 'wrong')
  advanceSituation(trial, first.scheduledAtSeconds, 1200, true)
  assert.equal(situationTargetStatus(trial, first.targetId), 'pending')
  assert.ok(situationReading(trial, trial.targets.find(target => target.id === first.targetId), first.scheduledAtSeconds).risk >= 70)
  assert.equal(confirmSituationTarget(trial, first.targetId, 2450, true).result, 'correct')
  assert.equal(first.responseMs, 1250)
  assert.equal(situationTargetStatus(trial, first.targetId), 'confirmed')
  advanceSituation(trial, second.scheduledAtSeconds, 5000, false)
  advanceSituation(trial, second.scheduledAtSeconds + 8, 13000, false)
  assert.equal(second.missedAtMs, 13000)
  assert.equal(situationTargetStatus(trial, second.targetId), 'normal')
  assert.equal(confirmSituationTarget(trial, second.targetId, 13100, false).result, 'wrong')
  const metrics = situationMetrics(trial, 1000, 4000)
  assert.deepEqual([metrics.correct, metrics.wrong, metrics.missed], [1, 2, 1])
  assert.equal(metrics.accuracy, .25)
  assert.equal(metrics.anomalyDuringSecondary, 1)
  assert.equal(metrics.correctDuringSecondary, 1)
  assert.equal(metrics.missedDuringSecondary, 0)
})

test('legacy low-speed MOT helper remains isolated from default physics', () => {
  const seed = 4751
  const original = n0MotParams(seed)
  const low = experimentTwoPlanBLowMotParams(seed)
  assert.equal(low.total, 10)
  assert.equal(low.targets, 4)
  assert.equal(low.speed, EXPERIMENT_TWO_PLAN_B_LOW_MOT_SPEED)
  assert.equal(low.speed, 15)
  assert.equal(EXPERIMENT_TWO_PLAN_B_LOW_MOT.speedMultiplier, .5)
  assert.equal(low.stationaryTargetCount, 2)
  assert.equal(low.stationaryDistractorCount, 2)
  assert.equal(low.stationaryTargetCount + low.stationaryDistractorCount, EXPERIMENT_TWO_PLAN_B_LOW_MOT.stationaryBallCount)
  assert.equal(low.total - EXPERIMENT_TWO_PLAN_B_LOW_MOT.stationaryBallCount, EXPERIMENT_TWO_PLAN_B_LOW_MOT.movingBallCount)
  assert.ok(low.speed > 0 && low.speed < original.speed)
  assert.equal(original.speed, 45)
  assert.equal(low.area, original.area)
  assert.equal(low.boundary, original.boundary)
  assert.equal(low.overlap, original.overlap)
  const originalEngine = createMotEngine(original, 700, 470)
  const lowEngine = createMotEngine(low, 700, 470)
  assert.deepEqual(lowEngine.targets.map(target => [target.id, target.isTarget, target.x, target.y]), originalEngine.targets.map(target => [target.id, target.isTarget, target.x, target.y]))
  assert.equal(lowEngine.targets.filter(target => target.stationary).length, 4)
  assert.equal(lowEngine.targets.filter(target => target.stationary && target.isTarget).length, 2)
  assert.equal(lowEngine.targets.filter(target => target.stationary && !target.isTarget).length, 2)
  assert.equal(lowEngine.targets.filter(target => !target.stationary && target.isTarget).length, 2)
  assert.equal(lowEngine.targets.filter(target => !target.stationary && !target.isTarget).length, 4)
  assert.ok(lowEngine.targets.filter(target => target.stationary).every(target => target.vx === 0 && target.vy === 0))
  assert.ok(originalEngine.targets.every(target => !target.stationary))
  advanceMot(originalEngine, original, 700, 470, 1 / 60)
  advanceMot(lowEngine, low, 700, 470, 1 / 60)
  assert.ok(lowEngine.targets.filter(target => !target.stationary).every(target => Math.abs(Math.hypot(target.vx, target.vy) - low.speed) < 1e-9))
  const fixedPositions = lowEngine.targets.filter(target => target.stationary).map(target => [target.id, target.x, target.y])
  const movingPositions = lowEngine.targets.filter(target => !target.stationary).map(target => [target.id, target.x, target.y])
  for (let frame = 0; frame < 900; frame++) advanceMot(lowEngine, low, 700, 470, 1 / 60)
  assert.deepEqual(lowEngine.targets.filter(target => target.stationary).map(target => [target.id, target.x, target.y]), fixedPositions)
  assert.ok(lowEngine.targets.filter(target => !target.stationary).some(target => {
    const initial = movingPositions.find(([id]) => id === target.id)
    return Math.hypot(target.x - initial[1], target.y - initial[2]) > 1
  }))
  assert.equal(scoreMotSelection(lowEngine.targets, lowEngine.targets.filter(target => target.isTarget).map(target => target.id)).correct, 4)
  const t2 = createC1ScanTrial(seed, { targetRetention: true })
  assert.equal(t2.params.targetRetention, true)
  assert.equal(t2.params.durationSeconds, C1_SCAN_DEFAULTS.durationSeconds)
  assert.equal(t2.params.vehicleCount, C1_SCAN_DEFAULTS.vehicleCount)
  assert.equal(usesCrossModalGuidance('two-plan-b', 'S1'), true)
  assert.equal(EXPERIMENT_ONE_BORDER_CUE_MS, 1500)
})

test('legacy MOT helper randomizes fixed identities and collision never pushes a fixed ball', () => {
  const fixedSets = new Set()
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const params = experimentTwoPlanBLowMotParams(seed)
    const engine = createMotEngine(params, 700, 470)
    fixedSets.add(engine.targets.filter(target => target.stationary).map(target => target.id).join(','))
    assert.equal(engine.targets.filter(target => target.stationary && target.isTarget).length, 2)
    assert.equal(engine.targets.filter(target => target.stationary && !target.isTarget).length, 2)
  }
  assert.ok(fixedSets.size > 1)
  const params = experimentTwoPlanBLowMotParams(8)
  const engine = createMotEngine(params, 700, 470)
  const fixed = engine.targets.find(target => target.stationary)
  const moving = engine.targets.find(target => !target.stationary)
  moving.x = fixed.x + 1
  moving.y = fixed.y + 1
  moving.vx = 0
  moving.vy = 0
  const position = [fixed.x, fixed.y]
  advanceMot(engine, params, 700, 470, 0)
  assert.deepEqual([fixed.x, fixed.y], position)
  assert.ok(Math.hypot(moving.x - fixed.x, moving.y - fixed.y) > Math.SQRT2)
})

test('experiment two Plan B completed trials keep their own condition and trial identity', () => {
  const base = { participantId: 'P001', stage: 'two-plan-b', conditionId: 'PB-A1-B1-C1', trialId: '001', completedAt: '2026-10-20T00:00:00.000Z', status: '已完成', mainTaskResult: '', subTaskResult: '', attentionReturnResult: '' }
  const repeated = { ...base, trialId: '002' }
  const planA = { ...base, stage: 'two', conditionId: 'C2' }
  assert.notEqual(resultKey(base), resultKey(repeated))
  assert.notEqual(resultKey(base), resultKey(planA))
  assert.equal(upsertFormalRecord(upsertFormalRecord([], base), repeated).length, 2)
})

test('experiment two Plan B maps all eight independent selections without Plan A condition IDs', () => {
  assert.equal(configureExperimentTwoPlanB(defaultExperimentTwoPlanBSelection).conditionId, 'PB-A1-B1-C1')
  const ids = new Set()
  for (const mainTaskDemand of ['low', 'high']) for (const secondaryTimeSensitivity of ['low', 'high']) for (const interventionStrategy of ['crossmodal_guidance', 'direct_intervention']) {
    const selection = { mainTaskDemand, secondaryTimeSensitivity, interventionStrategy }
    const config = configureExperimentTwoPlanB(selection)
    assert.equal(config.experiment, 'Experiment2')
    assert.equal(config.plan, 'PlanB')
    assert.equal(config.mainTaskDemand, mainTaskDemand)
    assert.equal(config.secondaryTimeSensitivity, secondaryTimeSensitivity)
    assert.equal(config.interventionStrategy, interventionStrategy)
    ids.add(config.conditionId)
  }
  assert.deepEqual([...ids].sort(), ['PB-A1-B1-C1', 'PB-A1-B1-C2', 'PB-A1-B2-C1', 'PB-A1-B2-C2', 'PB-A2-B1-C1', 'PB-A2-B1-C2', 'PB-A2-B2-C1', 'PB-A2-B2-C2'])
  const trial = initializeExperimentTwoPlanBTrial({ mainTaskDemand: 'high', secondaryTimeSensitivity: 'low', interventionStrategy: 'direct_intervention' }, 'P001', 2, '2026-10-20T00:00:00.000Z')
  assert.equal(trial.conditionId, 'PB-A2-B1-C2')
  assert.equal(trial.trialId, '002')
  assert.equal(trial.status, 'framework_started')
  assert.equal('motAccuracy' in trial, false)
})

test('Plan B N1 × S2 and N3 × S2 share the intermittent pre-transfer trajectory mode', () => {
  assert.equal(planBCondition('N1_S2').preTransferSupport, 'process_history')
  assert.equal(planBCondition('N1_S2').returnSupport, 'none')
  assert.equal(planBCondition('N3_S2').preTransferSupport, 'process_history')
  assert.equal(planBCondition('N3_S2').returnSupport, 'process_history')
  assert.equal(usesPlanBIntermittentPreTrail('N1_S2'), true)
  assert.equal(usesPlanBIntermittentPreTrail('N3_S2'), true)
  assert.equal(usesPlanBIntermittentPreTrail('N2_S2'), false)
  assert.equal(usesPlanBIntermittentPreTrail('spatial_process_reference'), false)
  assert.equal(usesPlanBLiveReturnTrail('N1_S2'), false)
  assert.equal(usesPlanBLiveReturnTrail('N2_S2'), true)
  assert.equal(usesPlanBLiveReturnTrail('N3_S2'), true)
  assert.equal(usesPlanBLiveReturnTrail('spatial_process_reference'), true)
  assert.equal(PLAN_B_N1_S2_VISIBLE_SECONDS, 1.8)
  assert.equal(PLAN_B_N1_S2_HIDDEN_SECONDS, .6)
  assert.equal(PLAN_B_N1_S2_HISTORY_SECONDS, 2.5)
  assert.equal(PLAN_B_N1_S2_TRAIL.widthPx, 2)
  assert.deepEqual(PLAN_B_N1_S2_TRAIL.dashPattern, [6, 3])
  for (const [seconds, visible] of [[0, true], [1.79, true], [1.8, false], [2.39, false], [2.4, true], [4.19, true], [4.2, false], [4.8, true]]) {
    assert.equal(isPlanBN1S2TrailVisible(seconds), visible, `cycle at ${seconds}s`)
  }
  assert.equal(planBN1S2TrailOpacity(0), 0)
  assert.ok(planBN1S2TrailOpacity(.1) > 0 && planBN1S2TrailOpacity(.1) < planBN1S2TrailOpacity(.3))
  assert.ok(planBN1S2TrailOpacity(1.6) > planBN1S2TrailOpacity(1.7))
  assert.equal(planBN1S2TrailOpacity(1.8), 0)
  assert.equal(planBN1S2TrailOpacity(2), 0)
  assert.equal(planBN1S2TrailOpacity(2.4), 0)
})

test('N1 × S2 retains a fresh, ID-separated 2.5-second real motion window even while hidden', () => {
  const params = n0MotParams(198)
  const engine = createMotEngine(params, 660, 470)
  const rolling = createRollingMotionHistory(engine.targets, 660, 470)
  const earlier = new Map()
  for (let sample = 1; sample <= 60; sample++) {
    advanceMot(engine, params, 660, 470, .05)
    appendRollingMotionHistory(rolling, engine.targets, sample * .05, PLAN_B_N1_S2_HISTORY_SECONDS)
    if (sample === 5) for (const target of engine.targets) earlier.set(target.id, { x: target.x, y: target.y })
  }
  const snapshot = snapshotPreTransferTrail(rolling, engine.targets, 3, PLAN_B_N1_S2_HISTORY_SECONDS)
  assert.equal(snapshot.targets.length, 10)
  assert.deepEqual(snapshot.targets.map(trace => trace.id), engine.targets.map(target => target.id))
  for (const trace of snapshot.targets) {
    const current = engine.targets.find(target => target.id === trace.id)
    assert.ok(trace.path.length > 40 && trace.path.length < 54)
    assert.deepEqual(trace.path.at(-1), { x: current.x, y: current.y })
    assert.ok(trace.path.some(point => point.x !== current.x || point.y !== current.y))
    assert.ok(!trace.path.some(point => point.x === earlier.get(trace.id).x && point.y === earlier.get(trace.id).y))
    assert.ok(rolling.targets.find(item => item.id === trace.id).path.every(point => point.atSeconds <= 3))
  }
  const display = snapshotPlanBN1S2Trail(rolling, engine.targets, 3)
  assert.equal(display.targets.length, 10)
  for (const trace of display.targets) {
    assert.ok(trace.segments.length > 1 && trace.segments.length <= PLAN_B_N1_S2_TRAIL.gradientSegments)
    assert.ok(trace.segments[0].opacity < trace.segments.at(-1).opacity)
    assert.ok(trace.segments.every(segment => segment.points.includes(',')))
  }
})

test('Plan B exposes every stage × anchor pairing plus three separate references', () => {
  const pairs = [['N1', 'S1'], ['N1', 'S2'], ['N2', 'S1'], ['N2', 'S2'], ['N3', 'S1'], ['N3', 'S2']]
  assert.equal(planBConfigurations.length, 9)
  assert.deepEqual(planBConfigurations.slice(0, 6).map(item => item.id), pairs.map(([stage, anchor]) => `${stage}_${anchor}`))
  assert.deepEqual(planBConfigurations.slice(6).map(item => item.id), ['no_support_reference', 'state_process_reference', 'spatial_process_reference'])
  for (const [stage, anchor] of pairs) {
    const configuration = planBCombination(stage, anchor)
    assert.equal(configuration.stage, stage)
    assert.equal(configuration.anchorStrategy, anchor)
    assert.equal(configuration.referenceType, 'none')
  }
  assert.equal(planBCondition('N2_S1').implemented, true)
  assert.equal(planBCondition('N3_S1').preTransferSupport, 'state_identity')
  assert.equal(planBCondition('N3_S1').returnSupport, 'state_identity')
  assert.equal(planBCondition('no_support_reference').referenceType, 'no_support_reference')
  assert.equal(planBCondition('state_process_reference').referenceType, 'state_process_reference')
  assert.equal(planBCondition('spatial_process_reference').referenceType, 'spatial_process_reference')
  assert.equal(planBCondition('N0').referenceType, 'no_support')
  assert.equal(planBCondition('N0').id, 'N0')
  assert.equal(planBCondition('state_process_reference').preTransferSupport, 'state_identity')
  assert.equal(planBCondition('state_process_reference').returnSupport, 'process_history')
  assert.equal(planBCondition('spatial_process_reference').preTransferSupport, 'fixed_spatial_anchor')
  assert.equal(planBCondition('spatial_process_reference').returnSupport, 'process_history')
  assert.equal(usesPlanBLiveReturnTrail('state_process_reference'), true)
  assert.equal(usesPlanBLiveReturnTrail('spatial_process_reference'), true)
  assert.ok(planBConfigurations.every(item => item.secondaryTaskMode === 'T1' && item.guidanceMode === 'S1_cross_modal'))
})

test('state + process reference keeps participant marks by ID beside the shared all-object N3 history', () => {
  const params = n0MotParams(731)
  const engine = createMotEngine(params, 660, 470)
  const chosen = engine.targets.slice(0, 4).map(target => target.id)
  let marked = []
  for (const id of chosen) marked = toggleN1Marker(marked, id, 4)
  assert.deepEqual(marked, chosen)
  const history = captureN3Context(engine.targets, 660, 470)
  const starts = new Map(history.targets.map(trace => [trace.id, { x: trace.x, y: trace.y }]))
  for (let sample = 0; sample < 15 * 30; sample++) {
    advanceMot(engine, params, 660, 470, 1 / 30)
    appendN3Frame(history, engine.targets, 660, 470, false, true)
  }
  assert.deepEqual(marked, chosen)
  assert.equal(history.targets.length, 10)
  for (const trace of history.targets) {
    assert.deepEqual(trace.path[0], starts.get(trace.id))
    const current = engine.targets.find(target => target.id === trace.id)
    assert.deepEqual(n2TraceById(history, engine.targets, trace.id).current, { x: current.x, y: current.y })
  }
  marked = toggleN1Marker(marked, chosen[0], 4)
  assert.equal(marked.length, 3)
  assert.equal(history.targets.length, 10)
  assert.equal(N2_TRACE_HIGHLIGHT_MS, 1500)
})

test('Plan B N2 × S1 enables participant-bound marks only after scan completion', () => {
  const condition = planBCondition('N2_S1')
  assert.equal(condition.preTransferSupport, 'none')
  assert.equal(condition.returnSupport, 'state_identity')
  assert.equal(isPlanBN2S1ReturnMarkerReady(condition.id, false), false)
  assert.equal(isPlanBN2S1ReturnMarkerReady(condition.id, true), true)
  for (const other of ['N1_S1', 'N2_S2', 'N3_S1', 'N0']) assert.equal(isPlanBN2S1ReturnMarkerReady(other, true), false)
  const params = n0MotParams(217)
  const engine = createMotEngine(params, 660, 470)
  const distractors = engine.targets.filter(target => !target.isTarget).slice(0, 5).map(target => target.id)
  let marked = []
  for (const id of distractors.slice(0, 4)) marked = toggleN1Marker(marked, id, 4)
  assert.deepEqual(marked, distractors.slice(0, 4))
  assert.equal(toggleN1Marker(marked, distractors[4], 4), marked)
  for (let frame = 0; frame < 60; frame++) advanceMot(engine, params, 660, 470, 1 / 60)
  assert.ok(marked.every(id => engine.targets.some(target => target.id === id)))
  marked = toggleN1Marker(marked, distractors[0], 4)
  marked = toggleN1Marker(marked, distractors[4], 4)
  assert.deepEqual(marked, distractors.slice(1, 5))
})

test('Plan B N3 × S1 reactivates one persistent identity set and allows return review', () => {
  const condition = planBCondition('N3_S1')
  assert.equal(condition.preTransferSupport, 'state_identity')
  assert.equal(condition.returnSupport, 'state_identity')
  assert.equal(PLAN_B_N3_S1_REACTIVATION_MS, 1500)
  const params = n0MotParams(531)
  const engine = createMotEngine(params, 660, 470)
  const participantIds = engine.targets.filter(target => !target.isTarget).slice(0, 5).map(target => target.id)
  let marked = []
  for (const id of participantIds.slice(0, 4)) marked = toggleN1Marker(marked, id, 4)
  const beforeReturn = [...marked]
  for (let frame = 0; frame < 15 * 60; frame++) advanceMot(engine, params, 660, 470, 1 / 60)
  assert.deepEqual(marked, beforeReturn)
  assert.ok(marked.every(id => engine.targets.some(target => target.id === id)))
  marked = toggleN1Marker(marked, participantIds[0], 4)
  marked = toggleN1Marker(marked, participantIds[4], 4)
  assert.deepEqual(beforeReturn, participantIds.slice(0, 4))
  assert.deepEqual(marked, participantIds.slice(1, 5))
  assert.equal(toggleN1Marker(marked, participantIds[0], 4), marked)
})

test('legacy Plan B C0–C6 records remain readable without changing Plan A or experiment two', () => {
  assert.deepEqual(planBConditions.map(item => [item.id, item.preTransferSupport, item.returnSupport]), [
    ['C0', 'none', 'none'], ['C1', 'state_identity', 'none'], ['C2', 'process_history', 'none'],
    ['C3', 'none', 'process_history'], ['C4', 'process_history', 'process_history'],
    ['C5', 'state_identity', 'process_history'], ['C6', 'fixed_spatial_anchor', 'process_history'],
  ])
  assert.ok(planBConditions.every(item => item.secondaryTaskMode === 'T1' && item.guidanceMode === 'S1_cross_modal'))
  assert.ok(planBConditions.every(item => planBCondition(item.id) === item && usesCrossModalGuidance('plan-b', 'S1')))
  assert.equal(planBCondition('C6').baselineType, 'additional_combination_reference')
  assert.equal(planBCondition('C6').anchorStrategy, 'S2')
  assert.equal(usesCrossModalGuidance('two', 'S2'), false)
  assert.equal(createC1ScanTrial(12, { targetRetention: false }).params.durationSeconds, 15)
})

test('Plan B migration history contains only actual positions from the previous three seconds', () => {
  const params = n0MotParams(104)
  const engine = createMotEngine(params, 660, 470)
  const history = createRollingMotionHistory(engine.targets, 660, 470)
  const samples = new Map(engine.targets.map(target => [target.id, []]))
  for (let sample = 1; sample <= 140; sample++) {
    advanceMot(engine, params, 660, 470, .05)
    appendRollingMotionHistory(history, engine.targets, sample * .05)
    for (const target of engine.targets) samples.get(target.id).push({ x: target.x, y: target.y })
  }
  const snapshot = snapshotPreTransferTrail(history, engine.targets, 7)
  assert.equal(snapshot.targets.length, params.total)
  assert.equal(PLAN_B_PRE_HISTORY_SECONDS, 3)
  assert.equal(PLAN_B_PRE_TRAIL_DISPLAY_SECONDS, 3)
  for (const trace of snapshot.targets) {
    assert.ok(trace.path.length > 2 && trace.path.length < 80)
    for (const point of trace.path) assert.ok(samples.get(trace.id).some(actual => Math.abs(point.x - actual.x) < 1e-8 && Math.abs(point.y - actual.y) < 1e-8))
    assert.deepEqual(trace.path.at(-1), { x: engine.targets.find(target => target.id === trace.id).x, y: engine.targets.find(target => target.id === trace.id).y })
  }
})

test('Plan B C4 separates pre-trigger history from the return path starting at the trigger', () => {
  const params = n0MotParams(321)
  const engine = createMotEngine(params, 660, 470)
  const rolling = createRollingMotionHistory(engine.targets, 660, 470)
  for (let sample = 1; sample <= 80; sample++) {
    advanceMot(engine, params, 660, 470, .05)
    appendRollingMotionHistory(rolling, engine.targets, sample * .05)
  }
  const before = snapshotPreTransferTrail(rolling, engine.targets, 4)
  const after = captureN3Context(engine.targets, 660, 470)
  assert.deepEqual(before.targets.map(trace => trace.path.at(-1)), after.targets.map(trace => trace.path[0]))
  for (let sample = 0; sample < 30; sample++) {
    advanceMot(engine, params, 660, 470, .05)
    appendN3Frame(after, engine.targets, 660, 470, false, true)
  }
  assert.ok(after.targets.every(trace => trace.path.length === 31))
  assert.ok(before.targets.every(trace => trace.path.at(-1).x !== after.targets.find(item => item.id === trace.id).path.at(-1).x || trace.path.at(-1).y !== after.targets.find(item => item.id === trace.id).path.at(-1).y))
})

test('Plan B fixed spatial anchors remain at selected coordinates while MOT objects move', () => {
  const params = n0MotParams(207)
  const engine = createMotEngine(params, 660, 470)
  let anchors = new Map()
  for (const [index, target] of engine.targets.slice(0, 5).entries()) anchors = toggleFixedSpatialAnchor(anchors, target, 4, 1000 + index, `anchor-${index}`)
  assert.equal(anchors.size, 4)
  assert.deepEqual([...anchors.values()].map(anchor => anchor.spatialAnchorId), ['anchor-0', 'anchor-1', 'anchor-2', 'anchor-3'])
  assert.deepEqual([...anchors.values()].map(anchor => anchor.createdAtMs), [1000, 1001, 1002, 1003])
  assert.deepEqual([...anchors.values()].map(anchor => anchor.clickedObjectId), engine.targets.slice(0, 4).map(target => target.id + 1))
  const positions = [...anchors.values()].map(point => ({ ...point }))
  for (let i = 0; i < 60; i++) advanceMot(engine, params, 660, 470, 1 / 60)
  assert.deepEqual([...anchors.values()], positions)
  assert.ok([...anchors].some(([id, point]) => { const target = engine.targets.find(item => item.id === id); return target.x !== point.x || target.y !== point.y }))
  anchors = toggleFixedSpatialAnchor(anchors, engine.targets[0])
  assert.equal(anchors.size, 3)
  anchors = toggleFixedSpatialAnchor(anchors, engine.targets[4], 4, 2000, 'replacement')
  assert.equal(anchors.size, 4)
  assert.equal(anchors.get(engine.targets[4].id).spatialAnchorId, 'replacement')
  assert.equal(anchors.has(engine.targets[0].id), false)
})

test('spatial + process reference keeps click-time coordinates separate from the N2 return trajectory', () => {
  const params = n0MotParams(509)
  const engine = createMotEngine(params, 660, 470)
  const history = captureN3Context(engine.targets, 660, 470)
  const target = engine.targets[0]
  const triggerPosition = { x: target.x, y: target.y }
  for (let sample = 0; sample < 15; sample++) {
    advanceMot(engine, params, 660, 470, 1 / 30)
    appendN3Frame(history, engine.targets, 660, 470, false, true)
  }
  const anchors = toggleFixedSpatialAnchor(new Map(), target, 4, 1510, 'spatial-1')
  const fixed = { ...anchors.get(target.id) }
  assert.deepEqual(history.targets.find(trace => trace.id === target.id).path[0], triggerPosition)
  assert.notDeepEqual({ x: fixed.x, y: fixed.y }, triggerPosition)
  for (let sample = 0; sample < 15 * 30; sample++) {
    advanceMot(engine, params, 660, 470, 1 / 30)
    appendN3Frame(history, engine.targets, 660, 470, false, true)
  }
  assert.deepEqual(anchors.get(target.id), fixed)
  assert.equal(history.targets.length, 10)
  const trace = n2TraceById(history, engine.targets, target.id)
  assert.deepEqual(trace.start, triggerPosition)
  assert.deepEqual(trace.current, { x: target.x, y: target.y })
  assert.equal(N2_TRACE_HIGHLIGHT_MS, 1500)
  assert.equal(planBCondition('spatial_process_reference').preTransferSupport, 'fixed_spatial_anchor')
  assert.equal(usesPlanBLiveReturnTrail('spatial_process_reference'), true)
})

test('Plan B spatial region reference accepts independent free-drawn rectangles without target IDs or a four-box limit', () => {
  const bounds = { width: 660, height: 470 }
  const regions = Array.from({ length: 7 }, (_, index) => createSpatialRegionAnchor(
    { x: 40 + index * 35, y: 65 }, { x: 100 + index * 35, y: 110 + index * 8 },
    bounds, `region-${index + 1}`, 1000 + index,
  ))
  assert.equal(regions.length, 7)
  assert.ok(regions.every(region => region && region.width > 0 && region.height > 0 && !('clickedObjectId' in region)))
  assert.equal(new Set(regions.map(region => region.spatialAnchorId)).size, 7)
  assert.deepEqual(createSpatialRegionAnchor({ x: 240, y: 180 }, { x: 100, y: 90 }, bounds, 'reverse', 2000), { spatialAnchorId: 'reverse', createdAtMs: 2000, x: 100, y: 90, width: 140, height: 90 })
  assert.deepEqual(createSpatialRegionAnchor({ x: -20, y: 20 }, { x: 700, y: 500 }, bounds, 'clamped', 2001), { spatialAnchorId: 'clamped', createdAtMs: 2001, x: 0, y: 20, width: 660, height: 450 })
  assert.equal(createSpatialRegionAnchor({ x: 10, y: 10 }, { x: 12, y: 11 }, bounds, 'tiny', 2002), null)
  const remaining = regions.filter(region => region.spatialAnchorId !== 'region-3')
  assert.equal(remaining.length, 6)
  assert.equal(regions.length, 7)
})

test('Plan B records retain repeated trials and never collide with Plan A or experiment two C1', () => {
  const base = { participantId: 'P-B', conditionId: 'C1', completedAt: '2026-10-18T00:00:00Z', status: '已完成', mainTaskResult: '', subTaskResult: '', attentionReturnResult: '' }
  const a = { ...base, stage: 'one', support: 'N1', trialId: '001' }
  const b1 = { ...base, stage: 'plan-b', trialId: '002' }
  const b2 = { ...base, stage: 'plan-b', trialId: '003' }
  const two = { ...base, stage: 'two', trialId: '004' }
  const records = [a, b1, b2, two].reduce((all, record) => upsertFormalRecord(all, record), [])
  assert.equal(records.length, 4)
  assert.equal(new Set(records.map(resultKey)).size, 4)
  const configurations = ['N1_S1', 'N1_S2', 'N2_S2', 'N3_S1', 'N3_S2', 'N0', 'spatial_process_reference']
  const current = configurations.map((conditionId, index) => ({ ...base, stage: 'plan-b', conditionId, trialId: String(index + 10) }))
  assert.equal(new Set(current.map(resultKey)).size, configurations.length)
})

test('experiment one maps N0–N3 to the existing marker and trajectory mechanisms', () => {
  assert.deepEqual(experimentOneConditions.map(item => [item.id, item.marking, item.trajectory]), [
    ['N0', false, false], ['N1', true, false], ['N2', false, true], ['N3', true, true],
  ])
  for (const condition of experimentOneConditions) assert.equal(experimentOneSupport(condition.id), condition)
  assert.deepEqual(toggleN1Marker([1, 2, 3, 4], 5, 4), [1, 2, 3, 4])
  assert.deepEqual(toggleN1Marker([1, 2, 3, 4], 2, 4), [1, 3, 4])
})

test('all experiment one conditions use the existing S1 cue while experiment two keeps S1 and S2 separate', () => {
  for (const condition of experimentOneConditions) {
    assert.equal(usesCrossModalGuidance('one', ''), true, condition.id)
  }
  assert.equal(usesCrossModalGuidance('two', 'S1'), true)
  assert.equal(usesCrossModalGuidance('two', 'S2'), false)
  assert.equal(CROSS_MODAL_CUE_SECONDS, 0.8)
  assert.equal(EXPERIMENT_ONE_BORDER_CUE_MS, 1500)
  assert.equal(C1_SCAN_DEFAULTS.durationSeconds, 15)
  assert.equal(createC1ScanTrial(42, { targetRetention: false }).params.targetRetention, false)
})

test('experiment one uses one seeded scan start and keeps 15-second T1 and 6-second return within MOT', () => {
  for (let seed = 0; seed < 1000; seed++) {
    const trigger = n0RadarTriggerAt(seed, C1_SCAN_DEFAULTS.durationSeconds, N3_BRIDGE_SECONDS)
    assert.ok(trigger >= N0_TIMING.subTaskEarliestSeconds && trigger <= 9)
    assert.ok(trigger + C1_SCAN_DEFAULTS.durationSeconds + N3_BRIDGE_SECONDS <= N0_TIMING.trackingSeconds)
  }
  const trial = createC1ScanTrial(42)
  assert.equal(trial.params.targetRetention, false)
  const early = trial.targets.find(target => target.kind === 'vehicle' && trial.plannedWindows.find(window => window.targetId === target.id)?.exitedAtSeconds < 5)
  assert.ok(early)
  const window = trial.plannedWindows.find(item => item.targetId === early.id)
  assert.equal(classifyScanClick(trial, early, window.enteredAtSeconds + .01, []), 'capture')
  assert.equal(classifyScanClick(trial, early, window.exitedAtSeconds + .01, []), 'outside')
})

test('N2 trail starts at the task event and keeps actual positions per object through return', () => {
  const params = n0MotParams(87)
  const engine = createMotEngine(params, 660, 470)
  for (let frame = 0; frame < 60; frame++) advanceMot(engine, params, 660, 470, 1 / 60)
  const context = captureN3Context(engine.targets, 660, 470)
  assert.equal(context.targets.length, params.total)
  const atTrigger = new Map(engine.targets.map(target => [target.id, { x: target.x, y: target.y }]))
  for (const trace of context.targets) assert.deepEqual(trace.path, [atTrigger.get(trace.id)])
  for (let sample = 0; sample < 20; sample++) {
    for (let frame = 0; frame < 6; frame++) advanceMot(engine, params, 660, 470, 1 / 60)
    appendN3Frame(context, engine.targets, 660, 470, false, true)
    for (const trace of context.targets) {
      const actual = engine.targets.find(target => target.id === trace.id)
      assert.ok(Math.abs(trace.path.at(-1).x - actual.x) < 1e-9)
      assert.ok(Math.abs(trace.path.at(-1).y - actual.y) < 1e-9)
    }
  }
  const beforeReturn = context.targets.map(trace => trace.path.length)
  for (let frame = 0; frame < 6; frame++) advanceMot(engine, params, 660, 470, 1 / 60)
  appendN3Frame(context, engine.targets, 720, 500, false, true)
  assert.ok(context.targets.every((trace, index) => trace.path.length === beforeReturn[index] + 1))
  for (const trace of context.targets) {
    const actual = engine.targets.find(target => target.id === trace.id)
    assert.deepEqual(trace.path.at(-1), { x: actual.x, y: actual.y })
  }
})

test('Plan B N2 × S2 uses the same all-object return history and ID trace as Plan A N2', () => {
  const condition = planBCondition('N2_S2')
  assert.equal(condition.preTransferSupport, 'none')
  assert.equal(condition.returnSupport, 'process_history')
  assert.equal(N2_TRACE_HIGHLIGHT_MS, 1500)
  const params = n0MotParams(413)
  const engine = createMotEngine(params, 660, 470)
  const context = captureN3Context(engine.targets, 660, 470)
  const starts = new Map(context.targets.map(trace => [trace.id, { x: trace.x, y: trace.y }]))
  for (let sample = 0; sample < 15 * 30; sample++) {
    advanceMot(engine, params, 660, 470, 1 / 30)
    appendN3Frame(context, engine.targets, 660, 470, false, true)
  }
  assert.equal(context.targets.length, 10)
  for (const trace of context.targets) {
    assert.deepEqual(trace.path[0], starts.get(trace.id))
    assert.equal(trace.path.length, 451)
    const current = engine.targets.find(target => target.id === trace.id)
    assert.deepEqual(trace.path.at(-1), { x: current.x, y: current.y })
    const highlight = n2TraceById(context, engine.targets, trace.id)
    assert.deepEqual(highlight.start, starts.get(trace.id))
    assert.deepEqual(highlight.current, { x: current.x, y: current.y })
    assert.deepEqual(highlight.points.slice(0, -1), trace.path)
  }
})

test('Plan B N3 × S2 clears its recent pre-trail and begins separate all-object return history at trigger', () => {
  const params = n0MotParams(619)
  const engine = createMotEngine(params, 660, 470)
  let preTrail = createRollingMotionHistory(engine.targets, 660, 470)
  for (let sample = 1; sample <= 90; sample++) {
    advanceMot(engine, params, 660, 470, 1 / 30)
    appendRollingMotionHistory(preTrail, engine.targets, sample / 30, PLAN_B_N1_S2_HISTORY_SECONDS)
  }
  const visiblePreTrail = snapshotPlanBN1S2Trail(preTrail, engine.targets, 3)
  assert.equal(visiblePreTrail.targets.length, 10)
  assert.ok(visiblePreTrail.targets.every(trace => trace.segments.length > 1))

  const returnHistory = captureN3Context(engine.targets, 660, 470)
  const triggerPositions = new Map(returnHistory.targets.map(trace => [trace.id, { x: trace.x, y: trace.y }]))
  preTrail = null
  assert.equal(preTrail, null)
  assert.equal(returnHistory.targets.length, 10)
  assert.ok(returnHistory.targets.every(trace => trace.path.length === 1))
  for (let sample = 0; sample < 15 * 30; sample++) {
    advanceMot(engine, params, 660, 470, 1 / 30)
    appendN3Frame(returnHistory, engine.targets, 660, 470, false, true)
  }
  for (const trace of returnHistory.targets) {
    assert.deepEqual(trace.path[0], triggerPositions.get(trace.id))
    assert.equal(trace.path.length, 451)
    const current = engine.targets.find(target => target.id === trace.id)
    const highlight = n2TraceById(returnHistory, engine.targets, trace.id)
    assert.deepEqual(highlight.start, triggerPositions.get(trace.id))
    assert.deepEqual(highlight.current, { x: current.x, y: current.y })
    assert.deepEqual(highlight.points.slice(0, -1), trace.path)
  }
  assert.equal(N2_TRACE_HIGHLIGHT_MS, 1500)
})

test('N2 anchor follows stable object ID through crossing paths and retains recorded bends', () => {
  const context = {
    width: 100, height: 100,
    targets: [
      { id: 7, x: 10, y: 10, path: [{ x: 10, y: 10 }, { x: 50, y: 50 }, { x: 90, y: 10 }], end: null },
      { id: 3, x: 90, y: 10, path: [{ x: 90, y: 10 }, { x: 50, y: 50 }, { x: 10, y: 90 }], end: null },
    ],
  }
  const targets = [{ id: 3, x: 8, y: 92 }, { id: 7, x: 92, y: 8 }]
  assert.equal(N2_TRACE_HIGHLIGHT_MS, 1500)
  assert.deepEqual(n2TraceById(context, targets, 7), {
    start: { x: 10, y: 10 }, current: { x: 92, y: 8 },
    points: [{ x: 10, y: 10 }, { x: 50, y: 50 }, { x: 90, y: 10 }, { x: 92, y: 8 }],
  })
  assert.deepEqual(n2TraceById(context, targets, 3)?.current, { x: 8, y: 92 })
  assert.equal(n2TraceById(context, targets, 99), null)
})

test('N3 keeps participant markers separate while every object accumulates the shared live trail', () => {
  const support = experimentOneSupport('N3')
  assert.equal(support.marking, true)
  assert.equal(support.trajectory, true)
  const params = n0MotParams(312)
  const engine = createMotEngine(params, 660, 470)
  const history = captureN3Context(engine.targets, 660, 470)
  const markedIds = [engine.targets[0].id, engine.targets[1].id]
  const markers = markedIds.reduce((ids, id) => toggleN1Marker(ids, id, 4), [])
  assert.equal(history.targets.length, params.total)
  for (let frame = 0; frame < 30; frame++) advanceMot(engine, params, 660, 470, 1 / 60)
  appendN3Frame(history, engine.targets, 660, 470, false, true)
  assert.deepEqual(markers, markedIds)
  for (const target of engine.targets) {
    const trace = n2TraceById(history, engine.targets, target.id)
    assert.ok(trace)
    assert.equal(trace.points.length, 3)
    assert.deepEqual(trace.current, { x: target.x, y: target.y })
  }
  assert.ok(!markers.includes(engine.targets[2].id))
  assert.ok(n2TraceById(history, engine.targets, engine.targets[2].id))
})

test('new experiment one records do not replace historical records with the same condition number', () => {
  const base = { participantId: 'P001', trialId: '001', stage: 'one', support: 'N2', completedAt: '2026-01-01', status: '已完成', mainTaskResult: '', subTaskResult: '', attentionReturnResult: '' }
  const previous = { ...base, supportName: '视觉占用期支持' }
  const current = { ...base, trialId: '002', completedAt: '2026-01-02', supportName: '注意回归期支持', experimentOneData: { motTargetIds: [], selectedTargetIds: [], mainTaskCompletedAtMs: 1, markerFirstEnabledAtMs: null, markingCompletedAtMs: null, bridgePresentedAtMs: 1, activeSupportTypes: ['trajectory'] } }
  assert.notEqual(resultKey(previous), resultKey(current))
  assert.equal(upsertFormalRecord([previous], current).length, 2)
})

test('C1 moving scan uses fixed seeded targets and spatial capture windows', () => {
  const trial = createC1ScanTrial(123)
  assert.deepEqual(trial, createC1ScanTrial(123))
  assert.equal(trial.targets.length, 32)
  assert.equal(trial.targets.filter(target => target.kind === 'vehicle').length, 20)
  assert.equal(C1_SCAN_DEFAULTS.durationSeconds, 15)
  assert.ok(c1TriggerAt(123) >= 4 && c1TriggerAt(123) < 8)
  assert.ok(c1TriggerAt(123) + 1 + C1_SCAN_DEFAULTS.durationSeconds <= N0_TIMING.trackingSeconds - N0_TIMING.selectionWarningSeconds)
  assert.equal(scanOrigin(trial, 4).y, C1_SCAN_DEFAULTS.startY - 4 * C1_SCAN_DEFAULTS.speed)
  const first = trial.targets[1]
  assert.equal(isInScan(trial, first, 0), true)
  assert.equal(isInScan(trial, first, 6), false)
  assert.equal(classifyScanClick(trial, first, .5, []), 'capture')
  assert.equal(classifyScanClick(trial, first, .5, [first.id]), 'duplicate')
  assert.equal(classifyScanClick(trial, first, 6, []), 'outside')
  assert.equal(classifyScanClick(trial, trial.targets[21], 15, []), 'outside')
  const distractor = trial.targets.find(target => target.kind !== 'vehicle' && Array.from({ length: 151 }, (_, index) => index / 10).some(time => isInScan(trial, target, time)))
  assert.ok(distractor)
  const distractorTime = Array.from({ length: 151 }, (_, index) => index / 10).find(time => isInScan(trial, distractor, time))
  assert.equal(classifyScanClick(trial, distractor, distractorTime, []), 'wrong')
  const late = trial.targets[19]
  assert.equal(isInScan(trial, late, 0), false)
  assert.equal(isInScan(trial, late, 12), true)
  for (const target of trial.targets.filter(item => item.kind === 'vehicle')) {
    assert.ok(Array.from({ length: 151 }, (_, index) => index / 10).some(time => isInScan(trial, target, time)))
    const window = trial.plannedWindows.find(item => item.targetId === target.id)
    assert.ok(window && window.enteredAtSeconds !== null && window.exitedAtSeconds !== null)
    assert.ok(window.enteredAtSeconds < window.exitedAtSeconds)
  }
  for (const time of [0, 2, 4, 6, 8, 10, 12, 14]) {
    assert.ok(trial.targets.filter(target => target.kind === 'vehicle' && isInScan(trial, target, time)).length >= 2)
  }
  assert.ok(trial.plannedWindows.filter(item => item.exitedAtSeconds > 1).length > trial.plannedWindows.filter(item => item.exitedAtSeconds > 10).length)
  for (let index = 0; index < trial.targets.length; index++) {
    for (let other = index + 1; other < trial.targets.length; other++) {
      assert.ok(Math.hypot(trial.targets[index].x - trial.targets[other].x, trial.targets[index].y - trial.targets[other].y) >= 27.9)
    }
  }
  const outcome = scanResult(trial, 1000, 1000, 3000, 9000, [
    { targetId: first.id, atMs: 1200, elapsedSeconds: .2, result: 'capture' },
    { targetId: first.id, atMs: 1300, elapsedSeconds: .3, result: 'duplicate' },
    { targetId: trial.targets[21].id, atMs: 1400, elapsedSeconds: .4, result: 'wrong' },
  ], trial.targets.map(target => ({ targetId: target.id, enteredAtMs: null, exitedAtMs: null, capturedAtMs: null, missedAtMs: null })))
  assert.deepEqual([outcome.capturedCount, outcome.wrongCount, outcome.missedCount], [1, 1, 19])
  assert.equal(outcome.firstValidClickAtMs, 1200)
  assert.equal(outcome.captureAccuracy, .05)
  const stats = statsForRecord({ participantId: '001', trialId: '1', stage: 'two', conditionId: 'C1', completedAt: '', status: '已完成', mainTaskResult: '', subTaskResult: '', attentionReturnResult: '', c1Radar: outcome })
  assert.equal(stats.subTriggered, 1)
  assert.equal(stats.subCorrect, 1)
  assert.equal(stats.subWrong, 1)
  assert.equal(stats.subMissed, 19)
  assert.equal(stats.subAccuracy, .05)
  const custom = createC1ScanTrial(9, { targetCount: 2, vehicleCount: 1, speed: 20, halfAngleDegrees: 30, radius: 100, durationSeconds: 6, positions: [{ x: 150, y: 280, kind: 'vehicle' }, { x: 180, y: 210, kind: 'facility' }] })
  assert.equal(custom.targets.length, 2)
  assert.equal(scanOrigin(custom, 2).y, custom.params.startY - 40)
  assert.equal(createC1ScanTrial(9, { targetCount: 8, vehicleCount: 3 }).targets.filter(target => target.kind === 'vehicle').length, 3)
  for (const vehicles of [18, 24]) {
    const configured = createC1ScanTrial(123, { targetCount: vehicles + 15, vehicleCount: vehicles })
    assert.equal(configured.targets.length, vehicles + 15)
    assert.equal(configured.targets.filter(target => target.kind === 'vehicle').length, vehicles)
    assert.ok(configured.targets.filter(target => target.kind === 'vehicle').every(target => configured.plannedWindows.find(window => window.targetId === target.id)?.enteredAtSeconds !== null))
  }
})

test('C2 retains detected targets while C1 expires them after the same scan pass', () => {
  const c1 = createC1ScanTrial(4321)
  const c2 = createC1ScanTrial(4321, { targetRetention: true })
  assert.deepEqual(c2.targets, c1.targets)
  assert.deepEqual(c2.plannedWindows, c1.plannedWindows)
  const target = c2.targets[1]
  const window = c2.plannedWindows.find(item => item.targetId === target.id)
  assert.ok(window && window.enteredAtSeconds !== null && window.exitedAtSeconds !== null)
  const afterExit = window.exitedAtSeconds + .1
  assert.ok(afterExit < 15)
  assert.equal(isInScan(c2, target, afterExit), false)
  assert.equal(isScanTargetEligible(c2, target, afterExit, new Set()), false)
  assert.equal(isScanTargetEligible(c2, target, afterExit, new Set([target.id])), true)
  assert.equal(classifyScanClick(c1, target, afterExit, [], new Set([target.id])), 'outside')
  assert.equal(classifyScanClick(c2, target, afterExit, [], new Set([target.id])), 'capture')
  assert.equal(classifyScanClick(c2, target, afterExit, [target.id], new Set([target.id])), 'duplicate')
  const late = c2.targets.at(-5)
  assert.ok(late)
  assert.equal(isScanTargetEligible(c2, late, 0, new Set()), false)
  const outcome = scanResult(c2, 1000, 1000, 1700, 16700, [
    { targetId: target.id, atMs: 9000, elapsedSeconds: afterExit, result: 'capture' },
  ], c2.targets.map(item => ({ targetId: item.id, enteredAtMs: item.id === target.id ? 2000 : null, exitedAtMs: null, capturedAtMs: item.id === target.id ? 9000 : null, missedAtMs: item.kind === 'vehicle' && item.id !== target.id ? 16700 : null })))
  assert.equal(outcome.capturedCount, 1)
  assert.equal(outcome.missedCount, c2.params.vehicleCount - 1)
  assert.equal(outcome.targetTimings.find(item => item.targetId === target.id)?.finalState, 'captured')
})

test('C3 shares C1 high-sensitivity scan material and records presentation without a cue', () => {
  const c1 = createC1ScanTrial(9876)
  const c3 = createC1ScanTrial(9876, { targetRetention: false })
  assert.deepEqual(c3, c1)
  const target = c3.targets[1]
  const window = c3.plannedWindows.find(item => item.targetId === target.id)
  assert.ok(window && window.exitedAtSeconds !== null)
  assert.equal(classifyScanClick(c3, target, window.exitedAtSeconds + .1, []), 'outside')
  const outcome = scanResult(c3, 1000, null, 1650, 16650, [], c3.targets.map(item => ({ targetId: item.id, enteredAtMs: null, exitedAtMs: null, capturedAtMs: null, missedAtMs: null })), 1650, true)
  assert.equal(outcome.cueAtMs, null)
  assert.equal(outcome.presentedAtMs, 1000)
  assert.equal(outcome.workspaceExpansionStartedAtMs, 1000)
  assert.equal(outcome.workspaceFullyPresentedAtMs, 1650)
  assert.equal(outcome.formalStartedAtMs - outcome.triggeredAtMs, 650)
  assert.equal(outcome.params.durationSeconds, 15)
  assert.equal(outcome.missedCount, outcome.params.vehicleCount)
})

test('C4 combines C2 target retention with C3 direct presentation and keeps a separate result', () => {
  const seed = 9876
  const c2 = createC1ScanTrial(seed, { targetRetention: true })
  const c4 = createC1ScanTrial(seed, { targetRetention: true })
  assert.deepEqual(c4, c2)
  const target = c4.targets[1]
  const window = c4.plannedWindows.find(item => item.targetId === target.id)
  assert.ok(window && window.exitedAtSeconds !== null)
  const afterExit = window.exitedAtSeconds + .1
  assert.equal(isInScan(c4, target, afterExit), false)
  assert.equal(classifyScanClick(c4, target, afterExit, [], new Set([target.id])), 'capture')
  const click = { targetId: target.id, atMs: 9000, elapsedSeconds: afterExit, result: 'capture' }
  const outcome = scanResult(c4, 1000, null, 1650, 16650, [click], c4.targets.map(item => ({ targetId: item.id, enteredAtMs: item.id === target.id ? 2000 : null, exitedAtMs: null, capturedAtMs: item.id === target.id ? 9000 : null, missedAtMs: null })), 1650, true)
  assert.equal(outcome.cueAtMs, null)
  assert.equal(outcome.workspaceExpansionStartedAtMs, 1000)
  assert.equal(outcome.workspaceFullyPresentedAtMs, 1650)
  assert.equal(outcome.params.durationSeconds, 15)
  assert.equal(outcome.capturedCount, 1)
  assert.equal(outcome.missedCount, outcome.vehicleTargetCount - 1)
  const record = (conditionId, completedAt) => ({ participantId: '001', stage: 'two', conditionId, completedAt, trialId: '1', status: '已完成', mainTaskResult: '', subTaskResult: '', attentionReturnResult: '' })
  const records = ['C1', 'C2', 'C3', 'C4'].reduce((items, conditionId) => upsertFormalRecord(items, record(conditionId, '2026-01-01')), [])
  assert.equal(records.length, 4)
  assert.equal(upsertFormalRecord(records, record('C4', '2026-01-02')).length, 4)
})

test('same MOT seed and parameters reproduce targets and trajectories', () => {
  const params = { ...defaultMotParams, seed: 12345 }
  const first = createMotEngine(params, 800, 480)
  const second = createMotEngine(params, 800, 480)
  assert.deepEqual(first.targets, second.targets)
  assert.equal(first.targets.filter(target => target.isTarget).length, params.targets)
  for (let frame = 0; frame < 600; frame++) {
    advanceMot(first, params, 800, 480, 1 / 60)
    advanceMot(second, params, 800, 480, 1 / 60)
  }
  assert.deepEqual(first.targets, second.targets)
  assert.ok(first.targets.every(target => target.x >= params.diameter / 2 && target.x <= 800 - params.diameter / 2 && target.y >= params.diameter / 2 && target.y <= 480 - params.diameter / 2))
  const focus = first.targets.filter(target => target.isTarget)
  const distractor = first.targets.find(target => !target.isTarget)
  assert.deepEqual(scoreMotSelection(first.targets, [focus[0].id, focus[1].id, distractor.id]), { correct: 2, wrong: 1, missed: 2, total: 4 })
})

test('question bank covers all difficulties and balances answer positions', () => {
  assert.ok(SubTaskQuestionBank.length >= 10)
  for (const difficulty of ['简单', '中等', '困难']) assert.ok(SubTaskQuestionBank.some(item => item.difficulty === difficulty))
  const counts = { A: 0, B: 0, C: 0 }
  for (const question of SubTaskQuestionBank) counts[question.correctAnswer]++
  assert.deepEqual(counts, { A: 4, B: 4, C: 4 })
  assert.equal(pickQuestions('中等', 5, false).length, 5)
})

test('N0 UAV task occurs inside uninterrupted MOT tracking', () => {
  assert.equal(N0_TIMING.highlightSeconds, 3)
  assert.ok(N0_TIMING.subTaskLatestSeconds + N0_TIMING.subTaskLimitSeconds < N0_TIMING.trackingSeconds)
  assert.ok(N0_TIMING.subTaskLatestSeconds + N0_TIMING.subTaskLimitSeconds < N0_TIMING.trackingSeconds - N0_TIMING.selectionWarningSeconds)
  assert.notEqual(n0TriggerAt(9001), n0TriggerAt(1234))
  assert.ok(n0TriggerAt(9001) >= N0_TIMING.subTaskEarliestSeconds && n0TriggerAt(9001) < N0_TIMING.subTaskLatestSeconds)
  const params = n0MotParams(9001)
  assert.equal(params.speed, 45)
  assert.equal(params.movement, '直线运动')
  const engine = createMotEngine(params, 700, 440)
  let beforeTask, afterTask
  const start = Math.floor(n0TriggerAt(9001) * 60)
  for (let frame = 0; frame < N0_TIMING.trackingSeconds * 60; frame++) {
    advanceMot(engine, params, 700, 440, 1 / 60)
    if (frame === start) beforeTask = engine.targets.map(target => [target.x, target.y])
    if (frame === start + N0_TIMING.subTaskLimitSeconds * 60) afterTask = engine.targets.map(target => [target.x, target.y])
  }
  assert.notDeepEqual(beforeTask, afterTask)
})

test('formal results keep the latest result per participant, stage and condition', () => {
  const record = (participantId, stage, support, completedAt) => ({ participantId, stage, support, completedAt, trialId: '001', status: '已完成', mainTaskResult: '', subTaskResult: '', attentionReturnResult: '' })
  const first = record('001', 'one', 'N0', '2026-01-01T00:00:00Z')
  const updated = record('001', 'one', 'N0', '2026-01-02T00:00:00Z')
  const otherCondition = record('001', 'one', 'N1', '2026-01-03T00:00:00Z')
  const otherParticipant = record('002', 'one', 'N0', '2026-01-04T00:00:00Z')
  const otherStage = record('001', 'two', 'N0', '2026-01-05T00:00:00Z')
  const records = [first, otherCondition, otherParticipant, otherStage].reduce(upsertFormalRecord, [])
  const replaced = upsertFormalRecord(records, updated)
  assert.equal(replaced.length, 4)
  assert.ok(replaced.includes(updated))
  assert.ok(!replaced.includes(first))
  assert.equal(latestUniqueRecords([updated, first, otherCondition]).length, 2)
  assert.equal(latestUniqueRecords([updated, first])[0], updated)
  const n2 = record('001', 'one', 'N2', '2026-01-08T00:00:00Z')
  assert.equal(upsertFormalRecord(replaced, n2).length, 5)
  const n5 = { ...record('001', 'one', 'N5', '2026-01-09T00:00:00Z'), supportName: '迁移前 + 回归期支持' }
  const newerN5 = { ...n5, completedAt: '2026-01-10T00:00:00Z' }
  const withN5 = upsertFormalRecord(replaced, n5)
  assert.equal(withN5.length, 5)
  assert.deepEqual(upsertFormalRecord(withN5, newerN5).find(item => item.support === 'N5'), newerN5)
  const direct = { ...record('001', 'two', '', '2026-01-06T00:00:00Z'), intervention: '直接介入' }
  const guided = { ...record('001', 'two', '', '2026-01-07T00:00:00Z'), intervention: '注意引导' }
  assert.equal(upsertFormalRecord([direct], guided).length, 2)
})

test('one participant session accumulates its conditions and tracks newly unexported results', () => {
  const record = (participantId, conditionId, completedAt) => ({ participantId, stage: 'two', conditionId, completedAt, trialId: '1', status: '已完成', mainTaskResult: '', subTaskResult: '', attentionReturnResult: '' })
  const c1 = record('01', 'C1', '2026-01-01')
  const c2 = record('01', 'C2', '2026-01-02')
  const otherParticipant = record('02', 'C1', '2026-01-03')
  const current = currentSessionRecords([c1, c2, otherParticipant], ' 01 ')
  assert.deepEqual(current, [c1, c2])
  assert.deepEqual(currentSessionRecords([c1, c2, otherParticipant], ''), [])
  const exported = new Set([c1, c2])
  assert.equal(hasUnexportedRecords(current, exported), false)
  const updatedC1 = record('01', 'C1', '2026-01-04')
  const replaced = upsertFormalRecord(current, updatedC1)
  assert.equal(replaced.length, 2)
  assert.equal(hasUnexportedRecords(replaced, exported), true)
  exported.add(updatedC1)
  assert.equal(hasUnexportedRecords(replaced, exported), false)
})

test('N0 statistics distinguish wrong answers and timed-out omissions', () => {
  const base = { n0Metrics: { main: { correct: 3, wrong: 1, missed: 1, total: 4 }, selectionSeconds: 4.8, subTask: { taskId: 'ST-01', answer: 'A', correctAnswer: 'A', responseSeconds: 3.2, timedOut: false } } }
  const answered = statsForRecord(base)
  assert.equal(answered.mainAccuracy, .75)
  assert.equal(answered.selectionSeconds, 4.8)
  assert.equal(answered.subTriggered, 1)
  assert.equal(answered.subCorrect, 1)
  assert.equal(answered.subAverageResponseSeconds, 3.2)
  const omitted = statsForRecord({ ...base, n0Metrics: { ...base.n0Metrics, subTask: { ...base.n0Metrics.subTask, answer: null, responseSeconds: null, timedOut: true } } })
  assert.equal(omitted.subMissed, 1)
  assert.equal(omitted.subAccuracy, 0)
  assert.equal(omitted.subMissRate, 1)
  assert.equal(omitted.subAverageResponseSeconds, null)
  const threeEvents = statsForRecord({ ...base, subTaskEvents: [
    { taskId: '1', answer: 'A', correctAnswer: 'A', responseSeconds: 2.4, timedOut: false },
    { taskId: '2', answer: 'B', correctAnswer: 'B', responseSeconds: 4, timedOut: false },
    { taskId: '3', answer: null, correctAnswer: 'C', responseSeconds: null, timedOut: true },
  ] })
  assert.equal(threeEvents.subTriggered, 3)
  assert.equal(threeEvents.subCorrect, 2)
  assert.equal(threeEvents.subWrong, 0)
  assert.equal(threeEvents.subMissed, 1)
  assert.equal(threeEvents.subAccuracy, 2 / 3)
  assert.equal(threeEvents.subMissRate, 1 / 3)
  assert.equal(threeEvents.subAverageResponseSeconds, 3.2)
})

test('N1 optional marking and UAV judgment fit within the unchanged MOT duration', () => {
  for (const [markingStartedAt, remaining] of [[8, 8], [16, 8], [23, 1]]) {
    const deadline = n1MarkingDeadlineSeconds(markingStartedAt, N0_TIMING.trackingSeconds, remaining)
    assert.ok(deadline <= N0_TIMING.trackingSeconds - remaining)
    assert.ok(deadline <= markingStartedAt + N1_TIMING.markingWindowSeconds)
    assert.ok(deadline >= markingStartedAt)
  }
  const metrics = { main: { correct: 3, wrong: 1, missed: 1, total: 4 }, selectionSeconds: 4.1, subTask: { taskId: 'ST-01', answer: 'B', correctAnswer: 'A', responseSeconds: 2.3, timedOut: false } }
  const stats = statsForRecord({ motMetrics: metrics })
  assert.equal(stats.mainAccuracy, .75)
  assert.equal(stats.subWrong, 1)
  assert.equal(stats.subAverageResponseSeconds, 2.3)
})

test('N1 target marks toggle and never exceed four', () => {
  let marks = []
  for (const id of [1, 2, 3, 4]) marks = toggleN1Marker(marks, id, 4)
  assert.deepEqual(marks, [1, 2, 3, 4])
  assert.deepEqual(toggleN1Marker(marks, 5, 4), marks)
  marks = toggleN1Marker(marks, 2, 4)
  assert.deepEqual(marks, [1, 3, 4])
  assert.deepEqual(toggleN1Marker(marks, 5, 4), [1, 3, 4, 5])
})

test('N3 records each full path without tracked-target hints and fades from four to six seconds', () => {
  const engine = createMotEngine(n0MotParams(43), 800, 480)
  const context = captureN3Context(engine.targets, 800, 480)
  assert.equal(context.targets.length, 10)
  assert.deepEqual(context.targets.map(target => target.id), engine.targets.map(target => target.id))
  assert.ok(context.targets.every(target => Number.isFinite(target.x) && Number.isFinite(target.y)))
  assert.ok(context.targets.every(target => !Object.hasOwn(target, 'isTarget') && target.path.length === 1))
  const capturedX = context.targets[0].x
  engine.targets[0].x += 20
  assert.equal(context.targets[0].x, capturedX)
  appendN3Frame(context, engine.targets, 800, 480)
  engine.targets[0].x += 10
  appendN3Frame(context, engine.targets, 800, 480, true)
  assert.ok(context.targets.every(target => target.path.length === 3 && target.end !== null))
  assert.equal(context.targets[0].path[0].x, capturedX)
  assert.equal(context.targets[0].path[1].x, capturedX + 20)
  assert.equal(context.targets[0].end.x, capturedX + 30)
  assert.equal(context.width / context.height, 800 / 480)
  assert.equal(N3_SAMPLE_SECONDS, .1)
  assert.equal(n3BridgeOpacity(0), 1)
  assert.equal(n3BridgeOpacity(N3_HOLD_SECONDS), 1)
  assert.equal(n3BridgeOpacity(5), .5)
  assert.equal(n3BridgeOpacity(N3_BRIDGE_SECONDS), 0)
})
