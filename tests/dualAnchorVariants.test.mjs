import { inspectGuardScene, inspectTargetDistribution, validateGuardAudit } from '../scripts/auditDualAnchorGuardOccupancy.mjs'
import { baselineConfig, dispersionIssues, inspectDispersion } from '../scripts/auditDualAnchorTargetDispersion.mjs'
import { convergenceBaseline, verifyConvergenceRevision } from '../scripts/auditDualAnchorConvergence.mjs'
import { clusters, sceneAClusterBaseline } from '../scripts/refineDualAnchorSceneAClusters.mjs'
import { globalBalance, globalBaseline } from '../scripts/auditDualAnchorGlobalBalance.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { DUAL_ANCHOR_MARK_LOCK_TRACKING_SECONDS, dualAnchorClassificationConfig, dualAnchorRunConfig, dualAnchorRunConfigs, dualAnchorConfigHash, advanceFixedDualAnchorMot, createDualAnchorStabilityTrial, validateDualAnchorRunConfig } from '../src/formal/dualAnchorRunConfig.ts'
import { advanceG03EventAnchor, createG03EventAnchorState } from '../src/formal/dualAnchorG03.ts'
import { classifyGuardClick, createGuardClassification, guardClassificationMetrics, guardClassificationTiming } from '../src/formal/guardClassification.ts'
import { isInGuardZone } from '../src/formal/attentionLoadGuardZones.ts'
import { availableDualAnchorTrialId, nextDualAnchorBCondition } from '../src/formal/dualAnchorResults.ts'
import { DUAL_ANCHOR_EXPERIMENT_ID, dualAnchorBOrder, dualAnchorConditions } from '../src/formal/dualAnchorExperiment.ts'
import { advanceStabilityTo, pauseStabilityClock, pressStabilityKey, resumeStabilityClock, stabilityReading, stabilityResult, stabilityTimeDisplay, startStabilityDisturbance } from '../src/formal/uavStabilityTrial.ts'

test('A/B pairs retain the same timings, guards, controls, identities and all five actual entry and exit frames', () => {
  const hashes = new Set()
  for (const [id, original] of Object.entries(dualAnchorRunConfigs)) {
    const variant = dualAnchorRunConfig(id, 'B')
    assert.equal(dualAnchorRunConfig(id, 'A'), original)
    assert.equal(dualAnchorRunConfig(id, 'B'), variant)
    assert.deepEqual(validateDualAnchorRunConfig(variant), [])
    for (const key of ['base', 'uavDriftScript', 'uavParameters', 'uavStartSeconds', 'uavEndSeconds', 'uavLoad', 'targetAnchor', 'eventAnchor']) assert.equal(variant[key], original[key])
    assert.notEqual(dualAnchorConfigHash(variant), dualAnchorConfigHash(original))
    for (const config of [original, variant]) {
      assert.ok(!hashes.has(config.trajectoryFingerprint))
      hashes.add(config.trajectoryFingerprint)
      const engine = { step: 0, targets: config.motBalls.map(({ path, ...ball }) => ball), random: () => { throw new Error('unexpected random path') } }
      const active = new Map(), events = []
      let traveled = 0, fastestFrame = 0
      for (let frame = 1; frame <= config.motScene.frames; frame++) {
        const previous = engine.targets.map(({ x, y }) => ({ x, y }))
        advanceFixedDualAnchorMot(engine, config)
        for (const ball of engine.targets) {
          const distance = Math.hypot(ball.x - previous[ball.id].x, ball.y - previous[ball.id].y)
          traveled += distance
          fastestFrame = Math.max(fastestFrame, distance)
          assert.ok(ball.x >= 12 && ball.x <= 748 && ball.y >= 12 && ball.y <= 388)
          for (const zone of config.base.guardZones) {
            const key = ball.id + '/' + zone.id
            const within = isInGuardZone(ball, 760, 400, [zone])
            if (within && !active.has(key)) {
              const event = { ballId: ball.id, zoneId: zone.id, enteredAtSeconds: +(frame / 60).toFixed(3), exitedAtSeconds: null }
              active.set(key, event)
              events.push(event)
            } else if (!within && active.has(key)) {
              active.get(key).exitedAtSeconds = +(frame / 60).toFixed(3)
              active.delete(key)
            }
          }
        }
        assert.ok(active.size <= 1, id)
      }
      assert.ok(fastestFrame < 2.1, id + ' max movement')
      assert.ok(Math.abs(traveled / 320 - config.motScene.speed) < 2, id + ' mean speed')
      assert.deepEqual(events, original.guardEvents.map(({ ballId, zoneId, enteredAtSeconds, exitedAtSeconds }) => ({ ballId, zoneId, enteredAtSeconds, exitedAtSeconds })))
      assert.equal(events.length, 5)
      assert.equal(events.filter(event => config.motBalls[event.ballId].isTarget).length, 1)
    }
    assert.ok(variant.motBalls.every((ball, i) => ball.isTarget === original.motBalls[i].isTarget &&
      (ball.x !== original.motBalls[i].x || ball.y !== original.motBalls[i].y) &&
      (ball.path.at(-2) !== original.motBalls[i].path.at(-2) || ball.path.at(-1) !== original.motBalls[i].path.at(-1))))
  }
})

