import { classifyAndRemoveGuardBall, classifyGuardClick, createGuardClassification, SINGLE_RESPONSE_RULE_VERSION } from '../src/formal/guardClassification.ts'
import { createDualAnchorStabilityTrial, dualAnchorClassificationConfig } from '../src/formal/dualAnchorRunConfig.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { dualAnchorCondition, DUAL_ANCHOR_EXPERIMENT_ID } from '../src/formal/dualAnchorExperiment.ts'
import { continuityRevisitMotResult, createGuardRecognitionTracker } from '../src/formal/continuityRevisitMotResults.ts'
import { advanceStabilityTo, advanceStabilityTrial, createStabilityTrial, stabilityResult, startStabilityDisturbance } from '../src/formal/uavStabilityTrial.ts'
import { dualAnchorArchiveGroups, dualAnchorExportData, dualAnchorGuardEventResult, dualAnchorTrialResult } from '../src/formal/dualAnchorResults.ts'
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

test('28-second formal trials and existing 20-second trials retain their own UAV denominators in exports', () => {
  const a = { ...fixture('P1', 'G05', 'T01', [event('E1', 1, 14000)], [], []), sceneVersion: 'A' }
  const config = dualAnchorClassificationConfig('G05', 'B')
  const trial = createDualAnchorStabilityTrial(config)
  startStabilityDisturbance(trial, 15000)
  advanceStabilityTo(trial, 43000)
  const flight = stabilityResult(trial)
  const guardClassification = createGuardClassification(config.guardEvents, 3, 42, config.motFramesPerSecond, SINGLE_RESPONSE_RULE_VERSION)
  const b = { ...a, trialId: 'T02', sceneVersion: 'B', guardClassification, attentionLoadData: { ...a.attentionLoadData, uavStability: flight } }
  const configA = dualAnchorClassificationConfig('G05', 'A')
  const repeat = { ...b, trialId: 'T03', sceneVersion: 'A',
    guardClassification: createGuardClassification(configA.guardEvents, 3, 42, configA.motFramesPerSecond, SINGLE_RESPONSE_RULE_VERSION) }
  const data = dualAnchorExportData([a, b, repeat])
  assert.deepEqual(data.trials.map(row => row.uav_task_duration_s), [20, 28, 28])
  assert.equal(dualAnchorTrialResult(b).uav_deviation_time_ratio_pct, flight.deviationDurationSeconds / 28 * 100)
  assert.deepEqual(data.summary.map(row => row.uav_task_duration_s), [20, 56])
  assert.equal(data.summary[1].uav_deviation_time_ratio_pct, flight.deviationDurationSeconds * 2 / 56 * 100)
  const table = workbookTables(data).find(sheet => sheet.rows === data.trials)
  assert.ok(table.headers.includes('uav_task_duration_s'))
  assert.deepEqual(table.rows.map(row => row.scene_version), ['A', 'B', 'A'])
  const xlsx = new TextDecoder().decode(createDualAnchorXlsx(data))
  assert.match(xlsx, /<v>28<\/v>/)
})

