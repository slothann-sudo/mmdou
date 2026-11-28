import { createDualAnchorStabilityTrial, DUAL_ANCHOR_MARK_LOCK_TRACKING_SECONDS } from './dualAnchorRunConfig'
import { nextDualAnchorBCondition } from './dualAnchorResults'
import { DualAnchorResultRecord } from './DualAnchorResultRecord'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { FormalRecord, FormalSession, Platform } from '../main'
import { advanceMot, createMotEngine, scoreMotSelection, type MotEngine, type MotParams, type MotTargetState } from '../pretests/main/motEngine'
import { classifyAndRemoveGuardBall, createGuardClassification, singleResponseMetrics, SINGLE_RESPONSE_RULE_VERSION, type GuardClassification } from './guardClassification'
import { advanceFixedDualAnchorMot, dualAnchorConfigHash, dualAnchorClassificationConfig, dualAnchorRunConfigError } from './dualAnchorRunConfig'
import { motLogicalPosition } from './dualAnchorViewport'
import { SubTaskQuestionBank, type Answer, type SubTaskQuestion } from '../pretests/sub/SubTaskQuestionBank'
import { N0Workspace, type N0Phase, type N0TaskStatus } from './N0Workspace'
import { N0_TIMING, n0MotParams, n0RadarTriggerAt, type N0SubTaskResult } from './n0Trial'
import { n1MarkingDeadlineSeconds, toggleN1Marker } from './n1Trial'
import { appendN3Frame, captureN3Context, n3BridgeOpacity, N3_BRIDGE_SECONDS, N3_SAMPLE_SECONDS, type N3Context } from './n3Trial'
import { statsForRecord, upsertFormalRecord } from './resultRecords'
import { C1_SCAN_DEFAULTS, c1TriggerAt, classifyScanClick, createC1ScanTrial, isInScan, scanResult, type ScanClick, type ScanResult, type ScanTargetTiming, type ScanTrial } from './c1RadarTrial'
import { experimentOneSupport } from './experimentOneSupport'
import { attentionLoadCondition, attentionLoadRunProfile } from './attentionLoadExperiment'
import { continuityRevisitCondition, continuityRevisitRunProfile } from './continuityRevisitExperiment'
import { DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT, dualAnchorCondition, targetAnchorConfig } from './dualAnchorExperiment'
import { scoreG02Marks, toggleG02Mark, type G02MarkEvent } from './g02TargetMarking'
import { advanceG03EventAnchor, createG03EventAnchorState, endG03EventAnchor } from './dualAnchorG03'
import { advanceG02Guidance, createG02GuidanceState, g02IdentityNumbers } from './continuityRevisitG02'
import { advanceGuardRecognitionTracker, continuityRevisitMotResult, createGuardRecognitionTracker, finalizeGuardRecognitionTracker, respondToGuardRecognitionEvent } from './continuityRevisitMotResults'
import { ATTENTION_LOAD_LOW, attentionLoadLowSelectionAt, attentionLoadLowTriggerAt } from './attentionLoadLowTrial'
import { advanceStabilityTo, advanceStabilityTrial, createStabilityTrial, pauseStabilityClock, pressStabilityKey, resumeStabilityClock, setStabilityCorridorWidth, stabilityCorridorPositionPercent, stabilityResult, stabilityTimeDisplay, startStabilityDisturbance, UAV_STABILITY_LOW, type StabilityTrial } from './uavStabilityTrial'
import { advanceGuardedMot, classifyGuardConfirmation, enteringGuardTarget, isGuardConfirmationActive, isGuardTargetClickable, nearestClickableGuardTarget, placeOutsideGuardZones, removeConfirmedGuardTargets, scheduleGuardMotionOpportunity, scoreGuardMotSelection, LOW_LOAD_GUARD_ZONES, type GuardConfirmationClick, type GuardMotionOpportunity, type GuardOpportunity } from './attentionLoadGuardZones'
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

