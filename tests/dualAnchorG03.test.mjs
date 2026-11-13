import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceG03EventAnchor, createG03EventAnchorState, endG03EventAnchor } from '../src/formal/dualAnchorG03.ts'

const zones = [
  { id: 'A', x: .25, y: .3, radiusX: .1, radiusY: .1 },
  { id: 'B', x: .75, y: .3, radiusX: .1, radiusY: .1 },
]
const ball = (id, x, isTarget = false) => ({ id, x, y: 300, isTarget })
const advance = (state, targets, atMs) => advanceG03EventAnchor(state, targets, zones, 1000, 1000, 10, atMs)

test('G03 warns by zone occupancy, including distractors, without repeated entries', () => {
  const state = createG03EventAnchorState()
  const a = ball(0, 370, true)
  const b = ball(1, 355)
  const c = ball(2, 870)
  assert.deepEqual(advance(state, [a, b, c], 100), ['A', 'B'])
  assert.deepEqual(advance(state, [a, b, c], 200), ['A', 'B'])
  assert.equal(state.visits.length, 3)
  assert.equal(state.visuals.length, 2)
  assert.deepEqual(advance(state, [ball(0, 500, true), b, c], 300), ['A', 'B'])
  assert.equal(state.visuals[0].endTimeMs, null)
  assert.deepEqual(advance(state, [ball(0, 500, true), ball(1, 500), c], 400), ['B'])
  assert.equal(state.visuals[0].endTimeMs, 400)
  assert.equal(state.visuals[1].endTimeMs, null)
  endG03EventAnchor(state, 500)
  assert.equal(state.visuals[1].endTimeMs, 500)
  assert.equal(state.visits[2].exitTimeMs, 500)
})

test('G03 hysteresis holds one warning across small boundary jitter', () => {
  const state = createG03EventAnchorState()
  assert.deepEqual(advance(state, [ball(3, 375)], 100), ['A'])
  assert.deepEqual(advance(state, [ball(3, 378)], 200), ['A'])
  assert.deepEqual(advance(state, [ball(3, 380)], 300), [])
  assert.equal(state.visits.length, 1)
  assert.equal(state.visits[0].exitTimeMs, 300)
})

test('one warning stays continuous across UAV start and end while MOT runs', () => {
  const state = createG03EventAnchorState()
  const near = [ball(4, 370, true)]
  for (const atMs of [100, 200, 300, 400, 500]) assert.deepEqual(advance(state, near, atMs), ['A'])
  assert.equal(state.visits.length, 1)
  assert.equal(state.visuals.length, 1)
  endG03EventAnchor(state, 600)
  assert.equal(state.visits[0].entryTimeMs, 100)
  assert.equal(state.visits[0].exitTimeMs, 600)
  assert.equal(state.visuals[0].startTimeMs, 100)
  assert.equal(state.visuals[0].endTimeMs, 600)
})
