import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { FormalRecord, FormalSession, Platform } from '../main'
import { advanceMot, createMotEngine, scoreMotSelection, type MotEngine, type MotParams, type MotTargetState } from '../pretests/main/motEngine'
import { SubTaskQuestionBank, type Answer, type SubTaskQuestion } from '../pretests/sub/SubTaskQuestionBank'
import { N0Workspace, type N0Phase, type N0TaskStatus } from './N0Workspace'
import { N0_TIMING, n0MotParams, n0RadarTriggerAt, type N0SubTaskResult } from './n0Trial'
import { n1MarkingDeadlineSeconds, toggleN1Marker } from './n1Trial'
import { appendN3Frame, captureN3Context, n3BridgeOpacity, N3_BRIDGE_SECONDS, N3_SAMPLE_SECONDS, type N3Context } from './n3Trial'
import { statsForRecord, upsertFormalRecord } from './resultRecords'
import { C1_SCAN_DEFAULTS, c1TriggerAt, classifyScanClick, createC1ScanTrial, isInScan, scanResult, type ScanClick, type ScanResult, type ScanTargetTiming, type ScanTrial } from './c1RadarTrial'
import { experimentOneSupport } from './experimentOneSupport'
import { N2_TRACE_HIGHLIGHT_MS } from './n2Trace'
import { CROSS_MODAL_CUE_SECONDS, EXPERIMENT_ONE_BORDER_CUE_MS, playCrossModalArrivalCue, usesCrossModalGuidance } from './attentionGuidance'
import { appendRollingMotionHistory, createRollingMotionHistory, createSpatialRegionAnchor, isPlanBN2S1ReturnMarkerReady, planBN1S2TrailOpacity, PLAN_B_N1_S2_HISTORY_SECONDS, PLAN_B_N1_S2_VISIBLE_SECONDS, PLAN_B_N3_S1_REACTIVATION_MS, PLAN_B_PRE_TRAIL_DISPLAY_SECONDS, PLAN_B_TRAIL_SAMPLE_SECONDS, planBCondition, snapshotPlanBN1S2Trail, snapshotPreTransferTrail, toggleFixedSpatialAnchor, usesPlanBIntermittentPreTrail, usesPlanBLiveReturnTrail, type FixedSpatialAnchor, type PlanBAction, type PlanBAnchorClick, type PlanBN1S2Trail, type RollingMotionHistory, type SpatialRegionAnchor } from './planB'
import { experimentTwoPlanBLowMotParams } from './experimentTwoPlanB'

type ScanRuntime = {
  trial: ScanTrial; triggeredAtMs: number; cueAtMs: number | null; introEndedAtMs: number | null; formalStartedAtMs: number | null
  pausedDurationMs: number; pausedDurationAtStartMs: number; pausedAtMs: number | null; lastInside: Set<string>
  detectedIds: Set<string>; timings: ScanTargetTiming[]; clicks: ScanClick[]; capturedIds: string[]; ended: boolean
}
const N2_TRAIL_SAMPLE_SECONDS = 1 / 30

