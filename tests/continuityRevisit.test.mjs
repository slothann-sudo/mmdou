import test from 'node:test'
import assert from 'node:assert/strict'
import { continuityRevisitCondition, continuityRevisitConditions, continuityRevisitRunProfile } from '../src/formal/continuityRevisitExperiment.ts'
import { attentionLoadRunProfile } from '../src/formal/attentionLoadExperiment.ts'
import { resultKey } from '../src/formal/resultRecords.ts'
import { advanceG02Guidance, createG02GuidanceState, g02IdentityNumbers } from '../src/formal/continuityRevisitG02.ts'
import { appendN3Frame, captureN3Context } from '../src/formal/n3Trial.ts'
import { n2TraceById } from '../src/formal/n2Trace.ts'

test('G01–G10 define exactly the requested low and high load combinations', () => {
  const expected = [
    ['G01', '无支持', '无引导', '低'],
    ['G02', '身份锚点', '纯视觉', '低'],
    ['G03', '身份锚点', '视听联合', '低'],
    ['G04', '过程锚点', '纯视觉', '低'],
    ['G05', '过程锚点', '视听联合', '低'],
    ['G06', '无支持', '无引导', '高'],
    ['G07', '身份锚点', '纯视觉', '高'],
    ['G08', '身份锚点', '视听联合', '高'],
    ['G09', '过程锚点', '纯视觉', '高'],
    ['G10', '过程锚点', '视听联合', '高'],
  ]
  assert.deepEqual(continuityRevisitConditions.map(({ id, continuitySupport, revisitGuidance, secondaryLoad }) => [id, continuitySupport, revisitGuidance, secondaryLoad]), expected)
  assert.equal(new Set(continuityRevisitConditions.map(condition => condition.id)).size, 10)
  assert.equal(continuityRevisitCondition('G03')?.displayName, '身份锚点 × 视听联合 × 低负荷')
  assert.equal(continuityRevisitCondition('G07')?.displayName, '身份锚点 × 纯视觉引导 × 高负荷')
  assert.equal(continuityRevisitCondition('G09')?.displayName, '过程锚点 × 纯视觉引导 × 高负荷')
})

test('G01 and G06 reuse the matching flight loads without old support or guidance', () => {
  assert.deepEqual(continuityRevisitRunProfile('G01'), {
    conditionId: 'G01', continuitySupport: 'none', revisitGuidance: 'none', secondaryLoad: 'low', reusedTaskCondition: 'B-L',
  })
  assert.deepEqual(continuityRevisitRunProfile('G06'), {
    conditionId: 'G06', continuitySupport: 'none', revisitGuidance: 'none', secondaryLoad: 'high', reusedTaskCondition: 'B-H',
  })
  assert.deepEqual(attentionLoadRunProfile(continuityRevisitRunProfile('G01').reusedTaskCondition), attentionLoadRunProfile('B-L'))
  assert.deepEqual(attentionLoadRunProfile(continuityRevisitRunProfile('G06').reusedTaskCondition), attentionLoadRunProfile('B-H'))
  assert.equal(attentionLoadRunProfile('S1-L1').stateAnchor, true)
  assert.equal(attentionLoadRunProfile('B-H').stateAnchor, false)
  assert.deepEqual(continuityRevisitRunProfile('G02'), {
    conditionId: 'G02', continuitySupport: 'identity', revisitGuidance: 'visual', secondaryLoad: 'low', reusedTaskCondition: 'B-L',
  })
  assert.deepEqual(attentionLoadRunProfile(continuityRevisitRunProfile('G02').reusedTaskCondition), attentionLoadRunProfile('B-L'))
})

