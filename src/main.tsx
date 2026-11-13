import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { N0FormalRunPage } from './formal/N0FormalRunPage'
import { defaultExperimentTwoPlanBSelection, type ExperimentTwoPlanBConfig, type ExperimentTwoPlanBSelection, type ExperimentTwoPlanBTrial } from './formal/experimentTwoPlanB'
import type { SituationClick, SituationEvent, SituationParams } from './formal/situationMonitoring'
import type { N3Context } from './formal/n3Trial'
import type { ScanResult } from './formal/c1RadarTrial'
import { formatRate, formatSeconds, latestUniqueRecords, resultCondition, resultKey, statsForRecord, type FormalStats, type SubTaskEvent } from './formal/resultRecords'
import { currentSessionRecords, hasUnexportedRecords } from './formal/sessionResults'
import { experimentOneConditions } from './formal/experimentOneSupport'
import { attentionLoadCondition, attentionLoadConditions, type AttentionLoadConditionId } from './formal/attentionLoadExperiment'
import { ContinuityRevisitOverview } from './formal/ContinuityRevisitOverview'
import { continuityRevisitCondition, continuityRevisitRunProfile, type ContinuityRevisitConditionId } from './formal/continuityRevisitExperiment'
import { DualAnchorOverview } from './formal/DualAnchorOverview'
import { DualAnchorPretestPage } from './pretest/DualAnchorPretestPage'
import { dualAnchorCondition, DUAL_ANCHOR_EXPERIMENT_ID, type DualAnchorConditionId } from './formal/dualAnchorExperiment'
import { dualAnchorExportData, dualAnchorTrialResult } from './formal/dualAnchorResults'
import { createDualAnchorCsvZip, createDualAnchorXlsx } from './formal/dualAnchorWorkbook'
import type { GuardOpportunity } from './formal/attentionLoadGuardZones'
import type { ContinuityRevisitMotResult } from './formal/continuityRevisitMotResults'
import type { AttentionLoadProbe } from './formal/attentionLoadLowTrial'
import type { StabilityResult } from './formal/uavStabilityTrial'
import { planBCombination, planBCondition, type FixedSpatialAnchor, type PlanBAction, type PlanBAnchorClick, type PlanBStage, type SpatialRegionAnchor } from './formal/planB'
import './style.css'

type RunStatus = '待开始' | '进行中' | '已暂停' | '已完成'
type Support = 'N0' | 'N1' | 'N2' | 'N3' | 'N4' | 'N5'
type ExperimentStage = 'one' | 'plan-b' | 'two' | 'two-plan-b' | 'attention-load' | 'continuity-revisit' | 'dual-anchor'
type Conditions = { intervention: string; timeSensitivity?: string; conditionId?: string; supportSource?: string; support: Support | '' }
export type FormalSession = { participantId: string; stage: ExperimentStage; conditions: Conditions; status: RunStatus; experimentTwoPlanBTrial?: ExperimentTwoPlanBTrial }
export type MotFormalMetrics = {
  seed: number
  triggerAtSeconds: number
  selectionSeconds?: number
  main: { correct: number; wrong: number; missed: number; total: number }
  subTask: SubTaskEvent | null
}
export type FormalRecord = {
  participantId: string; trialId: string; trialOrder?: number; stage?: ExperimentStage
  experimentId?: typeof DUAL_ANCHOR_EXPERIMENT_ID
  intervention?: string; modality?: string; support?: Support | ''; supportName?: string
  conditionId?: string; timeSensitivity?: string
  completedAt: string; status: '已完成'
  mainTaskResult: string; subTaskResult: string; attentionReturnResult: string
  stats?: FormalStats
  subTaskEvents?: SubTaskEvent[]
  n0Metrics?: MotFormalMetrics
  motMetrics?: MotFormalMetrics
  n1Marking?: { used: boolean; targetIds: number[] }
  n3Bridge?: { triggeredAtSeconds: number; context: N3Context; durationSeconds: number }
  c1Radar?: ScanResult
  attentionLoadData?: { loadLevel: 'low' | 'medium' | 'high'; supportStrategy: 'none' | 'state' | 'process'; stateAnchor?: { activatedAtMs: number | null; endedAtMs: number | null; actions: { atMs: number; action: 'add' | 'remove' | 'target_removed'; objectId: number }[]; modeEvents: { atMs: number; action: 'auto_activate' | 'manual_activate' | 'manual_deactivate' | 'uav_ended' }[]; markedObjectIds: number[]; firstMarkLatencyMs: number | null }; processAnchor?: { startedAtMs: number | null; endedAtMs: number; sourceObjectIds: number[]; anchorClicks: { atMs: number; objectId: number }[] }; motSpeed: number; motTargetIds: number[]; selectedTargetIds: number[]; probe: AttentionLoadProbe | null; uavStability?: StabilityResult | null; guardEntries?: { objectId: number; atMs: number; motSeconds: number; disturbanceSeconds: number | null }[]; guardConfirmation?: { initialTargetCount: number; confirmedObjectIds: number[]; remainingTargetCount: number; wrongConfirmationCount: number; opportunity: GuardOpportunity | null; uavClicksBefore: number; uavClicksDuring: number; uavClicksAfter: number }; uavTargetResponses: { targetId: string; appearedAtMs: number | null; scanEnteredAtMs: number | null; clickedAtMs: number | null; responseSeconds: number | null }[]; mainTaskCompletedAtMs: number }
  continuityRevisitData?: { experiment: 'continuity_revisit'; conditionId: 'G01' | 'G02' | 'G04' | 'G06' | 'G07' | 'G09'; continuitySupport: 'none' | 'identity' | 'process'; revisitGuidance: 'none' | 'visual'; secondaryLoad: 'low' | 'high'; reusedTaskCondition: 'B-L' | 'B-H'; identityAnchor?: { activatedAtMs: number | null; colorByObjectId?: Record<number, string>; numberByObjectId?: Record<number, number> }; processAnchor?: { activatedAtMs: number | null; numberByObjectId: Record<number, number>; trajectories: { objectId: number; anchorNumber: number; start: { x: number; y: number }; points: { x: number; y: number }[]; removed: boolean }[]; anchorClicks: { atMs: number; objectId: number }[] }; visualGuidance?: { activatedAtMs: number | null; events: { zoneId: string; objectId: number; atMs: number }[] } }
  continuityRevisitMot?: ContinuityRevisitMotResult
  dualAnchorMot?: ContinuityRevisitMotResult
  dualAnchorData?: { experimentId: typeof DUAL_ANCHOR_EXPERIMENT_ID; conditionId: DualAnchorConditionId; supportStrategy: 'none' | 'target' | 'event' | 'dual'; targetAnchorEnabled: boolean; targetAnchorVisualStatus: 'pending_configuration' | 'configured' | 'not_applicable'; targetAnchorActivatedAtMs: number | null; eventAnchorEnabled: boolean; eventAnchorScope: 'uav-active' | 'mot-running'; eventAnchorActivatedAtMs: number | null; eventAnchorEvents: { zoneId: string; objectId: number; atMs: number }[]; eventAnchorDetails?: { warningVisits: { zoneId: string; ballId: number; isTarget: boolean; entryTimeMs: number; exitTimeMs: number | null }[]; visualWarnings: { zoneId: string; startTimeMs: number; endTimeMs: number | null }[]; formalZoneEntries: { eventId: string; ballId: number; zoneId: string; isTarget: boolean; entryTimeMs: number; responseTimeMs: number | null; isCorrectlyResponded: boolean; isMissed: boolean }[]; responses: { objectId: number; atMs: number; motSeconds: number; scanSeconds: number | null; phase: 'pre_uav' | 'during_uav' | 'post_uav'; result: 'correct' | 'wrong' | 'invalid' }[]; warningEndedAtMs: number | null }; uavLoad: 'low' | 'high'; reusedTaskCondition: 'B-L' | 'B-H'; trialStartTimestamp: string; trialEndTimestamp: string; motTargetIds: number[]; selectedTargetIds: number[]; targetMarking?: { markingPhaseStartTime: number | null; markingPhaseEndTime: number | null; markingEnabledTime: number | null; markingDisabledTime: number | null; markEvents: { eventType: 'mark' | 'unmark'; atMs: number; ballId: number; x: number; y: number; markedBefore: boolean; markedAfter: boolean }[]; markedBallIds: number[]; finalMarkedCount: number; manualLockTime: number | null; autoLockTime: number | null; lockReason: 'manual_confirm' | 'uav_onset' | null; correctMarkedCount: number; incorrectMarkedCount: number; markingAccuracy: number | null } }
  experimentOneData?: { motTargetIds: number[]; selectedTargetIds: number[]; mainTaskCompletedAtMs: number; markerFirstEnabledAtMs: number | null; markingCompletedAtMs: number | null; bridgePresentedAtMs: number | null; activeSupportTypes: ('marking' | 'trajectory')[] }
  planBData?: { selectedStage: string; selectedAnchorType: string; referenceType: string; configurationId: string; supportStage: string; anchorStrategy: string; baselineType: string; preTransferSupport: string; returnSupport: string; secondaryTaskMode: 'T1'; guidanceMode: 'S1_cross_modal'; motTargetIds: number[]; selectedTargetIds: number[]; mainTaskCompletedAtMs: number; markerFirstEnabledAtMs: number | null; markingCompletedAtMs: number | null; markerActions: PlanBAction[]; markedObjectIds: number[]; fixedSpatialAnchors: (FixedSpatialAnchor | SpatialRegionAnchor)[]; preHistoryStartedAtMs: number | null; preHistoryPresentedAtMs: number | null; preHistoryDurationSeconds: number; returnHistoryStartedAtMs: number | null; returnHistoryPresentedAtMs: number | null; historyAnchorClicks: PlanBAnchorClick[]; temporaryTraceTriggerCount: number }
  experimentTwoPlanBData?: ExperimentTwoPlanBConfig & { trialStartTimestamp: string; motSpeed: number; motTargetIds: number[]; selectedTargetIds: number[] }
  experimentTwoSituationData?: { experiment: 'Experiment2'; plan: 'PlanB'; conditionId: 'PB-A1-B1-C1' | 'PB-A1-B1-C2'; mainTaskType: 'situation_monitoring'; mainTaskDemand: 'low'; secondaryTaskType: 'T2'; secondaryTimeSensitivity: 'low'; interventionStrategy: 'crossmodal_guidance' | 'direct_intervention'; clockOriginEpochMs: number; trialStartTimestamp: string; trialStartAtMs: number; trialEndAtMs: number; seed: number; params: SituationParams; events: SituationEvent[]; clicks: SituationClick[]; correct: number; wrong: number; missed: number; accuracy: number; anomalyDuringSecondary: number; correctDuringSecondary: number; missedDuringSecondary: number; responseBeforeSecondaryMs: number | null; responseAfterSecondaryMs: number | null; firstValidAfterSecondaryAtMs: number | null; directInterventionTriggeredAt: number | null; directInterventionVisibleAt: number | null; directInterventionEndedAt: number | null }
}
type SavedState = {
  participantId: string
  conditions: Conditions
  planBSelectedStage: Exclude<PlanBStage, 'none'>
  planBSelectedAnchor: 'S1' | 'S2'
  experimentTwoPlanBSelection: ExperimentTwoPlanBSelection
  experimentTwoPlanBTrial: ExperimentTwoPlanBTrial | null
  experimentTwoPlanBTrials: ExperimentTwoPlanBTrial[]
  attentionLoadConditionId: AttentionLoadConditionId | null
  continuityRevisitConditionId: ContinuityRevisitConditionId | null
  dualAnchorConditionId: DualAnchorConditionId
  activeFormal: FormalSession | null
  formalRecords: FormalRecord[]
}
export type Platform = { state: SavedState; setState: React.Dispatch<React.SetStateAction<SavedState>>; markExported: (records: FormalRecord[]) => void }

