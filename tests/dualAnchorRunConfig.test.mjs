import test from 'node:test'
import assert from 'node:assert/strict'
import { dualAnchorConditions } from '../src/formal/dualAnchorExperiment.ts'
import { advanceFixedDualAnchorMot, dualAnchorConfigHash, dualAnchorRunConfig, dualAnchorRunConfigError, dualAnchorRunConfigs, dualAnchorRoundOneConfigs, dualAnchorFixed4Configs, validateDualAnchorRunConfig } from '../src/formal/dualAnchorRunConfig.ts'
import { isInGuardZone } from '../src/formal/attentionLoadGuardZones.ts'
import { motDisplayPosition, motLogicalPosition } from '../src/formal/dualAnchorViewport.ts'

test('all eight conditions have independent locked MOT scenes and unchanged strategy and UAV load', () => {
  assert.equal(Object.keys(dualAnchorRunConfigs).length, 8)
  const base = dualAnchorRunConfig('G01')
  const sceneHashes = new Set(), versions = new Set(), trajectoryFingerprints = new Set()
  for (const condition of dualAnchorConditions) {
    const config = dualAnchorRunConfig(condition.id)
    assert.equal(config.conditionId, condition.id)
    assert.equal(config.strategy, condition.supportStrategy)
    assert.equal(config.targetAnchor, condition.targetAnchor)
    assert.equal(config.eventAnchor, condition.eventAnchor)
    assert.equal(config.uavLoad, condition.uavLoad)
    assert.equal(config.base, base.base)
    assert.equal(config.motScene.id, condition.id)
    assert.equal(config.uavDeviationGlow, false)
    assert.equal(config.reducedUavRiskGlow, true)
    if (config.uavLoad === 'high') assert.equal(config.uavDriftScript, dualAnchorFixed4Configs[condition.id].uavDriftScript)
    else assert.equal(config.uavDriftScript, base.uavDriftScript)
    assert.deepEqual(config.memoryTargetPosition, dualAnchorRoundOneConfigs[condition.id].memoryTargetPosition)
    assert.equal(config.motScene.balls, config.motBalls)
    assert.equal(config.motScene.events, config.guardEvents)
    assert.equal(config.motBalls, dualAnchorRoundOneConfigs[condition.id].motBalls)
    assert.equal(config.guardEvents, dualAnchorRoundOneConfigs[condition.id].guardEvents)
    assert.equal(config.motHighlightSeconds, 3)
    assert.equal(config.base.motFinalSelectionSeconds, 32)
    assert.equal(config.base.uavDurationSeconds, 20)
    assert.equal(config.sceneVersion, 'mot-scene-2')
    assert.equal(config.version, `${condition.id}-fixed-5`)
    sceneHashes.add(config.sceneHash); versions.add(config.version); trajectoryFingerprints.add(config.trajectoryFingerprint)
    assert.deepEqual(config.motFieldSize, { width: 760, height: 400 })
    assert.equal(config.motBalls.length, 10)
    assert.equal(config.motBalls.filter(ball => ball.isTarget).length, 4)
    assert.equal(config.uavStartSeconds, 9)
    assert.equal(config.uavEndSeconds, 29)
    assert.equal(config.locked, true)
    assert.equal(config.stimulusLoaderReady, true)
    assert.deepEqual(validateDualAnchorRunConfig(config), [])
    assert.equal(dualAnchorRunConfigError(condition.id), null)
    assert.equal(dualAnchorConfigHash(config), dualAnchorConfigHash(dualAnchorRunConfig(condition.id)))
  }
  assert.equal(sceneHashes.size, 8)
  assert.equal(versions.size, 8)
  assert.equal(trajectoryFingerprints.size, 8)
  assert.equal(base.uavDriftScript.length, 3)
  assert.equal(dualAnchorFixed4Configs.G01.uavDriftScript.length, 1)
  assert.equal(dualAnchorRunConfig('G05').uavDriftScript.length, 5)
  assert.equal(dualAnchorRunConfig('G02').uavDriftScript, base.uavDriftScript)
  assert.equal(dualAnchorRunConfig('G06').uavDriftScript, dualAnchorRunConfig('G05').uavDriftScript)
  assert.notEqual(dualAnchorConfigHash(base), dualAnchorConfigHash(dualAnchorRunConfig('G02')))
  assert.deepEqual(validateDualAnchorRunConfig(null), ['实验条件配置不存在'])
})