test('G02 assigns every stable ball ID a unique number without reading target identity', () => {
  const targets = Array.from({ length: 10 }, (_, id) => ({ id }))
  const numbers = g02IdentityNumbers(targets, 1234)
  assert.deepEqual(Object.values(numbers).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  assert.deepEqual(g02IdentityNumbers([...targets].reverse(), 1234), numbers)
  assert.deepEqual(g02IdentityNumbers(targets, 1234), numbers)
  assert.deepEqual(g02IdentityNumbers(targets.map(target => ({ ...target, isTarget: target.id < 4 })), 1234), numbers)
  assert.notDeepEqual(g02IdentityNumbers(targets, 4321), numbers)
  assert.throws(() => g02IdentityNumbers(targets.slice(1), 1234))
})

test('G04 reuses the G01 low-load tasks, G02 visual cue, and identity-independent process anchors', () => {
  const profile = continuityRevisitRunProfile('G04')
  assert.deepEqual(profile, { conditionId: 'G04', continuitySupport: 'process', revisitGuidance: 'visual', secondaryLoad: 'low', reusedTaskCondition: 'B-L' })
  assert.deepEqual(attentionLoadRunProfile(profile.reusedTaskCondition), attentionLoadRunProfile(continuityRevisitRunProfile('G01').reusedTaskCondition))
  const balls = Array.from({ length: 10 }, (_, id) => ({ id, x: id * 20 + 10, y: 20, isTarget: [2, 5, 7, 9].includes(id) }))
  const numbers = g02IdentityNumbers(balls, 1234)
  assert.deepEqual(Object.values(numbers).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  assert.notDeepEqual(balls.filter(ball => ball.isTarget).map(ball => numbers[ball.id]).sort((a, b) => a - b), [1, 2, 3, 4])
  const context = captureN3Context(balls, 400, 200)
  assert.equal(context.targets.length, 10)
  assert.deepEqual(context.targets.map(trace => trace.id + 1), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  const moved = balls.map(ball => ({ ...ball, x: 210 - ball.x, y: ball.y + 10 }))
  appendN3Frame(context, moved, 400, 200, false, true)
  assert.deepEqual(n2TraceById(context, moved, 2).start, { x: 50, y: 20 })
  assert.deepEqual(n2TraceById(context, moved, 2).current, { x: 160, y: 30 })
  assert.equal(context.targets.find(trace => trace.id === 2).path.length, 2)
  const withoutConfirmedTarget = moved.filter(ball => ball.id !== 2)
  const remainingNumbers = withoutConfirmedTarget.map(ball => numbers[ball.id])
  assert.equal(new Set(remainingNumbers).size, 9)
  assert.equal(remainingNumbers.includes(numbers[2]), false)
  appendN3Frame(context, withoutConfirmedTarget, 400, 200, false, true)
  assert.equal(context.targets.find(trace => trace.id === 2).path.length, 2)
  assert.equal(n2TraceById(context, withoutConfirmedTarget, 2), null)
})

test('G06, G07 and G09 reuse the same B-H flight task with their matching low-load supports', () => {
  for (const [highId, lowId] of [['G06', 'G01'], ['G07', 'G02'], ['G09', 'G04']]) {
    const high = continuityRevisitRunProfile(highId)
    const low = continuityRevisitRunProfile(lowId)
    assert.equal(high.conditionId, highId)
    assert.equal(high.reusedTaskCondition, 'B-H')
    assert.equal(high.secondaryLoad, 'high')
    assert.equal(high.continuitySupport, low.continuitySupport)
    assert.equal(high.revisitGuidance, low.revisitGuidance)
    assert.deepEqual(attentionLoadRunProfile(high.reusedTaskCondition), attentionLoadRunProfile('B-H'))
  }
})

test('G02 guard flash is geometric, edge triggered, zone scoped, and debounced', () => {
  const zone = { id: 'G1', x: .5, y: .5, radiusX: .1, radiusY: .1 }
  const state = createG02GuidanceState()
  const approach = [{ id: 2, x: 62, y: 50 }]
  advanceG02Guidance(state, [{ id: 2, x: 80, y: 50 }], [zone], 100, 100, 4, 900)
  assert.deepEqual(advanceG02Guidance(state, approach, [zone], 100, 100, 4, 1000), [{ zoneId: 'G1', objectId: 2, atMs: 1000 }])
  assert.equal(advanceG02Guidance(state, approach, [zone], 100, 100, 4, 1100).length, 0)
  assert.equal(advanceG02Guidance(state, [{ id: 2, x: 80, y: 50 }], [zone], 100, 100, 4, 1200).length, 0)
  assert.equal(advanceG02Guidance(state, approach, [zone], 100, 100, 4, 1300).length, 0)
  advanceG02Guidance(state, [{ id: 2, x: 80, y: 50 }], [zone], 100, 100, 4, 2100)
  assert.equal(advanceG02Guidance(state, approach, [zone], 100, 100, 4, 2200).length, 1)
  advanceG02Guidance(state, [{ id: 2, x: 50, y: 50 }], [zone], 100, 100, 4, 3100)
  assert.equal(advanceG02Guidance(state, approach, [zone], 100, 100, 4, 3200).length, 0)
})

test('new experiment trial IDs cannot collide with source experiment records', () => {
  const base = { participantId: 'P01', conditionId: 'G01', trialId: '001' }
  assert.notEqual(resultKey({ ...base, stage: 'continuity-revisit' }), resultKey({ ...base, stage: 'attention-load', conditionId: 'B-L' }))
  assert.notEqual(resultKey({ ...base, stage: 'continuity-revisit' }), resultKey({ ...base, stage: 'continuity-revisit', trialId: '002' }))
})
