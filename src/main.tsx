import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { MainTaskPretestPage } from './pretests/main/MainTaskPretestPage'
import { SubTaskPretestPage } from './pretests/sub/SubTaskPretestPage'
import { N0FormalRunPage } from './formal/N0FormalRunPage'
import { ExperimentTwoPlanBControls, ExperimentTwoPlanBRunPage } from './formal/ExperimentTwoPlanBPages'
import { ExperimentTwoSituationRunPage } from './formal/ExperimentTwoSituationRunPage'
import { configureExperimentTwoPlanB, defaultExperimentTwoPlanBSelection, initializeExperimentTwoPlanBTrial, type ExperimentTwoPlanBConfig, type ExperimentTwoPlanBSelection, type ExperimentTwoPlanBTrial } from './formal/experimentTwoPlanB'
import type { SituationClick, SituationEvent, SituationParams } from './formal/situationMonitoring'
import type { N3Context } from './formal/n3Trial'
import type { ScanResult } from './formal/c1RadarTrial'
import { formatRate, formatSeconds, latestUniqueRecords, resultCondition, resultKey, statsForRecord, upsertFormalRecord, type FormalStats, type SubTaskEvent } from './formal/resultRecords'
import { currentSessionRecords, hasUnexportedRecords } from './formal/sessionResults'
import { experimentOneConditions } from './formal/experimentOneSupport'
import { planBCombination, planBCondition, type FixedSpatialAnchor, type PlanBAction, type PlanBAnchorClick, type PlanBStage, type SpatialRegionAnchor } from './formal/planB'
import './style.css'

export type Status = '未开始' | '进行中' | '已完成'
type RunStatus = '待开始' | '进行中' | '已暂停' | '已完成'
type Support = 'N0' | 'N1' | 'N2' | 'N3' | 'N4' | 'N5'
type ExperimentStage = 'one' | 'plan-b' | 'two' | 'two-plan-b'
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
  experimentOneData?: { motTargetIds: number[]; selectedTargetIds: number[]; mainTaskCompletedAtMs: number; markerFirstEnabledAtMs: number | null; markingCompletedAtMs: number | null; bridgePresentedAtMs: number | null; activeSupportTypes: ('marking' | 'trajectory')[] }
  planBData?: { selectedStage: string; selectedAnchorType: string; referenceType: string; configurationId: string; supportStage: string; anchorStrategy: string; baselineType: string; preTransferSupport: string; returnSupport: string; secondaryTaskMode: 'T1'; guidanceMode: 'S1_cross_modal'; motTargetIds: number[]; selectedTargetIds: number[]; mainTaskCompletedAtMs: number; markerFirstEnabledAtMs: number | null; markingCompletedAtMs: number | null; markerActions: PlanBAction[]; markedObjectIds: number[]; fixedSpatialAnchors: (FixedSpatialAnchor | SpatialRegionAnchor)[]; preHistoryStartedAtMs: number | null; preHistoryPresentedAtMs: number | null; preHistoryDurationSeconds: number; returnHistoryStartedAtMs: number | null; returnHistoryPresentedAtMs: number | null; historyAnchorClicks: PlanBAnchorClick[]; temporaryTraceTriggerCount: number }
  experimentTwoPlanBData?: ExperimentTwoPlanBConfig & { trialStartTimestamp: string; motSpeed: number; motTargetIds: number[]; selectedTargetIds: number[] }
  experimentTwoSituationData?: { experiment: 'Experiment2'; plan: 'PlanB'; conditionId: 'PB-A1-B1-C1' | 'PB-A1-B1-C2'; mainTaskType: 'situation_monitoring'; mainTaskDemand: 'low'; secondaryTaskType: 'T2'; secondaryTimeSensitivity: 'low'; interventionStrategy: 'crossmodal_guidance' | 'direct_intervention'; clockOriginEpochMs: number; trialStartTimestamp: string; trialStartAtMs: number; trialEndAtMs: number; seed: number; params: SituationParams; events: SituationEvent[]; clicks: SituationClick[]; correct: number; wrong: number; missed: number; accuracy: number; anomalyDuringSecondary: number; correctDuringSecondary: number; missedDuringSecondary: number; responseBeforeSecondaryMs: number | null; responseAfterSecondaryMs: number | null; firstValidAfterSecondaryAtMs: number | null; directInterventionTriggeredAt: number | null; directInterventionVisibleAt: number | null; directInterventionEndedAt: number | null }
}
type SavedState = {
  participantId: string
  pretestStatuses: Record<string, Status>
  pretestParams: Record<string, Record<string, string>>
  conditions: Conditions
  planBSelectedStage: Exclude<PlanBStage, 'none'>
  planBSelectedAnchor: 'S1' | 'S2'
  experimentTwoPlanBSelection: ExperimentTwoPlanBSelection
  experimentTwoPlanBTrial: ExperimentTwoPlanBTrial | null
  experimentTwoPlanBTrials: ExperimentTwoPlanBTrial[]
  activeFormal: FormalSession | null
  formalRecords: FormalRecord[]
}
export type Platform = { state: SavedState; setState: React.Dispatch<React.SetStateAction<SavedState>>; markExported: (records: FormalRecord[]) => void }