test('every saved MOT path produces the five declared, mutually exclusive zone entries', () => {
  for (const condition of dualAnchorConditions) {
    const config = dualAnchorRunConfig(condition.id)
    const engine = { targets: config.motBalls.map(({ id, x, y, vx, vy, isTarget }) => ({ id, x, y, vx, vy, isTarget })), random: () => .5, step: 0 }
    const inside = new Set(), entries = []
    for (const ball of engine.targets) assert.equal(isInGuardZone(ball, 760, 400, config.base.guardZones), false)
    for (let frame = 1; frame <= config.base.motFinalSelectionSeconds * config.motFramesPerSecond; frame++) {
      advanceFixedDualAnchorMot(engine, config)
      const next = new Set()
      for (const ball of engine.targets) for (const zone of config.base.guardZones) {
        const key = `${ball.id}:${zone.id}`
        if (!isInGuardZone(ball, 760, 400, [zone])) continue
        next.add(key)
        if (!inside.has(key)) entries.push({ ballId: ball.id, zoneId: zone.id, at: frame / 60, isTarget: ball.isTarget })
      }
      inside.clear(); for (const key of next) inside.add(key)
      assert.ok(inside.size <= 1, `${condition.id} simultaneous entries at frame ${frame}`)
    }
    assert.equal(entries.length, 5, condition.id)
    assert.equal(new Set(entries.map(entry => entry.ballId)).size, 5, condition.id)
    assert.equal(entries.filter(entry => entry.isTarget).length, 1, condition.id)
    for (let index = 0; index < entries.length; index++) {
      assert.equal(entries[index].ballId, config.guardEvents[index].ballId)
      assert.equal(entries[index].zoneId, config.guardEvents[index].zoneId)
      assert.ok(Math.abs(entries[index].at - config.guardEvents[index].enteredAtSeconds) < .002)
      assert.equal(config.guardEvents[index].ballType, entries[index].isTarget ? 'target' : 'distractor')
      if (index > 0) assert.ok(config.guardEvents[index - 1].exitedAtSeconds < config.guardEvents[index].enteredAtSeconds)
    }
    for (const ball of engine.targets) {
      const final = config.motScene.final[ball.id]
      assert.ok(Math.abs(ball.x - final.x) < .002 && Math.abs(ball.y - final.y) < .002, `${condition.id} final ball ${ball.id}`)
    }
  }
})

test('active scenes differ as whole spatial and motion patterns while sharing core difficulty settings', () => {
  const configs = Object.values(dualAnchorRunConfigs)
  const signatures = configs.map(config => [0, 480, 960, 1440, 1920].map(frame => config.motBalls.map(ball => `${Math.round(ball.path[frame * 2])},${Math.round(ball.path[frame * 2 + 1])}`).sort().join('|')).join(';'))
  assert.equal(new Set(signatures).size, 8)
  const nearestDistance = (a, b) => a.motBalls.reduce((sum, ball) => sum + Math.min(...b.motBalls.map(other => Math.hypot(ball.x - other.x, ball.y - other.y))), 0) / 10
  for (let i = 0; i < configs.length; i++) for (let j = i + 1; j < configs.length; j++) {
    assert.ok(nearestDistance(configs[i], configs[j]) >= 52, `${configs[i].conditionId}/${configs[j].conditionId} initial distribution too similar`)
    assert.notDeepEqual(configs[i].motScene.final.map(ball => [ball.x, ball.y]).sort(), configs[j].motScene.final.map(ball => [ball.x, ball.y]).sort())
  }
  assert.equal(new Set(configs.map(config => config.motScene.seed)).size, 8)
  assert.equal(new Set(configs.map(config => config.motScene.directionChanges.flat().map(node => node.frame).join(','))).size, 8)
  assert.ok(configs.every(config => config.motScene.fps === 60 && config.motScene.frames === 1920 && config.motScene.durationSeconds === 32))
  assert.equal(new Set(configs.map(config => config.motScene.speed)).size, 1)
  const turnCounts = configs.map(config => config.motScene.directionChanges.reduce((sum, nodes) => sum + nodes.length, 0))
  assert.ok(Math.max(...turnCounts) - Math.min(...turnCounts) < 100)
  assert.ok(configs.every(config => config.motScene.collisionEvents.length <= 55))
  const nearSamples = config => {
    let count = 0
    for (let frame = 0; frame <= 1920; frame += 15) for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) {
      const a = config.motBalls[i].path, b = config.motBalls[j].path
      if (Math.hypot(a[frame * 2] - b[frame * 2], a[frame * 2 + 1] - b[frame * 2 + 1]) < 40) count++
    }
    return count
  }
  assert.ok(configs.every(config => nearSamples(config) >= 70 && nearSamples(config) <= 140))
})