test('all 16 classification scenes traverse guard interiors after lock and keep the original identities', async () => {
  const reloaded = await import('../src/formal/dualAnchorRunConfig.ts?guard-timing-refresh')
  const counts = { G01: [2, 3], G02: [2, 3], G03: [3, 2], G04: [2, 3], G05: [3, 2], G06: [3, 2], G07: [3, 2], G08: [3, 2] }
  const hashes = new Set(), trajectories = new Set()
  for (const [id, expected] of Object.entries(counts)) {
    for (const [index, version] of ['A', 'B'].entries()) {
      const config = dualAnchorClassificationConfig(id, version)
      const legacy = dualAnchorRunConfig(id, version)
      assert.equal(dualAnchorClassificationConfig(id, version), config)
      const afterRefresh = reloaded.dualAnchorClassificationConfig(id, version)
      assert.equal(afterRefresh.sceneHash, config.sceneHash)
      assert.deepEqual(afterRefresh.motBalls.map(ball => ball.path), config.motBalls.map(ball => ball.path))
      assert.deepEqual(validateDualAnchorRunConfig(config), [])
      assert.equal(config.motBalls.filter(ball => ball.isTarget).length, 4)
      assert.equal(config.guardEvents.filter(event => event.ballType === 'target').length, expected[index])
      assert.deepEqual(config.guardEvents.map(({ ballId, zoneId }) => [ballId, zoneId]), legacy.guardEvents.map(({ ballId, zoneId }) => [ballId, zoneId]))
      assert.notEqual(config.trajectoryFingerprint, legacy.trajectoryFingerprint)
      assert.ok(!trajectories.has(config.trajectoryFingerprint))
      trajectories.add(config.trajectoryFingerprint)
      const { width, height } = config.motFieldSize
      const { fps, frames } = config.motScene
      const radius = 12
      const lockFrame = DUAL_ANCHOR_MARK_LOCK_TRACKING_SECONDS * fps
      const warnings = createG03EventAnchorState()
      const visits = []
      const open = new Map()
      const paths = config.motBalls
      const scheduled = new Set(config.guardEvents.map(event => event.ballId))
      // In each viewport the ellipse's smaller semiaxis gives a conservative
      // Euclidean bound on distance to its edge in screen pixels.
      const viewports = [[width, height], [560, 390], [1037, 762]]
      const marginAt = (ball, zone, w, h) => {
        const scaled = Math.hypot((ball.x / width - zone.x) / zone.radiusX, (ball.y / height - zone.y) / zone.radiusY)
        return (scaled - 1) * Math.min(w * zone.radiusX, h * zone.radiusY)
      }
      for (let frame = 0; frame <= frames; frame++) {
        const balls = paths.map(({ id, isTarget, path }) => ({ id, isTarget, x: path[frame * 2], y: path[frame * 2 + 1] }))
        if (frame > 0) for (const ball of balls) {
          const previous = paths[ball.id].path
          assert.ok(Math.hypot(ball.x - previous[frame * 2 - 2], ball.y - previous[frame * 2 - 1]) * fps <= 40)
        }
        if (frame <= lockFrame) assert.deepEqual(advanceG03EventAnchor(warnings, balls, config.base.guardZones, width, height, radius, frame * 1000 / fps), [], id + version)
        const insideNow = new Set()
        for (const ball of balls) for (const zone of config.base.guardZones) {
          if (!scheduled.has(ball.id)) {
            for (const [w, h] of viewports) assert.ok(marginAt(ball, zone, w, h) >= radius + 3, id + version + ' non-event clearance')
          }
          if (!isInGuardZone(ball, width, height, [zone])) continue
          const key = ball.id + '/' + zone.id
          insideNow.add(key)
          if (!open.has(key)) {
            const visit = { ballId: ball.id, zoneId: zone.id, start: frame, end: null, full: 0 }
            visits.push(visit)
            open.set(key, visit)
          }
          if (viewports.every(([w, h]) => marginAt(ball, zone, w, h) <= -(radius + 3))) open.get(key).full++
        }
        for (const [key, visit] of open) if (!insideNow.has(key)) { visit.end = frame; open.delete(key) }
        assert.ok(insideNow.size <= 1, id + version)
      }
      assert.equal(open.size, 0)
      assert.equal(visits.length, 5)
      const classification = createGuardClassification(config.guardEvents, config.motHighlightSeconds, config.base.motFinalSelectionSeconds, fps)
      const metrics = guardClassificationMetrics(classification.events)
      assert.equal(metrics.guard_event_count, 5)
      assert.equal(metrics.guard_target_count, expected[index])
      assert.equal(metrics.guard_other_count, 5 - expected[index])
      assert.equal(config.eventAnchor, ['G03', 'G04', 'G07', 'G08'].includes(id))
      assert.ok(config.motBalls.every(ball => !ball.isTarget || ball.x <= 210 || ball.x >= 550 || ball.y >= 85))
      for (const [i, visit] of visits.entries()) {
        const event = config.guardEvents[i]
        const detail = classification.events[i]
        assert.equal(visit.ballId, event.ballId)
        assert.equal(visit.zoneId, event.zoneId)
        assert.equal(visit.start, Math.round(event.enteredAtSeconds * fps))
        assert.equal(visit.end, Math.round(event.exitedAtSeconds * fps))
        assert.ok(visit.start > lockFrame)
        assert.ok(visit.end - visit.start >= 1.5 * fps)
        assert.ok(visit.full >= fps)
        if (i > 0) assert.ok(visit.start - visits[i - 1].end >= 2 * fps)
        const path = paths[visit.ballId].path
        for (let f = visit.start; f < visit.end; f++) {
          const speed = Math.hypot(path[2 * f + 2] - path[2 * f], path[2 * f + 3] - path[2 * f + 1]) * fps
          assert.ok(Math.abs(speed - config.motScene.speed) < .1)
        }
        const correct = detail.isTarget ? 'right' : 'left'
        assert.equal(classifyGuardClick(classification, detail.ballId, correct, detail.entryTimeMs - 1), null)
        assert.equal(classifyGuardClick(classification, detail.ballId, correct === 'left' ? 'right' : 'left', detail.entryTimeMs + 100), false)
        assert.equal(classifyGuardClick(classification, detail.ballId, correct, detail.entryTimeMs + 400), true)
        assert.ok(Math.abs(guardClassificationTiming(detail).correctResponseSeconds - .4) < 1e-9)
      }
      assert.equal(warnings.visits.length, 0)
      assert.equal(config.uavDriftScript, dualAnchorClassificationConfig(id, version === 'A' ? 'B' : 'A').uavDriftScript)
      assert.ok(!hashes.has(config.sceneHash))
      hashes.add(config.sceneHash)
    }
  }
})

