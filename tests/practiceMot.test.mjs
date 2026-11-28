import test from 'node:test'
import assert from 'node:assert/strict'
import { createPracticeClassification, createPracticeMotEngine, handlePracticeBallClick, practiceMot } from '../src/pretest/practiceMot.ts'
import { advanceFixedDualAnchorMot, dualAnchorRunConfigs } from '../src/formal/dualAnchorRunConfig.ts'
import { isInGuardZone, LOW_LOAD_GUARD_ZONES } from '../src/formal/attentionLoadGuardZones.ts'
import { nearestMotClientBall } from '../src/formal/dualAnchorViewport.ts'
import { PRACTICE_MOT_HIT_RADIUS_SCALE } from '../src/pretest/practiceMot.ts'
import { guardClassificationMetrics, guardClassificationTiming } from '../src/formal/guardClassification.ts'

test('MOT practice repeats its own 17-second paths with one target and four distractor entries', () => {
  const { width, height } = practiceMot.field
  const first = createPracticeMotEngine(), repeated = createPracticeMotEngine()
  assert.equal(practiceMot.highlightSeconds, 3)
  assert.equal(practiceMot.base.motFinalSelectionSeconds, 17)
  assert.equal(practiceMot.highlightSeconds + practiceMot.base.motFinalSelectionSeconds, 20)
  assert.equal(first.targets.length, 10)
  assert.equal(first.targets.filter(ball => ball.isTarget).length, 4)
  assert.equal(LOW_LOAD_GUARD_ZONES.length, 3)
  assert.ok(Object.values(dualAnchorRunConfigs).every(config =>
    config.motBalls.every((ball, id) => ball.x !== first.targets[id].x)))
  const entries = []
  let inside = new Set()
  for (let frame = 1; frame <= 17 * practiceMot.motFramesPerSecond; frame++) {
    advanceFixedDualAnchorMot(first, practiceMot)
    advanceFixedDualAnchorMot(repeated, practiceMot)
    assert.deepEqual(repeated.targets, first.targets)
    const next = new Set()
    for (const ball of first.targets) for (const zone of LOW_LOAD_GUARD_ZONES) {
      if (!isInGuardZone(ball, width, height, [zone])) continue
      const key = ball.id + '/' + zone.id
      next.add(key)
      if (!inside.has(key)) entries.push([ball.id, zone.id, +(frame / 60).toFixed(3), ball.isTarget])
    }
    assert.ok(next.size <= 1)
    inside = next
  }
  assert.deepEqual(entries, practiceMot.events.map(event => [event.ballId, event.zoneId, event.enteredAtSeconds, event.ballType === 'target']))
  assert.equal(entries.filter(item => item[3]).length, 1)
  assert.ok(practiceMot.events[0].enteredAtSeconds <= 4)
  for (const [index, event] of practiceMot.events.entries()) {
    assert.ok(event.exitedAtSeconds < 17)
    if (index > 0) assert.ok(event.enteredAtSeconds - practiceMot.events[index - 1].exitedAtSeconds >= .449)
    if (event.ballType === 'target') assert.ok(event.exitedAtSeconds - event.enteredAtSeconds >= 1)
  }
  const lastPositions = structuredClone(first.targets)
  advanceFixedDualAnchorMot(first, practiceMot)
  assert.deepEqual(first.targets.map(ball => [ball.x, ball.y]), lastPositions.map(ball => [ball.x, ball.y]))
  assert.equal(new Set(entries.map(item => item[0])).size, 5)
})

test('practice uses the formal click rules for all five events and preserves retries', () => {
  const engine = createPracticeMotEngine()
  const classification = createPracticeClassification()
  const advanceTo = seconds => {
    const endFrame = Math.round(seconds * practiceMot.motFramesPerSecond)
    while (engine.step < endFrame) advanceFixedDualAnchorMot(engine, practiceMot)
  }
  for (const [index, event] of practiceMot.events.entries()) {
    const recorded = classification.events[index]
    advanceTo(event.enteredAtSeconds - 1 / practiceMot.motFramesPerSecond)
    assert.equal(handlePracticeBallClick(engine, classification, event.ballId, 'left', recorded.entryTimeMs - 1), 'outside')
    assert.equal(recorded.clicks.length, 0)
    advanceTo(event.enteredAtSeconds)
    const correctButton = recorded.isTarget ? 'right' : 'left'
    const wrongButton = recorded.isTarget ? 'left' : 'right'
    if (index !== 0) {
      assert.equal(handlePracticeBallClick(engine, classification, event.ballId, wrongButton, recorded.entryTimeMs + 30), 'wrong')
      assert.ok(engine.targets.some(ball => ball.id === event.ballId))
    }
    if (index === 4) {
      advanceTo(event.exitedAtSeconds)
      assert.equal(handlePracticeBallClick(engine, classification, event.ballId, correctButton, recorded.exitTimeMs), 'outside')
      assert.equal(guardClassificationTiming(recorded).correctResponseSeconds, null)
    } else {
      assert.equal(handlePracticeBallClick(engine, classification, event.ballId, correctButton, recorded.entryTimeMs + 100), 'correct')
      assert.equal(handlePracticeBallClick(engine, classification, event.ballId, correctButton, recorded.entryTimeMs + 150), 'ignored')
      assert.ok(!engine.targets.some(ball => ball.id === event.ballId))
    }
  }
  const summary = guardClassificationMetrics(classification.events)
  assert.equal(summary.first_classification_correct_count, 1)
  assert.equal(summary.first_classification_accuracy_pct, 20)
  assert.equal(summary.final_classification_correct_count, 4)
  assert.equal(summary.final_classification_completion_pct, 80)
  assert.equal(summary.wrong_classification_click_count, 4)
  assert.equal(summary.unsuccessful_classification_count, 1)
  assert.equal(summary.correct_classification_mean_s, .1)
  assert.ok(createPracticeClassification().events.every(event => !event.clicks.length))
})

