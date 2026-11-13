import test from 'node:test'
import assert from 'node:assert/strict'
import { dualAnchorCondition } from '../src/formal/dualAnchorExperiment.ts'
import { toggleG02Mark } from '../src/formal/g02TargetMarking.ts'
import { advanceG03EventAnchor, createG03EventAnchorState } from '../src/formal/dualAnchorG03.ts'

test('G04 combines G02 marks and G03 warnings without tying warning to marks or target identity', () => {
  const condition = dualAnchorCondition('G04')
  assert.equal(condition?.reusedTaskCondition, 'B-L')
  assert.equal(condition?.targetAnchor, true)
  assert.equal(condition?.eventAnchor, true)
  assert.equal(condition?.eventAnchorScope, 'mot-running')

  const marks = toggleG02Mark([], 0, [0, 1])
  const warning = createG03EventAnchorState()
  const zone = [{ id: 'A', x: .5, y: .5, radiusX: .1, radiusY: .1 }]
  const balls = [
    { id: 0, x: 200, y: 500, isTarget: true },
    { id: 1, x: 610, y: 500, isTarget: false },
  ]
  assert.deepEqual(advanceG03EventAnchor(warning, balls, zone, 1000, 1000, 10, 100), ['A'])
  assert.deepEqual(marks, [0])
  assert.equal(warning.visits[0].ballId, 1)
  assert.equal(warning.visits[0].isTarget, false)

  balls[0].x = 610
  balls[1].x = 200
  assert.deepEqual(advanceG03EventAnchor(warning, balls, zone, 1000, 1000, 10, 200), ['A'])
  assert.equal(warning.visuals.length, 1)
  assert.equal(warning.visits[1].ballId, 0)
  assert.deepEqual(marks, [0])
})