test('scene choice accepts A→B and B→A, assigns T01/T02 separately and protects the completed B scene', () => {
  for (const versions of [['A', 'B'], ['B', 'A']]) {
    const records = []
    for (const conditionId of Object.keys(dualAnchorRunConfigs)) {
      for (const [index, sceneVersion] of versions.entries()) {
        const trialId = availableDualAnchorTrialId(records, 'P01', conditionId, sceneVersion)
        assert.equal(trialId, index === 0 ? 'T01' : 'T02')
        records.push({ participantId: 'P01', conditionId, trialId, sceneVersion,
          stage: 'dual-anchor', experimentId: DUAL_ANCHOR_EXPERIMENT_ID, status: '已完成' })
        assert.equal(availableDualAnchorTrialId(records, 'P01', conditionId, sceneVersion), sceneVersion === 'B' ? null : index === 0 ? 'T02' : 'T03')
      }
      assert.equal(availableDualAnchorTrialId(records, 'P02', conditionId, 'B'), 'T01')
    }
    assert.equal(records.length, 16)
    assert.equal(new Set(records.map(record => record.conditionId + '/' + record.trialId)).size, 16)
  }
})

test('A can be repeated before and after B with distinct trial IDs', () => {
  const records = []
  const complete = sceneVersion => {
    const trialId = availableDualAnchorTrialId(records, 'P1', 'G01', sceneVersion)
    records.push({ participantId: 'P1', conditionId: 'G01', trialId, sceneVersion,
      stage: 'dual-anchor', experimentId: DUAL_ANCHOR_EXPERIMENT_ID, status: '已完成' })
    return trialId
  }
  assert.deepEqual(['A', 'A', 'B', 'A', 'A'].map(complete), ['T01', 'T02', 'T03', 'T04', 'T05'])
  assert.equal(availableDualAnchorTrialId(records, 'P1', 'G01', 'B'), null)
  assert.equal(availableDualAnchorTrialId(records, 'P1', 'G02', 'A'), 'T01')
})

