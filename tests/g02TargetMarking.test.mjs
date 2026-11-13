import test from 'node:test'
import assert from 'node:assert/strict'
import { G02_MARK_LIMIT, scoreG02Marks, toggleG02Mark } from '../src/formal/g02TargetMarking.ts'

test('G02 allows distractors, toggles choices and enforces the four-ball cap', () => {
  const available = Array.from({ length: 10 }, (_, id) => id)
  let marks = []
  for (const id of [0, 4, 6, 9]) marks = toggleG02Mark(marks, id, available)
  assert.equal(marks.length, G02_MARK_LIMIT)
  assert.equal(toggleG02Mark(marks, 2, available), marks)
  marks = toggleG02Mark(marks, 4, available)
  marks = toggleG02Mark(marks, 2, available)
  assert.deepEqual(marks, [0, 6, 9, 2])
  assert.equal(toggleG02Mark(marks, 20, available), marks)
})

test('G02 accuracy uses final choices and leaves an empty choice undefined', () => {
  assert.deepEqual(scoreG02Marks([0, 1, 4, 6], [0, 1, 2, 3]), { correctMarkedCount: 2, incorrectMarkedCount: 2, markingAccuracy: 50 })
  assert.deepEqual(scoreG02Marks([], [0, 1, 2, 3]), { correctMarkedCount: 0, incorrectMarkedCount: 0, markingAccuracy: null })
})