test('refresh, repeat trials and participant IDs replay the same condition path and hash', async () => {
  const reloaded = await import(`../src/formal/dualAnchorRunConfig.ts?refresh=${Date.now()}`)
  for (const condition of dualAnchorConditions) {
    const config = dualAnchorRunConfig(condition.id)
    const afterRefresh = reloaded.dualAnchorRunConfig(condition.id)
    assert.equal(afterRefresh.sceneHash, config.sceneHash)
    assert.equal(reloaded.dualAnchorConfigHash(afterRefresh), dualAnchorConfigHash(config))
    assert.deepEqual(afterRefresh.motBalls.map(ball => [ball.x, ball.y]), config.motBalls.map(ball => [ball.x, ball.y]))
    const hashes = []
    const samples = []
    for (const participantId of ['P01', 'P02']) {
      for (const trialId of ['T01', 'T02']) {
        const engine = { targets: config.motBalls.map(({ id, x, y, vx, vy, isTarget }) => ({ id, x, y, vx, vy, isTarget })), random: () => .5, step: 0 }
        const positions = []
        for (let frame = 0; frame <= 1920; frame++) {
          if (frame) advanceFixedDualAnchorMot(engine, config)
          if ([0, 540, 960, 1440, 1920].includes(frame)) positions.push(engine.targets.map(ball => [ball.x, ball.y]))
        }
        hashes.push(dualAnchorConfigHash(dualAnchorRunConfig(condition.id)))
        samples.push({ participantId, trialId, positions })
      }
    }
    assert.equal(new Set(hashes).size, 1)
    for (const sample of samples.slice(1)) assert.deepEqual(sample.positions, samples[0].positions)
  }
})

test('resized MOT viewport keeps displayed balls, guard zones and pointer coordinates aligned', () => {
  const config = dualAnchorRunConfig('G01')
  const field = config.motFieldSize
  const zone = config.base.guardZones[1]
  const ball = config.motBalls[6]
  const frame = Math.round(config.guardEvents[3].enteredAtSeconds * config.motFramesPerSecond)
  const logical = { x: ball.path[frame * 2], y: ball.path[frame * 2 + 1] }
  assert.equal(isInGuardZone(logical, field.width, field.height, [zone]), true)
  for (const viewport of [{ width: 760, height: 546 }, { width: 1037, height: 762 }, { width: 560, height: 390 }]) {
    const shown = motDisplayPosition(logical.x, logical.y, field)
    const click = { x: parseFloat(shown.left) / 100 * viewport.width, y: parseFloat(shown.top) / 100 * viewport.height }
    const recovered = motLogicalPosition(click.x, click.y, viewport, field)
    assert.ok(Math.abs(recovered.x - logical.x) < 1e-6)
    assert.ok(Math.abs(recovered.y - logical.y) < 1e-6)
    assert.equal(isInGuardZone(recovered, field.width, field.height, [zone]), true)
  }
})

test('all eight fixed UAV schedules survive pause and meaningful A/D input at both loads', async () => {
  const { createStabilityTrial, startStabilityDisturbance, advanceStabilityTo, pressStabilityKey, pauseStabilityClock, resumeStabilityClock } = await import('../src/formal/uavStabilityTrial.ts')
  const { DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT } = await import('../src/formal/dualAnchorExperiment.ts')
  for (const { id } of dualAnchorConditions) {
    const config = dualAnchorRunConfig(id)
    const run = (withKeys, withPause) => {
      const flight = createStabilityTrial(config.uavSeed, config.uavLoad, config.uavLoad === 'high' ? DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT : undefined)
      flight.fixedDriftScript = true
      flight.driftWindows = config.uavDriftScript.map((window, index) => ({ ...flight.driftWindows[index], ...window }))
      startStabilityDisturbance(flight, 1000)
      const active = []
      let pauseOffset = 0
      for (let frame = 1; frame <= 1200; frame++) {
        const now = 1000 + frame / 60 * 1000 + pauseOffset
        if (withPause && frame === 240) {
          const before = flight.elapsedSeconds
          pauseStabilityClock(flight, now)
          advanceStabilityTo(flight, now + 2000, 12)
          assert.equal(flight.elapsedSeconds, before)
          resumeStabilityClock(flight, now + 2000)
          pauseOffset += 2000
        }
        advanceStabilityTo(flight, 1000 + frame / 60 * 1000 + pauseOffset, frame / 60)
        active.push(flight.activeDriftWindowIndex)
        if (withKeys && (frame === 180 || frame === 540)) {
          const before = flight.deviation
          const key = flight.deviation < 0 ? 'D' : 'A'
          assert.ok(pressStabilityKey(flight, key, now))
          assert.ok(key === 'A' ? flight.deviation < before : flight.deviation > before)
        }
      }
      assert.equal(flight.phase, 'recovered')
      assert.equal(flight.elapsedSeconds, config.base.uavDurationSeconds)
      assert.equal(flight.presses.length, withKeys ? 2 : 0)
      assert.deepEqual(flight.driftWindows.map(({ startSeconds, endSeconds, direction, strength, speedMultiplier }) => ({ startSeconds, endSeconds, direction, strength, speedMultiplier })), config.uavDriftScript.map(({ eventId, ...window }) => window))
      assert.deepEqual(flight.driftWindows.map(window => window.eventId), config.uavLoad === 'low' ? [1, 2, 3] : [1, 2, 3, 4, 5])
      for (const window of flight.driftWindows) {
        assert.ok(Number.isFinite(window.triggeredAtMs))
        assert.ok(window.endedAtMs > window.triggeredAtMs)
      }
      return active
    }
    assert.deepEqual(run(false, false), run(true, true), id)
  }
})