test('B card order and next available condition share the same sequence', () => {
  assert.deepEqual(dualAnchorBOrder, ['G03', 'G06', 'G08', 'G01', 'G07', 'G04', 'G02', 'G05'])
  assert.deepEqual(dualAnchorConditions.map(condition => condition.id), ['G01', 'G02', 'G03', 'G04', 'G05', 'G06', 'G07', 'G08'])
  for (const [index, id] of dualAnchorBOrder.entries()) {
    assert.equal(nextDualAnchorBCondition([], 'P1', id), dualAnchorBOrder[index + 1])
    assert.equal(dualAnchorClassificationConfig(id, 'B').conditionId, id)
    assert.equal(availableDualAnchorTrialId([], 'P1', id, 'B'), 'T01')
  }
  const done = { participantId: 'P1', conditionId: 'G06', trialId: 'T01', sceneVersion: 'B', stage: 'dual-anchor', experimentId: DUAL_ANCHOR_EXPERIMENT_ID, status: '已完成' }
  assert.equal(nextDualAnchorBCondition([done], 'P1', 'G03'), 'G08')
  assert.equal(nextDualAnchorBCondition([done], 'P2', 'G03'), 'G06')
})

test('no-click formal playback has five exclusive visits separated by two seconds, including inter-frame crossings', () => {
  for (let n = 1; n <= 8; n++) for (const variant of ['A', 'B']) {
    const id = 'G0' + n, config = dualAnchorClassificationConfig(id, variant)
    const audit = inspectGuardScene(config)
    assert.deepEqual(validateGuardAudit(config, audit), [], id + variant)
    const engine = { targets: config.motBalls.map(ball => ({ ...ball })), step: 0, random: () => { throw Error('Unexpected randomness') } }
    for (let frame = 1; frame <= config.motScene.frames; frame++) {
      advanceFixedDualAnchorMot(engine, config)
      assert.equal(engine.targets.filter(ball => isInGuardZone(ball, 760, 400, config.base.guardZones)).length <= 1, true, id + variant)
    }
    assert.equal(config.motHighlightSeconds, 3)
    assert.equal(DUAL_ANCHOR_MARK_LOCK_TRACKING_SECONDS + 3, 12)
    assert.equal(config.base.motFinalSelectionSeconds + 3, 45)
    assert.equal(config.uavStartSeconds + 3, 15)
    assert.equal(config.uavEndSeconds + 3, 43)
    assert.equal(config.base.uavDurationSeconds, 28)
    assert.ok(audit.actualEvents.every(event => event.enteredAtSeconds > 15 && event.exitedAtSeconds < 43))
    const gaps = audit.actualEvents.slice(1).map(event => event.gapAfterPreviousSeconds)
    assert.ok(Math.max(...gaps) - Math.min(...gaps) > .3)
    const spatial = inspectTargetDistribution(config)
    assert.ok(spatial.initialMinimumPairDistance >= 65)
    assert.ok(spatial.longestPackedSeconds <= 3)
  }
})

