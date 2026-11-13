import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { dualAnchorCondition, DUAL_ANCHOR_EXPERIMENT_ID } from '../src/formal/dualAnchorExperiment.ts'
import { continuityRevisitMotResult, createGuardRecognitionTracker } from '../src/formal/continuityRevisitMotResults.ts'
import { advanceStabilityTrial, createStabilityTrial, stabilityResult, startStabilityDisturbance } from '../src/formal/uavStabilityTrial.ts'
import { dualAnchorExportData, dualAnchorTrialResult } from '../src/formal/dualAnchorResults.ts'
import { createDualAnchorCsvZip, createDualAnchorXlsx, workbookTables } from '../src/formal/dualAnchorWorkbook.ts'

function event(id, ballId, entryTimeMs, responseTimeMs = null) {
  return { eventId: id, ballId, zoneId: 'G1', isTarget: ballId < 4, entryTimeMs, responseTimeMs, isCorrectlyResponded: responseTimeMs !== null, isMissed: responseTimeMs === null }
}
function fixture(participantId, conditionId, trialId, events, removedIds, selectedIds, options = {}) {
  const condition = dualAnchorCondition(conditionId)
  const tracker = createGuardRecognitionTracker()
  tracker.events = events
  const targets = Array.from({ length: 10 }, (_, id) => ({ id, isTarget: id < 4 }))
  const dualAnchorMot = continuityRevisitMotResult(targets, removedIds, selectedIds, 30000, 31500, tracker, options.wrongClicks?.length ?? 0)
  const flight = createStabilityTrial(17, condition.uavLoad)
  startStabilityDisturbance(flight, 5000)
  for (let frame = 1; frame <= 1200; frame++) advanceStabilityTrial(flight, 1 / 60, 5000 + frame * 1000 / 60)
  return { participantId, conditionId, trialId, experimentId: DUAL_ANCHOR_EXPERIMENT_ID, stage: 'dual-anchor', completedAt: '2026-10-28T12:00:00Z', status: '已完成', dualAnchorMot, attentionLoadData: { uavStability: stabilityResult(flight), guardConfirmation: { opportunity: { clicks: [...events.filter(item => item.responseTimeMs !== null).map(item => ({ objectId: item.ballId + 1, atMs: item.responseTimeMs, motSeconds: 12, scanSeconds: 6, phase: 'during_uav', result: 'correct' })), ...(options.wrongClicks ?? [])] } } }, dualAnchorData: { experimentId: DUAL_ANCHOR_EXPERIMENT_ID, conditionId, supportStrategy: condition.supportStrategy, targetAnchorEnabled: condition.targetAnchor, eventAnchorEnabled: condition.eventAnchor, uavLoad: condition.uavLoad, trialStartTimestamp: '2026-10-28T11:59:00Z', trialEndTimestamp: '2026-10-28T12:00:00Z', ...(options.mark ? { targetMarking: options.mark } : {}), ...(condition.eventAnchor ? { eventAnchorDetails: { warningVisits: [{ zoneId: 'G1', ballId: 6, isTarget: false, entryTimeMs: 400, exitTimeMs: 800 }] } } : {}) } }
}