test('G01 and G02 use one actual critical entry and one response time across result and workbook', () => {
  const wrong = { objectId: 6, atMs: 12050, motSeconds: 12.05, scanSeconds: 3.05, phase: 'during_uav', result: 'wrong' }
  const first = fixture('P1', 'G01', '001', [event('E1', 5, 12000), event('E2', 0, 12500, 13850)], [0], [1, 2, 5], { wrongClicks: [wrong] })
  const repeat = fixture('P1', 'G01', '002', [event('E1', 1, 12500)], [], [1, 2, 3, 4])
  const mark = { finalMarkedCount: 2, correctMarkedCount: 1, incorrectMarkedCount: 1, markingAccuracy: 50, markEvents: [{ eventType: 'mark', ballId: 7, atMs: 900, x: 2, y: 3 }] }
  const secondCondition = fixture('P1', 'G02', '003', [event('E1', 2, 14000, 14500)], [2], [0, 1, 3], { mark })
  Object.assign(first, { sceneVersion: 'A', sceneConfigVersion: 'mot-scene-2', sceneConfigHash: 'hash-a' })
  Object.assign(repeat, { sceneVersion: 'B', sceneConfigVersion: 'mot-scene-b-1', sceneConfigHash: 'hash-b' })
  const otherParticipant = { ...first, participantId: 'P2' }
  const incomplete = { ...secondCondition, conditionId: 'G04', status: '进行中' }
  const olderExperiment = { ...secondCondition, stage: 'continuity-revisit' }
  const groups = dualAnchorArchiveGroups([first, repeat, secondCondition, otherParticipant, incomplete, olderExperiment], 'P1')
  assert.deepEqual(groups.map(group => [group.conditionId, group.trials.map(trial => trial.trialId)]), [['G01', ['001', '002']], ['G02', ['003']]])
  const data = dualAnchorExportData(groups.flatMap(group => group.trials))
  const row = dualAnchorTrialResult(first)
  assert.deepEqual(data.trials[0], row)
  assert.deepEqual(data.trials.slice(0, 2).map(item => [item.scene_version, item.scene_config_hash]), [['A', 'hash-a'], ['B', 'hash-b']])
  assert.equal(row.remaining_target_count, 3)
  assert.equal(row.final_identification_accuracy_pct, 2 / 3 * 100)
  assert.equal(row.valid_target_entry_event_count, 1)
  assert.equal(row.warning_correct_click_count, 1)
  assert.equal(row.warning_target_accuracy_pct, 100)
  assert.equal(row.warning_false_click_count, 1)
  assert.equal(row.critical_target_response_time_s, 1.35)
  assert.equal(row.target_mark_count, null)
  assert.equal(data.trials[1].critical_target_response_time_s, null)
  assert.equal(data.trials[1].warning_correct_click_count, 0)
  assert.equal(data.trials[1].warning_target_accuracy_pct, 0)
  assert.equal(data.trials[2].target_mark_accuracy_pct, 50)
  assert.equal(data.summary[0].valid_trial_count, 2)
  assert.equal(data.summary[0].critical_target_response_time_s, null)
  const critical = data.guardEvents.filter(row => row.ball_type === 'target')
  assert.equal(critical.length, 3)
  assert.deepEqual([critical[0].formal_zone_entry_time_ms, critical[0].response_click_time_ms, critical[0].response_time_s], [12500, 13850, row.critical_target_response_time_s])
  assert.equal(data.clicks.find(click => click.click_result === 'correct').related_event_id, critical[0].event_id)
  assert.ok(data.uavEvents.some(event => event.record_type === 'position'))
  assert.equal(workbookTables(data).length, 7)
  for (const sheet of workbookTables(data)) for (const header of sheet.headers) {
    assert.ok(data.fieldDefinitions.some(row => row.sheet_name === sheet.name && row.field_name === header))
    assert.ok(!/miss_count|was_missed|warning_mean_correct/.test(header))
  }
  const xlsx = createDualAnchorXlsx(data), csv = createDualAnchorCsvZip(data)
  assert.equal(new TextDecoder().decode(xlsx.slice(0, 2)), 'PK')
  assert.equal(new TextDecoder().decode(csv.slice(0, 2)), 'PK')
  const workbook = new TextDecoder().decode(xlsx)
  assert.match(workbook, /xl\/workbook.xml/)
  assert.match(workbook, /s="1"><v>1.35<\/v>/)
  if (process.env.DUAL_ANCHOR_TEST_XLSX_PATH) writeFileSync(join(tmpdir(), 'dual-anchor-export-verification.xlsx'), xlsx)
})