const pretests = [
  { id: 'PT-01', slug: 'main-task', name: '主任务预实验', description: '熟悉持续动态目标跟踪主任务。', purpose: '熟悉持续动态目标跟踪主任务，并调整主任务参数。' },
  { id: 'PT-02', slug: 'sub-task', name: '次任务预实验', description: '熟悉UAV突发次任务。', purpose: '熟悉 UAV 突发次任务，并调节次任务难度和时间限制。' },
  { id: 'PT-03', slug: 'combined-task', name: '主次任务组合预实验', description: '熟悉主任务持续运行、次任务随机插入的双任务流程。', purpose: '熟悉主任务持续运行、次任务随机出现以及完成次任务后继续主任务。' },
  { id: 'PT-04', slug: 'support', name: '主任务注意再分配支持预实验', description: '熟悉N0-N4支持策略的表现形式。', purpose: '熟悉 N0–N4 支持策略的表现形式与区别。' },
] as const
type Pretest = typeof pretests[number]
const supports = experimentOneConditions
const pretestSupports = [
  { id: 'N0', name: '无支持', mechanism: '无额外支持', detail: '次任务出现、处理和完成后，系统不额外提供主任务支持。' },
  { id: 'N1', name: '迁移前支持', mechanism: '任务状态外化', detail: '注意从主任务转向次任务之前，允许对当前主任务状态进行一次轻量标记。' },
  { id: 'N2', name: '视觉占用期支持', mechanism: '主次任务共域呈现', detail: '处理次任务期间，判读卡进入持续运行的 MOT 主任务空间。' },
  { id: 'N3', name: '注意回归期支持', mechanism: '上下文重建', detail: '次任务完成后，提供短暂的主任务连续性辅助线索。' },
  { id: 'N4', name: '全过程支持', mechanism: 'N1 + N2 + N3', detail: '组合迁移前任务状态外化、注意占用期主任务线索保持与注意回归期上下文重建。' },
] as const
const experimentTwoStrategies = [
  { id: 'S1', name: '跨模态注意引导' },
  { id: 'S2', name: '视觉直接呈现' },
] as const
const experimentTwoSensitivities = [
  { id: 'T1', name: '高时间效益敏感性' },
  { id: 'T2', name: '低时间效益敏感性' },
] as const
function experimentTwoConditionId(intervention: string, timeSensitivity: string) {
  if (intervention !== 'S1' && intervention !== 'S2') return ''
  if (timeSensitivity !== 'T1' && timeSensitivity !== 'T2') return ''
  return `C${(intervention === 'S1' ? 0 : 2) + (timeSensitivity === 'T1' ? 1 : 2)}`
}
function experimentTwoConditionText(conditions: Conditions) {
  const strategy = experimentTwoStrategies.find(item => item.id === conditions.intervention)
  const sensitivity = experimentTwoSensitivities.find(item => item.id === conditions.timeSensitivity)
  const id = experimentTwoConditionId(conditions.intervention, conditions.timeSensitivity || '')
  return id && strategy && sensitivity ? `${id}｜${strategy.name} × ${sensitivity.name}` : '请完成两项实验条件选择'
}
function newParticipantSession(): SavedState {
  return {
    participantId: '', pretestStatuses: {}, pretestParams: {},
    conditions: { intervention: '', timeSensitivity: '', support: '' }, planBSelectedStage: 'N1', planBSelectedAnchor: 'S1', experimentTwoPlanBSelection: { ...defaultExperimentTwoPlanBSelection }, experimentTwoPlanBTrial: null, experimentTwoPlanBTrials: [], activeFormal: null, formalRecords: [],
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
function StatusBadge({ status }: { status: Status }) {
  return <span className={`status status-${status === '已完成' ? 'done' : status === '进行中' ? 'running' : 'idle'}`}><i />{status}</span>
}
function conditionText(stage: ExperimentStage, conditions: Conditions) {
  if (stage === 'two-plan-b') return `实验二 Plan B｜${conditions.conditionId || '请选择条件'}`
  if (stage === 'plan-b') { const condition = planBCondition(conditions.conditionId); return condition ? `实验一 Plan B｜${condition.id} ${condition.name}` : '实验一 Plan B｜请选择条件' }
  if (stage === 'one') {
    const support = supports.find(item => item.id === conditions.support)
    return support ? `实验一 Plan A｜${support.id} ${support.name}` : '实验一 Plan A｜请选择主任务支持条件'
  }
  const combination = experimentTwoConditionText(conditions)
  return `实验二｜${combination}｜主任务支持采用实验一筛选条件`
}
function stageLabel(record: FormalRecord) { return record.stage === 'one' ? '实验一 Plan A' : record.stage === 'plan-b' ? '实验一 Plan B' : record.stage === 'two' ? '实验二' : record.stage === 'two-plan-b' ? '实验二 Plan B' : '旧版实验' }
function supportType(record: FormalRecord) {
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
  { title: 'experiment_stage', value: record => record.stage === 'one' ? 'experiment_1' : record.stage === 'plan-b' ? 'experiment_1_plan_b' : record.stage === 'two' ? 'experiment_2' : record.stage === 'two-plan-b' ? 'experiment_2_plan_b' : '' },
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
  const stats = statsForRecord(record)
  const value = (item: number | null) => item === null ? '—' : item
  return <article className="result-record"><div className="result-record-head"><div className="result-record-identity"><strong>被试 {record.participantId}</strong><span>{stageLabel(record)}</span><span>{resultCondition(record)}</span><small>{supportType(record)}</small></div><button type="button" className="button button-secondary" onClick={() => { exportSingleRecord(record); markExported([record]) }}>导出 CSV</button></div>
    <div className="result-record-stats"><section><h3>主任务</h3><dl><ResultMetric label="正确率" value={formatRate(stats.mainAccuracy)} /><ResultMetric label="正确" value={value(stats.mainCorrect)} /><ResultMetric label="错误" value={value(stats.mainWrong)} /><ResultMetric label="漏选" value={value(stats.mainMissed)} /><ResultMetric label="选择用时" value={formatSeconds(stats.selectionSeconds)} /></dl></section>
      <section><h3>次任务</h3><dl><ResultMetric label="触发" value={value(stats.subTriggered)} /><ResultMetric label="正确" value={value(stats.subCorrect)} /><ResultMetric label="错误" value={value(stats.subWrong)} /><ResultMetric label="漏选" value={value(stats.subMissed)} /><ResultMetric label="正确率" value={formatRate(stats.subAccuracy)} /><ResultMetric label="漏选率" value={formatRate(stats.subMissRate)} /><ResultMetric label="平均反应时间" value={formatSeconds(stats.subAverageResponseSeconds)} /></dl></section></div>
  </article>
}

function Home({ state, setState, markExported }: Platform) {
  const navigate = useNavigate()
  const location = useLocation()
  const [validation, setValidation] = useState('')
  const [experimentTwoPlanBValidation, setExperimentTwoPlanBValidation] = useState('')
  const [validationStage, setValidationStage] = useState<ExperimentStage>('one')
  const [selectedStage, setSelectedStage] = useState<ExperimentStage>('one')
  const participantId = state.participantId.trim()
  const planBCurrent = planBCombination(state.planBSelectedStage, state.planBSelectedAnchor)
  const records = latestUniqueRecords(currentSessionRecords(state.formalRecords, participantId))
  const participantLocked = state.formalRecords.length > 0 || state.activeFormal !== null || state.experimentTwoPlanBTrials.length > 0
  useEffect(() => { if (location.hash === '#experiment-two-plan-b') setSelectedStage('two-plan-b'); if (location.hash === '#results' || location.hash === '#experiment-two-plan-b') document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' }) }, [location.hash])
  function startExperimentTwoPlanB() {
    setSelectedStage('two-plan-b')
    if (!participantId) { setExperimentTwoPlanBValidation('请先填写被试编号。'); return }
    setExperimentTwoPlanBValidation('')
    setState(previous => {
      const trial = initializeExperimentTwoPlanBTrial(previous.experimentTwoPlanBSelection, participantId, previous.experimentTwoPlanBTrials.length + 1, new Date().toISOString())
      return { ...previous, experimentTwoPlanBTrial: trial, experimentTwoPlanBTrials: [...previous.experimentTwoPlanBTrials, trial], activeFormal: trial.conditionId === 'PB-A1-B1-C1' || trial.conditionId === 'PB-A1-B1-C2' ? { participantId, stage: 'two-plan-b', conditions: { support: '', intervention: trial.interventionStrategy === 'direct_intervention' ? 'S2' : 'S1', timeSensitivity: 'T2', conditionId: trial.conditionId }, status: '待开始', experimentTwoPlanBTrial: trial } : null }
    })
    navigate('/formal/experiment-two/plan-b/run')
  }
  function selectSupport(value: Support) {
    setState(previous => ({ ...previous, conditions: { ...previous.conditions, support: value } }))
    setSelectedStage('one')
    setValidation('')
  }
  function selectIntervention(value: string) {
    setState(previous => ({ ...previous, conditions: { ...previous.conditions, intervention: value } }))
    setSelectedStage('two')
    setValidation('')
  }
  function selectTimeSensitivity(value: string) {
    setState(previous => ({ ...previous, conditions: { ...previous.conditions, timeSensitivity: value } }))
    setSelectedStage('two')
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
  function startFormal(stage: 'one' | 'two') {
    setSelectedStage(stage)
    setValidationStage(stage)
    if (!participantId) { setValidation('请填写被试编号。'); return }
    if (stage === 'one' && !supports.some(option => option.id === state.conditions.support)) { setValidation('请选择主任务注意再分配支持条件。'); return }
    if (stage === 'two' && !state.conditions.intervention) { setValidation('请选择次任务介入策略。'); return }
    if (stage === 'two' && !state.conditions.timeSensitivity) { setValidation('请选择次任务时间效益敏感性。'); return }
    setValidation('')
    setState(previous => ({ ...previous, activeFormal: {
      participantId, stage,
      conditions: stage === 'one'
        ? { support: previous.conditions.support, intervention: '' }
        : { support: '', supportSource: '实验一筛选结果', intervention: previous.conditions.intervention, timeSensitivity: previous.conditions.timeSensitivity, conditionId: experimentTwoConditionId(previous.conditions.intervention, previous.conditions.timeSensitivity || '') },
      status: '待开始',
    } }))
    navigate('/formal/run')
  }
  return <main className="page home-page">
    <header className="title-area"><h1>有人车—多无人机协同前出侦察</h1><p>注意力分配实验 · 原型</p></header>

    <section className="block participant-block" aria-labelledby="participant-heading"><div className="block-heading"><div><span className="section-number">01 / PARTICIPANT</span><h2 id="participant-heading">被试编号</h2></div></div><label className="participant-field"><span className="sr-only">被试编号</span><input value={state.participantId} onChange={event => { setState(previous => ({ ...previous, participantId: event.target.value })); setValidation('') }} placeholder="P001" autoComplete="off" disabled={participantLocked} /></label></section>

    <section className="block pretest-block" aria-labelledby="pretest-heading"><div className="block-heading"><div><span className="section-number">02 / PRE-EXPERIMENT</span><h2 id="pretest-heading">预实验训练</h2></div><p>熟悉任务与支持策略，不记录正式实验结果。</p></div><div className="pretest-list">{pretests.map(item => <div className="pretest-row" key={item.id}><span className="module-code">{item.id}</span><div className="module-copy"><h3>{item.name}</h3><p>{item.description}</p></div><StatusBadge status={state.pretestStatuses[item.id] || '未开始'} /><Link className="small-button" to={'/pretest/' + item.slug}>进入 <span aria-hidden="true">↗</span></Link></div>)}</div><div className="pretest-footer"><Link className="button button-primary" to="/pretest/main-task">开始预实验训练 <span aria-hidden="true">↗</span></Link><button className="button button-quiet" onClick={() => document.getElementById('formal')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>跳过预实验</button></div></section>

    <section id="formal" className="block formal-block" aria-labelledby="formal-heading"><div className="block-heading"><div><span className="section-number">03 / FORMAL EXPERIMENT</span><h2 id="formal-heading">正式实验</h2></div><p>按阶段配置实验条件</p></div>
      <div className="formal-step-path" aria-label="正式实验顺序"><span>STEP 01 主任务支持实验</span><b aria-hidden="true">→</b><span>STEP 02 次任务介入实验</span></div>
      <div className="formal-stage-stack">
        <article className={'formal-stage-card' + (selectedStage === 'one' ? ' active' : '')} aria-labelledby="experiment-one-heading">
          <div className="formal-stage-heading"><span className="stage-index">STEP 01 / PLAN A</span><div><h3 id="experiment-one-heading">实验一 Plan A｜主任务注意维持与再分配支持</h3><p>在持续主任务与突发次任务并行情境下，比较不同阶段的主任务支持策略。</p></div></div>
          <div className="stage-condition"><div className="condition-label"><strong>主任务注意再分配支持</strong><small>选择一项支持条件</small></div><div className="option-group support-group experiment-one-support" role="group" aria-label="主任务注意再分配支持">{supports.map(value => <button key={value.id} type="button" className={'option' + (state.conditions.support === value.id ? ' selected' : '')} aria-pressed={state.conditions.support === value.id} onClick={() => selectSupport(value.id)}><span>{value.id}</span> {value.name}<small>{value.detail}</small></button>)}</div></div>
          <p className="stage-description">固定次任务呈现条件，对比不同主任务支持阶段及策略，筛选更有利于主任务注意维持与绩效保持的支持方式。</p>
          {validation && validationStage === 'one' && <p className="validation" role="alert">{validation}</p>}
          <div className="stage-footer"><button className="button button-primary large" onClick={() => startFormal('one')}>开始实验一 Plan A <span aria-hidden="true">↗</span></button></div>
        </article>
        <article className={'formal-stage-card plan-b-entry' + (selectedStage === 'plan-b' ? ' active' : '')} aria-labelledby="plan-b-entry-heading"><div className="formal-stage-heading"><span className="stage-index">STEP 01 / PLAN B</span><div><h3 id="plan-b-entry-heading">实验一 Plan B</h3></div></div>
          <div className="stage-condition"><div className="condition-label"><strong>自变量一：注意支持阶段</strong></div><div className="option-group plan-b-variable-options" role="group" aria-label="注意支持阶段">{([['N1', '迁移前'], ['N2', '回归期'], ['N3', '迁移前＋回归期']] as const).map(([id, label]) => <button key={id} type="button" className={'option' + (state.planBSelectedStage === id ? ' selected' : '')} aria-pressed={state.planBSelectedStage === id} onClick={() => selectPlanBStage(id)}><span>{id}</span> {label}</button>)}</div></div>
          <div className="stage-condition"><div className="condition-label"><strong>自变量二：锚点策略</strong></div><div className="option-group plan-b-variable-options" role="group" aria-label="锚点策略">{([['S1', '状态锚点'], ['S2', '过程锚点']] as const).map(([id, label]) => <button key={id} type="button" className={'option' + (state.planBSelectedAnchor === id ? ' selected' : '')} aria-pressed={state.planBSelectedAnchor === id} onClick={() => selectPlanBAnchor(id)}><span>{id}</span> {label}</button>)}</div></div>
          <p className="experiment-two-current"><span>当前配置：</span><strong>{planBCurrent ? `${planBCurrent.stage} × ${planBCurrent.anchorStrategy}｜${planBCurrent.name}` : '请选择两个变量'}</strong></p>
          {planBCurrent?.implemented === false && <p className="plan-b-gap" role="status">{planBCurrent.implementationNote}</p>}
          {validation && validationStage === 'plan-b' && <p className="validation" role="alert">{validation}</p>}
          <div className="stage-footer"><button type="button" className="button button-primary large" onClick={() => startPlanB(planBCurrent?.id || '')}>进入当前配置测试 <span aria-hidden="true">↗</span></button></div>
           <div className="plan-b-reference-choices"><strong>独立参照条件</strong><div><button type="button" className="option" onClick={() => startPlanB('no_support_reference')}>N0 无支持基线 <span aria-hidden="true">↗</span></button><button type="button" className="option" onClick={() => startPlanB('state_process_reference')}>状态＋过程组合参照 <span aria-hidden="true">↗</span></button><button type="button" className="option" onClick={() => startPlanB('spatial_process_reference')}>空间位置＋过程锚点组合参照 <span aria-hidden="true">↗</span></button></div></div>
        </article>
        <div className="stage-connector" aria-hidden="true"><span>↓</span> 基于实验一筛选结果继续</div>
        <article className={'formal-stage-card experiment-two-card' + (selectedStage === 'two' || selectedStage === 'two-plan-b' ? ' active' : '')} aria-labelledby="experiment-two-heading">
          <div className="formal-stage-heading"><span className="stage-index">STEP 02 / PLAN A</span><div><h3 id="experiment-two-heading">实验二 Plan A｜次任务介入与注意分配机制</h3><p>在实验一筛选出的主任务支持条件基础上，比较不同次任务介入策略与时间效益敏感性组合的影响。</p></div></div>
          <div className="support-source">主任务支持条件：<strong>采用实验一筛选结果</strong></div>
          <div className="stage-condition experiment-two-choice"><div className="condition-label"><strong>次任务介入策略</strong></div><div className="option-group" role="group" aria-label="次任务介入策略">{experimentTwoStrategies.map(value => <button key={value.id} type="button" className={'option experiment-two-option' + (state.conditions.intervention === value.id ? ' selected' : '')} aria-pressed={state.conditions.intervention === value.id} onClick={() => selectIntervention(value.id)}>{value.name}</button>)}</div></div>
          <div className="stage-condition experiment-two-choice"><div className="condition-label"><strong>次任务时间效益敏感性</strong></div><div className="option-group" role="group" aria-label="次任务时间效益敏感性">{experimentTwoSensitivities.map(value => <button key={value.id} type="button" className={'option experiment-two-option' + (state.conditions.timeSensitivity === value.id ? ' selected' : '')} aria-pressed={state.conditions.timeSensitivity === value.id} onClick={() => selectTimeSensitivity(value.id)}>{value.name}</button>)}</div></div>
          <p className="experiment-two-current"><span>当前实验条件：</span><strong>{experimentTwoConditionText(state.conditions)}</strong></p>
          {validation && validationStage === 'two' && <p className="validation" role="alert">{validation}</p>}
          <div className="stage-footer"><button className="button button-primary large" onClick={() => startFormal('two')}>开始实验二 Plan A <span aria-hidden="true">↗</span></button></div>
          <section id="experiment-two-plan-b" className="experiment-two-plan-b-section" aria-labelledby="experiment-two-plan-b-heading"><div className="formal-stage-heading"><span className="stage-index">STEP 02 / PLAN B</span><div><h3 id="experiment-two-plan-b-heading">实验二 Plan B</h3><p>不同任务需求下的次任务介入策略研究</p></div></div><ExperimentTwoPlanBControls selection={state.experimentTwoPlanBSelection} setSelection={selection => { setState(previous => ({ ...previous, experimentTwoPlanBSelection: selection })); setSelectedStage('two-plan-b'); setExperimentTwoPlanBValidation('') }} onStart={startExperimentTwoPlanB} validation={experimentTwoPlanBValidation} /></section>
        </article>
      </div>
      <div className="condition-summary"><span>当前实验：</span><strong>{selectedStage === 'plan-b' ? `实验一 Plan B｜${planBCurrent?.id ?? ''} ${planBCurrent?.name ?? ''}` : selectedStage === 'two-plan-b' ? `实验二 Plan B｜${configureExperimentTwoPlanB(state.experimentTwoPlanBSelection).conditionId}` : conditionText(selectedStage, state.conditions)}</strong></div>
    </section>

    <section id="results" className="block results-block" aria-labelledby="results-heading"><div className="block-heading result-list-heading"><div><span className="section-number">04 / FORMAL RESULTS</span><h2 id="results-heading">正式实验结果</h2></div><button type="button" className="button button-secondary" disabled={!records.length} onClick={() => { exportRecords(records, `participant_${participantId.replace(/[^\p{L}\p{N}_-]/gu, '_')}_results.csv`); markExported(records) }}>导出全部记录</button></div><p className="result-session-note">当前被试：{participantId || '未填写'} · Plan A 已完成 {records.filter(record => record.stage === 'one').length} 项 · Plan B 已完成 {records.filter(record => record.stage === 'plan-b').length} 项 · 实验二 Plan A 已完成 {records.filter(record => record.stage === 'two').length} 项 · 实验二 Plan B 已完成 {records.filter(record => record.stage === 'two-plan-b').length} 项<br />当前结果仅在本次页面会话中保留，请在刷新或关闭页面前导出数据。</p>{records.length ? <div className="result-record-list">{records.map(record => <ResultRecord key={resultKey(record)} record={record} markExported={markExported} />)}</div> : <div className="no-data">当前被试暂无实验记录</div>}</section>
  </main>
}

type Param = { key: string; label: string; type: 'number' | 'select' | 'text'; initial: string; options?: string[] }
const parameterSets: Record<string, { title: string; params: Param[] }[]> = {
  'main-task': [{ title: '主任务参数', params: [
    { key: 'total', label: '动态目标总数', type: 'number', initial: '12' },
    { key: 'targets', label: '重点跟踪目标数量', type: 'number', initial: '4' },
    { key: 'speed', label: '目标速度', type: 'select', initial: '中', options: ['低', '中', '高'] },
    { key: 'area', label: '目标运动区域', type: 'select', initial: '标准区域', options: ['标准区域', '扩大区域'] },
    { key: 'randomness', label: '目标运动随机性', type: 'select', initial: '中', options: ['低', '中', '高'] },
    { key: 'duration', label: '单轮任务时长（秒）', type: 'number', initial: '60' },
    { key: 'collision', label: '目标碰撞或避让规则', type: 'select', initial: '避让', options: ['避让', '允许碰撞'] },
  ] }],
  'sub-task': [{ title: '次任务参数', params: [
    { key: 'type', label: '次任务类型', type: 'select', initial: '信息判断', options: ['信息判断', '选项决策'] },
    { key: 'options', label: '选项数量', type: 'number', initial: '4' },
    { key: 'limit', label: '限时时长（秒）', type: 'number', initial: '15' },
    { key: 'volume', label: '任务信息量', type: 'select', initial: '中', options: ['低', '中', '高'] },
    { key: 'complexity', label: '任务复杂度', type: 'select', initial: '中', options: ['低', '中', '高'] },
    { key: 'image', label: '是否包含图像', type: 'select', initial: '是', options: ['是', '否'] },
    { key: 'text', label: '是否包含文字', type: 'select', initial: '是', options: ['是', '否'] },
    { key: 'map', label: '是否包含地图信息', type: 'select', initial: '否', options: ['是', '否'] },
  ] }],
  'combined-task': [
    { title: '主任务参数', params: [
      { key: 'mainTotal', label: '动态目标数', type: 'number', initial: '12' },
      { key: 'mainTargets', label: '重点目标数', type: 'number', initial: '4' },
      { key: 'mainSpeed', label: '速度', type: 'select', initial: '中', options: ['低', '中', '高'] },
      { key: 'mainDuration', label: '主任务时长（秒）', type: 'number', initial: '60' },
    ] },
    { title: '次任务参数', params: [
      { key: 'subType', label: '次任务类型', type: 'select', initial: '信息判断', options: ['信息判断', '选项决策'] },
      { key: 'subLimit', label: '限时时长（秒）', type: 'number', initial: '15' },
      { key: 'subCount', label: '次任务出现次数', type: 'number', initial: '2' },
      { key: 'insertRange', label: '次任务插入时间范围（秒）', type: 'text', initial: '15–45' },
    ] },
  ],
}
function Preview({ title, detail }: { title: string; detail: string }) {
  return <div className="experiment-preview"><span className="preview-corner">EXPERIMENT AREA / PLACEHOLDER</span><div><span className="preview-symbol">◎</span><strong>{title}</strong><small>{detail}</small></div></div>
}
function ParameterControls({ item, state, setState }: { item: Pretest } & Platform) {
  return <div className="parameter-groups">{parameterSets[item.slug]?.map(group => <div className="parameter-group" key={group.title}><h3>{group.title}</h3><div className="parameter-grid">{group.params.map(param => {
    const value = state.pretestParams[item.id]?.[param.key] ?? param.initial
    const onChange = (next: string) => setState(previous => ({ ...previous, pretestParams: { ...previous.pretestParams, [item.id]: { ...previous.pretestParams[item.id], [param.key]: next } } }))
    return <label key={param.key}><span>{param.label}</span>{param.type === 'select' ? <select value={value} onChange={event => onChange(event.target.value)}>{param.options?.map(option => <option key={option}>{option}</option>)}</select> : <input type={param.type} min={param.type === 'number' ? 1 : undefined} value={value} onChange={event => onChange(event.target.value)} />}</label>
  })}</div></div>)}</div>
}
function TrainingControls({ item, state, setState }: { item: Pretest } & Platform) {
  const [paused, setPaused] = useState(false)
  const status = state.pretestStatuses[item.id] || '未开始'
  function update(status: Status) { setState(previous => ({ ...previous, pretestStatuses: { ...previous.pretestStatuses, [item.id]: status } })) }
  return <div className="module-controls"><div><span>训练状态</span><strong>{paused && status === '进行中' ? '已暂停' : status}</strong></div><div className="control-buttons"><button className="button button-primary" onClick={() => { update('进行中'); setPaused(false) }}>开始训练</button><button className="button button-secondary" disabled={status !== '进行中' || paused} onClick={() => setPaused(true)}>暂停</button><button className="button button-secondary" disabled={status !== '进行中' || !paused} onClick={() => setPaused(false)}>继续</button><button className="button button-secondary" onClick={() => { update('未开始'); setPaused(false) }}>重置</button><button className="button button-quiet" disabled={status !== '进行中' || paused} onClick={() => update('已完成')}>完成训练</button></div></div>
}
function PretestPage(platform: Platform) {
  const { slug } = useParams()
  const item = pretests.find(test => test.slug === slug)
  const [selectedStrategy, setSelectedStrategy] = useState<Support>('N0')
  if (!item) return <Navigate to="/" replace />
  const strategy = pretestSupports.find(option => option.id === selectedStrategy) ?? pretestSupports[0]
  return <main className="page module-page"><div className="module-header"><div><span className="section-number">PRE-EXPERIMENT / {item.id}</span><h1>{item.name}</h1><p>{item.purpose}</p></div><Link className="back-link" to="/">← 返回首页</Link></div>
    {item.slug === 'support' ? <>
      <section className="module-panel"><h2>N0–N4 策略选择</h2><div className="option-group support-group">{pretestSupports.map(option => <button key={option.id} className={'option' + (selectedStrategy === option.id ? ' selected' : '')} aria-pressed={selectedStrategy === option.id} onClick={() => setSelectedStrategy(option.id)}><span>{option.id}</span> {option.name}</button>)}</div></section>
      <section className="module-panel strategy-description"><span className="section-number">{strategy.id} / {strategy.mechanism}</span><h2>{strategy.name}</h2><p>{strategy.detail}</p></section>
      <Preview title="支持策略实验预览区" detail="当前阶段仅展示结构，后续接入真实支持逻辑。" />
    </> : <div className="module-workspace"><section className="module-panel parameter-panel"><h2>参数设置</h2><ParameterControls item={item} {...platform} /></section><div className={'preview-layout' + (item.slug === 'combined-task' ? ' combined' : '')}>{item.slug === 'combined-task' ? <><Preview title="主任务区" detail="持续动态目标跟踪区占位" /><Preview title="次任务区" detail="随机插入次任务区占位" /></> : <Preview title={item.slug === 'main-task' ? '主任务实验显示区' : '次任务预览区'} detail={item.slug === 'main-task' ? '后续用于放置 MOT 动态目标' : '后续用于呈现真实 UAV 次任务'} />}</div></div>}
    <TrainingControls item={item} {...platform} /><div className="module-bottom"><Link className="back-link" to="/">← 返回首页</Link></div>
  </main>
}
function FormalRunPage({ state, setState, markExported }: Platform) {
  const navigate = useNavigate()
  const session = state.activeFormal
  if (!session) return <main className="page module-page"><div className="module-header"><div><span className="section-number">FORMAL EXPERIMENT</span><h1>正式实验</h1><p>请先在首页填写被试编号并配置实验条件。</p></div><Link className="back-link" to="/">← 返回首页</Link></div></main>
  if (session.stage === 'one' && (session.conditions.support === 'N0' || session.conditions.support === 'N1' || session.conditions.support === 'N2' || session.conditions.support === 'N3')) return <N0FormalRunPage state={state} setState={setState} markExported={markExported} session={session} />
  if (session.stage === 'plan-b' && planBCondition(session.conditions.conditionId)?.implemented === false) return <main className="page module-page"><div className="module-header"><div><span className="section-number">FORMAL EXPERIMENT / PLAN B</span><h1>配置暂不能启动</h1><p>{planBCondition(session.conditions.conditionId)?.implementationNote}</p></div><Link className="back-link" to="/#formal">← 返回条件选择</Link></div></main>
  if (session.stage === 'plan-b' && planBCondition(session.conditions.conditionId)) return <N0FormalRunPage state={state} setState={setState} markExported={markExported} session={session} />
  if (session.stage === 'two' && ((session.conditions.conditionId === 'C1' && session.conditions.intervention === 'S1' && session.conditions.timeSensitivity === 'T1') || (session.conditions.conditionId === 'C2' && session.conditions.intervention === 'S1' && session.conditions.timeSensitivity === 'T2') || (session.conditions.conditionId === 'C3' && session.conditions.intervention === 'S2' && session.conditions.timeSensitivity === 'T1') || (session.conditions.conditionId === 'C4' && session.conditions.intervention === 'S2' && session.conditions.timeSensitivity === 'T2'))) return <N0FormalRunPage state={state} setState={setState} markExported={markExported} session={session} />
  const support = supports.find(item => item.id === session.conditions.support)
  function update(status: RunStatus) { setState(previous => previous.activeFormal ? { ...previous, activeFormal: { ...previous.activeFormal, status } } : previous) }
  function finish() {
    if (!session || session.status !== '进行中' || (session.stage === 'one' && !support)) return
    const record: FormalRecord = {
      participantId: session.participantId, trialId: String(state.formalRecords.length + 1).padStart(3, '0'),
      stage: session.stage, intervention: session.stage === 'two' ? session.conditions.intervention : undefined,
      support: session.stage === 'one' ? support?.id : '',
      supportName: session.stage === 'one' ? support?.name : '采用实验一筛选结果', completedAt: new Date().toISOString(),
      status: '已完成', mainTaskResult: '模拟值', subTaskResult: '模拟值', attentionReturnResult: '模拟值',
    }
    setState(previous => ({ ...previous, activeFormal: null, formalRecords: upsertFormalRecord(previous.formalRecords, record) }))
    navigate('/#results')
  }
  return <main className="page module-page"><div className="module-header"><div><span className="section-number">FORMAL EXPERIMENT / {session.stage === 'one' ? 'STEP 01' : 'STEP 02'}</span><h1>{session.stage === 'one' ? '实验一｜主任务注意维持与再分配支持' : '实验二｜次任务介入与注意分配机制'}</h1><p>当前阶段为独立实验页面框架，未接入真实刺激与数据采集。</p></div><Link className="back-link" to="/">← 返回首页</Link></div>
    <div className="run-meta"><div><span>被试编号</span><strong>{session.participantId}</strong></div><div><span>当前实验条件</span><strong>{conditionText(session.stage, session.conditions)}</strong></div><div><span>实验状态</span><strong>{session.status}</strong></div></div>
    <div className="formal-preview-layout"><Preview title="主任务区" detail="后续用于持续动态目标跟踪主任务" /><Preview title="次任务区" detail="后续用于 UAV 突发次任务" /></div>
    <div className="module-controls"><div><span>实验控制</span><strong>{session.status}</strong></div><div className="control-buttons"><button className="button button-primary" disabled={session.status !== '待开始'} onClick={() => update('进行中')}>开始</button><button className="button button-secondary" disabled={session.status !== '进行中'} onClick={() => update('已暂停')}>暂停</button><button className="button button-secondary" disabled={session.status !== '已暂停'} onClick={() => update('进行中')}>继续</button><button className="button button-secondary" onClick={() => update('待开始')}>重置</button><button className="button button-quiet" disabled={session.status !== '进行中'} onClick={finish}>完成模拟实验</button></div></div><div className="module-bottom"><Link className="back-link" to="/">← 返回首页</Link></div>
  </main>
}
function App() {
  const platform = usePlatform()
  const planBSession = platform.state.activeFormal
  const planBRun = (platform.state.experimentTwoPlanBTrial?.conditionId === 'PB-A1-B1-C1' || platform.state.experimentTwoPlanBTrial?.conditionId === 'PB-A1-B1-C2') && planBSession?.stage === 'two-plan-b' && planBSession.conditions.conditionId === platform.state.experimentTwoPlanBTrial.conditionId
  return <Routes><Route path="/" element={<Home {...platform} />} /><Route path="/pretest/main-task" element={<MainTaskPretestPage {...platform} />} /><Route path="/pretest/sub-task" element={<SubTaskPretestPage {...platform} />} /><Route path="/pretest/:slug" element={<PretestPage {...platform} />} /><Route path="/formal/plan-b" element={<Navigate to="/#formal" replace />} /><Route path="/formal/experiment-two/plan-b" element={<Navigate to="/#experiment-two-plan-b" replace />} /><Route path="/formal/experiment-two/plan-b/run" element={planBRun ? <ExperimentTwoSituationRunPage {...platform} session={planBSession} /> : <ExperimentTwoPlanBRunPage trial={platform.state.experimentTwoPlanBTrial} />} /><Route path="/formal/run" element={<FormalRunPage {...platform} />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes>
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><BrowserRouter><App /></BrowserRouter></React.StrictMode>)