test('trial and summary rows use the same formal result objects, including repeated entries and missing denominators', () => {
  const first = fixture('P1', 'G03', '001', [event('E1', 0, 1000), event('E2', 0, 2000, 2500), event('E3', 1, 3000, 3400)], [0, 1], [2])
  const second = fixture('P1', 'G03', '002', [event('E1', 2, 1000), event('E2', 3, 2000, 2300)], [3], [0, 1, 2])
  const anotherParticipant = fixture('P2', 'G03', '001', [], [], [0, 1, 2, 3])
  const noRemaining = fixture('P1', 'G01', '001', [0, 1, 2, 3].map((id) => event(`E${id + 1}`, id, id * 1000, id * 1000 + 300)), [0, 1, 2, 3], [])
  const mark = { finalMarkedCount: 1, correctMarkedCount: 1, incorrectMarkedCount: 0, markingAccuracy: 100, markEvents: [{ eventType: 'mark', ballId: 7, atMs: 900, x: 2, y: 3 }] }
  const marked = fixture('P1', 'G06', '001', [], [], [0, 1, 2, 3], { mark })
  const oldG06 = { ...first, stage: 'continuity-revisit', experimentId: undefined, conditionId: 'G06', trialId: '009' }
  first.dualAnchorData.eventAnchorDetails.visualWarnings = [{ zoneId: 'G1', startTimeMs: 350, endTimeMs: 900 }]
  const data = dualAnchorExportData([first, second, anotherParticipant, noRemaining, marked, oldG06])
  assert.equal(data.trials.length, 5)
  assert.equal(data.summary.length, 4)
  const trial = dualAnchorTrialResult(first)
  assert.equal(trial.remaining_target_count, 2)
  assert.equal(trial.final_identification_accuracy_pct, 50)
  assert.equal(trial.valid_target_entry_event_count, 3)
  assert.equal(trial.warning_target_accuracy_pct, 2 / 3 * 100)
  assert.equal(data.guardEvents.filter(row => row.participant_id === 'P1' && row.condition_id === 'G03' && row.trial_id === '001' && row.ball_id === 1).length, 2)
  assert.equal(new Set(data.guardEvents.map(row => row.event_id)).size, data.guardEvents.length)
  const summary = data.summary.find(row => row.participant_id === 'P1' && row.condition_id === 'G03')
  assert.equal(summary.valid_trial_count, 2)
  assert.equal(summary.valid_target_entry_event_count, 5)
  assert.equal(summary.correct_target_entry_event_count, 3)
  assert.equal(summary.warning_target_accuracy_pct, 60)
  assert.equal(data.trials.find(row => row.condition_id === 'G01').final_identification_accuracy_pct, null)
  assert.equal(data.trials.find(row => row.participant_id === 'P2').warning_target_accuracy_pct, null)
  assert.equal(data.trials.find(row => row.participant_id === 'P2').warning_false_click_count, 0)
  assert.equal(data.trials.find(row => row.condition_id === 'G06').target_mark_accuracy_pct, 100)
  assert.equal(data.clicks.filter(row => row.interaction_type === 'target_mark').length, 1)
  assert.equal(data.trials.find(row => row.condition_id === 'G06').warning_false_click_count, 0)
  assert.equal(data.anchorEvents.filter(row => row.anchor_type === 'warning_visit').length, 3)
  assert.equal(data.anchorEvents.filter(row => row.anchor_type === 'boundary_flash').length, 1)
  const workbook = workbookTables(data)
  assert.deepEqual(workbook.map(sheet => sheet.name), ['实验汇总结果', '试次明细', '警戒事件明细', '原始点击明细', 'UAV偏航事件', '锚点事件', '字段说明'])
  for (const sheet of workbook.slice(0, -1)) for (const header of sheet.headers) assert.ok(data.fieldDefinitions.some(row => row.sheet_name === sheet.name && row.field_name === header), `${sheet.name}:${header}`)
  for (const header of workbook.at(-1).headers) assert.ok(data.fieldDefinitions.some(row => row.sheet_name === '字段说明' && row.field_name === header), `字段说明:${header}`)
  const xlsx = createDualAnchorXlsx(data), csv = createDualAnchorCsvZip(data)
  assert.equal(new TextDecoder().decode(xlsx.slice(0, 2)), 'PK')
  assert.equal(new TextDecoder().decode(csv.slice(0, 2)), 'PK')
  assert.ok(new TextDecoder().decode(xlsx).includes('xl/workbook.xml'))
  if (process.env.DUAL_ANCHOR_TEST_XLSX_PATH) {
    writeFileSync(join(tmpdir(), 'dual-anchor-export-verification.xlsx'), xlsx)
    writeFileSync(join(tmpdir(), 'dual-anchor-export-verification.zip'), csv)
  }
})

test('duplicate trial identity and inconsistent formally settled events block export', () => {
  const original = fixture('P1', 'G01', '001', [], [], [0, 1, 2, 3])
  assert.throws(() => dualAnchorExportData([original, original]), /重复试次/)
  const inconsistent = structuredClone(original)
  inconsistent.dualAnchorMot.guardRecognition.events.push(event('E1', 0, 1000))
  assert.throws(() => dualAnchorExportData([inconsistent]), /实际有效进圈事件数不一致/)
})
