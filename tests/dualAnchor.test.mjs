import test from 'node:test'
import assert from 'node:assert/strict'
import { DUAL_ANCHOR_EXPERIMENT_ID, DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT, dualAnchorCondition, dualAnchorConditions, targetAnchorConfig } from '../src/formal/dualAnchorExperiment.ts'
import { attentionLoadRunProfile } from '../src/formal/attentionLoadExperiment.ts'
import { continuityRevisitRunProfile } from '../src/formal/continuityRevisitExperiment.ts'
import { advanceStabilityTrial, createStabilityTrial, pressStabilityKey, stabilityResult, startStabilityDisturbance, UAV_STABILITY_LOW } from '../src/formal/uavStabilityTrial.ts'
import { resultKey } from '../src/formal/resultRecords.ts'

test('the eight dual-anchor conditions keep their own IDs, strategy switches and UAV loads', () => {
  assert.deepEqual(dualAnchorConditions.map(({ id, supportStrategy, targetAnchor, eventAnchor, uavLoad }) => [id, supportStrategy, targetAnchor, eventAnchor, uavLoad]), [
    ['G01', 'none', false, false, 'low'],
    ['G02', 'target', true, false, 'low'],
    ['G03', 'event', false, true, 'low'],
    ['G04', 'dual', true, true, 'low'],
    ['G05', 'none', false, false, 'high'],
    ['G06', 'target', true, false, 'high'],
    ['G07', 'event', false, true, 'high'],
    ['G08', 'dual', true, true, 'high'],
  ])
  for (const condition of dualAnchorConditions) {
    assert.equal(condition.experimentId, DUAL_ANCHOR_EXPERIMENT_ID)
    assert.deepEqual(attentionLoadRunProfile(condition.reusedTaskCondition), attentionLoadRunProfile(condition.uavLoad === 'low' ? 'B-L' : 'B-H'))
    assert.equal(dualAnchorCondition(condition.id), condition)
    assert.equal(condition.eventAnchorScope, condition.eventAnchor ? 'mot-running' : 'uav-active')
  }
})

test('G05–G08 reuse their low-load strategy and the other experiment G06 high-load flight', () => {
  const source = continuityRevisitRunProfile('G06')
  assert.equal(source?.reusedTaskCondition, 'B-H')
  for (let index = 0; index < 4; index += 1) {
    const low = dualAnchorConditions[index]
    const high = dualAnchorConditions[index + 4]
    assert.deepEqual([high.supportStrategy, high.targetAnchor, high.eventAnchor], [low.supportStrategy, low.targetAnchor, low.eventAnchor])
    assert.equal(high.eventAnchorScope, low.eventAnchorScope)
    assert.equal(high.reusedTaskCondition, source.reusedTaskCondition)
    const flight = createStabilityTrial(2718, attentionLoadRunProfile(high.reusedTaskCondition).stabilityLoad)
    assert.equal(flight.loadLevel, 'high')
    assert.equal(flight.driftWindows.length, 5)
    assert.ok(flight.driftWindows.at(-1).endSeconds < UAV_STABILITY_LOW.disturbanceDurationSeconds)
  }
})