const supports = experimentOneConditions
function newParticipantSession(): SavedState {
  return {
    participantId: '',
    conditions: { intervention: '', timeSensitivity: '', support: '' }, planBSelectedStage: 'N1', planBSelectedAnchor: 'S1', experimentTwoPlanBSelection: { ...defaultExperimentTwoPlanBSelection }, experimentTwoPlanBTrial: null, experimentTwoPlanBTrials: [], attentionLoadConditionId: null, continuityRevisitConditionId: null, dualAnchorConditionId: 'G01', activeFormal: null, formalRecords: [],
  }
}
function usePlatform(): Platform {
  const [state, setState] = useState<SavedState>(newParticipantSession)
  const recordsRef = useRef(state.formalRecords)
  const exportedRecordsRef = useRef(new Set<FormalRecord>())
  recordsRef.current = state.formalRecords
  useEffect(() => {
    try { localStorage.removeItem('attention-platform-single-page-v1') } catch { /* Storage may be unavailable. */ }
  }, [])
  useEffect(() => {
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      if (!hasUnexportedRecords(recordsRef.current, exportedRecordsRef.current)) return
      event.preventDefault(); event.returnValue = ''
    }
    window.addEventListener('beforeunload', warnBeforeLeaving)
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving)
  }, [])
  function markExported(records: FormalRecord[]) {
    records.forEach(record => exportedRecordsRef.current.add(record))
  }
  return { state, setState, markExported }
}
function conditionText(stage: ExperimentStage, conditions: Conditions) {
  if (stage === 'attention-load') { const condition = attentionLoadCondition(conditions.conditionId); return condition ? `${condition.id}｜${condition.name}` : '请选择实验条件' }
  if (stage === 'plan-b') { const condition = planBCondition(conditions.conditionId); return condition ? `实验一 Plan B｜${condition.id} ${condition.name}` : '实验一 Plan B｜请选择条件' }
  if (stage === 'one') {
    const support = supports.find(item => item.id === conditions.support)
    return support ? `实验一 Plan A｜${support.id} ${support.name}` : '实验一 Plan A｜请选择主任务支持条件'
  }
  return '请选择实验条件'
}
function stageLabel(record: FormalRecord) { return record.stage === 'one' ? '实验一 Plan A' : record.stage === 'plan-b' ? '实验一 Plan B' : record.stage === 'attention-load' ? '次任务负荷与注意支持实验' : record.stage === 'continuity-revisit' ? '主任务连续性支持与注意回访引导实验' : record.stage === 'dual-anchor' ? '双锚点认知支持实验' : '旧版实验' }
function supportType(record: FormalRecord) {
  if (record.stage === 'dual-anchor') return record.supportName || '无支持'
  if (record.stage === 'continuity-revisit') return record.supportName || '无支持 × 无引导'
  if (record.experimentTwoSituationData) return `有人车协同态势持续监控 · T2低时间敏感性 · ${record.experimentTwoSituationData.interventionStrategy === 'direct_intervention' ? 'S2视觉直接介入' : 'S1跨模态注意引导'}`
  if (record.stage === 'two-plan-b') return '低注意需求 · T2低时间敏感性 · S1跨模态注意引导'
  if (record.stage === 'plan-b') return `${record.planBData?.supportStage ?? ''} ${record.planBData?.anchorStrategy ?? ''} ${record.supportName ?? ''}`.trim()
  if (record.stage === 'two' && record.supportName) return record.supportName
  if (record.stage === 'one' && !record.experimentOneData && record.supportName) return `${record.support || ''} ${record.supportName}`.trim()
  const support = supports.find(item => item.id === record.support)
  return support ? `${support.id} ${support.name}` : record.supportName || (record.stage === 'two' ? '采用实验一筛选结果' : '未记录')
}
function download(filename: string, body: string, mime: string, bom = false) {
  const url = URL.createObjectURL(new Blob([bom ? '\uFEFF' : '', body], { type: mime }))
  const link = document.createElement('a'); link.href = url; link.download = filename
  document.body.appendChild(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function downloadBytes(filename: string, bytes: Uint8Array, mime: string) {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }))
  const link = document.createElement('a'); link.href = url; link.download = filename
  document.body.appendChild(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const csvColumns: { title: string; value: (record: FormalRecord, stats: FormalStats) => string }[] = [
  { title: '被试编号', value: record => record.participantId },
  { title: '实验序号', value: record => stageLabel(record) },
  { title: '实验条件', value: record => resultCondition(record) },
  { title: '支持类型', value: record => supportType(record) },
  { title: '主任务正确率', value: (_record, stats) => stats.mainAccuracy === null ? '' : formatRate(stats.mainAccuracy) },
  { title: '主任务正确数', value: (_record, stats) => stats.mainCorrect?.toString() ?? '' },
  { title: '主任务错误数', value: (_record, stats) => stats.mainWrong?.toString() ?? '' },
  { title: '主任务漏选数', value: (_record, stats) => stats.mainMissed?.toString() ?? '' },
  { title: '主任务选择用时', value: (_record, stats) => stats.selectionSeconds === null ? '' : formatSeconds(stats.selectionSeconds) },
  { title: '次任务触发次数', value: (_record, stats) => stats.subTriggered?.toString() ?? '' },
  { title: '次任务正确次数', value: (_record, stats) => stats.subCorrect?.toString() ?? '' },
  { title: '次任务错误次数', value: (_record, stats) => stats.subWrong?.toString() ?? '' },
  { title: '次任务漏选次数', value: (_record, stats) => stats.subMissed?.toString() ?? '' },
  { title: '次任务正确率', value: (_record, stats) => stats.subAccuracy === null ? '' : formatRate(stats.subAccuracy) },
  { title: '次任务漏选率', value: (_record, stats) => stats.subMissRate === null ? '' : formatRate(stats.subMissRate) },
  { title: '次任务平均反应时间', value: (_record, stats) => stats.subAverageResponseSeconds === null ? '' : formatSeconds(stats.subAverageResponseSeconds) },
  { title: '扫描捕获数', value: record => record.c1Radar?.capturedCount.toString() ?? '' },
  { title: '扫描误选数', value: record => record.c1Radar?.wrongCount.toString() ?? '' },
  { title: '扫描错失数', value: record => record.c1Radar?.missedCount.toString() ?? '' },
  { title: '扫描有效目标总数', value: record => record.c1Radar?.vehicleTargetCount?.toString() ?? '' },
  { title: '扫描捕获正确率', value: record => record.c1Radar?.captureAccuracy === undefined ? '' : formatRate(record.c1Radar.captureAccuracy) },
  { title: '扫描随机种子', value: record => record.c1Radar?.seed.toString() ?? '' },
  { title: '时钟起点(Unix ms)', value: record => record.c1Radar?.clockOriginEpochMs.toFixed(3) ?? '' },
  { title: '次任务触发时间戳(ms)', value: record => record.c1Radar?.triggeredAtMs.toFixed(3) ?? '' },
  { title: '工作区呈现时间戳(ms)', value: record => record.c1Radar?.presentedAtMs?.toFixed(3) ?? '' },
  { title: '工作区开始展开时间戳(ms)', value: record => record.c1Radar?.workspaceExpansionStartedAtMs?.toFixed(3) ?? '' },
  { title: '工作区完整呈现时间戳(ms)', value: record => record.c1Radar?.workspaceFullyPresentedAtMs?.toFixed(3) ?? '' },
  { title: '注意引导时间戳(ms)', value: record => record.c1Radar?.cueAtMs?.toFixed(3) ?? '' },
  { title: '光线动画结束时间戳(ms)', value: record => record.c1Radar?.introEndedAtMs?.toFixed(3) ?? '' },
  { title: '扫描正式启动时间戳(ms)', value: record => record.c1Radar?.formalStartedAtMs?.toFixed(3) ?? record.c1Radar?.enteredAtMs?.toFixed(3) ?? '' },
  { title: '首次目标点击时间戳(ms)', value: record => record.c1Radar?.firstClickAtMs?.toFixed(3) ?? '' },
  { title: '首次有效点击时间戳(ms)', value: record => record.c1Radar?.firstValidClickAtMs?.toFixed(3) ?? '' },
  { title: '扫描结束时间戳(ms)', value: record => record.c1Radar?.endedAtMs.toFixed(3) ?? '' },
  { title: '次任务完成时长(ms)', value: record => record.experimentTwoSituationData && record.c1Radar?.formalStartedAtMs !== null && record.c1Radar?.formalStartedAtMs !== undefined ? (record.c1Radar.endedAtMs - record.c1Radar.formalStartedAtMs).toFixed(3) : '' },
  { title: '扫描参数(JSON)', value: record => record.c1Radar ? JSON.stringify(record.c1Radar.params) : '' },
  { title: '扫描点击记录(JSON)', value: record => record.c1Radar ? JSON.stringify(record.c1Radar.clicks) : '' },
  { title: '目标预定扫描窗口(JSON)', value: record => record.c1Radar ? JSON.stringify(record.c1Radar.plannedWindows ?? []) : '' },
  { title: '目标扫描窗口(JSON)', value: record => record.c1Radar ? JSON.stringify(record.c1Radar.targetTimings) : '' },
  { title: 'participant_id', value: record => record.participantId },
  { title: 'experiment_id', value: record => record.experimentId ?? '' },
  { title: 'experiment_stage', value: record => record.stage === 'one' ? 'experiment_1' : record.stage === 'plan-b' ? 'experiment_1_plan_b' : record.stage === 'two' ? 'experiment_2' : record.stage === 'two-plan-b' ? 'experiment_2_plan_b' : record.stage === 'continuity-revisit' ? 'continuity_revisit' : record.stage === 'dual-anchor' ? 'dual_anchor_cognitive_support' : '' },
  { title: 'condition_id', value: record => record.conditionId || record.support || '' },
  { title: 'trial_id', value: record => record.trialId },
  { title: 'trial_order', value: record => record.trialOrder?.toString() ?? '' },
  { title: 'mot_target_ids', value: record => record.experimentOneData || record.planBData || record.experimentTwoPlanBData ? JSON.stringify(record.experimentOneData?.motTargetIds ?? record.planBData?.motTargetIds ?? record.experimentTwoPlanBData?.motTargetIds) : '' },
  { title: 'selected_target_ids', value: record => record.experimentOneData || record.planBData || record.experimentTwoPlanBData ? JSON.stringify(record.experimentOneData?.selectedTargetIds ?? record.planBData?.selectedTargetIds ?? record.experimentTwoPlanBData?.selectedTargetIds) : '' },
  { title: 'main_task_completed_at_ms', value: record => (record.experimentOneData?.mainTaskCompletedAtMs ?? record.planBData?.mainTaskCompletedAtMs)?.toFixed(3) ?? '' },
  { title: 'mot_correct_count', value: record => record.experimentOneData || record.planBData || record.experimentTwoPlanBData ? (record.motMetrics?.main.correct ?? '').toString() : '' },
  { title: 'mot_final_accuracy', value: record => (record.experimentOneData || record.planBData || record.experimentTwoPlanBData) && record.motMetrics?.main.total ? (record.motMetrics.main.correct / record.motMetrics.main.total).toFixed(4) : '' },
  { title: 'subtask_triggered_at_ms', value: record => record.experimentOneData || record.planBData ? record.c1Radar?.triggeredAtMs.toFixed(3) ?? '' : '' },
  { title: 'scan_started_at_ms', value: record => record.experimentOneData || record.planBData ? record.c1Radar?.formalStartedAtMs?.toFixed(3) ?? '' : '' },
  { title: 'first_valid_interaction_at_ms', value: record => record.experimentOneData || record.planBData ? record.c1Radar?.firstValidClickAtMs?.toFixed(3) ?? '' : '' },
  { title: 'correct_capture_count', value: record => record.experimentOneData || record.planBData ? record.c1Radar?.capturedCount.toString() ?? '' : '' },
  { title: 'wrong_click_count', value: record => record.experimentOneData || record.planBData ? record.c1Radar?.wrongCount.toString() ?? '' : '' },
  { title: 'missed_target_count', value: record => record.experimentOneData || record.planBData ? record.c1Radar?.missedCount.toString() ?? '' : '' },
  { title: 'total_valid_targets', value: record => record.experimentOneData || record.planBData ? record.c1Radar?.vehicleTargetCount.toString() ?? '' : '' },
  { title: 'capture_rate', value: record => record.experimentOneData || record.planBData ? record.c1Radar?.captureAccuracy.toFixed(4) ?? '' : '' },
  { title: 'scan_ended_at_ms', value: record => record.experimentOneData || record.planBData ? record.c1Radar?.endedAtMs.toFixed(3) ?? '' : '' },
  { title: 'marker_first_enabled_at_ms', value: record => (record.experimentOneData?.markerFirstEnabledAtMs ?? record.planBData?.markerFirstEnabledAtMs)?.toFixed(3) ?? '' },
  { title: 'marked_target_ids', value: record => record.n1Marking ? JSON.stringify(record.n1Marking.targetIds) : '' },
  { title: 'marking_completed_at_ms', value: record => (record.experimentOneData?.markingCompletedAtMs ?? record.planBData?.markingCompletedAtMs)?.toFixed(3) ?? '' },
  { title: 'trajectory_presented_at_ms', value: record => (record.experimentOneData?.bridgePresentedAtMs ?? record.planBData?.returnHistoryPresentedAtMs)?.toFixed(3) ?? '' },
  { title: 'active_support_types', value: record => record.experimentOneData ? JSON.stringify(record.experimentOneData.activeSupportTypes) : '' },
  { title: 'plan_b_support_stage', value: record => record.planBData?.supportStage ?? '' },
  { title: 'plan_b_anchor_strategy', value: record => record.planBData?.anchorStrategy ?? '' },
  { title: 'plan_b_baseline_type', value: record => record.planBData?.baselineType ?? '' },
  { title: 'plan_b_pre_support', value: record => record.planBData?.preTransferSupport ?? '' },
  { title: 'plan_b_return_support', value: record => record.planBData?.returnSupport ?? '' },
  { title: 'plan_b_guidance_mode', value: record => record.planBData?.guidanceMode ?? '' },
  { title: 'plan_b_secondary_task_mode', value: record => record.planBData?.secondaryTaskMode ?? '' },
  { title: 'plan_b_mot_target_ids', value: record => record.planBData ? JSON.stringify(record.planBData.motTargetIds) : '' },
  { title: 'plan_b_selected_target_ids', value: record => record.planBData ? JSON.stringify(record.planBData.selectedTargetIds) : '' },
  { title: 'plan_b_marker_actions', value: record => record.planBData ? JSON.stringify(record.planBData.markerActions) : '' },
  { title: 'plan_b_marked_object_ids', value: record => record.planBData ? JSON.stringify(record.planBData.markedObjectIds) : '' },
  { title: 'condition_stage', value: record => record.stage === 'plan-b' && record.conditionId === 'N2_S1' ? record.planBData?.selectedStage ?? '' : '' },
  { title: 'state_anchor_activation_time', value: record => record.stage === 'plan-b' && record.conditionId === 'N2_S1' ? record.planBData?.markerFirstEnabledAtMs?.toFixed(3) ?? '' : '' },
  { title: 'selected_object_ids', value: record => record.stage === 'plan-b' && record.conditionId === 'N2_S1' ? JSON.stringify(record.planBData?.markedObjectIds ?? []) : '' },
  { title: 'state_anchor_click_count', value: record => record.stage === 'plan-b' && record.conditionId === 'N2_S1' ? String(record.planBData?.markerActions.length ?? 0) : '' },
  { title: 'state_anchor_cancel_count', value: record => record.stage === 'plan-b' && record.conditionId === 'N2_S1' ? String(record.planBData?.markerActions.filter(action => action.action === 'remove').length ?? 0) : '' },
  { title: 'state_anchor_selection_timestamps', value: record => record.stage === 'plan-b' && record.conditionId === 'N2_S1' ? JSON.stringify(record.planBData?.markerActions.filter(action => action.action === 'add').map(({ objectId, atMs }) => ({ objectId, atMs })) ?? []) : '' },
  { title: 'plan_b_fixed_spatial_anchors', value: record => record.planBData ? JSON.stringify(record.planBData.fixedSpatialAnchors) : '' },
  { title: 'plan_b_fixed_spatial_anchor_count', value: record => record.planBData?.fixedSpatialAnchors.length.toString() ?? '' },
  { title: 'spatial_anchor_count', value: record => record.planBData?.configurationId === 'spatial_process_reference' ? String(record.planBData.fixedSpatialAnchors.length) : '' },
  { title: 'spatial_anchor_positions', value: record => record.planBData?.configurationId === 'spatial_process_reference' ? JSON.stringify(record.planBData.fixedSpatialAnchors.map(anchor => ({ x: anchor.x, y: anchor.y, ...('width' in anchor ? { width: anchor.width, height: anchor.height } : {}) }))) : '' },
  { title: 'spatial_anchor_creation_timestamps', value: record => record.planBData?.configurationId === 'spatial_process_reference' ? JSON.stringify(record.planBData.markerActions.filter(action => action.action === 'add').map(action => action.atMs)) : '' },
  { title: 'spatial_anchor_cancel_count', value: record => record.planBData?.configurationId === 'spatial_process_reference' ? String(record.planBData.markerActions.filter(action => action.action === 'remove').length) : '' },
  { title: 'process_trace_start_time', value: record => record.planBData?.configurationId === 'spatial_process_reference' ? record.planBData.returnHistoryStartedAtMs?.toFixed(3) ?? '' : '' },
  { title: 'plan_b_pre_history_started_at_ms', value: record => record.planBData?.preHistoryStartedAtMs?.toFixed(3) ?? '' },
  { title: 'plan_b_pre_history_presented_at_ms', value: record => record.planBData?.preHistoryPresentedAtMs?.toFixed(3) ?? '' },
  { title: 'plan_b_pre_history_duration_s', value: record => record.planBData?.preHistoryDurationSeconds.toString() ?? '' },
  { title: 'plan_b_return_history_started_at_ms', value: record => record.planBData?.returnHistoryStartedAtMs?.toFixed(3) ?? '' },
  { title: 'plan_b_return_history_presented_at_ms', value: record => record.planBData?.returnHistoryPresentedAtMs?.toFixed(3) ?? '' },
  { title: 'history_anchor_click_count', value: record => record.planBData?.historyAnchorClicks.length.toString() ?? '' },
  { title: 'history_anchor_first_click_time', value: record => record.planBData?.historyAnchorClicks[0]?.atMs.toFixed(3) ?? '' },
  { title: 'history_anchor_clicked_object_ids', value: record => record.planBData ? JSON.stringify(record.planBData.historyAnchorClicks.map(click => click.objectId)) : '' },
  { title: 'temporary_trace_trigger_count', value: record => record.planBData?.temporaryTraceTriggerCount.toString() ?? '' },
  { title: 'experiment_plan', value: record => record.stage === 'plan-b' || record.stage === 'two-plan-b' ? 'PlanB' : record.stage === 'one' ? 'PlanA' : '' },
  { title: 'experiment', value: record => record.experimentTwoPlanBData?.experiment ?? record.experimentTwoSituationData?.experiment ?? '' },
  { title: 'plan', value: record => record.experimentTwoPlanBData?.plan ?? record.experimentTwoSituationData?.plan ?? '' },
  { title: 'mainTaskDemand', value: record => record.experimentTwoPlanBData?.mainTaskDemand ?? record.experimentTwoSituationData?.mainTaskDemand ?? '' },
  { title: 'secondaryTimeSensitivity', value: record => record.experimentTwoPlanBData?.secondaryTimeSensitivity ?? record.experimentTwoSituationData?.secondaryTimeSensitivity ?? '' },
  { title: 'interventionStrategy', value: record => record.experimentTwoPlanBData?.interventionStrategy ?? record.experimentTwoSituationData?.interventionStrategy ?? '' },
  { title: 'mot_speed', value: record => record.experimentTwoPlanBData?.motSpeed.toString() ?? '' },
  { title: 'main_task_type', value: record => record.experimentTwoSituationData?.mainTaskType ?? '' },
  { title: 'secondary_task_type', value: record => record.experimentTwoSituationData?.secondaryTaskType ?? '' },
  { title: 'situation_trial_start_ms', value: record => record.experimentTwoSituationData?.trialStartAtMs.toFixed(3) ?? '' },
  { title: 'situation_trial_end_ms', value: record => record.experimentTwoSituationData?.trialEndAtMs.toFixed(3) ?? '' },
  { title: 'situation_seed', value: record => record.experimentTwoSituationData?.seed.toString() ?? '' },
  { title: 'situation_params_json', value: record => record.experimentTwoSituationData ? JSON.stringify(record.experimentTwoSituationData.params) : '' },
  { title: 'situation_events_json', value: record => record.experimentTwoSituationData ? JSON.stringify(record.experimentTwoSituationData.events) : '' },
  { title: 'situation_clicks_json', value: record => record.experimentTwoSituationData ? JSON.stringify(record.experimentTwoSituationData.clicks) : '' },
  { title: 'situation_correct_count', value: record => record.experimentTwoSituationData?.correct.toString() ?? '' },
  { title: 'situation_wrong_count', value: record => record.experimentTwoSituationData?.wrong.toString() ?? '' },
  { title: 'situation_missed_count', value: record => record.experimentTwoSituationData?.missed.toString() ?? '' },
  { title: 'situation_accuracy', value: record => record.experimentTwoSituationData?.accuracy.toFixed(4) ?? '' },
  { title: 'situation_anomalies_during_secondary', value: record => record.experimentTwoSituationData?.anomalyDuringSecondary.toString() ?? '' },
  { title: 'situation_correct_during_secondary', value: record => record.experimentTwoSituationData?.correctDuringSecondary.toString() ?? '' },
  { title: 'situation_missed_during_secondary', value: record => record.experimentTwoSituationData?.missedDuringSecondary.toString() ?? '' },
  { title: 'situation_response_before_secondary_ms', value: record => record.experimentTwoSituationData?.responseBeforeSecondaryMs?.toFixed(3) ?? '' },
  { title: 'situation_response_after_secondary_ms', value: record => record.experimentTwoSituationData?.responseAfterSecondaryMs?.toFixed(3) ?? '' },
  { title: 'situation_first_valid_after_secondary_ms', value: record => record.experimentTwoSituationData?.firstValidAfterSecondaryAtMs?.toFixed(3) ?? '' },
  { title: 'directInterventionTriggeredAt', value: record => record.experimentTwoSituationData?.directInterventionTriggeredAt?.toFixed(3) ?? '' },
  { title: 'directInterventionVisibleAt', value: record => record.experimentTwoSituationData?.directInterventionVisibleAt?.toFixed(3) ?? '' },
  { title: 'directInterventionEndedAt', value: record => record.experimentTwoSituationData?.directInterventionEndedAt?.toFixed(3) ?? '' },
  { title: 'trial_start_timestamp', value: record => record.experimentTwoPlanBData?.trialStartTimestamp ?? record.experimentTwoSituationData?.trialStartTimestamp ?? '' },
  { title: 'support_stage', value: record => record.planBData?.supportStage ?? '' },
  { title: 'anchor_strategy', value: record => record.planBData?.anchorStrategy ?? '' },
  { title: 'is_baseline', value: record => record.planBData ? String(record.planBData.baselineType === 'no_support') : '' },
  { title: 'is_additional_combination_reference', value: record => record.planBData ? String(record.planBData.baselineType === 'additional_combination_reference') : '' },
  { title: 'mot_error_count', value: record => record.planBData ? record.motMetrics?.main.wrong.toString() ?? '' : '' },
  { title: 'radar_correct_count', value: record => record.planBData ? record.c1Radar?.capturedCount.toString() ?? '' : '' },
  { title: 'radar_false_click_count', value: record => record.planBData ? record.c1Radar?.wrongCount.toString() ?? '' : '' },
  { title: 'radar_missed_count', value: record => record.planBData ? record.c1Radar?.missedCount.toString() ?? '' : '' },
  { title: 'secondary_task_onset_time', value: record => record.planBData ? record.c1Radar?.triggeredAtMs.toFixed(3) ?? '' : '' },
  { title: 'secondary_task_end_time', value: record => record.planBData ? record.c1Radar?.endedAtMs.toFixed(3) ?? '' : '' },
  { title: 'mot_selection_time', value: record => record.planBData ? record.motMetrics?.selectionSeconds?.toFixed(3) ?? '' : '' },
  { title: 'trajectory_support_stage', value: record => record.planBData ? [record.planBData.preTransferSupport === 'process_history' ? 'pre_transfer' : '', record.planBData.returnSupport === 'process_history' ? 'return' : ''].filter(Boolean).join('+') : '' },
  { title: 'selected_stage', value: record => record.planBData?.selectedStage ?? '' },
  { title: 'selected_anchor_type', value: record => record.planBData?.selectedAnchorType ?? '' },
  { title: 'reference_type', value: record => record.planBData?.referenceType ?? '' },
  { title: 'configuration_id', value: record => record.planBData?.configurationId ?? '' },
  { title: 'pre_transfer_support', value: record => record.planBData ? ({ none: 'none', state_identity: 'state', process_history: 'process', fixed_spatial_anchor: 'spatial' }[record.planBData.preTransferSupport] ?? '') : '' },
  { title: 'return_support', value: record => record.planBData ? ({ none: 'none', state_identity: 'state', process_history: 'process' }[record.planBData.returnSupport] ?? '') : '' },
  { title: 'attention_load_level', value: record => record.attentionLoadData?.loadLevel ?? '' },
  { title: 'attention_support_strategy', value: record => record.attentionLoadData?.supportStrategy ?? '' },
  { title: 'attention_mot_speed', value: record => record.attentionLoadData?.motSpeed.toString() ?? '' },
  { title: 'attention_mot_target_ids', value: record => record.attentionLoadData ? JSON.stringify(record.attentionLoadData.motTargetIds) : '' },
  { title: 'attention_selected_target_ids', value: record => record.attentionLoadData ? JSON.stringify(record.attentionLoadData.selectedTargetIds) : '' },
  { title: 'guard_confirmation_json', value: record => record.attentionLoadData?.guardConfirmation ? JSON.stringify(record.attentionLoadData.guardConfirmation) : '' },
  { title: 'state_anchor_json', value: record => record.attentionLoadData?.stateAnchor ? JSON.stringify(record.attentionLoadData.stateAnchor) : '' },
  { title: 'process_anchor_json', value: record => record.attentionLoadData?.processAnchor ? JSON.stringify(record.attentionLoadData.processAnchor) : '' },
  { title: 'uav_safe_lane_rate', value: record => record.attentionLoadData?.uavStability?.safeLaneRate?.toFixed(3) ?? '' },
  { title: 'uav_average_deviation', value: record => record.attentionLoadData?.uavStability?.averageDeviation?.toFixed(3) ?? '' },
  { title: 'uav_deviation_rate', value: record => record.attentionLoadData?.uavStability?.deviationRate?.toFixed(3) ?? '' },
  { title: 'uav_average_correction_rt_seconds', value: record => record.attentionLoadData?.uavStability?.averageCorrectionRTSeconds?.toFixed(3) ?? '' },
  { title: 'uav_safe_departure_events', value: record => record.attentionLoadData?.uavStability?.safeDepartureEventCount.toString() ?? '' },
  { title: 'uav_total_key_presses', value: record => record.attentionLoadData?.uavStability?.totalPressCount.toString() ?? '' },
  { title: 'uav_stability_json', value: record => record.attentionLoadData?.uavStability ? JSON.stringify(record.attentionLoadData.uavStability) : '' },
  { title: 'continuity_revisit_strategy_json', value: record => record.continuityRevisitData ? JSON.stringify(record.continuityRevisitData) : '' },
  { title: 'dual_anchor_experiment_id', value: record => record.dualAnchorData?.experimentId ?? '' },
  { title: 'dual_anchor_strategy_json', value: record => record.dualAnchorData ? JSON.stringify(record.dualAnchorData) : '' },
  { title: 'dual_anchor_mot_result_json', value: record => record.dualAnchorMot ? JSON.stringify(record.dualAnchorMot) : '' },
  { title: 'continuity_remaining_targets', value: record => record.continuityRevisitMot?.finalIdentification.remainingTargetCount.toString() ?? '' },
  { title: 'continuity_identification_accuracy_percent', value: record => record.continuityRevisitMot?.finalIdentification.identificationAccuracy?.toFixed(3) ?? '' },
  { title: 'continuity_correct_identifications', value: record => record.continuityRevisitMot?.finalIdentification.correctIdentificationCount.toString() ?? '' },
  { title: 'continuity_incorrect_identifications', value: record => record.continuityRevisitMot?.finalIdentification.incorrectIdentificationCount.toString() ?? '' },
  { title: 'continuity_identification_seconds', value: record => record.continuityRevisitMot?.finalIdentification.identificationSeconds?.toFixed(3) ?? '' },
  { title: 'continuity_guard_accuracy_percent', value: record => record.continuityRevisitMot?.guardRecognition.recognitionAccuracy?.toFixed(3) ?? '' },
  { title: 'continuity_guard_correct_clicks', value: record => record.continuityRevisitMot?.guardRecognition.correctClickCount.toString() ?? '' },
  { title: 'continuity_guard_misses', value: record => record.continuityRevisitMot?.guardRecognition.missedCount.toString() ?? '' },
  { title: 'continuity_guard_wrong_clicks', value: record => record.continuityRevisitMot?.guardRecognition.wrongClickCount.toString() ?? '' },
  { title: 'continuity_guard_average_correct_rt_seconds', value: record => record.continuityRevisitMot?.guardRecognition.averageCorrectResponseSeconds?.toFixed(3) ?? '' },
  { title: 'continuity_guard_events_json', value: record => record.continuityRevisitMot ? JSON.stringify(record.continuityRevisitMot.guardRecognition.events) : '' },
]
function exportRecords(records: FormalRecord[], filename: string) {
  if (!records.length) return
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`
  const lines = [csvColumns.map(column => escape(column.title)).join(','), ...records.map(record => {
    const stats = statsForRecord(record)
    return csvColumns.map(column => escape(column.value(record, stats))).join(',')
  })]
  download(filename, lines.join('\r\n'), 'text/csv;charset=utf-8', true)
}
function exportSingleRecord(record: FormalRecord) {
  const safe = (value: string) => value.replace(/[^\p{L}\p{N}_-]/gu, '_')
  exportRecords([record], `${safe(record.participantId)}_${record.stage || 'legacy'}_${safe(resultCondition(record))}${record.stage === 'two-plan-b' ? `_${safe(record.trialId)}` : ''}.csv`)
}
function ResultMetric({ label, value }: { label: string; value: string | number }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>
}
function ResultRecord({ record, markExported }: { record: FormalRecord; markExported: Platform['markExported'] }) {
  if (record.stage === 'dual-anchor') return <DualAnchorResultRecord record={record} markExported={markExported} />
  const stats = statsForRecord(record)
  const value = (item: number | null) => item === null ? '—' : item
  const flight = record.attentionLoadData?.uavStability
  const continuityMot = record.continuityRevisitMot ?? record.dualAnchorMot
  const final = continuityMot?.finalIdentification
  const guard = continuityMot?.guardRecognition
  return <article className="result-record"><div className="result-record-head"><div className="result-record-identity"><strong>被试 {record.participantId}</strong><span>{stageLabel(record)}</span><span>{resultCondition(record)}</span><small>{supportType(record)}</small></div><button type="button" className="button button-secondary" onClick={() => { exportSingleRecord(record); markExported([record]) }}>导出 CSV</button></div>
    <div className="result-record-stats">{record.stage === 'continuity-revisit' ? <section className="continuity-main-results"><h3>主任务表现</h3>
      <div className="continuity-main-module"><h4>最终目标指认绩效</h4><dl><ResultMetric label="剩余目标数" value={final ? `${final.remainingTargetCount} 个` : '—'} /><ResultMetric label="目标指认正确率" value={final ? final.identificationAccuracy === null ? '—（无剩余目标）' : `${final.identificationAccuracy.toFixed(1)}%` : '—'} /><ResultMetric label="正确指认数" value={final ? `${final.correctIdentificationCount} 个` : '—'} /><ResultMetric label="错误指认数" value={final ? `${final.incorrectIdentificationCount} 个` : '—'} /><ResultMetric label="指认用时" value={final?.identificationSeconds === null || final?.identificationSeconds === undefined ? '—' : `${final.identificationSeconds.toFixed(2)} s`} /></dl></div>
      <div className="continuity-main-module"><h4>警戒区目标识别绩效</h4><dl><ResultMetric label="警戒目标识别正确率" value={guard ? guard.recognitionAccuracy === null ? '—（无有效事件）' : `${guard.recognitionAccuracy.toFixed(1)}%` : '—'} /><ResultMetric label="正确点击次数" value={guard ? `${guard.correctClickCount} 次` : '—'} /><ResultMetric label="漏检次数" value={guard ? `${guard.missedCount} 次` : '—'} /><ResultMetric label="误点次数" value={guard ? `${guard.wrongClickCount} 次` : '—'} /><ResultMetric label="平均正确响应时间" value={guard ? guard.averageCorrectResponseSeconds === null ? '—（无正确响应）' : `${guard.averageCorrectResponseSeconds.toFixed(2)} s` : '—'} /></dl></div>
    </section> : <section><h3>主任务</h3><dl><ResultMetric label="正确率" value={formatRate(stats.mainAccuracy)} /><ResultMetric label="正确" value={value(stats.mainCorrect)} /><ResultMetric label="错误" value={value(stats.mainWrong)} /><ResultMetric label="漏选" value={value(stats.mainMissed)} /><ResultMetric label="选择用时" value={formatSeconds(stats.selectionSeconds)} /></dl></section>}
      {flight ? <section><h3>UAV 航线稳定控制表现</h3><dl><ResultMetric label="安全航道保持率" value={flight.safeLaneRate === null ? '—' : `${flight.safeLaneRate.toFixed(1)}%`} /><ResultMetric label="平均横向偏移量" value={flight.averageDeviation === null ? '—' : flight.averageDeviation.toFixed(2)} /><ResultMetric label="偏航时间占比" value={flight.deviationRate === null ? '—' : `${flight.deviationRate.toFixed(1)}%`} /><ResultMetric label="平均修正反应时" value={formatSeconds(flight.averageCorrectionRTSeconds)} /><ResultMetric label="安全区偏离事件次数" value={flight.safeDepartureEventCount} /><ResultMetric label="A / D 按键总次数" value={flight.totalPressCount} /></dl></section> : <section><h3>次任务</h3><dl><ResultMetric label="触发" value={value(stats.subTriggered)} /><ResultMetric label="正确" value={value(stats.subCorrect)} /><ResultMetric label="错误" value={value(stats.subWrong)} /><ResultMetric label="漏选" value={value(stats.subMissed)} /><ResultMetric label="正确率" value={formatRate(stats.subAccuracy)} /><ResultMetric label="漏选率" value={formatRate(stats.subMissRate)} /><ResultMetric label="平均反应时间" value={formatSeconds(stats.subAverageResponseSeconds)} /></dl></section>}</div>
  </article>
}

function DualAnchorResultRecord({ record, markExported }: { record: FormalRecord; markExported: Platform['markExported'] }) {
  const row = dualAnchorTrialResult(record)
  const number = (key: string) => typeof row[key] === 'number' ? row[key] as number : null
  const count = (key: string, unit = '次') => number(key) === null ? '—' : `${number(key)} ${unit}`
  const decimal = (key: string, digits: number, unit = '') => number(key) === null ? '—' : `${number(key)!.toFixed(digits)}${unit}`
  const mark = record.dualAnchorData?.targetMarking
  return <article className="result-record"><div className="result-record-head"><div className="result-record-identity"><strong>被试 {record.participantId}</strong><span>{stageLabel(record)}</span><span>{resultCondition(record)}</span><small>{supportType(record)}</small></div><button type="button" className="button button-secondary" onClick={() => { const data = dualAnchorExportData([record]); downloadBytes(`${record.participantId}_${record.conditionId}_${record.trialId}_双锚点数据.zip`, createDualAnchorCsvZip(data), 'application/zip'); markExported([record]) }}>导出 CSV 数据包</button></div>
    {mark && <section className="dual-g02-mark-result"><h3>目标标记表现</h3><span>最终标记 {count('target_mark_count', '/4')}</span><span>正确 {number('target_mark_correct_count')}</span><span>错误 {number('target_mark_incorrect_count')}</span><span>标记正确率 {decimal('target_mark_accuracy_pct', 1, '%')}</span></section>}
    <div className="result-record-stats"><section className="continuity-main-results"><h3>主任务表现</h3><div className="continuity-main-module"><h4>最终目标指认绩效</h4><dl><ResultMetric label="剩余目标数" value={count('remaining_target_count', '个')} /><ResultMetric label="目标指认正确率" value={decimal('final_identification_accuracy_pct', 1, '%')} /><ResultMetric label="正确指认数" value={count('final_correct_identification_count', '个')} /><ResultMetric label="错误指认数" value={count('final_incorrect_identification_count', '个')} /><ResultMetric label="指认用时" value={decimal('final_identification_duration_s', 2, ' s')} /></dl></div><div className="continuity-main-module"><h4>警戒区目标识别绩效</h4><dl><ResultMetric label="警戒目标识别正确率" value={decimal('warning_target_accuracy_pct', 1, '%')} /><ResultMetric label="正确点击次数" value={count('warning_correct_click_count')} /><ResultMetric label="漏检次数" value={count('warning_miss_count')} /><ResultMetric label="误点次数" value={count('warning_false_click_count')} /><ResultMetric label="平均正确响应时间" value={decimal('warning_mean_correct_response_time_s', 2, ' s')} /></dl></div></section><section><h3>UAV 航线稳定控制表现</h3><dl><ResultMetric label="安全航道保持率" value={decimal('uav_safe_corridor_rate_pct', 1, '%')} /><ResultMetric label="平均横向偏移量" value={decimal('uav_mean_lateral_deviation', 2)} /><ResultMetric label="偏航时间占比" value={decimal('uav_deviation_time_ratio_pct', 1, '%')} /><ResultMetric label="平均修正反应时" value={decimal('uav_mean_correction_reaction_time_s', 1, ' s')} /><ResultMetric label="安全区偏离事件次数" value={number('uav_safe_zone_exit_count') ?? '—'} /><ResultMetric label="A / D 按键总次数" value={number('uav_ad_keypress_count') ?? '—'} /></dl></section></div>
  </article>
}

function Home({ state, setState, markExported }: Platform) {
  const navigate = useNavigate()
  const location = useLocation()
  const [validation, setValidation] = useState('')
  const [attentionLoadValidation, setAttentionLoadValidation] = useState('')
  const [continuityRevisitValidation, setContinuityRevisitValidation] = useState('')
  const [dualAnchorValidation, setDualAnchorValidation] = useState('')
  const [dualExportError, setDualExportError] = useState('')
  const [validationStage, setValidationStage] = useState<ExperimentStage>('one')
  const [selectedStage, setSelectedStage] = useState<ExperimentStage>('one')
  const participantId = state.participantId.trim()
  const planBCurrent = planBCombination(state.planBSelectedStage, state.planBSelectedAnchor)
  const records = latestUniqueRecords(currentSessionRecords(state.formalRecords, participantId))
  const dualRecords = state.formalRecords.filter(record => record.stage === 'dual-anchor' && record.experimentId === DUAL_ANCHOR_EXPERIMENT_ID)
  function exportDualAnchor(format: 'xlsx' | 'csv') {
    try {
      const data = dualAnchorExportData(dualRecords)
      if (!data.trials.length) throw new Error('当前没有可导出的双锚点正式试次。')
      const filename = `双锚点实验_正式结果_${new Date().toISOString().slice(0, 10)}`
      downloadBytes(`${filename}.${format === 'xlsx' ? 'xlsx' : 'zip'}`, format === 'xlsx' ? createDualAnchorXlsx(data) : createDualAnchorCsvZip(data), format === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/zip')
      markExported(dualRecords); setDualExportError('')
    } catch (error) { setDualExportError(error instanceof Error ? error.message : '导出失败，请检查试次数据。') }
  }
  const participantLocked = state.formalRecords.length > 0 || state.activeFormal !== null
  useEffect(() => { if (location.hash === '#formal' || location.hash === '#results' || location.hash === '#attention-load' || location.hash === '#continuity-revisit' || location.hash === '#dual-anchor') document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' }) }, [location.hash])
  function startAttentionLoad() {
    const condition = attentionLoadCondition(state.attentionLoadConditionId)
    if (!condition) return
    if (!participantId) { setAttentionLoadValidation('请先填写被试编号。'); return }
    setAttentionLoadValidation('')
    setState(previous => ({ ...previous, activeFormal: { participantId, stage: 'attention-load', conditions: { support: 'N0', intervention: 'S1', conditionId: condition.id }, status: '待开始' } }))
    navigate('/formal/attention-support-load/run')
  }
  function startContinuityRevisit() {
    const condition = continuityRevisitCondition(state.continuityRevisitConditionId)
    if (!condition) return
    if (!continuityRevisitRunProfile(condition.id)) { setContinuityRevisitValidation(`${condition.id} 实验内容待配置`); return }
    if (!participantId) { setContinuityRevisitValidation('请先填写被试编号。'); return }
    setContinuityRevisitValidation('')
    setState(previous => ({ ...previous, activeFormal: { participantId, stage: 'continuity-revisit', conditions: { support: 'N0', intervention: '', conditionId: condition.id }, status: '待开始' } }))
    navigate('/formal/continuity-revisit/run')
  }
  function startDualAnchor() {
    const condition = dualAnchorCondition(state.dualAnchorConditionId)
    if (!condition) return
    if (!participantId) { setDualAnchorValidation('请先填写被试编号。'); return }
    setDualAnchorValidation('')
    setState(previous => ({ ...previous, activeFormal: { participantId, stage: 'dual-anchor', conditions: { support: 'N0', intervention: '', conditionId: condition.id }, status: '待开始' } }))
    navigate('/formal/dual-anchor/run')
  }
  function selectSupport(value: Support) {
    setState(previous => ({ ...previous, conditions: { ...previous.conditions, support: value } }))
    setSelectedStage('one')
    setValidation('')
  }
  function selectPlanBStage(value: Exclude<PlanBStage, 'none'>) {
    setState(previous => ({ ...previous, planBSelectedStage: value }))
    setSelectedStage('plan-b'); setValidation('')
  }
  function selectPlanBAnchor(value: 'S1' | 'S2') {
    setState(previous => ({ ...previous, planBSelectedAnchor: value }))
    setSelectedStage('plan-b'); setValidation('')
  }
  function startPlanB(configurationId: string) {
    setSelectedStage('plan-b'); setValidationStage('plan-b')
    if (!participantId) { setValidation('请先填写被试编号。'); return }
    const configuration = planBCondition(configurationId)
    if (!configuration) { setValidation('实验配置不存在。'); return }
    if (configuration.implemented === false) { setValidation(configuration.implementationNote || '此配置尚未完成实现，暂不能启动。'); return }
    setValidation('')
    setState(previous => ({ ...previous, activeFormal: { participantId, stage: 'plan-b', conditions: { support: '', intervention: 'S1', timeSensitivity: 'T1', conditionId: configuration.id }, status: '待开始' } }))
    navigate('/formal/run')
  }
  function startFormal() {
    setSelectedStage('one')
    setValidationStage('one')
    if (!participantId) { setValidation('请填写被试编号。'); return }
    if (!supports.some(option => option.id === state.conditions.support)) { setValidation('请选择主任务注意再分配支持条件。'); return }
    setValidation('')
    setState(previous => ({ ...previous, activeFormal: { participantId, stage: 'one', conditions: { support: previous.conditions.support, intervention: '' }, status: '待开始' } }))
    navigate('/formal/run')
  }
  return <main className="page home-page">
    <header className="title-area"><h1>有人车—多无人机协同前出侦察</h1><p>注意力分配实验 · 原型</p></header>

    <nav className="experiment-module-entries" aria-label="实验模块">
      <Link className="experiment-module-entry" to="/pretest/dual-anchor"><span className="section-number">PRE-EXPERIMENT / 01</span><strong>预实验</strong><p>查看双锚点研究的预实验目的、对象与环境，以及五阶段任务流程。</p><span className="experiment-module-entry-action">查看预实验安排 <span aria-hidden="true">↗</span></span></Link>
      <Link className="experiment-module-entry" to="/#dual-anchor"><span className="section-number">FORMAL EXPERIMENT / 02</span><strong>正式实验</strong><p>选择双锚点研究的 G01—G08 条件，进入正式试次与结果记录。</p><span className="experiment-module-entry-action">前往条件选择 <span aria-hidden="true">↗</span></span></Link>
    </nav>

    <section className="block participant-block" aria-labelledby="participant-heading"><div className="block-heading"><div><span className="section-number">01 / PARTICIPANT</span><h2 id="participant-heading">被试编号</h2></div></div><label className="participant-field"><span className="sr-only">被试编号</span><input value={state.participantId} onChange={event => { setState(previous => ({ ...previous, participantId: event.target.value })); setValidation('') }} placeholder="P001" autoComplete="off" disabled={participantLocked} /></label></section>

    <section id="formal" className="block formal-block" aria-labelledby="formal-heading"><div className="block-heading"><div><span className="section-number">02 / FORMAL EXPERIMENT</span><h2 id="formal-heading">正式实验</h2></div><p>选择实验条件</p></div>
      <div className="formal-stage-stack">
        <article className={'formal-stage-card' + (selectedStage === 'one' ? ' active' : '')} aria-labelledby="experiment-one-heading">
          <div className="formal-stage-heading"><span className="stage-index">实验一 / PLAN A</span><div><h3 id="experiment-one-heading">实验一 Plan A｜主任务注意维持与再分配支持</h3><p>在持续主任务与突发次任务并行情境下，比较不同阶段的主任务支持策略。</p></div></div>
          <div className="stage-condition"><div className="condition-label"><strong>主任务注意再分配支持</strong><small>选择一项支持条件</small></div><div className="option-group support-group experiment-one-support" role="group" aria-label="主任务注意再分配支持">{supports.map(value => <button key={value.id} type="button" className={'option' + (state.conditions.support === value.id ? ' selected' : '')} aria-pressed={state.conditions.support === value.id} onClick={() => selectSupport(value.id)}><span>{value.id}</span> {value.name}<small>{value.detail}</small></button>)}</div></div>
          <p className="stage-description">固定次任务呈现条件，对比不同主任务支持阶段及策略，筛选更有利于主任务注意维持与绩效保持的支持方式。</p>
          {validation && validationStage === 'one' && <p className="validation" role="alert">{validation}</p>}
          <div className="stage-footer"><button className="button button-primary large" onClick={startFormal}>开始实验一 Plan A <span aria-hidden="true">↗</span></button></div>
        </article>
        <article className={'formal-stage-card plan-b-entry' + (selectedStage === 'plan-b' ? ' active' : '')} aria-labelledby="plan-b-entry-heading"><div className="formal-stage-heading"><span className="stage-index">实验一 / PLAN B</span><div><h3 id="plan-b-entry-heading">实验一 Plan B</h3></div></div>
          <div className="stage-condition"><div className="condition-label"><strong>自变量一：注意支持阶段</strong></div><div className="option-group plan-b-variable-options" role="group" aria-label="注意支持阶段">{([['N1', '迁移前'], ['N2', '回归期'], ['N3', '迁移前＋回归期']] as const).map(([id, label]) => <button key={id} type="button" className={'option' + (state.planBSelectedStage === id ? ' selected' : '')} aria-pressed={state.planBSelectedStage === id} onClick={() => selectPlanBStage(id)}><span>{id}</span> {label}</button>)}</div></div>
          <div className="stage-condition"><div className="condition-label"><strong>自变量二：锚点策略</strong></div><div className="option-group plan-b-variable-options" role="group" aria-label="锚点策略">{([['S1', '状态锚点'], ['S2', '过程锚点']] as const).map(([id, label]) => <button key={id} type="button" className={'option' + (state.planBSelectedAnchor === id ? ' selected' : '')} aria-pressed={state.planBSelectedAnchor === id} onClick={() => selectPlanBAnchor(id)}><span>{id}</span> {label}</button>)}</div></div>
          <p className="experiment-two-current"><span>当前配置：</span><strong>{planBCurrent ? `${planBCurrent.stage} × ${planBCurrent.anchorStrategy}｜${planBCurrent.name}` : '请选择两个变量'}</strong></p>
          {planBCurrent?.implemented === false && <p className="plan-b-gap" role="status">{planBCurrent.implementationNote}</p>}
          {validation && validationStage === 'plan-b' && <p className="validation" role="alert">{validation}</p>}
          <div className="stage-footer"><button type="button" className="button button-primary large" onClick={() => startPlanB(planBCurrent?.id || '')}>进入当前配置测试 <span aria-hidden="true">↗</span></button></div>
           <div className="plan-b-reference-choices"><strong>独立参照条件</strong><div><button type="button" className="option" onClick={() => startPlanB('no_support_reference')}>N0 无支持基线 <span aria-hidden="true">↗</span></button><button type="button" className="option" onClick={() => startPlanB('state_process_reference')}>状态＋过程组合参照 <span aria-hidden="true">↗</span></button><button type="button" className="option" onClick={() => startPlanB('spatial_process_reference')}>空间位置＋过程锚点组合参照 <span aria-hidden="true">↗</span></button></div></div>
        </article>
      </div>
      <div className="condition-summary"><span>当前实验：</span><strong>{selectedStage === 'plan-b' ? `实验一 Plan B｜${planBCurrent?.id ?? ''} ${planBCurrent?.name ?? ''}` : conditionText(selectedStage, state.conditions)}</strong></div>
    </section>

    <section id="attention-load" className="block formal-block attention-load-block" aria-labelledby="attention-load-heading">
      <div className="block-heading"><div><span className="section-number">NEW EXPERIMENT / FORMAL</span><h2 id="attention-load-heading">实验：不同次任务负荷水平下注意支持策略对主次任务动态注意分配的影响</h2></div></div>
      <p className="attention-load-intro">在持续主任务与无人机次任务并行条件下，通过改变次任务负荷水平，比较不同注意支持策略对主次任务动态注意分配的影响。</p>
      <div className="attention-load-current" role="status"><span>当前实验条件：</span><strong>{state.attentionLoadConditionId ? `${state.attentionLoadConditionId}｜${attentionLoadCondition(state.attentionLoadConditionId)?.name}` : '请选择一个完整条件'}</strong></div>
      <h3 className="attention-load-section-title">双任务实验条件</h3>
      <div className="attention-load-matrix" role="group" aria-label="双任务实验条件">
        <span className="attention-load-axis">注意支持策略</span>
        {(['低负荷', '中负荷', '高负荷'] as const).map(load => <span key={load} className="attention-load-column">{load}</span>)}
        {(['状态锚定', '过程锚定'] as const).map(strategy => <React.Fragment key={strategy}>
          <strong className="attention-load-row">{strategy}</strong>
          {attentionLoadConditions.filter(condition => condition.strategy === strategy).map(condition => <button key={condition.id} type="button" className={'attention-load-condition' + (state.attentionLoadConditionId === condition.id ? ' selected' : '')} aria-pressed={state.attentionLoadConditionId === condition.id} onClick={() => { setState(previous => ({ ...previous, attentionLoadConditionId: condition.id })); setAttentionLoadValidation('') }}><strong>{condition.id}</strong><span>{condition.name}</span></button>)}
        </React.Fragment>)}
      </div>
      <div className="attention-load-reference">
        <h3 className="attention-load-section-title">无支持参照条件</h3>
        <div className="attention-load-reference-choices" role="group" aria-label="无支持参照条件">
          {attentionLoadConditions.filter(condition => condition.baseline).map(condition => <button key={condition.id} type="button" className={'attention-load-condition' + (state.attentionLoadConditionId === condition.id ? ' selected' : '')} aria-pressed={state.attentionLoadConditionId === condition.id} onClick={() => { setState(previous => ({ ...previous, attentionLoadConditionId: condition.id })); setAttentionLoadValidation('') }}><strong>{condition.id}</strong><span>{condition.name}</span></button>)}
        </div>
      </div>
      <div className="attention-load-notes"><p>次任务持续时间保持一致，具体负荷参数后续校准。</p><p>注意支持策略在无人机次任务出现时开始作用。</p></div>
      {attentionLoadValidation && <p className="validation" role="alert">{attentionLoadValidation}</p>}
      <div className="stage-footer"><button type="button" className="button button-primary large" disabled={!state.attentionLoadConditionId} onClick={startAttentionLoad}>开始实验 <span aria-hidden="true">→</span></button></div>
    </section>

    <ContinuityRevisitOverview selectedId={state.continuityRevisitConditionId} onSelect={id => { setState(previous => ({ ...previous, continuityRevisitConditionId: id })); setContinuityRevisitValidation('') }} onEnter={startContinuityRevisit} entryError={continuityRevisitValidation} />
    <DualAnchorOverview selectedId={state.dualAnchorConditionId} onSelect={id => { setState(previous => ({ ...previous, dualAnchorConditionId: id })); setDualAnchorValidation('') }} onEnter={startDualAnchor} entryError={dualAnchorValidation} />

    <section id="results" className="block results-block" aria-labelledby="results-heading"><div className="block-heading result-list-heading"><div><span className="section-number">03 / FORMAL RESULTS</span><h2 id="results-heading">正式实验结果</h2></div><button type="button" className="button button-secondary" disabled={!records.length} onClick={() => { exportRecords(records, `participant_${participantId.replace(/[^\p{L}\p{N}_-]/gu, '_')}_results.csv`); markExported(records) }}>导出全部记录</button></div><p className="result-session-note">当前被试：{participantId || '未填写'} · Plan A 已完成 {records.filter(record => record.stage === 'one').length} 项 · Plan B 已完成 {records.filter(record => record.stage === 'plan-b').length} 项<br />当前结果仅在本次页面会话中保留，请在刷新或关闭页面前导出数据。</p>{dualRecords.length > 0 && <div className="dual-anchor-export-actions"><button type="button" className="button button-secondary" onClick={() => exportDualAnchor('xlsx')}>导出双锚点 Excel</button><button type="button" className="button button-secondary" onClick={() => exportDualAnchor('csv')}>导出双锚点 CSV</button></div>}{dualExportError && <p role="alert">{dualExportError}</p>}{records.length ? <div className="result-record-list">{records.map(record => <ResultRecord key={resultKey(record)} record={record} markExported={markExported} />)}</div> : <div className="no-data">当前被试暂无实验记录</div>}</section>
  </main>
}

function FormalRunPage({ state, setState, markExported }: Platform) {
  const session = state.activeFormal
  if (!session) return <main className="page module-page"><div className="module-header"><div><span className="section-number">FORMAL EXPERIMENT</span><h1>正式实验</h1><p>请先在首页填写被试编号并配置实验条件。</p></div><Link className="back-link" to="/">← 返回首页</Link></div></main>
  if (session.stage === 'one' && (session.conditions.support === 'N0' || session.conditions.support === 'N1' || session.conditions.support === 'N2' || session.conditions.support === 'N3')) return <N0FormalRunPage state={state} setState={setState} markExported={markExported} session={session} />
  if (session.stage === 'attention-load' && attentionLoadCondition(session.conditions.conditionId)) return <N0FormalRunPage state={state} setState={setState} markExported={markExported} session={session} />
  if (session.stage === 'continuity-revisit' && continuityRevisitRunProfile(session.conditions.conditionId)) return <N0FormalRunPage state={state} setState={setState} markExported={markExported} session={session} />
  if (session.stage === 'dual-anchor' && dualAnchorCondition(session.conditions.conditionId)) return <N0FormalRunPage state={state} setState={setState} markExported={markExported} session={session} />
  if (session.stage === 'plan-b' && planBCondition(session.conditions.conditionId)?.implemented === false) return <main className="page module-page"><div className="module-header"><div><span className="section-number">FORMAL EXPERIMENT / PLAN B</span><h1>配置暂不能启动</h1><p>{planBCondition(session.conditions.conditionId)?.implementationNote}</p></div><Link className="back-link" to="/#formal">← 返回条件选择</Link></div></main>
  if (session.stage === 'plan-b' && planBCondition(session.conditions.conditionId)) return <N0FormalRunPage state={state} setState={setState} markExported={markExported} session={session} />
  return <Navigate to="/" replace />
}
function App() {
  const platform = usePlatform()
  return <Routes><Route path="/" element={<Home {...platform} />} /><Route path="/pretest/dual-anchor" element={<DualAnchorPretestPage />} /><Route path="/formal/plan-b" element={<Navigate to="/#formal" replace />} /><Route path="/formal/attention-support-load/run" element={<FormalRunPage {...platform} />} /><Route path="/formal/continuity-revisit/run" element={<FormalRunPage {...platform} />} /><Route path="/formal/dual-anchor/run" element={<FormalRunPage {...platform} />} /><Route path="/formal/run" element={<FormalRunPage {...platform} />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes>
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><BrowserRouter><App /></BrowserRouter></React.StrictMode>)