test('persistent guard and corner clustering is corrected only in the affected fixed scenes', () => {
  const affected = []
  for (const { id } of dualAnchorConditions) for (const version of ['A', 'B']) {
    const config = convergenceBaseline(dualAnchorClassificationConfig(id, version), id + version)
    const previous = baselineConfig(config, id + version)
    const changed = config.motBalls.filter((ball, index) => !ball.path.every((x, i) => x === previous.motBalls[index].path[i]))
    const before = inspectDispersion(previous), after = inspectDispersion(config)
    assert.deepEqual(dispersionIssues(after), [], id + version)
    assert.equal(changed.length, dispersionIssues(before).length ? 1 : 0, id + version)
    assert.ok(after.targetClosePairs <= before.targetClosePairs + 1e-9, id + version)
    if (changed.length) {
      assert.ok(changed[0].isTarget)
      affected.push([id + version, changed[0].id + 1])
    }
  }
  assert.deepEqual(affected, [['G04A', 9], ['G04B', 4], ['G05A', 9], ['G06A', 3], ['G07B', 9]])
})

test('direction audit detects prolonged approaches and orbiting, and only affected non-event paths are replaced', () => {
  const detected = []
  for (const { id } of dualAnchorConditions) for (const version of ['A', 'B']) {
    const active = dualAnchorClassificationConfig(id, version)
    const config = version === 'B' ? globalBaseline(active) : active
    const hasSceneARepair = version === 'A' && ['G03', 'G04', 'G05', 'G08'].includes(id)
    const before = convergenceBaseline(config, id + version)
    const audit = verifyConvergenceRevision(config, before, { allowEventPathEdits: hasSceneARepair, allowAdditionalRepairs: hasSceneARepair })
    assert.deepEqual(audit.errors, [], id + version)
    assert.equal(Boolean(audit.changed.length), Boolean(audit.before.episodes.length) || hasSceneARepair, id + version)
    if (version === 'A' && ['G03', 'G04'].includes(id)) {
      assert.ok(clusters(before, 1).length > 0)
      assert.deepEqual(clusters(config, 1), [])
    }
    if (audit.before.episodes.length) detected.push(id + version)
  }
  assert.deepEqual(detected, ['G06A', 'G06B', 'G08A', 'G08B'])
})

test('only B scenes with sustained global imbalance receive new fixed paths', () => {
  const changed = []
  for (const { id } of dualAnchorConditions) {
    const a = dualAnchorClassificationConfig(id, 'A'), b = dualAnchorClassificationConfig(id, 'B')
    const prior = globalBaseline(b)
    assert.doesNotMatch(a.sceneVersion, /-scene-b-global-1$/)
    assert.notEqual(a.trajectoryFingerprint, b.trajectoryFingerprint)
    assert.deepEqual(globalBalance(b, 1).flags, [], id)
    const edits = b.motBalls.filter((ball, i) => !ball.path.every((x, frame) => x === prior.motBalls[i].path[frame]))
    assert.equal(Boolean(edits.length), Boolean(globalBalance(prior, 1).flags.length), id)
    if (edits.length) changed.push(id)
  }
  assert.deepEqual(changed, ['G01', 'G02', 'G04', 'G08'])
})
test('wider and longer-lived cluster detection covers the reported Scene A conditions', () => {
  for (const id of ['G04', 'G05', 'G08']) {
    const config = dualAnchorClassificationConfig(id, 'A')
    const prior = sceneAClusterBaseline(config, true)
    assert.ok(clusters(prior, 1, true).length > 0, id)
    for (const viewport of [config.motScene.fieldSize, { width: 560, height: 390 }, { width: 1037, height: 762 }]) {
      assert.deepEqual(clusters(config, 1, true, viewport), [], id + ' ' + viewport.width)
    }
    const { fps } = config.motScene
    for (const event of config.guardEvents) {
      const start = Math.floor(event.warningAtSeconds * fps) * 2
      const end = (Math.ceil(event.exitedAtSeconds * fps) + 1) * 2
      assert.deepEqual(config.motBalls[event.ballId].path.subarray(start, end), prior.motBalls[event.ballId].path.subarray(start, end), id + ' ' + event.id)
    }
    assert.doesNotMatch(dualAnchorClassificationConfig(id, 'B').sceneVersion, /-scene-a-broad-1$/)
  }
})