test('dual-anchor high flight adds occasional bounded drift without changing old high or low schedules', () => {
  const seed = 2
  const originalHigh = createStabilityTrial(seed, 'high')
  const originalLow = createStabilityTrial(seed, 'low')
  const enhancedHigh = createStabilityTrial(seed, 'high', DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT)
  const amplitudeOnly = createStabilityTrial(seed, 'high', { ...DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT, speedMultiplier: 1 })
  assert.equal(enhancedHigh.driftWindows.length, originalHigh.driftWindows.length)
  assert.deepEqual(enhancedHigh.driftWindows.map(({ startSeconds, endSeconds, direction }) => [startSeconds, endSeconds, direction]), originalHigh.driftWindows.map(({ startSeconds, endSeconds, direction }) => [startSeconds, endSeconds, direction]))
  assert.ok(enhancedHigh.driftWindows.some(window => window.isEnhancedDeviation))
  for (const [index, window] of enhancedHigh.driftWindows.entries()) {
    assert.equal(window.baseDriftStrength, originalHigh.driftWindows[index].strength)
    assert.equal(window.strength, window.baseDriftStrength * (window.isEnhancedDeviation ? DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT.multiplier : 1))
    assert.equal(window.speedMultiplier, window.isEnhancedDeviation ? DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT.speedMultiplier : 1)
    assert.equal(window.deviationType, window.isEnhancedDeviation ? 'enhanced' : 'normal')
  }
  assert.deepEqual(createStabilityTrial(seed, 'high').driftWindows, originalHigh.driftWindows)
  assert.deepEqual(createStabilityTrial(seed, 'low').driftWindows, originalLow.driftWindows)
  startStabilityDisturbance(enhancedHigh, 0)
  startStabilityDisturbance(amplitudeOnly, 0)
  for (let frame = 1; frame <= 1200; frame += 1) {
    advanceStabilityTrial(enhancedHigh, 1 / 60, frame * 1000 / 60)
    advanceStabilityTrial(amplitudeOnly, 1 / 60, frame * 1000 / 60)
    const active = enhancedHigh.driftWindows[enhancedHigh.activeDriftWindowIndex]
    if (active?.isEnhancedDeviation) assert.ok(Math.abs(enhancedHigh.deviation) <= DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT.maximumCorridorFraction + 1e-9)
  }
  assert.ok(enhancedHigh.driftWindows.every(window => window.triggeredAtMs !== undefined && window.endedAtMs !== undefined && window.observedPeakDeviation !== undefined && window.observedPeakSpeed !== undefined))
  assert.ok(enhancedHigh.driftWindows.some((window, index) => window.isEnhancedDeviation && window.observedPeakSpeed > amplitudeOnly.driftWindows[index].observedPeakSpeed))
  assert.deepEqual(enhancedHigh.driftWindows.map(window => [window.startSeconds, window.endSeconds]), originalHigh.driftWindows.map(window => [window.startSeconds, window.endSeconds]))
  assert.equal(stabilityResult(enhancedHigh).deviationEventCounts.enhanced, enhancedHigh.driftWindows.filter(window => window.isEnhancedDeviation).length)
  assert.equal(stabilityResult(originalHigh).deviationEventCounts, undefined)
  assert.equal(enhancedHigh.elapsedSeconds, UAV_STABILITY_LOW.disturbanceDurationSeconds)

  const corrected = createStabilityTrial(seed, 'high', DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT)
  startStabilityDisturbance(corrected, 0)
  for (let frame = 1; frame <= 390; frame += 1) advanceStabilityTrial(corrected, 1 / 60, frame * 1000 / 60)
  const beforeCorrection = corrected.deviation
  pressStabilityKey(corrected, beforeCorrection > 0 ? 'A' : 'D', 6510)
  assert.ok(Math.abs(corrected.deviation) < Math.abs(beforeCorrection))
  assert.ok(Math.abs(Math.abs(corrected.deviation - beforeCorrection) - UAV_STABILITY_LOW.correctionPositionStep) < 1e-10)
})

test('same-numbered experiments remain isolated from the optional legacy anchor renderer', () => {
  assert.equal(targetAnchorConfig.activation, 'uav-trigger')
  assert.equal(targetAnchorConfig.renderer, null)
  const base = { participantId: 'P01', conditionId: 'G01', trialId: '001' }
  const dual = { ...base, stage: 'dual-anchor', dualAnchorData: { experimentId: DUAL_ANCHOR_EXPERIMENT_ID } }
  assert.notEqual(resultKey(dual), resultKey({ ...base, stage: 'continuity-revisit' }))
  assert.notEqual(resultKey(dual), resultKey({ ...base, stage: 'dual-anchor', trialId: '002' }))
})