export function N0FormalRunPage({ state, setState, session }: Platform & { session: FormalSession }) {
  const navigate = useNavigate()
  const isN1 = session.conditions.support === 'N1'
  const isN2 = session.conditions.support === 'N2'
  const isN3 = session.conditions.support === 'N3'
  const isN4 = session.conditions.support === 'N4'
  const isN5 = session.conditions.support === 'N5'
  const isPlanB = session.stage === 'plan-b'
  const isExperimentTwoPlanB = session.stage === 'two-plan-b' && session.conditions.conditionId === 'PB-A1-B1-C1'
  const planB = isPlanB ? planBCondition(session.conditions.conditionId) : null
  const experimentOneRadar = session.stage === 'one' || isPlanB
  const experimentOneFlags = experimentOneSupport(session.conditions.support)
  const hasLiveTrail = session.stage === 'one' && experimentOneFlags.trajectory
  const hasPlanBReturnTrail = isPlanB && planB?.returnSupport === 'process_history'
  const hasPlanBLiveReturnTrail = isPlanB && usesPlanBLiveReturnTrail(planB?.id)
  const hasPlanBReturnState = isPlanB && planB?.returnSupport === 'state_identity'
  const hasPlanBN2S1ReturnState = isPlanB && planB?.id === 'N2_S1'
  const hasPlanBN3S1StateReview = isPlanB && planB?.id === 'N3_S1'
  const hasShortPreTrail = isPlanB && usesPlanBIntermittentPreTrail(planB?.id)
  const hasPreTrail = isPlanB && planB?.preTransferSupport === 'process_history' && !hasShortPreTrail
  const hasSpatialRegion = isPlanB && planB?.id === 'spatial_process_reference'
  const hasSpatialMarker = isPlanB && planB?.preTransferSupport === 'fixed_spatial_anchor' && !hasSpatialRegion
  const hasStateMarker = isPlanB && planB?.preTransferSupport === 'state_identity'
  const isRadar = experimentOneRadar || isExperimentTwoPlanB || session.stage === 'two' && (
    session.conditions.conditionId === 'C1' && session.conditions.intervention === 'S1' && session.conditions.timeSensitivity === 'T1' ||
    session.conditions.conditionId === 'C2' && session.conditions.intervention === 'S1' && session.conditions.timeSensitivity === 'T2' ||
    session.conditions.conditionId === 'C3' && session.conditions.intervention === 'S2' && session.conditions.timeSensitivity === 'T1' ||
    session.conditions.conditionId === 'C4' && session.conditions.intervention === 'S2' && session.conditions.timeSensitivity === 'T2'
  )
  const isLowSensitivity = isRadar && session.conditions.timeSensitivity === 'T2'
  const isGuided = isRadar && usesCrossModalGuidance(session.stage, session.conditions.intervention)
  const isDirect = isRadar && session.conditions.intervention === 'S2'
  const hasMarker = isExperimentTwoPlanB ? false : isPlanB ? hasStateMarker || hasSpatialMarker || hasPlanBN2S1ReturnState : experimentOneRadar ? experimentOneFlags.marking : isN1 || isN4 || isN5 || isRadar
  const hasPersistentMarks = isExperimentTwoPlanB ? false : isPlanB ? hasStateMarker || hasPlanBN2S1ReturnState : experimentOneRadar ? experimentOneFlags.marking : isN4 || isN5 || isRadar
  const hasReturnBridge = isPlanB ? hasPlanBReturnTrail : experimentOneRadar ? experimentOneFlags.trajectory : isN3 || isN4 || isN5
  const [phase, setPhase] = useState<N0Phase>(session.status === '已完成' ? 'completed' : 'idle')
  const [paused, setPaused] = useState(false)
  const [confirmReturnOpen, setConfirmReturnOpen] = useState(false)
  const [targets, setTargets] = useState<MotTargetState[]>([])
  const [selected, setSelected] = useState<number[]>([])
  const [markedTargets, setMarkedTargets] = useState<number[]>([])
  const [persistentMarkedTargetIds, setPersistentMarkedTargetIds] = useState<number[]>([])
  const [returnStateMarkingActive, setReturnStateMarkingActive] = useState(false)
  const [returnStatePulseIds, setReturnStatePulseIds] = useState<number[]>([])
  const [n3Context, setN3Context] = useState<N3Context | null>(null)
  const [activeN2Trace, setActiveN2Trace] = useState<{ id: number; sequence: number } | null>(null)
  const [preTrailContext, setPreTrailContext] = useState<N3Context | null>(null)
  const [shortPreTrailContext, setShortPreTrailContext] = useState<PlanBN1S2Trail | null>(null)
  const [shortPreTrailOpacity, setShortPreTrailOpacity] = useState(0)
  const [spatialAnchors, setSpatialAnchors] = useState<FixedSpatialAnchor[]>([])
  const [spatialRegions, setSpatialRegions] = useState<SpatialRegionAnchor[]>([])
  const [memoryCountdown, setMemoryCountdown] = useState<number>(N0_TIMING.highlightSeconds)
  const [selectionWarning, setSelectionWarning] = useState(false)
  const [taskStatus, setTaskStatus] = useState<N0TaskStatus>('standby')
  const [taskQuestion, setTaskQuestion] = useState<SubTaskQuestion>(SubTaskQuestionBank[3])
  const [taskAnswer, setTaskAnswer] = useState<Answer | null>(null)
  const [taskRemaining, setTaskRemaining] = useState<number>(N0_TIMING.subTaskLimitSeconds)
  const [subTaskResult, setSubTaskResult] = useState<N0SubTaskResult | null>(null)
  const [scanTrial, setScanTrial] = useState<ScanTrial | null>(null)
  const [scanPreparing, setScanPreparing] = useState(false)
  const [scanElapsed, setScanElapsed] = useState(0)
  const [scanCapturedIds, setScanCapturedIds] = useState<string[]>([])
  const [scanDetectedIds, setScanDetectedIds] = useState<string[]>([])
  const [scanFeedback, setScanFeedback] = useState<{ targetId: string; atSeconds: number } | null>(null)
  const [cueActive, setCueActive] = useState(false)
  const [borderCueActive, setBorderCueActive] = useState(false)
  const areaRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<MotEngine | null>(null)
  const paramsRef = useRef<MotParams>(n0MotParams(0))
  const questionRef = useRef(taskQuestion)
  const stageElapsedRef = useRef(0)
  const accumulatorRef = useRef(0)
  const taskRemainingRef = useRef<number>(N0_TIMING.subTaskLimitSeconds)
  const taskStatusRef = useRef<N0TaskStatus>('standby')
  const taskTriggeredRef = useRef(false)
  const triggerAtRef = useRef<number>(N0_TIMING.subTaskEarliestSeconds)
  const warningShownRef = useRef(false)
  const warningDismissAtRef = useRef<number | null>(null)
  const answerFeedbackElapsedRef = useRef(0)
  const markingDeadlineRef = useRef<number | null>(null)
  const markerUsedRef = useRef(false)
  const markerFirstEnabledAtRef = useRef<number | null>(null)
  const markingCompletedAtRef = useRef<number | null>(null)
  const bridgePresentedAtRef = useRef<number | null>(null)
  const recordedMarkedTargetIdsRef = useRef<number[]>([])
  const planBRollingRef = useRef<RollingMotionHistory | null>(null)
  const planBLastRollingSampleRef = useRef<number | null>(null)
  const preTrailHideAtRef = useRef<number | null>(null)
  const preHistoryStartedAtRef = useRef<number | null>(null)
  const preHistoryPresentedAtRef = useRef<number | null>(null)
  const returnHistoryStartedAtRef = useRef<number | null>(null)
  const planBMarkerActionsRef = useRef<PlanBAction[]>([])
  const planBAnchorClicksRef = useRef<PlanBAnchorClick[]>([])
  const spatialAnchorMapRef = useRef(new Map<number, FixedSpatialAnchor>())
  const spatialRegionsRef = useRef<SpatialRegionAnchor[]>([])
  const n3ContextRef = useRef<N3Context | null>(null)
  const n3ContextAtRef = useRef<number | null>(null)
  const n3LastSampleAtRef = useRef<number | null>(null)
  const n3BridgeStartedAtRef = useRef<number | null>(null)
  const completedRef = useRef(false)
  const selectionStartedAtRef = useRef<number | null>(null)
  const selectionSecondsRef = useRef<number | null>(null)
  const scanTrialRef = useRef<ScanTrial | null>(null)
  const scanRuntimeRef = useRef<ScanRuntime | null>(null)
  const scanOutcomeRef = useRef<ScanResult | null>(null)
  const cueEndsAtRef = useRef<number | null>(null)
  const audioRef = useRef<AudioContext | null>(null)
  const returnDialogPausedScanRef = useRef(false)

  useEffect(() => {
    if (!activeN2Trace) return
    const timeout = window.setTimeout(() => setActiveN2Trace(null), N2_TRACE_HIGHLIGHT_MS)
    return () => window.clearTimeout(timeout)
  }, [activeN2Trace])

  useEffect(() => {
    if (!returnStatePulseIds.length) return
    const timeout = window.setTimeout(() => setReturnStatePulseIds([]), PLAN_B_N3_S1_REACTIVATION_MS)
    return () => window.clearTimeout(timeout)
  }, [returnStatePulseIds])

  useEffect(() => {
    if (!borderCueActive) return
    const timeout = window.setTimeout(() => setBorderCueActive(false), EXPERIMENT_ONE_BORDER_CUE_MS)
    return () => window.clearTimeout(timeout)
  }, [borderCueActive])

  function traceN2Anchor(id: number) {
    if (!(hasLiveTrail || hasPlanBReturnTrail) || !scanRuntimeRef.current?.ended || paused || confirmReturnOpen || (phase !== 'tracking' && phase !== 'selection' && phase !== 'confirmed') || !n3ContextRef.current?.targets.some(trace => trace.id === id)) return
    if (isPlanB) planBAnchorClicksRef.current.push({ atMs: performance.now(), objectId: id + 1 })
    setActiveN2Trace(previous => ({ id, sequence: (previous?.sequence ?? 0) + 1 }))
  }

  function playArrivalCue() {
    playCrossModalArrivalCue(audioRef.current)
  }

  function updateSession(status: FormalSession['status']) {
    setState(previous => previous.activeFormal ? { ...previous, activeFormal: { ...previous.activeFormal, status } } : previous)
  }
  function requestReturnHome() {
    if (phase === 'idle' || phase === 'completed') { navigate(isExperimentTwoPlanB ? '/#experiment-two-plan-b' : '/'); return }
    if (isRadar && !paused && scanRuntimeRef.current && !scanRuntimeRef.current.ended) {
      scanRuntimeRef.current.pausedAtMs = performance.now()
      returnDialogPausedScanRef.current = true
    }
    setConfirmReturnOpen(true)
  }
  function cancelReturnHome() {
    const runtime = scanRuntimeRef.current
    if (returnDialogPausedScanRef.current && runtime?.pausedAtMs !== null && runtime?.pausedAtMs !== undefined) {
      runtime.pausedDurationMs += performance.now() - runtime.pausedAtMs
      runtime.pausedAtMs = null
    }
    returnDialogPausedScanRef.current = false
    setConfirmReturnOpen(false)
  }
  function confirmReturnHome() {
    setState(previous => ({ ...previous, activeFormal: null }))
    navigate(isExperimentTwoPlanB ? '/#experiment-two-plan-b' : '/', { replace: true })
  }
  function start() {
    if (phase !== 'idle') return
    const seed = Math.floor(Math.random() * 2_147_483_647)
    const params = isExperimentTwoPlanB ? experimentTwoPlanBLowMotParams(seed) : n0MotParams(seed)
    const width = areaRef.current?.clientWidth || 660
    const height = areaRef.current?.clientHeight || 470
    paramsRef.current = params
    triggerAtRef.current = experimentOneRadar ? n0RadarTriggerAt(seed, C1_SCAN_DEFAULTS.durationSeconds, N3_BRIDGE_SECONDS) : c1TriggerAt(seed)
    completedRef.current = false
    selectionStartedAtRef.current = null; selectionSecondsRef.current = null
    engineRef.current = createMotEngine(params, width, height)
    const questions = SubTaskQuestionBank.filter(question => ['UAV-01', 'UAV-02', 'UAV-03'].includes(question.uavId))
    const question = questions[Math.floor(Math.random() * questions.length)]
    questionRef.current = question
    setTaskQuestion(question)
    if (isRadar) {
      const trial = createC1ScanTrial(seed, { targetRetention: isLowSensitivity })
      scanTrialRef.current = trial; setScanTrial(trial)
      scanRuntimeRef.current = null; scanOutcomeRef.current = null
      setScanPreparing(false); setScanElapsed(0); setScanCapturedIds([]); setScanDetectedIds([]); setScanFeedback(null)
      setCueActive(false); setBorderCueActive(false); cueEndsAtRef.current = null
      if (isGuided) {
        const context = audioRef.current ?? new AudioContext()
        audioRef.current = context
        void context.resume().catch(() => {})
      }
    }
    setTargets(engineRef.current.targets.map(target => ({ ...target })))
    setSelected([]); setMarkedTargets([]); setPersistentMarkedTargetIds([]); setReturnStateMarkingActive(false); setReturnStatePulseIds([]); setTaskAnswer(null); setSubTaskResult(null)
    setMemoryCountdown(N0_TIMING.highlightSeconds); setSelectionWarning(false)
    taskStatusRef.current = 'standby'; taskTriggeredRef.current = false
    warningShownRef.current = false; warningDismissAtRef.current = null; answerFeedbackElapsedRef.current = 0
    markingDeadlineRef.current = null; markerUsedRef.current = false; recordedMarkedTargetIdsRef.current = []
    markerFirstEnabledAtRef.current = null; markingCompletedAtRef.current = null; bridgePresentedAtRef.current = null
    n3ContextRef.current = null; n3ContextAtRef.current = null; n3LastSampleAtRef.current = null; n3BridgeStartedAtRef.current = null; setN3Context(null); setActiveN2Trace(null)
    planBRollingRef.current = hasPreTrail || hasShortPreTrail ? createRollingMotionHistory(engineRef.current.targets, width, height) : null; planBLastRollingSampleRef.current = 0
    preTrailHideAtRef.current = null; preHistoryStartedAtRef.current = null; preHistoryPresentedAtRef.current = null; returnHistoryStartedAtRef.current = null; setPreTrailContext(null)
    setShortPreTrailContext(null); setShortPreTrailOpacity(0)
    spatialAnchorMapRef.current = new Map(); setSpatialAnchors([]); spatialRegionsRef.current = []; setSpatialRegions([]); planBMarkerActionsRef.current = []; planBAnchorClicksRef.current = []
    taskRemainingRef.current = isRadar ? C1_SCAN_DEFAULTS.durationSeconds : N0_TIMING.subTaskLimitSeconds
    setTaskStatus('standby'); setTaskRemaining(taskRemainingRef.current)
    stageElapsedRef.current = 0; accumulatorRef.current = 0
    setPaused(false); setPhase('highlight')
    if (isExperimentTwoPlanB && session.experimentTwoPlanBTrial) {
      const startedAt = new Date().toISOString()
      setState(previous => {
        const trial = previous.experimentTwoPlanBTrial
        if (!trial || trial.trialId !== session.experimentTwoPlanBTrial?.trialId) return previous
        const started = { ...trial, trialStartTimestamp: startedAt, status: 'trial_started' as const }
        return { ...previous, experimentTwoPlanBTrial: started, experimentTwoPlanBTrials: previous.experimentTwoPlanBTrials.map(item => item.trialId === started.trialId ? started : item), activeFormal: previous.activeFormal ? { ...previous.activeFormal, experimentTwoPlanBTrial: started } : null }
      })
    }
    updateSession('进行中')
  }
  function pause() {
    if (phase !== 'highlight' && phase !== 'tracking') return
    if (isRadar && scanRuntimeRef.current && !scanRuntimeRef.current.ended) scanRuntimeRef.current.pausedAtMs = performance.now()
    setPaused(true); updateSession('已暂停')
  }
  function resume() {
    if (!paused) return
    const runtime = scanRuntimeRef.current
    if (isRadar && runtime?.pausedAtMs !== null && runtime?.pausedAtMs !== undefined) { runtime.pausedDurationMs += performance.now() - runtime.pausedAtMs; runtime.pausedAtMs = null }
    setPaused(false); updateSession('进行中')
  }
  function reset() {
    if (audioRef.current) { void audioRef.current.close().catch(() => {}); audioRef.current = null }
    engineRef.current = null; stageElapsedRef.current = 0; accumulatorRef.current = 0
    completedRef.current = false
    selectionStartedAtRef.current = null; selectionSecondsRef.current = null
    taskStatusRef.current = 'standby'; taskTriggeredRef.current = false
    warningShownRef.current = false; warningDismissAtRef.current = null; answerFeedbackElapsedRef.current = 0
    markingDeadlineRef.current = null; markerUsedRef.current = false; recordedMarkedTargetIdsRef.current = []
    markerFirstEnabledAtRef.current = null; markingCompletedAtRef.current = null; bridgePresentedAtRef.current = null
    n3ContextRef.current = null; n3ContextAtRef.current = null; n3LastSampleAtRef.current = null; n3BridgeStartedAtRef.current = null; setN3Context(null); setActiveN2Trace(null)
    planBRollingRef.current = null; planBLastRollingSampleRef.current = null; preTrailHideAtRef.current = null; preHistoryStartedAtRef.current = null; preHistoryPresentedAtRef.current = null; returnHistoryStartedAtRef.current = null; setPreTrailContext(null)
    setShortPreTrailContext(null); setShortPreTrailOpacity(0)
    spatialAnchorMapRef.current = new Map(); setSpatialAnchors([]); spatialRegionsRef.current = []; setSpatialRegions([]); planBMarkerActionsRef.current = []; planBAnchorClicksRef.current = []
    setPhase('idle'); setPaused(false); setTargets([]); setSelected([]); setMarkedTargets([]); setPersistentMarkedTargetIds([]); setReturnStateMarkingActive(false); setReturnStatePulseIds([])
    setMemoryCountdown(N0_TIMING.highlightSeconds); setSelectionWarning(false)
    setTaskStatus('standby'); setTaskAnswer(null); setSubTaskResult(null)
    scanTrialRef.current = null; scanRuntimeRef.current = null; scanOutcomeRef.current = null
    returnDialogPausedScanRef.current = false
    setScanTrial(null); setScanPreparing(false); setScanElapsed(0); setScanCapturedIds([]); setScanDetectedIds([]); setScanFeedback(null)
    setCueActive(false); setBorderCueActive(false); cueEndsAtRef.current = null
    if (isExperimentTwoPlanB && phase !== 'completed') setState(previous => {
      const trial = previous.experimentTwoPlanBTrial
      if (!trial || trial.trialId !== session.experimentTwoPlanBTrial?.trialId) return previous
      const pending = { ...trial, status: 'framework_started' as const }
      return { ...previous, experimentTwoPlanBTrial: pending, experimentTwoPlanBTrials: previous.experimentTwoPlanBTrials.map(item => item.trialId === pending.trialId ? pending : item), activeFormal: previous.activeFormal ? { ...previous.activeFormal, experimentTwoPlanBTrial: pending } : null }
    })
    setTaskRemaining(isRadar ? C1_SCAN_DEFAULTS.durationSeconds : N0_TIMING.subTaskLimitSeconds); updateSession('待开始')
  }
  function scanTime(runtime: ScanRuntime, atMs: number) {
    if (runtime.formalStartedAtMs === null) return 0
    return Math.max(0, (atMs - runtime.formalStartedAtMs - (runtime.pausedDurationMs - runtime.pausedDurationAtStartMs)) / 1000)
  }
  function completeScanIntro() {
    const runtime = scanRuntimeRef.current
    if (!isRadar || !runtime || runtime.ended || runtime.formalStartedAtMs !== null || paused || confirmReturnOpen) return
    const atMs = performance.now()
    runtime.introEndedAtMs = atMs
    runtime.formalStartedAtMs = atMs
    runtime.pausedDurationAtStartMs = runtime.pausedDurationMs
    updateScanWindows(runtime, 0, atMs)
    setScanPreparing(false)
  }
  function updateScanWindows(runtime: ScanRuntime, elapsed: number, atMs: number) {
    const inside = new Set<string>()
    let newlyDetected = false
    for (const target of runtime.trial.targets) {
      if (isInScan(runtime.trial, target, elapsed)) inside.add(target.id)
      const timing = runtime.timings.find(item => item.targetId === target.id)!
      const plannedEntry = runtime.trial.plannedWindows.find(item => item.targetId === target.id)?.enteredAtSeconds
      if (plannedEntry !== null && plannedEntry !== undefined && elapsed >= plannedEntry && !runtime.detectedIds.has(target.id)) {
        runtime.detectedIds.add(target.id)
        newlyDetected = true
        timing.enteredAtMs = atMs
      }
      if (!inside.has(target.id) && runtime.lastInside.has(target.id) && timing.exitedAtMs === null) {
        timing.exitedAtMs = atMs
        if (!runtime.trial.params.targetRetention && target.kind === 'vehicle' && timing.capturedAtMs === null) timing.missedAtMs = atMs
      }
    }
    runtime.lastInside = inside
    if (newlyDetected) setScanDetectedIds([...runtime.detectedIds])
  }
  function captureScanTarget(targetId: string) {
    const runtime = scanRuntimeRef.current
    if (!isRadar || !runtime || runtime.ended || runtime.formalStartedAtMs === null || paused || (experimentOneRadar && taskStatusRef.current === 'marking')) return
    const target = runtime.trial.targets.find(item => item.id === targetId)
    if (!target) return
    const atMs = performance.now()
    const elapsed = scanTime(runtime, atMs)
    const plannedEntry = runtime.trial.plannedWindows.find(item => item.targetId === targetId)?.enteredAtSeconds
    const timing = runtime.timings.find(item => item.targetId === targetId)!
    if (plannedEntry !== null && plannedEntry !== undefined && elapsed >= plannedEntry && timing.enteredAtMs === null) {
      timing.enteredAtMs = atMs
      runtime.detectedIds.add(targetId)
      setScanDetectedIds([...runtime.detectedIds])
    }
    const result = classifyScanClick(runtime.trial, target, elapsed, runtime.capturedIds, runtime.detectedIds)
    runtime.clicks.push({ targetId, atMs, elapsedSeconds: elapsed, result })
    if (result === 'capture') {
      runtime.capturedIds.push(targetId)
      timing.capturedAtMs = atMs
      setScanCapturedIds([...runtime.capturedIds])
    }
    if (result === 'capture' || result === 'wrong') setScanFeedback({ targetId, atSeconds: elapsed })
  }
  function finishScan(atMs: number) {
    const runtime = scanRuntimeRef.current
    if (!runtime || runtime.ended) return
    runtime.ended = true
    updateScanWindows(runtime, runtime.trial.params.durationSeconds, atMs)
    for (const target of runtime.trial.targets) {
      if (target.kind !== 'vehicle') continue
      const timing = runtime.timings.find(item => item.targetId === target.id)!
      if (timing.capturedAtMs === null && timing.missedAtMs === null) timing.missedAtMs = atMs
    }
    scanOutcomeRef.current = scanResult(runtime.trial, runtime.triggeredAtMs, runtime.cueAtMs, runtime.formalStartedAtMs, atMs, runtime.clicks, runtime.timings, runtime.introEndedAtMs, isDirect)
    if (hasPlanBReturnTrail && !hasPlanBLiveReturnTrail) { setN3Context(n3ContextRef.current); bridgePresentedAtRef.current = atMs }
    if (experimentOneRadar && taskStatusRef.current === 'marking') markingCompletedAtRef.current = atMs
    markingDeadlineRef.current = null; taskStatusRef.current = 'standby'; setTaskStatus('standby')
    if (hasPlanBN2S1ReturnState) { markerFirstEnabledAtRef.current = atMs; setReturnStateMarkingActive(true) }
    if (hasPlanBN3S1StateReview) {
      const markedIds = [...recordedMarkedTargetIdsRef.current]
      planBMarkerActionsRef.current.push({ atMs, action: 'reactivate', objectIds: markedIds.map(id => id + 1) })
      setReturnStatePulseIds(markedIds)
      setReturnStateMarkingActive(true)
    }
    setScanPreparing(false); setCueActive(false); setScanElapsed(runtime.trial.params.durationSeconds)
  }
  function chooseSubTask(answer: Answer) {
    if (paused || (taskStatusRef.current !== 'active' && (!hasMarker || taskStatusRef.current !== 'marking'))) return
    markingDeadlineRef.current = null
    setSubTaskResult({ taskId: questionRef.current.taskId, answer, correctAnswer: questionRef.current.correctAnswer, responseSeconds: Math.round((N0_TIMING.subTaskLimitSeconds - taskRemainingRef.current) * 10) / 10, timedOut: false })
    if (isN3 || isN5) { activateN3Bridge(); return }
    taskStatusRef.current = 'recorded'; setTaskStatus('recorded')
    answerFeedbackElapsedRef.current = 0
    setTaskAnswer(answer)
  }
  function activateN3Bridge() {
    if (!hasReturnBridge) return
    if (n3ContextRef.current && engineRef.current) appendN3Frame(n3ContextRef.current, engineRef.current.targets, areaRef.current?.clientWidth || n3ContextRef.current.width, areaRef.current?.clientHeight || n3ContextRef.current.height, true)
    taskStatusRef.current = 'standby'; setTaskStatus('standby'); setTaskAnswer(null)
    n3BridgeStartedAtRef.current = stageElapsedRef.current
    bridgePresentedAtRef.current = performance.now()
    setN3Context(n3ContextRef.current)
  }
  function enterSubTask() {
    if (taskStatusRef.current !== 'marking') return
    markingCompletedAtRef.current = performance.now()
    markingDeadlineRef.current = null
    taskStatusRef.current = 'active'; setTaskStatus('active')
  }
  function addSpatialRegion(start: { x: number; y: number }, end: { x: number; y: number }) {
    if (!hasSpatialRegion || phase !== 'tracking' || paused || taskStatusRef.current !== 'marking' || !areaRef.current) return
    const atMs = performance.now()
    const id = `region-${planBMarkerActionsRef.current.length + 1}`
    const region = createSpatialRegionAnchor(start, end, { width: areaRef.current.clientWidth, height: areaRef.current.clientHeight }, id, atMs)
    if (!region) return
    spatialRegionsRef.current = [...spatialRegionsRef.current, region]
    setSpatialRegions(spatialRegionsRef.current)
    markerUsedRef.current = true
    planBMarkerActionsRef.current.push({ atMs, action: 'add', spatialAnchorId: id, x: region.x, y: region.y, width: region.width, height: region.height })
  }
  function deleteSpatialRegion(id: string) {
    if (!hasSpatialRegion || phase !== 'tracking' || paused) return
    const region = spatialRegionsRef.current.find(item => item.spatialAnchorId === id)
    if (!region) return
    spatialRegionsRef.current = spatialRegionsRef.current.filter(item => item.spatialAnchorId !== id)
    setSpatialRegions(spatialRegionsRef.current)
    planBMarkerActionsRef.current.push({ atMs: performance.now(), action: 'remove', spatialAnchorId: id, x: region.x, y: region.y, width: region.width, height: region.height })
  }
  function openMarker() {
    if (!hasMarker || phase !== 'tracking' || paused) return
    if (hasPlanBN2S1ReturnState) {
      if (!isPlanBN2S1ReturnMarkerReady(planB?.id, Boolean(scanRuntimeRef.current?.ended))) return
      setReturnStateMarkingActive(current => !current)
      return
    }
    if (hasPlanBN3S1StateReview && scanRuntimeRef.current?.ended) {
      setReturnStateMarkingActive(current => !current)
      return
    }
    if (taskStatusRef.current === 'marking') { enterSubTask(); return }
    if (markerUsedRef.current || taskStatusRef.current !== 'active' || (experimentOneRadar && Boolean(scanRuntimeRef.current?.clicks.length))) return
    markerUsedRef.current = true
    markerFirstEnabledAtRef.current = performance.now()
    markingDeadlineRef.current = n1MarkingDeadlineSeconds(stageElapsedRef.current, N0_TIMING.trackingSeconds, experimentOneRadar ? 0 : taskRemainingRef.current)
    taskStatusRef.current = 'marking'; setTaskStatus('marking')
  }
  function toggleMarker(id: number) {
    const n3ReturnReview = hasPlanBN3S1StateReview && Boolean(scanRuntimeRef.current?.ended)
    if (!hasMarker || phase !== 'tracking' || paused || (hasPlanBN2S1ReturnState ? !isPlanBN2S1ReturnMarkerReady(planB?.id, Boolean(scanRuntimeRef.current?.ended)) || !returnStateMarkingActive : n3ReturnReview ? !returnStateMarkingActive : taskStatusRef.current !== 'marking')) return
    if (hasSpatialMarker) {
      const target = engineRef.current?.targets.find(item => item.id === id)
      if (!target) return
      const existing = spatialAnchorMapRef.current.get(id)
      const atMs = performance.now()
      const nextId = `spatial-${planBMarkerActionsRef.current.length + 1}`
      const next = toggleFixedSpatialAnchor(spatialAnchorMapRef.current, target, paramsRef.current.targets, atMs, nextId)
      if (next.size === spatialAnchorMapRef.current.size && !existing) return
      spatialAnchorMapRef.current = next; setSpatialAnchors([...next.values()])
      planBMarkerActionsRef.current.push({ atMs, action: existing ? 'remove' : 'add', spatialAnchorId: existing?.spatialAnchorId ?? nextId, objectId: id + 1, x: existing?.x ?? target.x, y: existing?.y ?? target.y })
      return
    }
    if (hasPlanBN2S1ReturnState || hasPlanBN3S1StateReview) {
      const current = recordedMarkedTargetIdsRef.current
      const next = toggleN1Marker(current, id, paramsRef.current.targets)
      if (next === current) return
      recordedMarkedTargetIdsRef.current = next
      setPersistentMarkedTargetIds(next)
      markerUsedRef.current = true
      planBMarkerActionsRef.current.push({ atMs: performance.now(), action: current.includes(id) ? 'remove' : 'add', objectId: id + 1, ...(hasPlanBN3S1StateReview ? { phase: n3ReturnReview ? 'return' as const : 'pre_transfer' as const } : {}) })
      return
    }
    if (hasPersistentMarks) {
      setPersistentMarkedTargetIds(current => {
        const next = toggleN1Marker(current, id, paramsRef.current.targets)
        recordedMarkedTargetIdsRef.current = next
        if (isPlanB) planBMarkerActionsRef.current.push({ atMs: performance.now(), action: current.includes(id) ? 'remove' : 'add', objectId: id + 1 })
        return next
      })
      return
    }
    setMarkedTargets(current => {
      const next = toggleN1Marker(current, id, paramsRef.current.targets)
      return next
    })
  }
  function confirmSelection() {
    if (phase !== 'selection' || selected.length !== paramsRef.current.targets) return
    selectionSecondsRef.current = selectionStartedAtRef.current === null ? null : Math.round((performance.now() - selectionStartedAtRef.current) / 100) / 10
    setPhase('confirmed')
  }
  function finish() {
    if (phase !== 'confirmed' || completedRef.current || !engineRef.current) return
    completedRef.current = true
    const main = scoreMotSelection(engineRef.current.targets, selected)
    const sub = subTaskResult
    const scan = scanOutcomeRef.current
    const metrics = { seed: paramsRef.current.seed, triggerAtSeconds: triggerAtRef.current, selectionSeconds: selectionSecondsRef.current ?? undefined, main, subTask: sub }
    const supportName = isExperimentTwoPlanB ? '无额外主任务支持' : isPlanB ? planB?.name ?? '' : experimentOneRadar ? experimentOneFlags.name : '迁移前支持'
    const trialOrder = isExperimentTwoPlanB && session.experimentTwoPlanBTrial ? Number(session.experimentTwoPlanBTrial.trialId) : Math.max(0, ...state.formalRecords.map(item => item.trialOrder ?? (Number(item.trialId) || 0))) + 1
    const record: FormalRecord = {
      participantId: session.participantId, trialId: String(trialOrder).padStart(3, '0'), trialOrder,
      stage: session.stage, conditionId: isPlanB ? planB?.id : experimentOneRadar ? session.conditions.support : session.conditions.conditionId, intervention: experimentOneRadar ? undefined : session.conditions.intervention, timeSensitivity: experimentOneRadar ? undefined : session.conditions.timeSensitivity, support: isExperimentTwoPlanB || isPlanB ? '' : experimentOneRadar ? session.conditions.support : 'N1', supportName, completedAt: new Date().toISOString(), status: '已完成',
      mainTaskResult: `选择目标 ${selected.map(id => id + 1).join('、')}；正确 ${main.correct}/${main.total}；正确率 ${Math.round(main.correct / main.total * 100)}%；错选 ${main.wrong}；漏选 ${main.missed}`,
      subTaskResult: scan ? `车辆捕获 ${scan.capturedCount}/${scan.params.vehicleCount}；误选 ${scan.wrongCount}；错失 ${scan.missedCount}` : '未触发',
      attentionReturnResult: isExperimentTwoPlanB ? '无额外主任务支持' : hasPlanBN2S1ReturnState ? '次任务结束后由被试主动选择并持续标记对象身份' : hasPlanBLiveReturnTrail ? '次任务触发后实时记录并显示全部对象历史轨迹，回归期允许历史位置追踪' : hasPlanBReturnTrail ? '次任务期间后台记录全部对象真实路径，结束后显示并允许历史位置追踪' : hasPlanBReturnState ? '被试迁移前标记的对象身份持续呈现至注意回归期' : hasLiveTrail ? '次任务触发后实时记录并显示全部目标轨迹，持续至最终指认' : hasReturnBridge ? '次任务结束后呈现 6 秒历史位置与虚线运动轨迹' : '未采集',
      motMetrics: metrics, c1Radar: scan ?? undefined,
      ...(hasMarker && !hasSpatialMarker ? { n1Marking: { used: markerUsedRef.current, targetIds: recordedMarkedTargetIdsRef.current.map(id => id + 1) } } : {}),
      ...(hasReturnBridge && n3ContextRef.current && n3ContextAtRef.current !== null ? { n3Bridge: { triggeredAtSeconds: n3ContextAtRef.current, context: n3ContextRef.current, durationSeconds: hasLiveTrail || hasPlanBReturnTrail ? N0_TIMING.trackingSeconds - n3ContextAtRef.current : N3_BRIDGE_SECONDS } } : {}),
      ...(session.stage === 'one' ? { experimentOneData: { motTargetIds: engineRef.current.targets.filter(target => target.isTarget).map(target => target.id + 1), selectedTargetIds: selected.map(id => id + 1), mainTaskCompletedAtMs: performance.now(), markerFirstEnabledAtMs: markerFirstEnabledAtRef.current, markingCompletedAtMs: markingCompletedAtRef.current, bridgePresentedAtMs: bridgePresentedAtRef.current, activeSupportTypes: [...(hasMarker && markerUsedRef.current ? ['marking' as const] : []), ...(hasReturnBridge && bridgePresentedAtRef.current !== null ? ['trajectory' as const] : [])] } } : {}),
      ...(isExperimentTwoPlanB && session.experimentTwoPlanBTrial ? { experimentTwoPlanBData: { experiment: session.experimentTwoPlanBTrial.experiment, plan: session.experimentTwoPlanBTrial.plan, conditionId: session.experimentTwoPlanBTrial.conditionId, mainTaskDemand: session.experimentTwoPlanBTrial.mainTaskDemand, secondaryTimeSensitivity: session.experimentTwoPlanBTrial.secondaryTimeSensitivity, interventionStrategy: session.experimentTwoPlanBTrial.interventionStrategy, trialStartTimestamp: session.experimentTwoPlanBTrial.trialStartTimestamp, motSpeed: paramsRef.current.speed, motTargetIds: engineRef.current.targets.filter(target => target.isTarget).map(target => target.id + 1), selectedTargetIds: selected.map(id => id + 1) } } : {}),
      ...(isPlanB && planB ? { planBData: { selectedStage: planB.referenceType && planB.referenceType !== 'none' ? 'none' : planB.stage, selectedAnchorType: planB.referenceType && planB.referenceType !== 'none' ? 'none' : planB.anchorStrategy, referenceType: planB.referenceType ?? 'none', configurationId: planB.id, supportStage: planB.stage, anchorStrategy: planB.anchorStrategy, baselineType: planB.baselineType, preTransferSupport: planB.preTransferSupport, returnSupport: planB.returnSupport, secondaryTaskMode: planB.secondaryTaskMode, guidanceMode: planB.guidanceMode, motTargetIds: engineRef.current.targets.filter(target => target.isTarget).map(target => target.id + 1), selectedTargetIds: selected.map(id => id + 1), mainTaskCompletedAtMs: performance.now(), markerFirstEnabledAtMs: markerFirstEnabledAtRef.current, markingCompletedAtMs: markingCompletedAtRef.current, markerActions: [...planBMarkerActionsRef.current], markedObjectIds: recordedMarkedTargetIdsRef.current.map(id => id + 1), fixedSpatialAnchors: hasSpatialRegion ? [...spatialRegionsRef.current] : [...spatialAnchorMapRef.current.values()], preHistoryStartedAtMs: preHistoryStartedAtRef.current, preHistoryPresentedAtMs: preHistoryPresentedAtRef.current, preHistoryDurationSeconds: hasShortPreTrail ? PLAN_B_N1_S2_VISIBLE_SECONDS : hasPreTrail ? PLAN_B_PRE_TRAIL_DISPLAY_SECONDS : 0, returnHistoryStartedAtMs: returnHistoryStartedAtRef.current, returnHistoryPresentedAtMs: bridgePresentedAtRef.current, historyAnchorClicks: [...planBAnchorClicksRef.current], temporaryTraceTriggerCount: planBAnchorClicksRef.current.length } } : {}), subTaskEvents: [],
    }
    if (hasPlanBN3S1StateReview && record.planBData) {
      const reactivation = record.planBData.markerActions.find(action => action.action === 'reactivate')
      if (reactivation) {
        reactivation.returnModificationCount = record.planBData.markerActions.filter(action => action.phase === 'return').length
        reactivation.returnObjectIds = [...record.planBData.markedObjectIds]
      }
    }
    record.stats = statsForRecord(record)
    setState(previous => {
      const completedTrial = isExperimentTwoPlanB && previous.experimentTwoPlanBTrial ? { ...previous.experimentTwoPlanBTrial, status: 'completed' as const } : null
      return { ...previous, activeFormal: previous.activeFormal ? { ...previous.activeFormal, status: '已完成' } : null, experimentTwoPlanBTrial: completedTrial ?? previous.experimentTwoPlanBTrial, experimentTwoPlanBTrials: completedTrial ? previous.experimentTwoPlanBTrials.map(item => item.trialId === completedTrial.trialId ? completedTrial : item) : previous.experimentTwoPlanBTrials, formalRecords: upsertFormalRecord(previous.formalRecords, record) }
    })
    if (audioRef.current) { void audioRef.current.close().catch(() => {}); audioRef.current = null }
    if (hasPersistentMarks) { setPersistentMarkedTargetIds([]); recordedMarkedTargetIdsRef.current = []; setReturnStateMarkingActive(false); setReturnStatePulseIds([]) }
    if (hasLiveTrail || isPlanB) { n3ContextRef.current = null; n3ContextAtRef.current = null; n3LastSampleAtRef.current = null; setN3Context(null); setActiveN2Trace(null); planBRollingRef.current = null; setPreTrailContext(null); setShortPreTrailContext(null); setShortPreTrailOpacity(0); spatialAnchorMapRef.current = new Map(); setSpatialAnchors([]); spatialRegionsRef.current = []; setSpatialRegions([]) }
    setBorderCueActive(false)
    setPhase('completed')
  }
  function toggleTarget(id: number) {
    if (phase !== 'selection') return
    const next = selected.includes(id) ? selected.filter(value => value !== id) : [...selected, id]
    if (next.length > paramsRef.current.targets) return
    setSelected(next)
  }

  useEffect(() => () => { if (audioRef.current) void audioRef.current.close().catch(() => {}) }, [])

  useEffect(() => {
    if (paused || confirmReturnOpen || (phase !== 'highlight' && phase !== 'tracking')) return
    let frame = 0, last = 0, transitioning = false
    const tick = (now: number) => {
      if (!last) last = now
      const dt = Math.min((now - last) / 1000, .05); last = now
      stageElapsedRef.current += dt
      if (phase === 'highlight') {
        setMemoryCountdown(current => { const next = Math.max(1, Math.ceil(N0_TIMING.highlightSeconds - stageElapsedRef.current)); return current === next ? current : next })
        if (stageElapsedRef.current >= N0_TIMING.highlightSeconds && !transitioning) {
          transitioning = true; stageElapsedRef.current = 0; if (hasPreTrail || hasShortPreTrail) { preHistoryStartedAtRef.current = now; if (hasShortPreTrail) preHistoryPresentedAtRef.current = now }; setPhase('tracking'); return
        }
      } else if (engineRef.current && areaRef.current) {
        accumulatorRef.current += dt
        const width = areaRef.current.clientWidth, height = areaRef.current.clientHeight
        while (accumulatorRef.current >= 1 / 60) {
          advanceMot(engineRef.current, paramsRef.current, width, height, 1 / 60)
          accumulatorRef.current -= 1 / 60
        }
        setTargets(engineRef.current.targets.map(target => ({ ...target })))
        if (hasPreTrail && planBRollingRef.current && (planBLastRollingSampleRef.current === null || stageElapsedRef.current - planBLastRollingSampleRef.current >= PLAN_B_TRAIL_SAMPLE_SECONDS)) {
          appendRollingMotionHistory(planBRollingRef.current, engineRef.current.targets, stageElapsedRef.current)
          planBLastRollingSampleRef.current = stageElapsedRef.current
        }
        if (hasShortPreTrail && !taskTriggeredRef.current && stageElapsedRef.current < triggerAtRef.current && planBRollingRef.current) {
          setShortPreTrailOpacity(planBN1S2TrailOpacity(stageElapsedRef.current))
          if (planBLastRollingSampleRef.current === null || stageElapsedRef.current - planBLastRollingSampleRef.current >= PLAN_B_TRAIL_SAMPLE_SECONDS) {
            appendRollingMotionHistory(planBRollingRef.current, engineRef.current.targets, stageElapsedRef.current, PLAN_B_N1_S2_HISTORY_SECONDS)
            setShortPreTrailContext(snapshotPlanBN1S2Trail(planBRollingRef.current, engineRef.current.targets, stageElapsedRef.current))
            planBLastRollingSampleRef.current = stageElapsedRef.current
          }
        }
        if (!taskTriggeredRef.current && stageElapsedRef.current >= triggerAtRef.current) {
          if (hasShortPreTrail) { planBRollingRef.current = null; setShortPreTrailContext(null); setShortPreTrailOpacity(0) }
          if (hasPreTrail && planBRollingRef.current) {
            setPreTrailContext(snapshotPreTransferTrail(planBRollingRef.current, engineRef.current.targets, stageElapsedRef.current))
            preHistoryPresentedAtRef.current = now
            preTrailHideAtRef.current = stageElapsedRef.current + PLAN_B_PRE_TRAIL_DISPLAY_SECONDS
            planBRollingRef.current = null
          }
          if (hasReturnBridge) {
            n3ContextRef.current = captureN3Context(engineRef.current.targets, width, height)
            n3ContextAtRef.current = stageElapsedRef.current
            n3LastSampleAtRef.current = stageElapsedRef.current
            if (hasPlanBReturnTrail) returnHistoryStartedAtRef.current = now
            if (hasLiveTrail || hasPlanBLiveReturnTrail) { setN3Context(n3ContextRef.current); bridgePresentedAtRef.current = now }
          }
          taskTriggeredRef.current = true; taskStatusRef.current = hasSpatialRegion ? 'marking' : 'active'; setTaskStatus(taskStatusRef.current)
          if (hasSpatialRegion) { markerFirstEnabledAtRef.current = now; markingDeadlineRef.current = n1MarkingDeadlineSeconds(stageElapsedRef.current, N0_TIMING.trackingSeconds, 0) }
          if (isRadar && scanTrialRef.current) {
            const trial = scanTrialRef.current
            const runtime: ScanRuntime = { trial, triggeredAtMs: now, cueAtMs: isGuided ? now : null, introEndedAtMs: null, formalStartedAtMs: null, pausedDurationMs: 0, pausedDurationAtStartMs: 0, pausedAtMs: null, lastInside: new Set(), detectedIds: new Set(), timings: trial.targets.map(target => ({ targetId: target.id, enteredAtMs: null, exitedAtMs: null, capturedAtMs: null, missedAtMs: null })), clicks: [], capturedIds: [], ended: false }
            scanRuntimeRef.current = runtime
            if (isGuided) {
              runtime.introEndedAtMs = now
              runtime.formalStartedAtMs = now
              updateScanWindows(runtime, 0, now)
              setScanPreparing(false)
            } else setScanPreparing(true)
            if (isGuided) { playArrivalCue(); cueEndsAtRef.current = stageElapsedRef.current + CROSS_MODAL_CUE_SECONDS; setCueActive(true); if (experimentOneRadar || isExperimentTwoPlanB) setBorderCueActive(true) }
          }
        }
        if (preTrailHideAtRef.current !== null && stageElapsedRef.current >= preTrailHideAtRef.current) { preTrailHideAtRef.current = null; setPreTrailContext(null) }
        if (isRadar && cueEndsAtRef.current !== null && stageElapsedRef.current >= cueEndsAtRef.current) { cueEndsAtRef.current = null; setCueActive(false) }
        if (hasReturnBridge && (hasLiveTrail || hasPlanBReturnTrail || taskStatusRef.current === 'active' || (hasPersistentMarks && taskStatusRef.current === 'marking')) && n3ContextRef.current && n3LastSampleAtRef.current !== null && stageElapsedRef.current - n3LastSampleAtRef.current >= (hasLiveTrail || hasPlanBReturnTrail ? N2_TRAIL_SAMPLE_SECONDS : N3_SAMPLE_SECONDS)) {
          appendN3Frame(n3ContextRef.current, engineRef.current.targets, width, height, false, hasLiveTrail || hasPlanBReturnTrail)
          n3LastSampleAtRef.current = stageElapsedRef.current
        }
        if (taskStatusRef.current === 'marking') {
          if (markingDeadlineRef.current !== null && stageElapsedRef.current >= markingDeadlineRef.current) enterSubTask()
        }
        if (isRadar && scanRuntimeRef.current && !scanRuntimeRef.current.ended) {
          const runtime = scanRuntimeRef.current
          if (runtime.formalStartedAtMs !== null) {
            const elapsed = Math.min(runtime.trial.params.durationSeconds, scanTime(runtime, now))
            updateScanWindows(runtime, elapsed, now)
            setScanElapsed(elapsed)
            taskRemainingRef.current = Math.max(0, runtime.trial.params.durationSeconds - elapsed)
            setTaskRemaining(taskRemainingRef.current)
            if (elapsed >= runtime.trial.params.durationSeconds) finishScan(now)
          }
        }
        if (!isRadar && taskStatusRef.current === 'active') {
          taskRemainingRef.current = Math.max(0, taskRemainingRef.current - dt)
          setTaskRemaining(Math.ceil(taskRemainingRef.current * 10) / 10)
          if (taskRemainingRef.current === 0) {
            setSubTaskResult({ taskId: questionRef.current.taskId, answer: null, correctAnswer: questionRef.current.correctAnswer, responseSeconds: null, timedOut: true })
            if (isN3 || isN5) activateN3Bridge()
            else if (isN2 || isN4) { taskStatusRef.current = 'recorded'; setTaskStatus('recorded'); answerFeedbackElapsedRef.current = 0 }
            else { taskStatusRef.current = 'standby'; setTaskStatus('standby'); setTaskAnswer(null) }
          }
        }
        if (taskStatusRef.current === 'recorded') {
          answerFeedbackElapsedRef.current += dt
          if (answerFeedbackElapsedRef.current >= (isN2 || isN4 ? .3 : N0_TIMING.answerFeedbackSeconds)) {
            if (isN4) activateN3Bridge()
            else { taskStatusRef.current = 'standby'; setTaskStatus('standby'); setTaskAnswer(null) }
          }
        }
        if (n3BridgeStartedAtRef.current !== null && stageElapsedRef.current - n3BridgeStartedAtRef.current >= N3_BRIDGE_SECONDS) {
          n3BridgeStartedAtRef.current = null
          setN3Context(null)
        }
        if (!warningShownRef.current && stageElapsedRef.current >= N0_TIMING.trackingSeconds - N0_TIMING.selectionWarningSeconds) {
          warningShownRef.current = true
          warningDismissAtRef.current = stageElapsedRef.current + N0_TIMING.selectionWarningDurationSeconds
          setSelectionWarning(true)
        }
        if (warningDismissAtRef.current !== null && stageElapsedRef.current >= warningDismissAtRef.current) {
          warningDismissAtRef.current = null; setSelectionWarning(false)
        }
        if (stageElapsedRef.current >= N0_TIMING.trackingSeconds && !transitioning) {
          if (hasPlanBN2S1ReturnState && markerFirstEnabledAtRef.current !== null) markingCompletedAtRef.current = now
          if ((hasLiveTrail || hasPlanBReturnTrail) && n3ContextRef.current) appendN3Frame(n3ContextRef.current, engineRef.current.targets, width, height, true, true)
          if (isRadar && scanRuntimeRef.current && !scanRuntimeRef.current.ended) finishScan(now)
          if (!isRadar && hasMarker && (taskStatusRef.current === 'marking' || taskStatusRef.current === 'active')) {
            taskStatusRef.current = 'standby'; setTaskStatus('standby'); setTaskAnswer(null)
            setSubTaskResult({ taskId: questionRef.current.taskId, answer: null, correctAnswer: questionRef.current.correctAnswer, responseSeconds: null, timedOut: true })
          }
          transitioning = true; selectionStartedAtRef.current = performance.now(); setSelectionWarning(false); setPhase('selection'); return
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [phase, paused, confirmReturnOpen, isN1, isN2, isN3, isN4, isN5, isRadar, isGuided, isDirect, hasLiveTrail, hasPlanBReturnTrail, hasPlanBN2S1ReturnState, hasPlanBLiveReturnTrail, hasPlanBN3S1StateReview, hasPreTrail, hasShortPreTrail])

  const displayStatus = phase === 'completed' ? '已完成' : phase === 'idle' ? '待开始' : paused ? '暂停' : '进行中'
  const supportLabel = isPlanB ? `${planB?.id} ${planB?.name}` : `${experimentOneFlags.id} ${experimentOneFlags.name}`
  const bridgeOpacity = hasLiveTrail || hasPlanBReturnTrail ? n3Context && (phase === 'tracking' || phase === 'selection' || phase === 'confirmed') ? 1 : 0 : hasReturnBridge && phase === 'tracking' && n3BridgeStartedAtRef.current !== null ? n3BridgeOpacity(stageElapsedRef.current - n3BridgeStartedAtRef.current) : 0
  const n2TraceEnabled = (hasLiveTrail || hasPlanBReturnTrail) && Boolean(scanRuntimeRef.current?.ended) && !paused && !confirmReturnOpen && (phase === 'tracking' || !(hasSpatialMarker || hasSpatialRegion) && (phase === 'selection' || phase === 'confirmed'))
  return <main className={'n0-page' + (isExperimentTwoPlanB ? ' pb-a1b1c1-page' : '')}>
    <header className="n0-page-header"><button type="button" className="n0-home-button" onClick={requestReturnHome}>← {isExperimentTwoPlanB ? '返回条件配置' : '返回首页'}</button><div className="n0-frame-status"><div><span>被试编号</span><strong>{session.participantId}</strong></div><div><span>当前实验条件</span><strong>{experimentOneRadar ? `${isPlanB ? '实验一 Plan B' : '实验一 Plan A'}｜${supportLabel}` : isExperimentTwoPlanB ? `实验二 Plan B｜${session.conditions.conditionId}｜主任务低注意需求 × 次任务低时间敏感性 × 跨模态注意引导｜试次 ${session.experimentTwoPlanBTrial?.trialId ?? ''}` : `实验二｜${session.conditions.conditionId} ${isGuided ? '跨模态注意引导' : '视觉直接介入'} × ${isLowSensitivity ? '低' : '高'}时间效益敏感性`}</strong></div><div><span>实验状态</span><strong>{displayStatus}</strong></div></div></header>
    <section className="n0-experiment-frame" aria-label={`${experimentOneRadar ? `${isPlanB ? '实验一 Plan B' : '实验一 Plan A'} ${supportLabel}` : `实验二 ${session.conditions.conditionId}`} 16比9实验画布`}><N0Workspace areaRef={areaRef} phase={phase} targets={targets} selected={selected} support={experimentOneRadar ? session.stage === 'one' ? session.conditions.support || 'N0' : 'N0' : isGuided ? isLowSensitivity ? 'C2' : 'C1' : isLowSensitivity ? 'C4' : 'C3'} experimentOneRadar={experimentOneRadar} planBMarkingMode={hasSpatialMarker ? 'spatial' : hasStateMarker || hasPlanBN2S1ReturnState ? 'identity' : isPlanB || isExperimentTwoPlanB ? 'none' : undefined} returnStateMarking={hasPlanBN2S1ReturnState ? { ready: isPlanBN2S1ReturnMarkerReady(planB?.id, Boolean(scanRuntimeRef.current?.ended)), active: returnStateMarkingActive } : hasPlanBN3S1StateReview && scanRuntimeRef.current?.ended ? { ready: true, active: returnStateMarkingActive, reviewExisting: true } : undefined} returnStatePulseIds={hasPlanBN3S1StateReview ? returnStatePulseIds : undefined} spatialAnchors={spatialAnchors} spatialRegions={spatialRegions} spatialRegionDrawing={hasSpatialRegion && phase === 'tracking' && taskStatus === 'marking' && !paused} onSpatialRegionCreate={addSpatialRegion} onSpatialRegionDelete={deleteSpatialRegion} onSpatialRegionFinish={enterSubTask} preTransferTrail={preTrailContext} shortPreTransferTrail={shortPreTrailContext ? { context: shortPreTrailContext, opacity: shortPreTrailOpacity } : null} crossModalGuidance={isGuided} borderCueActive={(experimentOneRadar || isExperimentTwoPlanB) && borderCueActive} borderCueDurationMs={EXPERIMENT_ONE_BORDER_CUE_MS} n2LiveTrail={hasLiveTrail || hasPlanBReturnTrail} n2Trace={hasLiveTrail || hasPlanBReturnTrail ? { enabled: n2TraceEnabled, activeId: activeN2Trace?.id ?? null, sequence: activeN2Trace?.sequence ?? 0, durationMs: N2_TRACE_HIGHLIGHT_MS, onAnchorClick: traceN2Anchor } : undefined} markedTargets={hasPersistentMarks ? persistentMarkedTargetIds : markedTargets} markerUsed={markerUsedRef.current || (experimentOneRadar && Boolean(scanRuntimeRef.current?.clicks.length))} n3Bridge={n3Context && bridgeOpacity > 0 ? { context: n3Context, opacity: bridgeOpacity } : null} memoryCountdown={memoryCountdown} selectionWarning={selectionWarning} paused={paused} taskStatus={taskStatus} taskQuestion={taskQuestion} taskAnswer={taskAnswer} taskRemaining={taskRemaining} c1Radar={isRadar ? { trial: scanTrial, intro: scanPreparing, introSuspended: confirmReturnOpen, elapsed: scanElapsed, capturedIds: scanCapturedIds, detectedIds: scanDetectedIds, wrongCount: scanRuntimeRef.current?.clicks.filter(click => click.result === 'wrong').length ?? 0, feedback: scanFeedback, cueActive } : undefined} onC1TargetClick={captureScanTarget} onC1IntroComplete={completeScanIntro} onToggle={toggleTarget} onMarkerTool={openMarker} onMarkerToggle={toggleMarker} onTaskSelect={chooseSubTask} /></section>
    <footer className="n0-frame-controls"><button className="button button-primary" disabled={phase !== 'idle'} onClick={start}>开始</button><button className="button button-secondary" disabled={paused || (phase !== 'highlight' && phase !== 'tracking')} onClick={pause}>暂停</button><button className="button button-secondary" disabled={!paused} onClick={resume}>继续</button><button className="button button-secondary" disabled={isExperimentTwoPlanB && phase === 'completed'} onClick={reset}>重置</button>{phase === 'selection' && selected.length === paramsRef.current.targets && <button className="button button-primary" onClick={confirmSelection}>确认选择</button>}{phase === 'confirmed' && <button className="button button-primary" onClick={finish}>结束实验</button>}</footer>
    {confirmReturnOpen && <div className="n0-return-backdrop"><div className="n0-return-dialog" role="alertdialog" aria-modal="true" aria-labelledby="n0-return-title" onKeyDown={event => { if (event.key === 'Escape') cancelReturnHome() }}><p id="n0-return-title">当前实验尚未完成，返回首页将终止本轮实验，是否继续？</p><div><button type="button" className="button button-secondary" autoFocus onClick={cancelReturnHome}>取消</button><button type="button" className="button button-primary" onClick={confirmReturnHome}>确认返回</button></div></div></div>}
  </main>
}