test('classification keeps every retry and exports the first and correct response separately', () => {
  const config = dualAnchorClassificationConfig('G01', 'B')
  const classification = createGuardClassification(config.guardEvents, 3, 42, config.motFramesPerSecond)
  const [target, other] = [classification.events.find(event => event.isTarget), classification.events.find(event => !event.isTarget)]
  const targetClick = (button, delay) => classifyGuardClick(classification, target.ballId, button, target.entryTimeMs + delay)
  assert.equal(targetClick('right', -1), null)
  assert.equal(targetClick('left', 400), false)
  assert.equal(targetClick('left', 600), false)
  assert.equal(targetClick('right', 1100), true)
  assert.equal(targetClick('right', 1200), null)
  assert.equal(classifyGuardClick(classification, other.ballId, 'right', other.entryTimeMs + 100), false)
  assert.equal(classifyGuardClick(classification, other.ballId, 'left', other.exitTimeMs), null)
  const clean = classification.events.find(event => event !== other && !event.isTarget)
  assert.equal(classifyGuardClick(classification, clean.ballId, 'left', clean.entryTimeMs + 250), true)
  const record = { ...fixture('P1', 'G01', 'T01', [], [], []), sceneVersion: 'B', dualAnchorMot: undefined, guardClassification: classification }
  const repeat = { ...record, trialId: 'T02', sceneVersion: 'A', guardClassification: createGuardClassification(dualAnchorClassificationConfig('G01', 'A').guardEvents, 3, 42) }
  const data = dualAnchorExportData([record, repeat])
  const row = data.trials[0]
  assert.equal(row.first_classification_accuracy_pct, 20)
  assert.equal(row.final_classification_completion_pct, 40)
  assert.equal(row.wrong_classification_click_count, 3)
  assert.equal(row.first_classification_wrong_count, 2)
  assert.equal(row.unanswered_classification_count, 2)
  assert.equal(row.unsuccessful_classification_count, 3)
  assert.equal(row.first_response_sample_count, 3)
  assert.equal(row.correct_response_sample_count, 2)
  assert.ok(Math.abs(row.first_response_mean_s - .25) < 1e-9)
  assert.ok(Math.abs(row.correct_classification_mean_s - .675) < 1e-9)
  assert.equal(data.trials[1].correct_classification_mean_s, null)
  assert.equal(data.summary[0].guard_event_count, 10)
  assert.equal(data.summary[0].first_classification_accuracy_pct, 10)
  assert.equal(data.guardEvents.length, 10)
  assert.equal(new Set(data.guardEvents.map(event => event.event_id)).size, 10)
  for (const [index, event] of [...classification.events, ...repeat.guardClassification.events].entries()) {
    const { participant_id, experiment_id, condition_id, trial_id, scene_version, mot_rule_version, event_id, ...detail } = data.guardEvents[index]
    assert.deepEqual(detail, dualAnchorGuardEventResult(event))
    assert.equal(scene_version, index < 5 ? 'B' : 'A')
  }
  const recovered = dualAnchorGuardEventResult(target)
  assert.equal(recovered.formal_zone_entry_time_ms, target.entryTimeMs)
  assert.equal(recovered.first_click_time_ms, target.entryTimeMs + 400)
  assert.equal(recovered.first_response_time_s, .4)
  assert.equal(recovered.first_click_correct, false)
  assert.equal(recovered.response_click_time_ms, target.entryTimeMs + 1100)
  assert.equal(recovered.response_time_s, 1.1)
  assert.equal(recovered.wrong_click_count, 2)
  assert.equal(recovered.response_status, 'success')
  const immediate = dualAnchorGuardEventResult(clean)
  assert.equal(immediate.first_click_time_ms, immediate.response_click_time_ms)
  assert.equal(immediate.first_response_time_s, immediate.response_time_s)
  assert.equal(immediate.first_click_correct, true)
  const unanswered = dualAnchorGuardEventResult(repeat.guardClassification.events[0])
  assert.deepEqual([unanswered.first_click_time_ms, unanswered.first_response_time_s, unanswered.first_click_correct, unanswered.response_click_time_ms, unanswered.response_time_s], [null, null, null, null, null])
  assert.deepEqual(data.clicks.filter(click => click.ball_id === target.ballId).map(click => click.mouse_button), ['left', 'left', 'right'])
  assert.ok(data.guardEvents.some(event => event.response_status === 'wrong_only' && event.response_time_s === null))
  assert.ok(data.guardEvents.some(event => event.response_status === 'unanswered' && event.first_response_time_s === null))
  assert.deepEqual(data.trials.map(row => [row.trial_id, row.scene_version]), [['T01', 'B'], ['T02', 'A']])
  assert.ok(workbookTables(data).every(sheet => !sheet.headers.some(header => header.startsWith('final_identification'))))
  assert.match(new TextDecoder().decode(createDualAnchorXlsx(data)), /mot-guard-classification-v1/)
  assert.match(new TextDecoder().decode(createDualAnchorCsvZip(data)), /mouse_button/)
})