export function N0FormalRunPage({ state, setState, markExported, session }: Platform & { session: FormalSession }) {
  const navigate = useNavigate()
  const isN1 = session.conditions.support === 'N1'
  const isN2 = session.conditions.support === 'N2'
  const isN3 = session.conditions.support === 'N3'
  const isN4 = session.conditions.support === 'N4'
  const isN5 = session.conditions.support === 'N5'
  const isPlanB = session.stage === 'plan-b'
  const isAttentionLoad = session.stage === 'attention-load'
  const isContinuityRevisit = session.stage === 'continuity-revisit'
  const isDualAnchor = session.stage === 'dual-anchor'
  const dualAnchor = isDualAnchor ? dualAnchorCondition(session.conditions.conditionId) : null
  const dualRunConfig = isDualAnchor ? dualAnchorClassificationConfig(dualAnchor?.id, session.dualAnchorScene) : null
  const fixedMotFieldSize = dualRunConfig?.motFieldSize ?? null
  const hasDualTargetAnchor = dualAnchor?.targetAnchor === true
  const hasDualMotEventAnchor = dualAnchor?.eventAnchor === true && dualAnchor.eventAnchorScope === 'mot-running'
  const continuityRevisitProfile = isContinuityRevisit ? continuityRevisitRunProfile(session.conditions.conditionId) : null
  const continuityRevisit = continuityRevisitProfile ? continuityRevisitCondition(continuityRevisitProfile.conditionId) : null
  const isG02 = continuityRevisitProfile?.continuitySupport === 'identity'
  const isG04 = continuityRevisitProfile?.continuitySupport === 'process'
  const hasVisualGuidance = isG02 || isG04 || (dualAnchor?.eventAnchor === true && !hasDualMotEventAnchor)
  const attentionLoadProfile = isAttentionLoad ? attentionLoadRunProfile(session.conditions.conditionId) : continuityRevisitProfile ? attentionLoadRunProfile(continuityRevisitProfile.reusedTaskCondition) : dualAnchor ? attentionLoadRunProfile(dualAnchor.reusedTaskCondition) : null
  const isAttentionLoadStateAnchor = attentionLoadProfile?.stateAnchor === true
  const isAttentionLoadProcessAnchor = attentionLoadProfile !== null && 'processAnchor' in attentionLoadProfile && attentionLoadProfile.processAnchor === true
  const usesAttentionLoadFlight = attentionLoadProfile !== null
  const stabilityLoad = attentionLoadProfile?.stabilityLoad ?? 'low'
  const dualHighUavEnhancement = dualAnchor?.uavLoad === 'high' ? DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT : undefined
  const attentionLoad = isAttentionLoad ? attentionLoadCondition(session.conditions.conditionId) : null
  const trackingSeconds = usesAttentionLoadFlight ? ATTENTION_LOAD_LOW.trackingSeconds : N0_TIMING.trackingSeconds
  const isExperimentTwoPlanB = session.stage === 'two-plan-b' && session.conditions.conditionId === 'PB-A1-B1-C1'
  const planB = isPlanB ? planBCondition(session.conditions.conditionId) : null
  const experimentOneRadar = session.stage === 'one' || isPlanB || isAttentionLoad || isContinuityRevisit || isDualAnchor
  const experimentOneFlags = experimentOneSupport(session.conditions.support)
  const hasLiveTrail = session.stage === 'one' && experimentOneFlags.trajectory
  const hasPlanBReturnTrail = isPlanB && planB?.returnSupport === 'process_history'
  const hasProcessHistoryTrail = hasPlanBReturnTrail || isAttentionLoadProcessAnchor || isG04
  const hasPlanBLiveReturnTrail = isPlanB && usesPlanBLiveReturnTrail(planB?.id)
  const hasPlanBReturnState = isPlanB && planB?.returnSupport === 'state_identity'
  const hasPlanBN2S1ReturnState = isPlanB && planB?.id === 'N2_S1'
  const hasPlanBN3S1StateReview = isPlanB && planB?.id === 'N3_S1'
  const hasShortPreTrail = isPlanB && usesPlanBIntermittentPreTrail(planB?.id)
  const hasPreTrail = isPlanB && planB?.preTransferSupport === 'process_history' && !hasShortPreTrail
  const hasSpatialRegion = isPlanB && planB?.id === 'spatial_process_reference'
  const hasSpatialMarker = isPlanB && planB?.preTransferSupport === 'fixed_spatial_anchor' && !hasSpatialRegion
  const hasStateMarker = isPlanB && planB?.preTransferSupport === 'state_identity'
  const isRadar = !usesAttentionLoadFlight && (experimentOneRadar || isExperimentTwoPlanB || session.stage === 'two' && (
    session.conditions.conditionId === 'C1' && session.conditions.intervention === 'S1' && session.conditions.timeSensitivity === 'T1' ||
    session.conditions.conditionId === 'C2' && session.conditions.intervention === 'S1' && session.conditions.timeSensitivity === 'T2' ||
    session.conditions.conditionId === 'C3' && session.conditions.intervention === 'S2' && session.conditions.timeSensitivity === 'T1' ||
    session.conditions.conditionId === 'C4' && session.conditions.intervention === 'S2' && session.conditions.timeSensitivity === 'T2'
  ))
  const isLowSensitivity = isRadar && session.conditions.timeSensitivity === 'T2'
  const isGuided = isRadar && usesCrossModalGuidance(session.stage === 'continuity-revisit' || session.stage === 'dual-anchor' ? 'attention-load' : session.stage, session.conditions.intervention)
  const isDirect = isRadar && session.conditions.intervention === 'S2'
  const hasMarker = isAttentionLoadStateAnchor ? true : isExperimentTwoPlanB ? false : isPlanB ? hasStateMarker || hasSpatialMarker || hasPlanBN2S1ReturnState : experimentOneRadar ? experimentOneFlags.marking : isN1 || isN4 || isN5 || isRadar
  const hasPersistentMarks = isAttentionLoadStateAnchor ? true : isExperimentTwoPlanB ? false : isPlanB ? hasStateMarker || hasPlanBN2S1ReturnState : experimentOneRadar ? experimentOneFlags.marking : isN4 || isN5 || isRadar
  const hasReturnBridge = isAttentionLoadProcessAnchor || isG04 || (isPlanB ? hasPlanBReturnTrail : experimentOneRadar ? experimentOneFlags.trajectory : isN3 || isN4 || isN5)
  const [phase, setPhase] = useState<N0Phase>(session.status === '已完成' ? 'completed' : 'idle')
  const [startError, setStartError] = useState('')
  const [paused, setPaused] = useState(false)
  const [confirmReturnOpen, setConfirmReturnOpen] = useState(false)
  const [targets, setTargets] = useState<MotTargetState[]>([])
  const [selected, setSelected] = useState<number[]>([])
  const [markedTargets, setMarkedTargets] = useState<number[]>([])
  const [g02MarkedIds, setG02MarkedIds] = useState<number[]>([])
  const [g02MarkMode, setG02MarkMode] = useState(false)
  const [g02Locked, setG02Locked] = useState(false)
  const [g02MarkHint, setG02MarkHint] = useState('')
  const [persistentMarkedTargetIds, setPersistentMarkedTargetIds] = useState<number[]>([])
  const [attentionLoadMarkingActive, setAttentionLoadMarkingActive] = useState(false)
  const attentionLoadMarkingActiveRef = useRef(false)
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
  const [guardRemainingCount, setGuardRemainingCount] = useState(4)
  const [guardClickFeedback, setGuardClickFeedback] = useState<{ id: number; result: 'correct' | 'wrong' | 'repeat'; sequence: number } | null>(null)
  const [guardRemovingIds, setGuardRemovingIds] = useState<number[]>([])
  const [g02NumbersVisible, setG02NumbersVisible] = useState(false)
  const [g02FlashingZones, setG02FlashingZones] = useState<string[]>([])
  const [g03WarningZones, setG03WarningZones] = useState<string[]>([])
  const g03EventRef = useRef(createG03EventAnchorState())
  const g03ActivatedAtRef = useRef<number | null>(null)
  const g03EndedAtRef = useRef<number | null>(null)
  const [g02Numbers, setG02Numbers] = useState<Record<number, number>>({})
  const g02NumbersRef = useRef<Record<number, number>>({})
  const [g04Numbers, setG04Numbers] = useState<Record<number, number>>({})
  const g04NumbersRef = useRef<Record<number, number>>({})
  const g02GuidanceRef = useRef(createG02GuidanceState())
  const g02EventsRef = useRef<{ zoneId: string; objectId: number; atMs: number }[]>([])
  const g02ActivatedAtRef = useRef<number | null>(null)
  const guardFeedbackSequenceRef = useRef(0)
  const areaRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<MotEngine | null>(null)
  const initialMotTargetsRef = useRef<MotTargetState[]>([])
  const guardMotionOpportunityRef = useRef<GuardMotionOpportunity | null>(null)
  const guardRemovalDueAtRef = useRef(new Map<number, number>())
  const paramsRef = useRef<MotParams>(n0MotParams(0))
  const questionRef = useRef(taskQuestion)
  const stageElapsedRef = useRef(0)
  const lastTrackingFrameAtRef = useRef<number | null>(null)
  const dualTrialStartedAtRef = useRef<string | null>(null)
  const targetAnchorActivatedAtRef = useRef<number | null>(null)
  const g02MarkedIdsRef = useRef<number[]>([])
  const g02MarkEventsRef = useRef<G02MarkEvent[]>([])
  const g02MarkStartRef = useRef<number | null>(null)
  const g02MarkEndRef = useRef<number | null>(null)
  const g02MarkEnabledAtRef = useRef<number | null>(null)
  const g02MarkDisabledAtRef = useRef<number | null>(null)
  const g02LockRef = useRef<{ atMs: number; reason: 'marking_deadline'; ids: number[] } | null>(null)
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
  const attentionLoadMarkerActionsRef = useRef<{ atMs: number; action: 'add' | 'remove' | 'target_removed'; objectId: number }[]>([])
  const attentionLoadMarkingModeEventsRef = useRef<{ atMs: number; action: 'auto_activate' | 'manual_activate' | 'manual_deactivate' | 'uav_ended' }[]>([])
  const processAnchorClicksRef = useRef<{ atMs: number; objectId: number }[]>([])
  const planBAnchorClicksRef = useRef<PlanBAnchorClick[]>([])
  const spatialAnchorMapRef = useRef(new Map<number, FixedSpatialAnchor>())
  const spatialRegionsRef = useRef<SpatialRegionAnchor[]>([])
  const n3ContextRef = useRef<N3Context | null>(null)
  const n3ContextAtRef = useRef<number | null>(null)
  const n3LastSampleAtRef = useRef<number | null>(null)
  const n3BridgeStartedAtRef = useRef<number | null>(null)
  const completedRef = useRef(false)
  const selectionStartedAtRef = useRef<number | null>(null)
  const selectionSubmittedAtRef = useRef<number | null>(null)
  const selectionSecondsRef = useRef<number | null>(null)
  const scanTrialRef = useRef<ScanTrial | null>(null)
  const scanRuntimeRef = useRef<ScanRuntime | null>(null)
  const scanOutcomeRef = useRef<ScanResult | null>(null)
  const flightRuntimeRef = useRef<StabilityTrial | null>(null)
  const flightDroneRef = useRef<HTMLDivElement | null>(null)
  const [flightTrial, setFlightTrial] = useState<StabilityTrial | null>(() => usesAttentionLoadFlight ? createStabilityTrial(0, stabilityLoad, dualHighUavEnhancement) : null)
  const cueEndsAtRef = useRef<number | null>(null)
  const audioRef = useRef<AudioContext | null>(null)
  const returnDialogPausedScanRef = useRef(false)
  const returnDialogPausedFlightRef = useRef(false)
  const guardOpportunityRef = useRef<GuardOpportunity | null>(null)
  const guardInsideRef = useRef(new Set<number>())
  const guardEnteredAtRef = useRef(new Map<number, { atMs: number; scanSeconds: number | null }>())
  const guardEntriesRef = useRef<{ objectId: number; atMs: number; motSeconds: number; disturbanceSeconds: number | null }[]>([])
  const classificationRef = useRef<GuardClassification | null>(null)
  const continuityGuardTrackerRef = useRef(createGuardRecognitionTracker())
  const confirmedGuardIdsRef = useRef<number[]>([])
  const lowLoadSelectionAtRef = useRef<number | null>(null)

  useEffect(() => {
    if (!activeN2Trace) return
    const timeout = window.setTimeout(() => setActiveN2Trace(null), N2_TRACE_HIGHLIGHT_MS)
    return () => window.clearTimeout(timeout)
  }, [activeN2Trace])

  useEffect(() => {
    if (!guardClickFeedback) return
    const timeout = window.setTimeout(() => setGuardClickFeedback(null), guardClickFeedback.result === 'correct' ? 650 : 320)
    return () => window.clearTimeout(timeout)
  }, [guardClickFeedback])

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

  useEffect(() => {
    if (!usesAttentionLoadFlight) return
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toUpperCase()
      if (key !== 'A' && key !== 'D') return
      const element = event.target
      if (element instanceof HTMLElement && element.closest('input, textarea, [contenteditable="true"]')) return
      const trial = flightRuntimeRef.current
      if (!trial || trial.phase !== 'disturbance' || paused || confirmReturnOpen || phase !== 'tracking') return
      event.preventDefault()
      if (event.repeat) return
      const now = performance.now()
      setStabilityCorridorWidth(trial, flightDroneRef.current?.parentElement?.clientWidth ?? 0, now)
      pressStabilityKey(trial, key, now)
      if (flightDroneRef.current) flightDroneRef.current.style.left = `${stabilityCorridorPositionPercent(trial.deviation)}%`
      setFlightTrial({ ...trial, presses: [...trial.presses] })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [usesAttentionLoadFlight, paused, confirmReturnOpen, phase])

  function traceN2Anchor(id: number) {
    if (!(hasLiveTrail || hasProcessHistoryTrail) || !(isG04 ? n3ContextRef.current !== null : isAttentionLoadProcessAnchor ? (phase === 'selection' || phase === 'confirmed') : scanRuntimeRef.current?.ended) || paused || confirmReturnOpen || (phase !== 'tracking' && phase !== 'selection' && phase !== 'confirmed') || !n3ContextRef.current?.targets.some(trace => trace.id === id) || !engineRef.current?.targets.some(target => target.id === id)) return
    if (isPlanB) planBAnchorClicksRef.current.push({ atMs: performance.now(), objectId: id + 1 })
    if (isAttentionLoadProcessAnchor || isG04) processAnchorClicksRef.current.push({ atMs: performance.now(), objectId: id + 1 })
    setActiveN2Trace(previous => ({ id, sequence: (previous?.sequence ?? 0) + 1 }))
  }

  function playArrivalCue() {
    try { playCrossModalArrivalCue(audioRef.current) } catch { /* Audio output must not stop the experiment clock. */ }
  }

  function updateSession(status: FormalSession['status']) {
    setState(previous => previous.activeFormal ? { ...previous, activeFormal: { ...previous.activeFormal, status } } : previous)
  }
  function requestReturnHome() {
    if (phase === 'idle' || phase === 'completed') {
      if (isAttentionLoad || isContinuityRevisit || isDualAnchor) setState(previous => ({ ...previous, activeFormal: null }))
      navigate(isDualAnchor ? (session.dualAnchorScene === 'B' ? '/#dual-anchor-scene-b' : '/#dual-anchor') : isContinuityRevisit ? '/#continuity-revisit' : isAttentionLoad ? '/#attention-load' : isExperimentTwoPlanB ? '/#experiment-two-plan-b' : '/')
      return
    }
    if (isRadar && !paused && scanRuntimeRef.current && !scanRuntimeRef.current.ended) {
      scanRuntimeRef.current.pausedAtMs = performance.now()
      returnDialogPausedScanRef.current = true
    }
    if (usesAttentionLoadFlight && !paused && flightRuntimeRef.current?.phase === 'disturbance') {
      pauseStabilityClock(flightRuntimeRef.current, performance.now())
      returnDialogPausedFlightRef.current = true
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
    if (returnDialogPausedFlightRef.current && flightRuntimeRef.current) resumeStabilityClock(flightRuntimeRef.current, performance.now())
    returnDialogPausedFlightRef.current = false
    setConfirmReturnOpen(false)
  }
  function confirmReturnHome() {
    setState(previous => ({ ...previous, activeFormal: null }))
    navigate(isDualAnchor ? (session.dualAnchorScene === 'B' ? '/#dual-anchor-scene-b' : '/#dual-anchor') : isContinuityRevisit ? '/#continuity-revisit' : isAttentionLoad ? '/#attention-load' : isExperimentTwoPlanB ? '/#experiment-two-plan-b' : '/', { replace: true })
  }
  function lockG02Marks(atMs: number) {
    if (!hasDualTargetAnchor || g02LockRef.current) return
    g02LockRef.current = { atMs, reason: 'marking_deadline', ids: [...g02MarkedIdsRef.current] }
    g02MarkEndRef.current = atMs
    if (g02MarkMode) g02MarkDisabledAtRef.current = atMs
    setG02MarkMode(false)
    setG02Locked(true)
    setG02MarkHint('')
  }
  function toggleG02MarkMode() {
    if (!hasDualTargetAnchor || phase !== 'tracking' || paused || confirmReturnOpen || stageElapsedRef.current >= DUAL_ANCHOR_MARK_LOCK_TRACKING_SECONDS || g02LockRef.current) return
    const next = !g02MarkMode
    setG02MarkMode(next)
    if (next) g02MarkEnabledAtRef.current ??= performance.now()
    else g02MarkDisabledAtRef.current = performance.now()
    setG02MarkHint('')
  }
  function toggleG02Target(id: number) {
    const engine = engineRef.current
    if (!hasDualTargetAnchor || phase !== 'tracking' || paused || confirmReturnOpen || stageElapsedRef.current >= DUAL_ANCHOR_MARK_LOCK_TRACKING_SECONDS || g02LockRef.current || !g02MarkMode || !engine) return
    const target = engine.targets.find(item => item.id === id)
    if (!target) return
    if (dualRunConfig && isGuardTargetClickable(target, dualRunConfig.motScene.fieldSize.width, dualRunConfig.motScene.fieldSize.height, 0, 0)) return
    const current = g02MarkedIdsRef.current
    const next = toggleG02Mark(current, id, engine.targets.map(item => item.id))
    if (next === current) { setG02MarkHint('已达到标记上限（4个）'); return }
    g02MarkedIdsRef.current = [...next]
    setG02MarkedIds([...next])
    setG02MarkHint('')
    g02MarkEventsRef.current.push({ eventType: current.includes(id) ? 'unmark' : 'mark', atMs: performance.now(), ballId: id, x: target.x, y: target.y, markedBefore: current.includes(id), markedAfter: next.includes(id) })
  }
  useEffect(() => {
    if (!dualRunConfig || !['highlight', 'tracking', 'selection', 'confirmed'].includes(phase)) return
    const recordInterruption = () => {
      if (completedRef.current) return
      try {
        const key = 'dual-anchor-interruptions'
        const records = JSON.parse(localStorage.getItem(key) ?? '[]')
        records.push({
          conditionId: dualRunConfig.conditionId, configVersion: dualRunConfig.version,
          participantId: session.participantId, trialStartedAt: dualTrialStartedAtRef.current,
          interruptedAt: new Date().toISOString(), phase, phaseSeconds: stageElapsedRef.current,
          motFrame: engineRef.current?.step ?? 0, uavSeconds: flightRuntimeRef.current?.elapsedSeconds ?? 0,
        })
        localStorage.setItem(key, JSON.stringify(records))
      } catch (error) {
        console.warn('Could not save the interrupted dual-anchor trial', error)
      }
    }
    window.addEventListener('pagehide', recordInterruption)
    return () => window.removeEventListener('pagehide', recordInterruption)
  }, [dualRunConfig, phase, session.participantId])

  function updateG03Warnings(atMs: number, width: number, height: number) {
    if (!hasDualMotEventAnchor || g03ActivatedAtRef.current === null || !engineRef.current) return
    const state = g03EventRef.current
    const before = [...state.activeZones.keys()].join(',')
    const zones = advanceG03EventAnchor(state, engineRef.current.targets, LOW_LOAD_GUARD_ZONES, width, height, paramsRef.current.diameter / 2, atMs)
    if (before !== zones.join(',')) setG03WarningZones(zones)
  }
  function start() {
    if (phase !== 'idle') return
    setStartError('')
    try {
    if (isDualAnchor) {
      const configError = dualAnchorRunConfigError(dualAnchor?.id, session.dualAnchorScene)
      if (configError) throw new Error(configError)
    }
    const fixedConfig = isDualAnchor ? dualAnchorClassificationConfig(dualAnchor?.id, session.dualAnchorScene) : null
    classificationRef.current = fixedConfig?.guardEvents
      ? createGuardClassification(fixedConfig.guardEvents, fixedConfig.motHighlightSeconds ?? 3, fixedConfig.base.motFinalSelectionSeconds, fixedConfig.motFramesPerSecond, SINGLE_RESPONSE_RULE_VERSION)
      : null
    const seed = fixedConfig?.seed ?? Math.floor(Math.random() * 2_147_483_647)
    if (isDualAnchor) dualTrialStartedAtRef.current = new Date().toISOString()
    targetAnchorActivatedAtRef.current = null
    g02MarkedIdsRef.current = []; g02MarkEventsRef.current = []; g02MarkStartRef.current = null; g02MarkEndRef.current = null; g02MarkEnabledAtRef.current = null; g02MarkDisabledAtRef.current = null; g02LockRef.current = null
    setG02MarkedIds([]); setG02MarkMode(false); setG02Locked(false); setG02MarkHint('')
    const params = isExperimentTwoPlanB ? experimentTwoPlanBLowMotParams(seed) : n0MotParams(seed)
    if (usesAttentionLoadFlight) { params.speed *= ATTENTION_LOAD_LOW.motSpeedMultiplier; params.movement = '连续随机运动'; params.trackingSeconds = ATTENTION_LOAD_LOW.trackingSeconds }
    const width = fixedConfig?.motFieldSize?.width ?? areaRef.current?.clientWidth ?? 660
    const height = fixedConfig?.motFieldSize?.height ?? areaRef.current?.clientHeight ?? 470
    paramsRef.current = params
    triggerAtRef.current = fixedConfig?.uavStartSeconds ?? (usesAttentionLoadFlight ? attentionLoadLowTriggerAt(seed) : experimentOneRadar ? n0RadarTriggerAt(seed, C1_SCAN_DEFAULTS.durationSeconds, N3_BRIDGE_SECONDS) : c1TriggerAt(seed))
    guardOpportunityRef.current = usesAttentionLoadFlight ? { targetId: null, scheduledScanSeconds: 0, openedAtMs: null, openedScanSeconds: null, closedAtMs: null, closedScanSeconds: null, outcome: 'pending', responseSeconds: null, clicks: [] } : null
    guardInsideRef.current = new Set(); guardEnteredAtRef.current = new Map(); guardEntriesRef.current = []; confirmedGuardIdsRef.current = []; guardMotionOpportunityRef.current = null; guardRemovalDueAtRef.current = new Map(); lowLoadSelectionAtRef.current = null; setGuardRemainingCount(4); setGuardClickFeedback(null); setGuardRemovingIds([])
    completedRef.current = false
    selectionStartedAtRef.current = null; selectionSubmittedAtRef.current = null; selectionSecondsRef.current = null
    continuityGuardTrackerRef.current = createGuardRecognitionTracker()
    if (fixedConfig?.motBalls) {
      engineRef.current = { targets: fixedConfig.motBalls.map(({ id, x, y, vx, vy, isTarget }) => ({ id, x, y, vx, vy, isTarget })), step: 0, random: () => { throw new Error('Fixed MOT playback cannot generate random motion') } }
    } else {
      engineRef.current = createMotEngine(params, width, height)
      if (usesAttentionLoadFlight) placeOutsideGuardZones(engineRef.current, width, height, params.diameter, ATTENTION_LOAD_LOW.initialZoneMarginPx)
    }
    initialMotTargetsRef.current = engineRef.current.targets.map(target => ({ ...target }))
    g02NumbersRef.current = {}
    setG02Numbers({}); setG02NumbersVisible(false); setG02FlashingZones([])
    g04NumbersRef.current = {}; setG04Numbers({})
    g02GuidanceRef.current = createG02GuidanceState(); g02EventsRef.current = []; g02ActivatedAtRef.current = null
    g03EventRef.current = createG03EventAnchorState(); g03ActivatedAtRef.current = null; g03EndedAtRef.current = null; setG03WarningZones([])
    const questions = SubTaskQuestionBank.filter(question => ['UAV-01', 'UAV-02', 'UAV-03'].includes(question.uavId))
    const question = questions[Math.floor(Math.random() * questions.length)]
    questionRef.current = question
    setTaskQuestion(question)
    if (usesAttentionLoadFlight) {
      flightRuntimeRef.current = fixedConfig ? createDualAnchorStabilityTrial(fixedConfig) : createStabilityTrial(seed, stabilityLoad, dualHighUavEnhancement)
      setFlightTrial({ ...flightRuntimeRef.current })
      scanTrialRef.current = null; scanRuntimeRef.current = null; scanOutcomeRef.current = null; setScanTrial(null)
    }
    if (isRadar) {
      const trial = createC1ScanTrial(seed, { targetRetention: isLowSensitivity })
      scanTrialRef.current = trial; setScanTrial(trial)
      scanRuntimeRef.current = null; scanOutcomeRef.current = null
      setScanPreparing(false); setScanElapsed(0); setScanCapturedIds([]); setScanDetectedIds([]); setScanFeedback(null)
      setCueActive(false); setBorderCueActive(false); cueEndsAtRef.current = null
      if (isGuided) {
        try {
          const context = audioRef.current ?? new AudioContext()
          audioRef.current = context
          void context.resume().catch(() => {})
        } catch { audioRef.current = null }
      }
    }
    setTargets(engineRef.current.targets.map(target => ({ ...target })))
    setSelected([]); setMarkedTargets([]); setPersistentMarkedTargetIds([]); attentionLoadMarkingActiveRef.current = false; setAttentionLoadMarkingActive(false); setReturnStateMarkingActive(false); setReturnStatePulseIds([]); setTaskAnswer(null); setSubTaskResult(null)
    setMemoryCountdown(N0_TIMING.highlightSeconds); setSelectionWarning(false)
    taskStatusRef.current = 'standby'; taskTriggeredRef.current = false
    warningShownRef.current = false; warningDismissAtRef.current = null; answerFeedbackElapsedRef.current = 0
    markingDeadlineRef.current = null; markerUsedRef.current = false; recordedMarkedTargetIdsRef.current = []
    markerFirstEnabledAtRef.current = null; markingCompletedAtRef.current = null; bridgePresentedAtRef.current = null
    n3ContextRef.current = null; n3ContextAtRef.current = null; n3LastSampleAtRef.current = null; n3BridgeStartedAtRef.current = null; setN3Context(null); setActiveN2Trace(null)
    processAnchorClicksRef.current = []
    planBRollingRef.current = hasPreTrail || hasShortPreTrail ? createRollingMotionHistory(engineRef.current.targets, width, height) : null; planBLastRollingSampleRef.current = 0
    preTrailHideAtRef.current = null; preHistoryStartedAtRef.current = null; preHistoryPresentedAtRef.current = null; returnHistoryStartedAtRef.current = null; setPreTrailContext(null)
    setShortPreTrailContext(null); setShortPreTrailOpacity(0)
    spatialAnchorMapRef.current = new Map(); setSpatialAnchors([]); spatialRegionsRef.current = []; setSpatialRegions([]); planBMarkerActionsRef.current = []; attentionLoadMarkerActionsRef.current = []; attentionLoadMarkingModeEventsRef.current = []; planBAnchorClicksRef.current = []
    taskRemainingRef.current = usesAttentionLoadFlight ? fixedConfig?.base.uavDurationSeconds ?? UAV_STABILITY_LOW.disturbanceDurationSeconds : isRadar ? scanTrialRef.current?.params.durationSeconds ?? C1_SCAN_DEFAULTS.durationSeconds : N0_TIMING.subTaskLimitSeconds
    setTaskStatus('standby'); setTaskRemaining(taskRemainingRef.current)
    lastTrackingFrameAtRef.current = null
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
    } catch (error) {
      console.error('Formal trial could not start', error)
      setStartError(error instanceof Error ? error.message : '初始化失败，请重试')
    }
  }
  function pause() {
    if (phase !== 'highlight' && phase !== 'tracking') return
    if (isRadar && scanRuntimeRef.current && !scanRuntimeRef.current.ended) scanRuntimeRef.current.pausedAtMs = performance.now()
    if (usesAttentionLoadFlight && flightRuntimeRef.current) pauseStabilityClock(flightRuntimeRef.current, performance.now())
    lastTrackingFrameAtRef.current = null
    setPaused(true); updateSession('已暂停')
  }
  function resume() {
    if (!paused) return
    const runtime = scanRuntimeRef.current
    if (isRadar && runtime?.pausedAtMs !== null && runtime?.pausedAtMs !== undefined) { runtime.pausedDurationMs += performance.now() - runtime.pausedAtMs; runtime.pausedAtMs = null }
    if (usesAttentionLoadFlight && flightRuntimeRef.current) resumeStabilityClock(flightRuntimeRef.current, performance.now())
    setPaused(false); updateSession('进行中')
  }
  function reset() {
    setStartError('')
    if (audioRef.current) { void audioRef.current.close().catch(() => {}); audioRef.current = null }
    engineRef.current = null; initialMotTargetsRef.current = []; stageElapsedRef.current = 0; accumulatorRef.current = 0; dualTrialStartedAtRef.current = null; targetAnchorActivatedAtRef.current = null
    g02MarkedIdsRef.current = []; g02MarkEventsRef.current = []; g02MarkStartRef.current = null; g02MarkEndRef.current = null; g02MarkEnabledAtRef.current = null; g02MarkDisabledAtRef.current = null; g02LockRef.current = null
    setG02MarkedIds([]); setG02MarkMode(false); setG02Locked(false); setG02MarkHint('')
    completedRef.current = false
    selectionStartedAtRef.current = null; selectionSubmittedAtRef.current = null; selectionSecondsRef.current = null
    continuityGuardTrackerRef.current = createGuardRecognitionTracker()
    taskStatusRef.current = 'standby'; taskTriggeredRef.current = false
    warningShownRef.current = false; warningDismissAtRef.current = null; answerFeedbackElapsedRef.current = 0
    markingDeadlineRef.current = null; markerUsedRef.current = false; recordedMarkedTargetIdsRef.current = []
    markerFirstEnabledAtRef.current = null; markingCompletedAtRef.current = null; bridgePresentedAtRef.current = null
    n3ContextRef.current = null; n3ContextAtRef.current = null; n3LastSampleAtRef.current = null; n3BridgeStartedAtRef.current = null; setN3Context(null); setActiveN2Trace(null)
    processAnchorClicksRef.current = []
    planBRollingRef.current = null; planBLastRollingSampleRef.current = null; preTrailHideAtRef.current = null; preHistoryStartedAtRef.current = null; preHistoryPresentedAtRef.current = null; returnHistoryStartedAtRef.current = null; setPreTrailContext(null)
    setShortPreTrailContext(null); setShortPreTrailOpacity(0)
    spatialAnchorMapRef.current = new Map(); setSpatialAnchors([]); spatialRegionsRef.current = []; setSpatialRegions([]); planBMarkerActionsRef.current = []; attentionLoadMarkerActionsRef.current = []; attentionLoadMarkingModeEventsRef.current = []; planBAnchorClicksRef.current = []
    attentionLoadMarkingActiveRef.current = false
    classificationRef.current = null
    lastTrackingFrameAtRef.current = null
    setPhase('idle'); setPaused(false); setTargets([]); setSelected([]); setMarkedTargets([]); setPersistentMarkedTargetIds([]); setAttentionLoadMarkingActive(false); setReturnStateMarkingActive(false); setReturnStatePulseIds([])
    setMemoryCountdown(N0_TIMING.highlightSeconds); setSelectionWarning(false)
    setTaskStatus('standby'); setTaskAnswer(null); setSubTaskResult(null)
    scanTrialRef.current = null; scanRuntimeRef.current = null; scanOutcomeRef.current = null
    flightRuntimeRef.current = null; setFlightTrial(usesAttentionLoadFlight ? createStabilityTrial(0, stabilityLoad, dualHighUavEnhancement) : null)
    returnDialogPausedScanRef.current = false; returnDialogPausedFlightRef.current = false
    setScanTrial(null); setScanPreparing(false); setScanElapsed(0); setScanCapturedIds([]); setScanDetectedIds([]); setScanFeedback(null)
    setCueActive(false); setBorderCueActive(false); cueEndsAtRef.current = null
    g03EventRef.current = createG03EventAnchorState(); g03ActivatedAtRef.current = null; g03EndedAtRef.current = null; setG03WarningZones([])
    if (isExperimentTwoPlanB && phase !== 'completed') setState(previous => {
      const trial = previous.experimentTwoPlanBTrial
      if (!trial || trial.trialId !== session.experimentTwoPlanBTrial?.trialId) return previous
      const pending = { ...trial, status: 'framework_started' as const }
      return { ...previous, experimentTwoPlanBTrial: pending, experimentTwoPlanBTrials: previous.experimentTwoPlanBTrials.map(item => item.trialId === pending.trialId ? pending : item), activeFormal: previous.activeFormal ? { ...previous.activeFormal, experimentTwoPlanBTrial: pending } : null }
    })
    guardOpportunityRef.current = null; guardInsideRef.current = new Set(); guardEnteredAtRef.current = new Map(); guardEntriesRef.current = []; confirmedGuardIdsRef.current = []; guardMotionOpportunityRef.current = null; guardRemovalDueAtRef.current = new Map(); lowLoadSelectionAtRef.current = null; setGuardRemainingCount(4); setGuardClickFeedback(null); setGuardRemovingIds([])
    g02NumbersRef.current = {}; setG02Numbers({}); setG02NumbersVisible(false); setG02FlashingZones([]); g02GuidanceRef.current = createG02GuidanceState(); g02EventsRef.current = []; g02ActivatedAtRef.current = null
    g04NumbersRef.current = {}; setG04Numbers({})
    setTaskRemaining(usesAttentionLoadFlight ? dualRunConfig?.base.uavDurationSeconds ?? UAV_STABILITY_LOW.disturbanceDurationSeconds : isRadar ? C1_SCAN_DEFAULTS.durationSeconds : N0_TIMING.subTaskLimitSeconds); updateSession('待开始')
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
  function finishFlight() {
    const trial = flightRuntimeRef.current
    if (!trial || trial.phase !== 'recovered' || lowLoadSelectionAtRef.current !== null) return
    if (hasVisualGuidance) { setG02FlashingZones([]); g02GuidanceRef.current = createG02GuidanceState() }
    // Keep the shared reference-condition MOT exposure after the UAV control phase.
    lowLoadSelectionAtRef.current = attentionLoadLowSelectionAt(stageElapsedRef.current + UAV_STABILITY_LOW.automaticRecoverySeconds)
    if (isAttentionLoadStateAnchor) {
      const atMs = performance.now()
      markingCompletedAtRef.current = atMs
      attentionLoadMarkingModeEventsRef.current.push({ atMs, action: 'uav_ended' })
      attentionLoadMarkingActiveRef.current = false
      setAttentionLoadMarkingActive(false)
    }
    taskStatusRef.current = 'standby'; setTaskStatus('standby'); setTaskRemaining(0)
  }
  function updateGuardOpportunity(atMs: number, width: number, height: number, motSeconds = stageElapsedRef.current) {
    const engine = engineRef.current
    const opportunity = guardOpportunityRef.current
    if (!usesAttentionLoadFlight || !engine || !opportunity) return
    if (isContinuityRevisit || isDualAnchor) advanceGuardRecognitionTracker(continuityGuardTrackerRef.current, engine.targets.filter(target => !confirmedGuardIdsRef.current.includes(target.id)), LOW_LOAD_GUARD_ZONES, width, height, dualRunConfig ? 0 : paramsRef.current.diameter / 2, dualRunConfig ? 0 : ATTENTION_LOAD_LOW.zoneHitPaddingPx, atMs)
    const runtime = scanRuntimeRef.current
    const flight = flightRuntimeRef.current
    const elapsed = flight && flight.startedAtMs !== null && taskTriggeredRef.current ? motSeconds - triggerAtRef.current : runtime && runtime.formalStartedAtMs !== null && !runtime.ended ? scanTime(runtime, atMs) : null
    const inside = new Set(engine.targets.filter(target => isGuardTargetClickable(target, width, height, dualRunConfig ? 0 : paramsRef.current.diameter / 2, dualRunConfig ? 0 : ATTENTION_LOAD_LOW.zoneHitPaddingPx)).map(target => target.id))
    for (const id of inside) if (!guardInsideRef.current.has(id)) {
      guardEnteredAtRef.current.set(id, { atMs, scanSeconds: elapsed })
      guardEntriesRef.current.push({ objectId: id + 1, atMs, motSeconds, disturbanceSeconds: dualRunConfig && dualRunConfig.uavStartSeconds !== null && dualRunConfig.uavEndSeconds !== null
        ? motSeconds >= dualRunConfig.uavStartSeconds && motSeconds < dualRunConfig.uavEndSeconds ? elapsed ?? motSeconds - dualRunConfig.uavStartSeconds : null
        : flight?.phase === 'disturbance' ? flight.elapsedSeconds : null })
    }
    if (opportunity.outcome === 'pending' && opportunity.targetId === null && elapsed !== null && (flight && elapsed < UAV_STABILITY_LOW.disturbanceDurationSeconds + UAV_STABILITY_LOW.automaticRecoverySeconds || runtime && !runtime.ended)) {
      const targetId = enteringGuardTarget(engine.targets, guardInsideRef.current, width, height, dualRunConfig ? 0 : paramsRef.current.diameter / 2 + ATTENTION_LOAD_LOW.zoneHitPaddingPx)
      if (targetId !== null) guardOpportunityRef.current = { ...opportunity, targetId, openedAtMs: atMs, openedScanSeconds: elapsed }
    }
    guardInsideRef.current = inside
  }
  function confirmGuardTarget(id: number) {
    const runtime = scanRuntimeRef.current
    const flight = flightRuntimeRef.current
    const engine = engineRef.current
    const area = areaRef.current
    const opportunity = guardOpportunityRef.current
    if (!usesAttentionLoadFlight || !isGuardConfirmationActive(phase, paused) || !engine || !area || !opportunity) return
    const target = engine.targets.find(item => item.id === id)
    if (!target) return
    const atMs = performance.now()
    const elapsed = flight && flight.startedAtMs !== null && taskTriggeredRef.current ? stageElapsedRef.current - triggerAtRef.current : runtime && runtime.formalStartedAtMs !== null && !runtime.ended ? scanTime(runtime, atMs) : null
    const guardPhase: GuardConfirmationClick['phase'] = flight ? flight.phase === 'automatic' ? 'pre_uav' : flight.phase === 'recovered' ? 'post_uav' : 'during_uav' : !runtime ? 'pre_uav' : runtime.ended ? 'post_uav' : 'during_uav'
    const inside = isGuardTargetClickable(target, fixedMotFieldSize?.width ?? area.clientWidth, fixedMotFieldSize?.height ?? area.clientHeight, dualRunConfig ? 0 : paramsRef.current.diameter / 2, dualRunConfig ? 0 : ATTENTION_LOAD_LOW.zoneHitPaddingPx)
    const result = classifyGuardConfirmation(inside, target.isTarget, confirmedGuardIdsRef.current.includes(id))
    const correct = result === 'correct'
    if ((isContinuityRevisit || isDualAnchor) && correct) {
      advanceGuardRecognitionTracker(continuityGuardTrackerRef.current, engine.targets.filter(item => !confirmedGuardIdsRef.current.includes(item.id)), LOW_LOAD_GUARD_ZONES, fixedMotFieldSize?.width ?? area.clientWidth, fixedMotFieldSize?.height ?? area.clientHeight, dualRunConfig ? 0 : paramsRef.current.diameter / 2, dualRunConfig ? 0 : ATTENTION_LOAD_LOW.zoneHitPaddingPx, atMs)
      respondToGuardRecognitionEvent(continuityGuardTrackerRef.current, id, atMs)
    }
    const clicks = [...opportunity.clicks, { objectId: id + 1, atMs, motSeconds: stageElapsedRef.current, scanSeconds: elapsed, phase: guardPhase, result }]
    const entry = guardEnteredAtRef.current.get(id)
    guardOpportunityRef.current = correct && opportunity.outcome !== 'confirmed' ? { ...opportunity, targetId: id, openedAtMs: entry?.atMs ?? atMs, openedScanSeconds: entry?.scanSeconds ?? elapsed, clicks, outcome: 'confirmed', closedAtMs: atMs, closedScanSeconds: elapsed, responseSeconds: entry ? (atMs - entry.atMs) / 1000 : 0 } : { ...opportunity, clicks }
    if (correct) {
      confirmedGuardIdsRef.current = [...confirmedGuardIdsRef.current, id]
      setGuardRemainingCount(paramsRef.current.targets - confirmedGuardIdsRef.current.length)
      guardRemovalDueAtRef.current.set(id, stageElapsedRef.current + ATTENTION_LOAD_LOW.guardRemovalDurationSeconds)
      setGuardRemovingIds(current => [...current, id])
    }
    if (inside) setGuardClickFeedback({ id, result: result === 'invalid' ? 'repeat' : result, sequence: ++guardFeedbackSequenceRef.current })
  }
  function classifyFormalBall(id: number, button: 'left' | 'right', clickedAtMs: number) {
    const engine = engineRef.current
    const classification = classificationRef.current
    if (phase !== 'tracking' || paused || confirmReturnOpen || !engine || !classification || !dualRunConfig) return
    const target = engine.targets.find(target => target.id === id)
    if (!target) return
    const memory = dualRunConfig.motHighlightSeconds ?? 3
    const lastFrameAt = lastTrackingFrameAtRef.current
    if (lastFrameAt === null) return
    const trackingTime = stageElapsedRef.current + Math.max(0, clickedAtMs - lastFrameAt) / 1000
    if (trackingTime >= dualRunConfig.base.motFinalSelectionSeconds) return
    const field = dualRunConfig.motScene.fieldSize
    if (!isGuardTargetClickable(target, field.width, field.height, 0, 0)) {
      if (button === 'left') toggleG02Target(id)
      return
    }
    const taskPhase = trackingTime < (dualRunConfig.uavStartSeconds ?? Infinity) ? 'pre_uav'
      : trackingTime < (dualRunConfig.uavEndSeconds ?? Infinity) ? 'during_uav' : 'post_uav'
    const result = classifyAndRemoveGuardBall(engine, classification, id, button, (memory + trackingTime) * 1000, taskPhase)
    if (result === null) return
    const logged = continuityGuardTrackerRef.current.events.find(event => event.ballId === id)
    if (logged) {
      logged.responseTimeMs = clickedAtMs
      logged.isCorrectlyResponded = result
    }
    setTargets(engine.targets.map(target => ({ ...target })))
    if (hasDualMotEventAnchor) updateG03Warnings(clickedAtMs, field.width, field.height)
  }
  function clickGuardField(x: number, y: number) {
    const engine = engineRef.current
    const area = areaRef.current
    if (!usesAttentionLoadFlight || !isGuardConfirmationActive(phase, paused) || !engine || !area) return
    const logical = fixedMotFieldSize ? motLogicalPosition(x, y, { width: area.clientWidth, height: area.clientHeight }, fixedMotFieldSize) : { x, y }
    const logicalX = logical.x, logicalY = logical.y
    const id = nearestClickableGuardTarget(engine.targets, logicalX, logicalY, fixedMotFieldSize?.width ?? area.clientWidth, fixedMotFieldSize?.height ?? area.clientHeight, paramsRef.current.diameter / 2, ATTENTION_LOAD_LOW.ballHitPaddingPx, ATTENTION_LOAD_LOW.zoneHitPaddingPx, LOW_LOAD_GUARD_ZONES, dualRunConfig ? 0 : undefined)
    if (id !== null) confirmGuardTarget(id)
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
    if (isAttentionLoadStateAnchor) {
      if (flightRuntimeRef.current?.phase !== 'disturbance') return
      const active = !attentionLoadMarkingActiveRef.current
      attentionLoadMarkingActiveRef.current = active
      attentionLoadMarkingModeEventsRef.current.push({ atMs: performance.now(), action: active ? 'manual_activate' : 'manual_deactivate' })
      setAttentionLoadMarkingActive(active)
      return
    }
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
    if (!hasMarker || phase !== 'tracking' || paused || (isAttentionLoadStateAnchor ? flightRuntimeRef.current?.phase !== 'disturbance' || !attentionLoadMarkingActive : hasPlanBN2S1ReturnState ? !isPlanBN2S1ReturnMarkerReady(planB?.id, Boolean(scanRuntimeRef.current?.ended)) || !returnStateMarkingActive : n3ReturnReview ? !returnStateMarkingActive : taskStatusRef.current !== 'marking')) return
    if (isAttentionLoadStateAnchor && !engineRef.current?.targets.some(target => target.id === id)) return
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
    if (hasPlanBN2S1ReturnState || hasPlanBN3S1StateReview || isAttentionLoadStateAnchor) {
      const current = recordedMarkedTargetIdsRef.current
      const next = toggleN1Marker(current, id, paramsRef.current.targets)
      if (next === current) return
      recordedMarkedTargetIdsRef.current = next
      setPersistentMarkedTargetIds(next)
      markerUsedRef.current = true
      if (isAttentionLoadStateAnchor) attentionLoadMarkerActionsRef.current.push({ atMs: performance.now(), action: current.includes(id) ? 'remove' : 'add', objectId: id + 1 })
      else planBMarkerActionsRef.current.push({ atMs: performance.now(), action: current.includes(id) ? 'remove' : 'add', objectId: id + 1, ...(hasPlanBN3S1StateReview ? { phase: n3ReturnReview ? 'return' as const : 'pre_transfer' as const } : {}) })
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
    if (phase !== 'selection' || selected.length !== (usesAttentionLoadFlight ? guardRemainingCount : paramsRef.current.targets)) return
    selectionSubmittedAtRef.current = performance.now()
    selectionSecondsRef.current = selectionStartedAtRef.current === null ? null : Math.round((selectionSubmittedAtRef.current - selectionStartedAtRef.current) / 100) / 10
    setPhase('confirmed')
  }
  function finish(automatic = false) {
    if ((!automatic && phase !== 'confirmed') || completedRef.current || !engineRef.current) return
    completedRef.current = true
    if (isAttentionLoad && !usesAttentionLoadFlight) {
      setState(previous => ({ ...previous, activeFormal: previous.activeFormal ? { ...previous.activeFormal, status: '已完成' } : null }))
      if (audioRef.current) { void audioRef.current.close().catch(() => {}); audioRef.current = null }
      setBorderCueActive(false)
      setPhase('completed')
      return
    }
    if (isContinuityRevisit || isDualAnchor) finalizeGuardRecognitionTracker(continuityGuardTrackerRef.current)
    const main = isDualAnchor ? null : usesAttentionLoadFlight ? scoreGuardMotSelection(initialMotTargetsRef.current, confirmedGuardIdsRef.current, selected) : scoreMotSelection(engineRef.current.targets, selected)
    const classification = isDualAnchor ? classificationRef.current : null
    const classificationMetrics = classification ? singleResponseMetrics(classification.events) : null
    const continuityMot = isContinuityRevisit ? continuityRevisitMotResult(initialMotTargetsRef.current, confirmedGuardIdsRef.current, selected, selectionStartedAtRef.current, selectionSubmittedAtRef.current, continuityGuardTrackerRef.current, guardOpportunityRef.current?.clicks.filter(click => click.result === 'wrong').length ?? 0) : null
    const sub = subTaskResult
    const scan = scanOutcomeRef.current
    const metrics = main ? { seed: paramsRef.current.seed, triggerAtSeconds: triggerAtRef.current, selectionSeconds: selectionSecondsRef.current ?? undefined, main, subTask: sub } : undefined
    const supportName = isDualAnchor ? dualAnchor?.displayName ?? '' : isContinuityRevisit ? continuityRevisit?.displayName ?? '' : isAttentionLoad ? attentionLoad?.name ?? '' : isExperimentTwoPlanB ? '无额外主任务支持' : isPlanB ? planB?.name ?? '' : experimentOneRadar ? experimentOneFlags.name : '迁移前支持'
    const firstStateAnchorMark = attentionLoadMarkerActionsRef.current.find(action => action.action === 'add')
    const trialOrder = isExperimentTwoPlanB && session.experimentTwoPlanBTrial ? Number(session.experimentTwoPlanBTrial.trialId) : Math.max(0, ...state.formalRecords.map(item => item.trialOrder ?? (Number(item.trialId) || 0))) + 1
    const completedAt = new Date().toISOString()
    const fixedConfig = isDualAnchor ? dualAnchorClassificationConfig(dualAnchor?.id, session.dualAnchorScene) : null
    const record: FormalRecord = {
      participantId: session.participantId, trialId: session.dualAnchorTrialId ?? String(trialOrder).padStart(3, '0'), trialOrder, ...(dualAnchor ? { experimentId: dualAnchor.experimentId } : {}),
      ...(fixedConfig ? { sceneVersion: session.dualAnchorScene ?? 'A' as const, sceneConfigVersion: fixedConfig.sceneVersion, sceneConfigHash: fixedConfig.sceneHash, configVersion: fixedConfig.version, configHash: dualAnchorConfigHash(fixedConfig), experimentStartedAt: dualTrialStartedAtRef.current ?? undefined } : {}),
      stage: session.stage, conditionId: isDualAnchor ? dualAnchor?.id : isContinuityRevisit ? continuityRevisit?.id : isAttentionLoad ? attentionLoad?.id : isPlanB ? planB?.id : experimentOneRadar ? session.conditions.support : session.conditions.conditionId, intervention: experimentOneRadar ? undefined : session.conditions.intervention, timeSensitivity: experimentOneRadar ? undefined : session.conditions.timeSensitivity, support: isDualAnchor || isContinuityRevisit || isAttentionLoad || isExperimentTwoPlanB || isPlanB ? '' : experimentOneRadar ? session.conditions.support : 'N1', supportName, completedAt, status: '已完成',
      mainTaskResult: classificationMetrics ? `分类正确 ${classificationMetrics.classification_correct_count}/5；错误 ${classificationMetrics.classification_wrong_count}；未响应 ${classificationMetrics.unanswered_classification_count}` : continuityMot ? `最终指认 ${continuityMot.finalIdentification.correctIdentificationCount}/${continuityMot.finalIdentification.remainingTargetCount}；警戒区正确 ${continuityMot.guardRecognition.correctClickCount}${isDualAnchor ? '' : `；漏检 ${continuityMot.guardRecognition.missedCount}`}；误点 ${continuityMot.guardRecognition.wrongClickCount}` : main ? `${usesAttentionLoadFlight ? `警戒区确认 ${confirmedGuardIdsRef.current.length} 个；剩余` : ''}选择目标 ${selected.map(id => id + 1).join('、')}；正确 ${main.correct}/${main.total}；正确率 ${Math.round(main.correct / main.total * 100)}%；错选 ${main.wrong}；漏选 ${main.missed}` : '',
      subTaskResult: usesAttentionLoadFlight && flightRuntimeRef.current ? 'UAV 航线稳定控制已完成' : scan ? `车辆捕获 ${scan.capturedCount}/${scan.params.vehicleCount}；误选 ${scan.wrongCount}；错失 ${scan.missedCount}` : '未触发',
      attentionReturnResult: isDualAnchor ? (hasDualTargetAnchor ? '被试主动标记目标锚点' : dualAnchor?.targetAnchor ? '目标锚点视觉待配置' : '无目标锚点') + (dualAnchor?.eventAnchor ? '；事件锚点已启用' : '；无事件锚点') : isContinuityRevisit ? isG04 ? '过程锚点；纯视觉回访引导' : isG02 ? '身份锚点；纯视觉回访引导' : '无连续性支持；无注意回访引导' : isAttentionLoadProcessAnchor ? '次任务触发后持续显示真实运动虚线，最终指认时可点击历史位置追踪' : isAttentionLoad ? '无注意支持' : isExperimentTwoPlanB ? '无额外主任务支持' : hasPlanBN2S1ReturnState ? '次任务结束后由被试主动选择并持续标记对象身份' : hasPlanBLiveReturnTrail ? '次任务触发后实时记录并显示全部对象历史轨迹，回归期允许历史位置追踪' : hasPlanBReturnTrail ? '次任务期间后台记录全部对象真实路径，结束后显示并允许历史位置追踪' : hasPlanBReturnState ? '被试迁移前标记的对象身份持续呈现至注意回归期' : hasLiveTrail ? '次任务触发后实时记录并显示全部目标轨迹，持续至最终指认' : hasReturnBridge ? '次任务结束后呈现 6 秒历史位置与虚线运动轨迹' : '未采集',
      ...(isDualAnchor ? {} : { motMetrics: metrics }), c1Radar: scan ?? undefined,
      ...(continuityRevisitProfile ? { continuityRevisitData: { experiment: 'continuity_revisit' as const, ...continuityRevisitProfile, ...(isG02 ? { identityAnchor: { activatedAtMs: g02ActivatedAtRef.current, numberByObjectId: Object.fromEntries(Object.entries(g02NumbersRef.current).map(([id, number]) => [Number(id) + 1, number])) } } : {}), ...(isG04 ? { processAnchor: { activatedAtMs: returnHistoryStartedAtRef.current, numberByObjectId: Object.fromEntries(Object.entries(g04NumbersRef.current).map(([id, number]) => [Number(id) + 1, number])), trajectories: (n3ContextRef.current?.targets ?? []).map(trace => ({ objectId: trace.id + 1, anchorNumber: g04NumbersRef.current[trace.id], start: { x: trace.x, y: trace.y }, points: [...trace.path], removed: !engineRef.current?.targets.some(target => target.id === trace.id) })), anchorClicks: [...processAnchorClicksRef.current] } } : {}), ...(hasVisualGuidance ? { visualGuidance: { activatedAtMs: g02ActivatedAtRef.current, events: g02EventsRef.current.map(event => ({ ...event, objectId: event.objectId + 1 })) } } : {}) } } : {}),
      ...(classification ? { guardClassification: classification } : {}),
      ...(continuityMot ? { continuityRevisitMot: continuityMot } : {}),
      ...(dualAnchor ? { dualAnchorData: {
        experimentId: dualAnchor.experimentId, conditionId: dualAnchor.id, supportStrategy: dualAnchor.supportStrategy,
        targetAnchorEnabled: dualAnchor.targetAnchor, targetAnchorVisualStatus: dualAnchor.targetAnchor ? hasDualTargetAnchor || targetAnchorConfig.renderer ? 'configured' as const : 'pending_configuration' as const : 'not_applicable' as const,
        targetAnchorActivatedAtMs: targetAnchorActivatedAtRef.current,
        eventAnchorEnabled: dualAnchor.eventAnchor, eventAnchorScope: dualAnchor.eventAnchorScope,
        eventAnchorActivatedAtMs: dualAnchor.eventAnchor ? hasDualMotEventAnchor ? g03ActivatedAtRef.current : g02ActivatedAtRef.current : null,
        eventAnchorEvents: dualAnchor.eventAnchor ? hasDualMotEventAnchor ? g03EventRef.current.visits.map(visit => ({ zoneId: visit.zoneId, objectId: visit.ballId + 1, atMs: visit.entryTimeMs })) : g02EventsRef.current.map(event => ({ ...event, objectId: event.objectId + 1 })) : [],
        ...(hasDualMotEventAnchor ? { eventAnchorDetails: {
          warningVisits: g03EventRef.current.visits.map(visit => ({ ...visit, ballId: visit.ballId + 1 })),
          visualWarnings: [...g03EventRef.current.visuals],
          formalZoneEntries: continuityGuardTrackerRef.current.events.filter(event => event.entryTimeMs >= (g03ActivatedAtRef.current ?? Infinity) && event.entryTimeMs <= (g03EndedAtRef.current ?? Infinity)).map(event => ({ ...event, ballId: event.ballId + 1 })),
          responses: (guardOpportunityRef.current?.clicks ?? []).filter(click => click.atMs >= (g03ActivatedAtRef.current ?? Infinity) && click.atMs <= (g03EndedAtRef.current ?? Infinity)).map(click => ({ ...click })),
          warningEndedAtMs: g03EndedAtRef.current,
        } } : {}),
        uavLoad: dualAnchor.uavLoad, reusedTaskCondition: dualAnchor.reusedTaskCondition,
        trialStartTimestamp: dualTrialStartedAtRef.current ?? completedAt, trialEndTimestamp: completedAt,
        motTargetIds: initialMotTargetsRef.current.filter(target => target.isTarget).map(target => target.id + 1),
        selectedTargetIds: selected.map(id => id + 1),
        ...(hasDualTargetAnchor ? { targetMarking: {
          markingPhaseStartTime: g02MarkStartRef.current,
          markingPhaseEndTime: g02MarkEndRef.current,
          markingEnabledTime: g02MarkEnabledAtRef.current,
          markingDisabledTime: g02MarkDisabledAtRef.current,
          markEvents: g02MarkEventsRef.current.map(event => ({ ...event, ballId: event.ballId + 1 })),
          markedBallIds: (g02LockRef.current?.ids ?? g02MarkedIdsRef.current).map(id => id + 1),
          finalMarkedCount: g02LockRef.current?.ids.length ?? g02MarkedIdsRef.current.length,
          manualLockTime: null,
          autoLockTime: g02LockRef.current?.atMs ?? null,
          lockReason: g02LockRef.current?.reason ?? null,
          ...scoreG02Marks(g02LockRef.current?.ids ?? g02MarkedIdsRef.current, initialMotTargetsRef.current.filter(target => target.isTarget).map(target => target.id)),
        } } : {}),
      } } : {}),
      ...(usesAttentionLoadFlight ? { attentionLoadData: {
        loadLevel: stabilityLoad, supportStrategy: isAttentionLoadStateAnchor ? 'state' as const : isAttentionLoadProcessAnchor || isG04 ? 'process' as const : 'none' as const, motSpeed: paramsRef.current.speed,
        ...(isAttentionLoadStateAnchor ? { stateAnchor: {
          activatedAtMs: markerFirstEnabledAtRef.current,
          endedAtMs: markingCompletedAtRef.current,
          actions: [...attentionLoadMarkerActionsRef.current],
          modeEvents: [...attentionLoadMarkingModeEventsRef.current],
          markedObjectIds: recordedMarkedTargetIdsRef.current.map(id => id + 1),
          firstMarkLatencyMs: markerFirstEnabledAtRef.current !== null && firstStateAnchorMark ? firstStateAnchorMark.atMs - markerFirstEnabledAtRef.current : null,
        } } : {}),
        ...(isAttentionLoadProcessAnchor ? { processAnchor: {
          startedAtMs: returnHistoryStartedAtRef.current,
          endedAtMs: performance.now(),
          sourceObjectIds: n3ContextRef.current?.targets.map(trace => trace.id + 1) ?? [],
          anchorClicks: [...processAnchorClicksRef.current],
        } } : {}),
        uavStability: flightRuntimeRef.current ? stabilityResult(flightRuntimeRef.current) : null,
        guardEntries: [...guardEntriesRef.current],
        motTargetIds: initialMotTargetsRef.current.filter(target => target.isTarget).map(target => target.id + 1),
        selectedTargetIds: selected.map(id => id + 1),
        probe: null,
        ...(!isDualAnchor ? { guardConfirmation: {
          initialTargetCount: paramsRef.current.targets,
          confirmedObjectIds: confirmedGuardIdsRef.current.map(id => id + 1),
          remainingTargetCount: paramsRef.current.targets - confirmedGuardIdsRef.current.length,
          wrongConfirmationCount: guardOpportunityRef.current?.clicks.filter(click => click.result === 'wrong').length ?? 0,
          opportunity: guardOpportunityRef.current ? { ...guardOpportunityRef.current, targetId: guardOpportunityRef.current.targetId === null ? null : guardOpportunityRef.current.targetId + 1, durationSeconds: guardOpportunityRef.current.openedScanSeconds === null || guardOpportunityRef.current.closedScanSeconds === null ? null : guardOpportunityRef.current.closedScanSeconds - guardOpportunityRef.current.openedScanSeconds } : null,
          uavClicksBefore: 0,
          uavClicksDuring: 0,
          uavClicksAfter: 0,
        } } : {}),
        uavTargetResponses: scan?.targetTimings.filter(timing => scan.targets.some(target => target.id === timing.targetId && target.kind === 'vehicle')).map(timing => ({
          targetId: timing.targetId, appearedAtMs: timing.enteredAtMs,
          scanEnteredAtMs: timing.enteredAtMs, clickedAtMs: timing.capturedAtMs,
          responseSeconds: timing.enteredAtMs !== null && timing.capturedAtMs !== null ? (timing.capturedAtMs - timing.enteredAtMs) / 1000 : null,
        })) ?? [],
        mainTaskCompletedAtMs: performance.now(),
      } } : {}),
      ...(hasMarker && !hasSpatialMarker ? { n1Marking: { used: markerUsedRef.current, targetIds: recordedMarkedTargetIdsRef.current.map(id => id + 1) } } : {}),
      ...(hasReturnBridge && n3ContextRef.current && n3ContextAtRef.current !== null ? { n3Bridge: { triggeredAtSeconds: n3ContextAtRef.current, context: n3ContextRef.current, durationSeconds: isAttentionLoadProcessAnchor || isG04 ? stageElapsedRef.current - n3ContextAtRef.current : hasLiveTrail || hasPlanBReturnTrail ? N0_TIMING.trackingSeconds - n3ContextAtRef.current : N3_BRIDGE_SECONDS } } : {}),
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
    if (hasLiveTrail || isPlanB || isAttentionLoadProcessAnchor || isG04) { n3ContextRef.current = null; n3ContextAtRef.current = null; n3LastSampleAtRef.current = null; setN3Context(null); setActiveN2Trace(null); planBRollingRef.current = null; setPreTrailContext(null); setShortPreTrailContext(null); setShortPreTrailOpacity(0); spatialAnchorMapRef.current = new Map(); setSpatialAnchors([]); spatialRegionsRef.current = []; setSpatialRegions([]) }
    if (isG04) { g04NumbersRef.current = {}; setG04Numbers({}) }
    setBorderCueActive(false)
    setGuardClickFeedback(null); setGuardRemovingIds([])
    setPhase('completed')
  }
  function toggleTarget(id: number) {
    if (phase !== 'selection') return
    const next = selected.includes(id) ? selected.filter(value => value !== id) : [...selected, id]
    if (next.length > (usesAttentionLoadFlight ? guardRemainingCount : paramsRef.current.targets)) return
    setSelected(next)
  }

  useEffect(() => () => { if (audioRef.current) void audioRef.current.close().catch(() => {}) }, [])

  useEffect(() => {
    if (paused || confirmReturnOpen || (phase !== 'highlight' && phase !== 'tracking')) return
    let frame = 0, last = 0, transitioning = false
    const tick = (now: number) => {
      if (!last) last = now
      const dt = Math.min((now - last) / 1000, dualRunConfig ? Infinity : .05); last = now
      stageElapsedRef.current += dt
      if (phase === 'highlight') {
        const highlightSeconds = dualRunConfig?.motHighlightSeconds ?? N0_TIMING.highlightSeconds
        setMemoryCountdown(current => { const next = Math.max(1, Math.ceil(highlightSeconds - stageElapsedRef.current)); return current === next ? current : next })
        if (stageElapsedRef.current >= highlightSeconds && !transitioning) {
          transitioning = true; stageElapsedRef.current = 0; if (hasDualTargetAnchor) { targetAnchorActivatedAtRef.current = now; g02MarkStartRef.current = now; g02MarkEnabledAtRef.current = now; setG02MarkMode(true) }; if (hasPreTrail || hasShortPreTrail) { preHistoryStartedAtRef.current = now; if (hasShortPreTrail) preHistoryPresentedAtRef.current = now }; setPhase('tracking'); return
        }
      } else if (engineRef.current && areaRef.current) {
        lastTrackingFrameAtRef.current = now
        if (hasDualMotEventAnchor) g03ActivatedAtRef.current ??= now
        accumulatorRef.current += dt
        const width = fixedMotFieldSize?.width ?? areaRef.current.clientWidth, height = fixedMotFieldSize?.height ?? areaRef.current.clientHeight
        while (accumulatorRef.current + (dualRunConfig ? 1e-9 : 0) >= 1 / 60) {
          if (dualRunConfig) {
            if (engineRef.current.step >= dualRunConfig.motScene.frames) break
            advanceFixedDualAnchorMot(engineRef.current, dualRunConfig)
            const motSeconds = engineRef.current.step / dualRunConfig.motFramesPerSecond
            const atMs = now - (stageElapsedRef.current - motSeconds) * 1000
            if (hasDualTargetAnchor && motSeconds >= DUAL_ANCHOR_MARK_LOCK_TRACKING_SECONDS) lockG02Marks(atMs)
            updateGuardOpportunity(atMs, width, height, motSeconds)
            if (hasDualMotEventAnchor) updateG03Warnings(atMs, width, height)
          }
          else if (usesAttentionLoadFlight) advanceGuardedMot(engineRef.current, paramsRef.current, width, height, 1 / 60, stageElapsedRef.current, guardMotionOpportunityRef.current, ATTENTION_LOAD_LOW.zoneHitPaddingPx)
          else advanceMot(engineRef.current, paramsRef.current, width, height, 1 / 60)
          accumulatorRef.current -= 1 / 60
        }
        if (usesAttentionLoadFlight && guardRemovalDueAtRef.current.size) {
          const dueIds = [...guardRemovalDueAtRef.current].filter(([, dueAt]) => stageElapsedRef.current >= dueAt).map(([id]) => id)
          if (dueIds.length) {
            const removed = new Set(dueIds)
            if (isG04 && n3ContextRef.current) appendN3Frame(n3ContextRef.current, engineRef.current.targets, width, height, false, true)
            removeConfirmedGuardTargets(engineRef.current, dueIds)
            if (isAttentionLoadStateAnchor) {
              for (const id of dueIds) if (recordedMarkedTargetIdsRef.current.includes(id)) attentionLoadMarkerActionsRef.current.push({ atMs: now, action: 'target_removed', objectId: id + 1 })
              recordedMarkedTargetIdsRef.current = recordedMarkedTargetIdsRef.current.filter(id => !removed.has(id))
              setPersistentMarkedTargetIds(recordedMarkedTargetIdsRef.current)
            }
            for (const id of dueIds) guardRemovalDueAtRef.current.delete(id)
            setGuardRemovingIds(current => current.filter(id => !removed.has(id)))
          }
        }
        setTargets(engineRef.current.targets.map(target => ({ ...target })))
        if (usesAttentionLoadFlight && !dualRunConfig) updateGuardOpportunity(now, width, height)
        if (hasVisualGuidance && g02ActivatedAtRef.current !== null && flightRuntimeRef.current?.phase === 'disturbance') {
          const guidance = g02GuidanceRef.current
          const before = [...guidance.flashingUntil.keys()].join(',')
          const events = advanceG02Guidance(guidance, engineRef.current.targets, LOW_LOAD_GUARD_ZONES, width, height, paramsRef.current.diameter / 2, now)
          if (events.length) g02EventsRef.current.push(...events)
          const after = [...guidance.flashingUntil.keys()].join(',')
          if (before !== after) setG02FlashingZones([...guidance.flashingUntil.keys()])
        }
        if (hasDualMotEventAnchor && !dualRunConfig) updateG03Warnings(now, width, height)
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
        const triggerElapsed = dualRunConfig ? engineRef.current.step / dualRunConfig.motFramesPerSecond : stageElapsedRef.current
        if (!taskTriggeredRef.current && triggerElapsed >= triggerAtRef.current) {
          if (usesAttentionLoadFlight && !isDualAnchor) guardMotionOpportunityRef.current = scheduleGuardMotionOpportunity(engineRef.current.targets, paramsRef.current.seed, width, height, stageElapsedRef.current)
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
            if (hasProcessHistoryTrail) returnHistoryStartedAtRef.current = now
            if (hasLiveTrail || hasPlanBLiveReturnTrail || isAttentionLoadProcessAnchor || isG04) { setN3Context(n3ContextRef.current); bridgePresentedAtRef.current = now }
          }
          taskTriggeredRef.current = true; taskStatusRef.current = hasSpatialRegion ? 'marking' : 'active'; setTaskStatus(taskStatusRef.current)
          if (hasVisualGuidance) g02ActivatedAtRef.current = now
          if (isG02) {
            g02NumbersRef.current = g02IdentityNumbers(engineRef.current.targets, paramsRef.current.seed)
            setG02Numbers(g02NumbersRef.current)
            setG02NumbersVisible(true)
          }
          if (isG04) {
            g04NumbersRef.current = g02IdentityNumbers(initialMotTargetsRef.current, paramsRef.current.seed)
            setG04Numbers(g04NumbersRef.current)
          }
          if (usesAttentionLoadFlight && flightRuntimeRef.current) {
            if (isAttentionLoadStateAnchor) {
              markerFirstEnabledAtRef.current = now
              attentionLoadMarkingActiveRef.current = true
              attentionLoadMarkingModeEventsRef.current.push({ atMs: now, action: 'auto_activate' })
              setAttentionLoadMarkingActive(true)
            }
            const flightStartedAt = dualRunConfig ? now - (stageElapsedRef.current - triggerAtRef.current) * 1000 : now
            startStabilityDisturbance(flightRuntimeRef.current, flightStartedAt)
            setFlightTrial({ ...flightRuntimeRef.current })
          }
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
        if (hasReturnBridge && (hasLiveTrail || hasProcessHistoryTrail || taskStatusRef.current === 'active' || (hasPersistentMarks && taskStatusRef.current === 'marking')) && n3ContextRef.current && n3LastSampleAtRef.current !== null && stageElapsedRef.current - n3LastSampleAtRef.current >= (hasLiveTrail || hasProcessHistoryTrail ? N2_TRAIL_SAMPLE_SECONDS : N3_SAMPLE_SECONDS)) {
          appendN3Frame(n3ContextRef.current, engineRef.current.targets, width, height, false, hasLiveTrail || hasProcessHistoryTrail)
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
        if (usesAttentionLoadFlight && flightRuntimeRef.current?.phase === 'disturbance') {
          const flight = flightRuntimeRef.current
          setStabilityCorridorWidth(flight, flightDroneRef.current?.parentElement?.clientWidth ?? 0, now)
          const fixedTrackingTime = dualRunConfig ? engineRef.current.step / dualRunConfig.motFramesPerSecond : null
          const fixedSampleAt = fixedTrackingTime === null ? now : now - (stageElapsedRef.current - fixedTrackingTime) * 1000
          advanceStabilityTo(flight, fixedSampleAt, fixedTrackingTime === null ? undefined : fixedTrackingTime - triggerAtRef.current)
          if (flightDroneRef.current) flightDroneRef.current.style.left = `${stabilityCorridorPositionPercent(flight.deviation)}%`
          setFlightTrial({ ...flight })
          taskRemainingRef.current = stabilityTimeDisplay(flight).remainingSeconds
          setTaskRemaining(taskRemainingRef.current)
          if (flight.phase === 'recovered') finishFlight()
        } else if (usesAttentionLoadFlight && flightRuntimeRef.current?.phase === 'recovered') {
          advanceStabilityTrial(flightRuntimeRef.current, dt, now)
          if (flightDroneRef.current) flightDroneRef.current.style.left = `${stabilityCorridorPositionPercent(flightRuntimeRef.current.deviation)}%`
          setFlightTrial({ ...flightRuntimeRef.current })
        }
        if (!isRadar && !usesAttentionLoadFlight && taskStatusRef.current === 'active') {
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
        const selectionAt = dualRunConfig?.base.motFinalSelectionSeconds ?? (usesAttentionLoadFlight ? lowLoadSelectionAtRef.current === null ? null : Math.max(lowLoadSelectionAtRef.current, ...guardRemovalDueAtRef.current.values()) : trackingSeconds)
        if (!isDualAnchor && !warningShownRef.current && selectionAt !== null && stageElapsedRef.current >= selectionAt - (usesAttentionLoadFlight ? 1 : N0_TIMING.selectionWarningSeconds)) {
          warningShownRef.current = true
          warningDismissAtRef.current = stageElapsedRef.current + N0_TIMING.selectionWarningDurationSeconds
          setSelectionWarning(true)
        }
        if (warningDismissAtRef.current !== null && stageElapsedRef.current >= warningDismissAtRef.current) {
          warningDismissAtRef.current = null; setSelectionWarning(false)
        }
        if (selectionAt !== null && stageElapsedRef.current >= selectionAt && !transitioning) {
          if (hasDualMotEventAnchor) { endG03EventAnchor(g03EventRef.current, now); g03EndedAtRef.current = now; setG03WarningZones([]) }
          if (isContinuityRevisit || isDualAnchor) finalizeGuardRecognitionTracker(continuityGuardTrackerRef.current)
          if (usesAttentionLoadFlight && guardOpportunityRef.current?.outcome === 'pending') {
            const opportunity = guardOpportunityRef.current
            guardOpportunityRef.current = { ...opportunity, outcome: opportunity.targetId === null ? 'not_available' : 'missed', closedAtMs: now, closedScanSeconds: flightRuntimeRef.current?.elapsedSeconds ?? null }
          }
          if (hasPlanBN2S1ReturnState && markerFirstEnabledAtRef.current !== null) markingCompletedAtRef.current = now
          if ((hasLiveTrail || hasProcessHistoryTrail) && n3ContextRef.current) appendN3Frame(n3ContextRef.current, engineRef.current.targets, width, height, true, true)
          if (isRadar && scanRuntimeRef.current && !scanRuntimeRef.current.ended) finishScan(now)
          if (!isRadar && !usesAttentionLoadFlight && hasMarker && (taskStatusRef.current === 'marking' || taskStatusRef.current === 'active')) {
            taskStatusRef.current = 'standby'; setTaskStatus('standby'); setTaskAnswer(null)
            setSubTaskResult({ taskId: questionRef.current.taskId, answer: null, correctAnswer: questionRef.current.correctAnswer, responseSeconds: null, timedOut: true })
          }
          if (isDualAnchor) {
            transitioning = true
            finish(true)
            return
          }
          transitioning = true; selectionStartedAtRef.current = performance.now(); setSelectionWarning(false); setPhase('selection'); return
        }
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [phase, paused, confirmReturnOpen, isN1, isN2, isN3, isN4, isN5, isRadar, isGuided, isDirect, hasLiveTrail, hasPlanBReturnTrail, hasProcessHistoryTrail, hasPlanBN2S1ReturnState, hasPlanBLiveReturnTrail, hasPlanBN3S1StateReview, hasPreTrail, hasShortPreTrail, isAttentionLoadProcessAnchor, isG04, hasVisualGuidance, hasDualMotEventAnchor, usesAttentionLoadFlight, trackingSeconds])

  const displayStatus = phase === 'completed' ? '已完成' : phase === 'idle' ? '待开始' : paused ? '暂停' : '进行中'
  const supportLabel = isPlanB ? `${planB?.id} ${planB?.name}` : `${experimentOneFlags.id} ${experimentOneFlags.name}`
  const bridgeOpacity = hasLiveTrail || hasProcessHistoryTrail ? n3Context && (phase === 'tracking' || phase === 'selection' || phase === 'confirmed') ? 1 : 0 : hasReturnBridge && phase === 'tracking' && n3BridgeStartedAtRef.current !== null ? n3BridgeOpacity(stageElapsedRef.current - n3BridgeStartedAtRef.current) : 0
  const n2TraceEnabled = (hasLiveTrail || hasProcessHistoryTrail) && !paused && !confirmReturnOpen && (isG04 ? Boolean(n3Context) && (phase === 'tracking' || phase === 'selection' || phase === 'confirmed') : isAttentionLoadProcessAnchor ? phase === 'selection' || phase === 'confirmed' : Boolean(scanRuntimeRef.current?.ended) && (phase === 'tracking' || !(hasSpatialMarker || hasSpatialRegion) && (phase === 'selection' || phase === 'confirmed')))
  if (isDualAnchor && phase === 'completed') {
    const result = [...state.formalRecords].reverse().find(record =>
      record.stage === 'dual-anchor' && record.participantId === session.participantId &&
      record.conditionId === dualAnchor?.id && (!session.dualAnchorTrialId || record.trialId === session.dualAnchorTrialId) &&
      (record.sceneVersion ?? 'A') === (session.dualAnchorScene ?? 'A') && record.status === '已完成')
    if (result) return <main className="n0-page"><DualAnchorResultRecord record={result} markExported={markExported} onBack={requestReturnHome} nextBCondition={session.dualAnchorScene === 'B' ? nextDualAnchorBCondition(state.formalRecords, session.participantId, result.conditionId) : undefined} /></main>
  }
  return <main className={'n0-page' + (isExperimentTwoPlanB ? ' pb-a1b1c1-page' : '') + (usesAttentionLoadFlight ? ' attention-load-run' : '') + (hasDualMotEventAnchor ? ' dual-formal-event-anchor' : '')}>
    <header className="n0-page-header"><button type="button" className="n0-home-button" onClick={requestReturnHome}>← {isAttentionLoad || isContinuityRevisit || isDualAnchor || isExperimentTwoPlanB ? '返回条件选择' : '返回首页'}</button><div className="n0-frame-status"><div><span>被试编号</span><strong>{session.participantId}</strong></div><div><span>当前实验条件</span><strong>{isDualAnchor ? `${dualAnchor?.id}｜${dualAnchor?.displayName}` : isContinuityRevisit ? `${continuityRevisit?.id}｜${continuityRevisit?.displayName}` : isAttentionLoad ? `${attentionLoad?.id}｜${attentionLoad?.name}` : experimentOneRadar ? `${isPlanB ? '实验一 Plan B' : '实验一 Plan A'}｜${supportLabel}` : isExperimentTwoPlanB ? `实验二 Plan B｜${session.conditions.conditionId}｜主任务低注意需求 × 次任务低时间敏感性 × 跨模态注意引导｜试次 ${session.experimentTwoPlanBTrial?.trialId ?? ''}` : `实验二｜${session.conditions.conditionId} ${isGuided ? '跨模态注意引导' : '视觉直接介入'} × ${isLowSensitivity ? '低' : '高'}时间效益敏感性`}</strong></div>{usesAttentionLoadFlight && <div><span>试次</span><strong>{session.dualAnchorTrialId ? session.dualAnchorTrialId + ' · 场景 ' + session.dualAnchorScene : String(state.formalRecords.filter(record => record.stage === session.stage).length + 1).padStart(3, '0')}</strong></div>}<div><span>实验状态</span><strong>{displayStatus}</strong>{dualRunConfig && (phase === 'highlight' || phase === 'tracking') && <small>MOT 剩余 {Math.max(0, dualRunConfig.base.motFinalSelectionSeconds + (phase === 'highlight' ? dualRunConfig.motHighlightSeconds ?? 3 : 0) - stageElapsedRef.current).toFixed(1)}s</small>}{usesAttentionLoadFlight && taskStatus === 'active' && <small>UAV 剩余 {flightTrial ? stabilityTimeDisplay(flightTrial).remainingLabel : Math.max(0, taskRemaining).toFixed(1)}s</small>}</div></div></header>
    {isDualAnchor && <p className="dual-classification-instructions">球进入警戒区后，右键判为关键目标，左键判为其他球。每个进圈小球只能分类一次，点击后立即移除。</p>}
    <section className="n0-experiment-frame" aria-label={`${isDualAnchor ? `${dualAnchor?.id} ${dualAnchor?.displayName}` : isContinuityRevisit ? `${continuityRevisit?.id} ${continuityRevisit?.displayName}` : isAttentionLoad ? `${attentionLoad?.id} ${attentionLoad?.name}` : experimentOneRadar ? `${isPlanB ? '实验一 Plan B' : '实验一 Plan A'} ${supportLabel}` : `实验二 ${session.conditions.conditionId}`} 16比9实验画布`}><N0Workspace reducedUavRiskGlow={dualRunConfig?.reducedUavRiskGlow} uavDeviationGlow={dualRunConfig?.uavDeviationGlow} memoryTargetPosition={isDualAnchor ? dualAnchorClassificationConfig(dualAnchor?.id, session.dualAnchorScene)?.memoryTargetPosition : undefined} areaRef={areaRef} phase={phase} targets={targets} selected={selected} support={experimentOneRadar ? session.stage === 'one' ? session.conditions.support || 'N0' : 'N0' : isGuided ? isLowSensitivity ? 'C2' : 'C1' : isLowSensitivity ? 'C4' : 'C3'} experimentOneRadar={experimentOneRadar} fixedMotFieldSize={isDualAnchor ? dualAnchorClassificationConfig(dualAnchor?.id, session.dualAnchorScene)?.motFieldSize ?? undefined : undefined} reverseTaskSides={isDualAnchor || isContinuityRevisit && (continuityRevisitProfile?.conditionId === 'G01' || continuityRevisitProfile?.conditionId === 'G02' || continuityRevisitProfile?.conditionId === 'G06' || continuityRevisitProfile?.conditionId === 'G07' || isG04)} g02TargetMarking={hasDualTargetAnchor ? { available: phase === 'tracking' && !g02Locked, marking: g02MarkMode, locked: g02Locked, ids: g02MarkedIds, hint: g02MarkHint, onToggleMode: toggleG02MarkMode, onToggleTarget: toggleG02Target } : undefined} targetAnchor={dualAnchor ? { enabled: dualAnchor.targetAnchor, active: targetAnchorActivatedAtRef.current !== null && phase !== 'idle' && phase !== 'completed', renderer: targetAnchorConfig.renderer } : undefined} planBMarkingMode={hasSpatialMarker ? 'spatial' : hasStateMarker || hasPlanBN2S1ReturnState || isAttentionLoadStateAnchor ? 'identity' : isPlanB || isExperimentTwoPlanB || isAttentionLoad || isContinuityRevisit || isDualAnchor ? 'none' : undefined} markerToolVisible={!isAttentionLoadStateAnchor || flightTrial?.phase === 'disturbance'} returnStateMarking={isAttentionLoadStateAnchor ? { ready: flightTrial?.phase === 'disturbance', active: attentionLoadMarkingActive } : hasPlanBN2S1ReturnState ? { ready: isPlanBN2S1ReturnMarkerReady(planB?.id, Boolean(scanRuntimeRef.current?.ended)), active: returnStateMarkingActive } : hasPlanBN3S1StateReview && scanRuntimeRef.current?.ended ? { ready: true, active: returnStateMarkingActive, reviewExisting: true } : undefined} returnStatePulseIds={hasPlanBN3S1StateReview ? returnStatePulseIds : undefined} spatialAnchors={spatialAnchors} spatialRegions={spatialRegions} spatialRegionDrawing={hasSpatialRegion && phase === 'tracking' && taskStatus === 'marking' && !paused} onSpatialRegionCreate={addSpatialRegion} onSpatialRegionDelete={deleteSpatialRegion} onSpatialRegionFinish={enterSubTask} preTransferTrail={preTrailContext} shortPreTransferTrail={shortPreTrailContext ? { context: shortPreTrailContext, opacity: shortPreTrailOpacity } : null} crossModalGuidance={isGuided} borderCueActive={(experimentOneRadar || isExperimentTwoPlanB) && borderCueActive} borderCueDurationMs={EXPERIMENT_ONE_BORDER_CUE_MS} n2LiveTrail={hasLiveTrail || hasProcessHistoryTrail} n2Trace={hasLiveTrail || hasProcessHistoryTrail ? { enabled: n2TraceEnabled, activeId: activeN2Trace?.id ?? null, sequence: activeN2Trace?.sequence ?? 0, durationMs: N2_TRACE_HIGHLIGHT_MS, onAnchorClick: traceN2Anchor } : undefined} markedTargets={hasPersistentMarks ? persistentMarkedTargetIds : markedTargets} markerUsed={markerUsedRef.current || (experimentOneRadar && Boolean(scanRuntimeRef.current?.clicks.length))} n3Bridge={n3Context && bridgeOpacity > 0 ? { context: n3Context, opacity: bridgeOpacity } : null} identityNumbers={isG02 && g02NumbersVisible ? g02Numbers : isG04 && n3Context ? g04Numbers : undefined} processAnchorNumbers={isG04 && n3Context ? g04Numbers : undefined} flashingGuardZoneIds={hasVisualGuidance ? g02FlashingZones : undefined} eventWarningZoneIds={hasDualMotEventAnchor ? g03WarningZones : undefined} eventAnchorPaused={hasDualMotEventAnchor && (paused || confirmReturnOpen)} guardClassification={isDualAnchor ? classifyFormalBall : undefined} guard={usesAttentionLoadFlight ? { zones: LOW_LOAD_GUARD_ZONES, remainingCount: guardRemainingCount, selectionCount: guardRemainingCount, active: phase === 'tracking', onTargetClick: confirmGuardTarget, onFieldClick: clickGuardField, removingIds: guardRemovingIds, feedback: guardClickFeedback } : undefined} memoryCountdown={memoryCountdown} selectionWarning={selectionWarning} paused={paused} taskStatus={taskStatus} taskQuestion={taskQuestion} taskAnswer={taskAnswer} taskRemaining={taskRemaining} c1Radar={isRadar ? { trial: scanTrial, intro: scanPreparing, introSuspended: confirmReturnOpen, elapsed: scanElapsed, capturedIds: scanCapturedIds, detectedIds: scanDetectedIds, wrongCount: scanRuntimeRef.current?.clicks.filter(click => click.result === 'wrong').length ?? 0, feedback: scanFeedback, cueActive } : undefined} flightTrial={usesAttentionLoadFlight ? flightTrial : undefined} flightDroneRef={usesAttentionLoadFlight ? flightDroneRef : undefined} onC1TargetClick={captureScanTarget} onC1IntroComplete={completeScanIntro} onToggle={toggleTarget} onMarkerTool={openMarker} onMarkerToggle={toggleMarker} onTaskSelect={chooseSubTask} /></section>
    <footer className="n0-frame-controls"><button className="button button-primary" disabled={phase !== 'idle'} onClick={start}>开始</button><button className="button button-secondary" disabled={paused || (phase !== 'highlight' && phase !== 'tracking')} onClick={pause}>暂停</button><button className="button button-secondary" disabled={!paused} onClick={resume}>继续</button><button className="button button-secondary" disabled={(isExperimentTwoPlanB || isDualAnchor) && phase === 'completed'} onClick={reset}>重置</button>{phase === 'selection' && selected.length === (usesAttentionLoadFlight ? guardRemainingCount : paramsRef.current.targets) && <button className="button button-primary" onClick={confirmSelection}>确认选择</button>}{phase === 'confirmed' && <button className="button button-primary" onClick={() => finish()}>结束实验</button>}</footer>
    {dualAnchor?.targetAnchor && !hasDualTargetAnchor && <p className="dual-anchor-pending" role="status">目标锚点视觉方案待配置；当前试次不会显示目标锚点支持。</p>}
    {usesAttentionLoadFlight && startError && <p className="attention-load-start-error" role="alert">启动失败：{startError}</p>}
    {confirmReturnOpen && <div className="n0-return-backdrop"><div className="n0-return-dialog" role="alertdialog" aria-modal="true" aria-labelledby="n0-return-title" onKeyDown={event => { if (event.key === 'Escape') cancelReturnHome() }}><p id="n0-return-title">当前实验尚未完成，返回{isAttentionLoad || isContinuityRevisit || isDualAnchor ? '条件选择' : '首页'}将终止本轮实验，是否继续？</p><div><button type="button" className="button button-secondary" autoFocus onClick={cancelReturnHome}>取消</button><button type="button" className="button button-primary" onClick={confirmReturnHome}>确认返回</button></div></div></div>}
  </main>
}