test('formal flight measures all 28 effective seconds and preserves three low-load perturbations', () => {
  for (const condition of dualAnchorConditions) {
    const config = dualAnchorClassificationConfig(condition.id, 'B')
    const trial = createDualAnchorStabilityTrial(config)
    const start = 15000
    startStabilityDisturbance(trial, start)
    assert.equal(stabilityTimeDisplay(trial).remainingLabel, '28.0')
    assert.equal(stabilityTimeDisplay(trial).progressPercent, 0)
    advanceStabilityTo(trial, start + 7000)
    pauseStabilityClock(trial, start + 7000)
    advanceStabilityTo(trial, start + 9000)
    assert.equal(stabilityTimeDisplay(trial).remainingLabel, '21.0')
    resumeStabilityClock(trial, start + 9000)
    advanceStabilityTo(trial, start + 30000)
    const result = stabilityResult(trial)
    assert.equal(trial.phase, 'recovered')
    assert.equal(result.durationSeconds, 28)
    assert.ok(Math.abs(result.endedAtMs - 45000) < .001)
    assert.equal(stabilityTimeDisplay(trial).progressPercent, 100)
    assert.ok(Math.abs(result.safeLaneRate + result.deviationRate - 100) < 1e-8)
    assert.equal(result.driftWindows.length, condition.uavLoad === 'low' ? 3 : 5)
    assert.ok(result.driftWindows.every(window => window.triggeredAtMs !== undefined && window.endedAtMs !== undefined))
    if (condition.uavLoad === 'low') {
      config.uavDriftScript.forEach((window, index) => {
        const old = dualAnchorRunConfig(condition.id).uavDriftScript[index]
        assert.deepEqual([window.direction, window.strength, window.speedMultiplier], [old.direction, old.strength, old.speedMultiplier])
        assert.ok(Math.abs((window.endSeconds - window.startSeconds) - (old.endSeconds - old.startSeconds)) < 1e-8)
      })
    }
  }
})

function fly(config, input) {
  const trial = createDualAnchorStabilityTrial(config)
  startStabilityDisturbance(trial, 0)
  let nextCorrection = 0, outsideSince = null, stateAfterTap
  for (let frame = 1; frame <= config.base.uavDurationSeconds * 60; frame++) {
    const atMs = frame * 1000 / 60
    advanceStabilityTo(trial, atMs, frame / 60)
    const state = stabilityReading(trial).state
    outsideSince = state === 'SAFE' ? null : outsideSince ?? atMs
    const correction = input === 'repeated' && outsideSince !== null && atMs - outsideSince >= 250 && atMs >= nextCorrection
    if (correction || input === 'one tap' && frame === 228) {
      pressStabilityKey(trial, trial.deviation > 0 ? 'A' : 'D', atMs)
      nextCorrection = atMs + 470
    }
    if (frame === 258) stateAfterTap = stabilityReading(trial).state
  }
  const result = stabilityResult(trial)
  return { ...result, stateAfterTap, peakSpeed: Math.max(...result.driftWindows.map(window => window.observedPeakSpeed)),
    recoverySeconds: result.boundaryEvents.find(event => event.returnedGreenAtMs !== null)?.returnedGreenAtMs / 1000 - result.boundaryEvents[0]?.leftGreenAtMs / 1000 }
}

test('stronger high-load drift requires sustained correction while remaining controllable', () => {
  const lowConfig = dualAnchorClassificationConfig('G01')
  const highConfig = dualAnchorClassificationConfig('G05')
  const oldHigh = fly(dualAnchorRunConfig('G05'), 'none')
  const low = fly(lowConfig, 'none'), high = fly(highConfig, 'none')
  assert.ok(high.maximumDeviation > low.maximumDeviation)
  assert.ok(high.peakSpeed > low.peakSpeed * 2 && high.peakSpeed > oldHigh.peakSpeed * 1.4)
  assert.ok(high.safeLaneRate < low.safeLaneRate && high.dangerZoneRate > oldHigh.dangerZoneRate)
  const lowCorrected = fly(lowConfig, 'repeated'), highCorrected = fly(highConfig, 'repeated')
  const tap = fly(highConfig, 'one tap')
  console.log('UAV no input / repeated correction', [low, high, oldHigh, lowCorrected, highCorrected, tap].map(flight => ({
    peakDeviation: flight.maximumDeviation, peakSpeed: flight.peakSpeed, safePct: flight.safeLaneRate,
    dangerPct: flight.dangerZoneRate, presses: flight.totalPressCount, recoverySeconds: flight.recoverySeconds,
  })))
  assert.ok(highCorrected.totalPressCount > lowCorrected.totalPressCount)
  assert.ok(highCorrected.safeLaneRate > 75 && highCorrected.dangerZoneRate < 5)
  assert.equal(tap.totalPressCount, 1)
  assert.notEqual(tap.stateAfterTap, 'SAFE')
  assert.ok(tap.recoverySeconds > highCorrected.recoverySeconds)
})