test('formal single response removes both classes of ball on either result and exports separate versioned metrics', () => {
  const config = dualAnchorClassificationConfig('G01', 'B')
  const classification = createGuardClassification(config.guardEvents, 3, 42, config.motFramesPerSecond, SINGLE_RESPONSE_RULE_VERSION)
  const engine = { targets: config.motBalls.map(ball => ({ ...ball })), step: 0, random: () => 0 }
  const target = classification.events.filter(event => event.isTarget)
  const other = classification.events.filter(event => !event.isTarget)
  for (const [event, button, expected, delay] of [
    [target[0], 'right', true, 200], [target[1], 'left', false, 800],
    [other[0], 'left', true, 400], [other[1], 'right', false, 1000],
  ]) {
    assert.equal(classifyAndRemoveGuardBall(engine, classification, event.ballId - 1, button, event.entryTimeMs - 1), null)
    assert.equal(classifyAndRemoveGuardBall(engine, classification, event.ballId - 1, button, event.entryTimeMs + delay), expected)
    assert.equal(classifyGuardClick(classification, event.ballId, button === 'left' ? 'right' : 'left', event.entryTimeMs + delay + 1), null)
    assert.equal(engine.targets.some(ball => ball.id === event.ballId - 1), false)
    assert.equal(event.clicks.length, 1)
  }
  const record = { ...fixture('P1', 'G01', 'T01', [], [], []), sceneVersion: 'B', dualAnchorMot: undefined, guardClassification: classification }
  const data = dualAnchorExportData([record])
  const row = data.trials[0]
  assert.deepEqual([row.classification_correct_count, row.classification_wrong_count, row.unanswered_classification_count, row.classification_accuracy_pct, row.classification_response_pct], [2, 2, 1, 40, 80])
  assert.ok(Math.abs(row.classification_mean_s - .6) < 1e-9)
  assert.ok(Math.abs(row.correct_classification_mean_s - .3) < 1e-9)
  assert.equal(row.final_classification_completion_pct, undefined)
  assert.equal(data.clicks.length, 4)
  assert.equal(data.guardEvents.length, 5)
  assert.equal(data.guardEvents.find(event => event.ball_id === target[1].ballId).classification_response_time_s, .8)
  assert.equal(data.guardEvents.find(event => event.classification_result === 'unanswered').classification_click_time_ms, null)
  assert.ok(workbookTables(data).every(sheet => !sheet.headers.includes('final_classification_completion_pct') && !sheet.headers.includes('first_click_time_ms')))
  assert.match(new TextDecoder().decode(createDualAnchorXlsx(data)), /single-response-v2/)
  const older = { ...record, trialId: 'T02', sceneVersion: 'A', guardClassification: createGuardClassification(dualAnchorClassificationConfig('G01', 'A').guardEvents, 3, 42) }
  const mixed = dualAnchorExportData([record, older])
  assert.equal(mixed.summary.length, 2)
  assert.deepEqual(mixed.trials.map(row => row.scene_version), ['B', 'A'])
  assert.equal(mixed.summary.find(row => row.mot_rule_version === SINGLE_RESPONSE_RULE_VERSION).guard_event_count, 5)
  assert.equal(mixed.summary.find(row => row.mot_rule_version !== SINGLE_RESPONSE_RULE_VERSION).guard_event_count, 5)
})

test('duplicate IDs and ambiguous critical entries cannot be exported as valid trials', () => {
  const original = fixture('P1', 'G01', '001', [event('E1', 0, 1000)], [], [0, 1, 2, 3])
  assert.throws(() => dualAnchorExportData([original, original]), /重复试次/)
  const ambiguous = fixture('P1', 'G01', '002', [event('E1', 0, 1000), event('E2', 1, 2000)], [], [0, 1, 2, 3])
  assert.throws(() => dualAnchorExportData([ambiguous]), /恰好有一条/)
  assert.equal(dualAnchorTrialResult(ambiguous).critical_target_response_time_s, null)
})