test('practice hit tolerance uses visible ball centers at different positions and scales', () => {
  for (const [left, top, scale] of [[0, 0, 1], [415, 122, .8], [610.5, 210.75, 1.5]]) {
    const ball = (id, centerX) => ({
      id, rect: { left: left + (centerX - 10) * scale, top: top - 10 * scale, width: 20 * scale, height: 20 * scale },
    })
    const hit = (x, y, balls) => nearestMotClientBall(left + x * scale, top + y * scale, balls, PRACTICE_MOT_HIT_RADIUS_SCALE)
    const first = ball(1, 20)
    assert.equal(hit(20, 0, [first]), 1)
    assert.equal(hit(30, 0, [first]), 1)
    assert.equal(hit(31.7, 0, [first]), 1)
    assert.equal(hit(31.9, 0, [first]), null)
    assert.equal(hit(85, 0, [first]), null)
    const second = ball(2, 41)
    assert.equal(hit(30, 0, [second, first]), 1)
    assert.equal(hit(31, 0, [first, second]), 2)
    assert.equal(hit(31, 0, [second]), 2)
    const moved = ball(1, 65)
    assert.equal(hit(20, 0, [moved]), null)
    assert.equal(hit(65, 0, [moved]), 1)
  }
})

test('practice click tolerance never expands the response window or formal zone', () => {
  const engine = createPracticeMotEngine()
  const classification = createPracticeClassification()
  const event = practiceMot.events[0]
  const recorded = classification.events[0]
  const previous = engine.targets.find(ball => ball.id === event.ballId)
  const outside = { x: previous.x, y: previous.y }
  while (engine.step < Math.round(event.enteredAtSeconds * practiceMot.motFramesPerSecond)) advanceFixedDualAnchorMot(engine, practiceMot)
  const target = engine.targets.find(ball => ball.id === event.ballId)
  assert.equal(handlePracticeBallClick(engine, classification, event.ballId, 'left', recorded.entryTimeMs + 1, outside), 'ignored')
  assert.equal(handlePracticeBallClick(engine, classification, event.ballId, 'left', recorded.entryTimeMs - 1, target), 'ignored')
  assert.equal(handlePracticeBallClick(engine, classification, event.ballId, 'left', recorded.exitTimeMs, target), 'ignored')
  assert.equal(recorded.clicks.length, 0)
  assert.equal(handlePracticeBallClick(engine, classification, event.ballId, 'left', recorded.entryTimeMs + 1, target), 'correct')
  assert.equal(recorded.clicks.length, 1)
})

test('strategy experience can mark distractors and independently show actual practice warnings', async () => {
  const { advanceG03EventAnchor, createG03EventAnchorState } = await import('../src/formal/dualAnchorG03.ts')
  const { toggleG02Mark } = await import('../src/formal/g02TargetMarking.ts')
  const engine = createPracticeMotEngine()
  const ids = engine.targets.map(ball => ball.id)
  const distractors = engine.targets.filter(ball => !ball.isTarget).map(ball => ball.id)
  let marks = []
  for (const id of distractors.slice(0, 4)) marks = toggleG02Mark(marks, id, ids)
  assert.equal(marks.length, 4)
  assert.equal(toggleG02Mark(marks, distractors[4], ids), marks)
  const id = marks[0]
  const initialX = engine.targets[id].x
  const warning = createG03EventAnchorState()
  const { width, height } = practiceMot.field
  for (let frame = 1; frame <= 1020; frame++) {
    advanceFixedDualAnchorMot(engine, practiceMot)
    advanceG03EventAnchor(warning, engine.targets, LOW_LOAD_GUARD_ZONES, width, height, practiceMot.diameter / 2, frame * 1000 / 60)
  }
  assert.ok(warning.visits.some(visit => !visit.isTarget))
  assert.ok(warning.visuals.some(visual => visual.endTimeMs !== null))
  assert.equal(marks[0], id)
  assert.notEqual(engine.targets[id].x, initialX)
  assert.ok(!toggleG02Mark(marks, id, ids).includes(id))
})
