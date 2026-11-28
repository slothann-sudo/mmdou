import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type RefObject } from 'react'
import type { MotTargetState } from '../pretests/main/motEngine'
import { questionOptions, type Answer, type SubTaskQuestion } from '../pretests/sub/SubTaskQuestionBank'
import type { N3Context } from './n3Trial'
import { C1RadarCard } from './C1RadarCard'
import type { ScanTrial } from './c1RadarTrial'
import { experimentOneSupport } from './experimentOneSupport'
import { n2TraceById } from './n2Trace'
import { PLAN_B_N1_S2_TRAIL, PLAN_B_N3_S1_REACTIVATION_MS, type FixedSpatialAnchor, type PlanBN1S2Trail, type SpatialRegionAnchor } from './planB'
import { isGuardConfirmationActive, type GuardZone } from './attentionLoadGuardZones'
import { UavStabilityCard } from './UavStabilityCard'
import type { StabilityTrial } from './uavStabilityTrial'
import type { TargetAnchorRenderer } from './dualAnchorExperiment'
import { G03_EVENT_WARNING } from './dualAnchorG03'
import { motDisplayPosition, nearestMotClientBall } from './dualAnchorViewport'

export type N0Phase = 'idle' | 'highlight' | 'tracking' | 'selection' | 'confirmed' | 'completed'
export type N0TaskStatus = 'standby' | 'marking' | 'active' | 'recorded'

const uavs = [
  { id: 'UAV-01', battery: 78, signal: '良好', status: '执行中', task: '前出侦察', sensor: '红外', link: '正常' },
  { id: 'UAV-02', battery: 64, signal: '良好', status: '执行中', task: '区域搜索', sensor: '可见光', link: '正常' },
  { id: 'UAV-03', battery: 91, signal: '稳定', status: '待命', task: '任务预备', sensor: '红外', link: '正常' },
] as const

type N2TraceInteraction = { enabled: boolean; activeId: number | null; sequence: number; durationMs: number; onAnchorClick: (id: number) => void }

function N3TrailLayer({ context, targets, width, height, opacity, continuous = false, n2Trace, processAnchorNumbers }: { context: N3Context; targets: MotTargetState[]; width: number; height: number; opacity: number; continuous?: boolean; n2Trace?: N2TraceInteraction; processAnchorNumbers?: Record<number, number> }) {
  const currentById = new Map(targets.map(target => [target.id, target]))
  const scaleX = continuous ? 1 : width / context.width
  const scaleY = continuous ? 1 : height / context.height
  const activePath = continuous && n2Trace?.activeId !== null && n2Trace?.activeId !== undefined ? n2TraceById(context, targets, n2Trace.activeId) : null
  return <svg className="n3-bridge-layer" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" style={{ opacity }} aria-hidden="true">
    {context.targets.map(trace => {
      const current = currentById.get(trace.id)
      if (!current) return null
      const path = trace.path.map(point => `${point.x * scaleX},${point.y * scaleY}`)
      const last = path.length - 1
      const firstCut = Math.max(1, Math.floor(last / 3))
      const secondCut = Math.min(last, Math.max(firstCut + 1, Math.floor(last * 2 / 3)))
      const segment = (start: number, end: number) => path.slice(start, end + 1).join(' ')
      const end = trace.end ?? trace.path[last]
      return <g key={trace.id}>
        {continuous && <polyline className="n2-live-trail" points={[...path, `${current.x},${current.y}`].join(' ')} />}
        {!continuous && <>
        {last > 0 && <polyline className="n3-trail-old" points={segment(0, firstCut)} />}
        {secondCut > firstCut && <polyline className="n3-trail-middle" points={segment(firstCut, secondCut)} />}
        {last > secondCut && <polyline className="n3-trail-recent" points={segment(secondCut, last)} />}
        <line className="n3-trail-live" x1={end.x * scaleX} y1={end.y * scaleY} x2={current.x} y2={current.y} />
        </>}
        <circle className={processAnchorNumbers ? 'g04-history-anchor' : continuous ? 'n2-history-anchor' : undefined} cx={trace.x * scaleX} cy={trace.y * scaleY} r="12" />
        {processAnchorNumbers?.[trace.id] !== undefined && <text className="g04-history-number" x={trace.x * scaleX} y={trace.y * scaleY} textAnchor="middle" dominantBaseline="central">{processAnchorNumbers[trace.id]}</text>}
      </g>
    })}
    {activePath && <polyline key={`${n2Trace?.activeId}-${n2Trace?.sequence}`} className="n2-trace-highlight" points={activePath.points.map(point => `${point.x},${point.y}`).join(' ')} style={{ '--n2-highlight-duration': `${n2Trace?.durationMs}ms` } as CSSProperties} />}
  </svg>
}

function N2TaskCard({ question, remaining, status, answer, paused, n4 = false, onSelect }: { question: SubTaskQuestion; remaining: number; status: N0TaskStatus; answer: Answer | null; paused: boolean; n4?: boolean; onSelect: (answer: Answer) => void }) {
  const options = questionOptions(question)
  return <div className={'n2-task-card' + (n4 ? ' n4-task-card' : '') + (status === 'recorded' ? ' is-exiting' : '')} role="dialog" aria-label={`${question.uavId} 任务裁决`}>
    <div className="n2-task-top"><span>{question.uavId} / 任务裁决</span><strong>{remaining.toFixed(1)}s</strong></div>
    <p>选择下一阶段任务</p>
    <div className="n2-task-options" role="group" aria-label="任务方案">
      {(['A', 'B', 'C'] as Answer[]).map(key => { const option = options[key]; return <button key={key} type="button" className={'n2-task-option' + (answer === key ? ' selected' : '')} disabled={paused || (status !== 'active' && !(n4 && status === 'marking'))} onClick={() => onSelect(key)}><b>{key}</b><span><strong>{option.label}</strong><small>{option.taskStage} · 覆盖 {option.currentCoverage}% · 线索 {option.unconfirmedClues}（高价值 {option.highValueClues}） · 代价 {option.arrivalCost}</small></span></button> })}
    </div>
  </div>
}

export function N0Workspace({ areaRef, phase, targets, selected, support, experimentOneRadar = false, reverseTaskSides = false, motOnly = false, fixedMotFieldSize, memoryTargetPosition, uavDeviationGlow, reducedUavRiskGlow, planBMarkingMode, returnStateMarking, returnStatePulseIds = [], spatialAnchors = [], spatialRegions = [], spatialRegionDrawing = false, onSpatialRegionCreate, onSpatialRegionDelete, onSpatialRegionFinish, preTransferTrail, shortPreTransferTrail, crossModalGuidance, borderCueActive, borderCueDurationMs, n2LiveTrail = false, n2Trace, markedTargets, markerUsed, n3Bridge, processAnchorNumbers, targetAnchor, g02TargetMarking, memoryCountdown, selectionWarning, paused, taskStatus, taskQuestion, taskAnswer, taskRemaining, c1Radar, flightTrial, flightDroneRef, onC1TargetClick, onC1IntroComplete, onToggle, markerToolVisible = true, onMarkerTool, onMarkerToggle, onTaskSelect, guard, guardClassification, guardHitRadiusScale, identityNumbers, flashingGuardZoneIds = [], eventWarningZoneIds = [], eventAnchorPaused = false }: {
  areaRef: RefObject<HTMLDivElement | null>; phase: N0Phase; targets: MotTargetState[]; selected: number[]
  support: 'N0' | 'N1' | 'N2' | 'N3' | 'N4' | 'N5' | 'C1' | 'C2' | 'C3' | 'C4'; markedTargets: number[]; markerUsed: boolean
  experimentOneRadar?: boolean
  reverseTaskSides?: boolean
  motOnly?: boolean
  fixedMotFieldSize?: { width: number; height: number }
  memoryTargetPosition?: { id: number; y: number }
  targetAnchor?: { enabled: boolean; active: boolean; renderer: TargetAnchorRenderer | null }
  g02TargetMarking?: { available: boolean; marking: boolean; locked: boolean; ids: readonly number[]; hint: string; onToggleMode: () => void; onToggleTarget: (id: number) => void }
  eventWarningZoneIds?: readonly string[]; eventAnchorPaused?: boolean
  planBMarkingMode?: 'none' | 'identity' | 'spatial'
  returnStateMarking?: { ready: boolean; active: boolean; reviewExisting?: boolean }
  returnStatePulseIds?: number[]
  spatialAnchors?: FixedSpatialAnchor[]
  spatialRegions?: SpatialRegionAnchor[]
  spatialRegionDrawing?: boolean
  onSpatialRegionCreate?: (start: { x: number; y: number }, end: { x: number; y: number }) => void
  onSpatialRegionDelete?: (id: string) => void
  onSpatialRegionFinish?: () => void
  preTransferTrail?: N3Context | null
  shortPreTransferTrail?: { context: PlanBN1S2Trail; opacity: number } | null
  crossModalGuidance: boolean
  borderCueActive: boolean
  borderCueDurationMs: number
  n2LiveTrail?: boolean
  n2Trace?: N2TraceInteraction
  n3Bridge: { context: N3Context; opacity: number } | null
  memoryCountdown: number; selectionWarning: boolean
  paused: boolean; taskStatus: N0TaskStatus; taskQuestion: SubTaskQuestion
  taskAnswer: Answer | null; taskRemaining: number; onToggle: (id: number) => void
  c1Radar?: { trial: ScanTrial | null; intro: boolean; introSuspended: boolean; elapsed: number; capturedIds: string[]; detectedIds: string[]; wrongCount: number; feedback: { targetId: string; atSeconds: number } | null; cueActive: boolean; revealVehiclesOnScan?: boolean }
  flightTrial?: StabilityTrial | null
  uavDeviationGlow?: boolean
  reducedUavRiskGlow?: boolean
  flightDroneRef?: RefObject<HTMLDivElement | null>
  onC1TargetClick?: (targetId: string) => void
  onC1IntroComplete?: () => void
  guardHitRadiusScale?: number
  guardClassification?: (id: number, button: 'left' | 'right', clickedAtMs: number) => void
  guard?: { zones: readonly GuardZone[]; remainingCount: number; active: boolean; onTargetClick: (id: number) => void; onFieldClick: (x: number, y: number) => void; selectionCount: number; removingIds: readonly number[]; feedback: { id: number; result: 'correct' | 'wrong' | 'repeat'; sequence: number } | null }
  identityNumbers?: Record<number, number>
  processAnchorNumbers?: Record<number, number>
  flashingGuardZoneIds?: readonly string[]
  markerToolVisible?: boolean; onMarkerTool: () => void; onMarkerToggle: (id: number) => void
  onTaskSelect: (answer: Answer) => void
}) {
  const [regionDraft, setRegionDraft] = useState<{ start: { x: number; y: number }; end: { x: number; y: number } } | null>(null)
  const regionStartRef = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => {
    if (spatialRegionDrawing) return
    regionStartRef.current = null
    setRegionDraft(null)
  }, [spatialRegionDrawing])
  const regionPoint = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    return { x: Math.max(0, Math.min(bounds.width, event.clientX - bounds.left)), y: Math.max(0, Math.min(bounds.height, event.clientY - bounds.top)) }
  }
  const beginRegion = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const start = regionPoint(event)
    regionStartRef.current = start
    setRegionDraft({ start, end: start })
    event.currentTarget.setPointerCapture(event.pointerId)
    event.preventDefault()
  }
  const moveRegion = (event: PointerEvent<HTMLDivElement>) => {
    if (!regionStartRef.current) return
    setRegionDraft({ start: regionStartRef.current, end: regionPoint(event) })
  }
  const finishRegion = (event: PointerEvent<HTMLDivElement>) => {
    const start = regionStartRef.current
    regionStartRef.current = null
    setRegionDraft(null)
    if (start && spatialRegionDrawing) onSpatialRegionCreate?.(start, regionPoint(event))
  }
  const selectable = phase === 'selection' && !paused
  const radarSupport = experimentOneRadar || support === 'C1' || support === 'C2' || support === 'C3' || support === 'C4'
  const guidedRadarSupport = radarSupport && crossModalGuidance
  const directRadarSupport = support === 'C3' || support === 'C4'
  const guidedTaskVisible = guidedRadarSupport && (taskStatus === 'active' || taskStatus === 'marking')
  const directTaskVisible = directRadarSupport && (taskStatus === 'active' || taskStatus === 'marking')
  const supportsMarking = planBMarkingMode !== undefined ? planBMarkingMode !== 'none' : experimentOneRadar ? experimentOneSupport(support).marking : support === 'N1' || support === 'N4' || support === 'N5' || radarSupport
  const persistentMark = planBMarkingMode !== undefined ? planBMarkingMode === 'identity' : experimentOneRadar ? experimentOneSupport(support).marking : support === 'N4' || support === 'N5' || radarSupport
  const marking = supportsMarking && phase === 'tracking' && !paused && (returnStateMarking ? returnStateMarking.ready && returnStateMarking.active : taskStatus === 'marking')
  const g02Marking = Boolean(g02TargetMarking?.available && g02TargetMarking.marking && !paused)
  const classificationActive = Boolean(guardClassification && phase === 'tracking' && !paused)
  const useFieldHitTest = classificationActive && guardHitRadiusScale !== undefined
  const guardSelectable = !guardClassification && isGuardConfirmationActive(phase, paused) && Boolean(guard?.active) && !marking && !g02Marking
  const markerAvailable = supportsMarking && phase === 'tracking' && !paused && (returnStateMarking ? returnStateMarking.ready : taskStatus === 'marking' || (taskStatus === 'active' && !markerUsed))
  const showSelection = phase === 'selection' || phase === 'confirmed' || phase === 'completed'
  const options = questionOptions(taskQuestion)
  const fieldWidth = fixedMotFieldSize?.width ?? areaRef.current?.clientWidth ?? n3Bridge?.context.width ?? 1
  const fieldHeight = fixedMotFieldSize?.height ?? areaRef.current?.clientHeight ?? n3Bridge?.context.height ?? 1
  function classifyFieldMouseDown(event: MouseEvent<HTMLDivElement>) {
    if (!guardClassification || guardHitRadiusScale === undefined || (event.button !== 0 && event.button !== 2)) return
    if (event.target instanceof Element && event.target.closest('button:not(.n0-target), a, input, .n2-anchor-hit-layer')) return
    // DOM rectangles and mouse coordinates share the same viewport CSS pixels.
    const balls = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-mot-ball-id]'), ball => ({
      id: Number(ball.dataset.motBallId),
      rect: ball.getBoundingClientRect(),
    }))
    const id = nearestMotClientBall(event.clientX, event.clientY, balls, guardHitRadiusScale)
    if (id === null) return
    event.preventDefault()
    guardClassification(id, event.button === 2 ? 'right' : 'left', event.timeStamp)
  }
  return <div className={'n0-workspace' + (reverseTaskSides ? ' continuity-reversed-layout' : '') + (directRadarSupport ? ' c3-layout' : '') + (directTaskVisible ? ' c3-direct-active' : '')}>
    <section className="n0-main-region" aria-label="持续动态目标跟踪主任务">
      <div className={'n0-field' + (support === 'N4' ? ' n4-field' : '') + (n3Bridge ? ' n3-rebuilding' : '') + (preTransferTrail ? ' plan-b-pre-trail-active' : '') + (shortPreTransferTrail ? ' plan-b-short-trail-active' : '') + (n3Bridge && guard ? ' process-anchor-trail-active' : '') + (processAnchorNumbers ? ' g04-numbered-process' : '') + (spatialAnchors.length ? ' plan-b-spatial-active' : '') + (spatialRegions.length ? ' plan-b-region-active' : '') + (guard && paused ? ' attention-load-paused' : '') + (g02TargetMarking ? ' dual-g02-field' : '') + (eventAnchorPaused ? ' g03-event-paused' : '') + (fixedMotFieldSize ? ' dual-fixed-mot' : '')} ref={areaRef} style={n3Bridge ? { '--n3-background-opacity': n3Bridge.opacity * .25 } as CSSProperties : undefined} onMouseDownCapture={useFieldHitTest ? classifyFieldMouseDown : undefined} onContextMenu={guardClassification ? event => event.preventDefault() : undefined} onPointerDownCapture={event => { if (!guardSelectable || (event.pointerType === 'mouse' && event.button !== 0) || (event.target instanceof Element && event.target.closest('button:not(.n0-target), .n2-anchor-hit-layer'))) return; const bounds = event.currentTarget.getBoundingClientRect(); guard?.onFieldClick(event.clientX - bounds.left, event.clientY - bounds.top); event.stopPropagation() }}>
        {preTransferTrail && <svg className="plan-b-pre-trail" viewBox={`0 0 ${preTransferTrail.width} ${preTransferTrail.height}`} preserveAspectRatio="none" aria-hidden="true">{preTransferTrail.targets.map(trace => <polyline key={trace.id} points={trace.path.map(point => `${point.x},${point.y}`).join(' ')} />)}</svg>}
        {shortPreTransferTrail && <svg className="plan-b-short-trail" viewBox={`0 0 ${shortPreTransferTrail.context.width} ${shortPreTransferTrail.context.height}`} preserveAspectRatio="none" style={{ opacity: shortPreTransferTrail.opacity }} aria-hidden="true">{shortPreTransferTrail.context.targets.map(trace => <g key={trace.id}>{trace.segments.map((segment, index) => <g key={index}>{segment.recent && <polyline className="plan-b-short-trail-glow" points={segment.points} stroke={PLAN_B_N1_S2_TRAIL.color} strokeWidth={PLAN_B_N1_S2_TRAIL.glowWidthPx} strokeDasharray={PLAN_B_N1_S2_TRAIL.dashPattern.join(' ')} opacity={segment.opacity * PLAN_B_N1_S2_TRAIL.glowOpacity} /> }<polyline points={segment.points} stroke={PLAN_B_N1_S2_TRAIL.color} strokeWidth={PLAN_B_N1_S2_TRAIL.widthPx} strokeDasharray={PLAN_B_N1_S2_TRAIL.dashPattern.join(' ')} opacity={segment.opacity} /></g>)}</g>)}</svg>}
        {n3Bridge && <N3TrailLayer context={n3Bridge.context} targets={targets} width={fieldWidth} height={fieldHeight} opacity={n3Bridge.opacity} continuous={n2LiveTrail} n2Trace={n2LiveTrail ? n2Trace : undefined} processAnchorNumbers={processAnchorNumbers} />}
        {spatialAnchors.length > 0 && <svg className="plan-b-spatial-anchors" viewBox={`0 0 ${fieldWidth} ${fieldHeight}`} preserveAspectRatio="none" aria-hidden="true">{spatialAnchors.map((anchor, index) => <path key={anchor.spatialAnchorId ?? index} d={`M${anchor.x - 11} ${anchor.y - 5}v-6h6 M${anchor.x + 5} ${anchor.y - 11}h6v6 M${anchor.x + 11} ${anchor.y + 5}v6h-6 M${anchor.x - 5} ${anchor.y + 11}h-6v-6`} />)}</svg>}
        {spatialRegions.length > 0 && <svg className="plan-b-spatial-regions" viewBox={`0 0 ${fieldWidth} ${fieldHeight}`} preserveAspectRatio="none" aria-hidden="true">{spatialRegions.map(region => <rect key={region.spatialAnchorId} x={region.x} y={region.y} width={region.width} height={region.height} />)}</svg>}
        {guard && <div className="attention-load-guard-zones" aria-hidden="true">{guard.zones.map(zone => <span key={zone.id} className={'attention-load-guard-zone' + (flashingGuardZoneIds.includes(zone.id) ? ' g02-visual-flash' : '') + (eventWarningZoneIds.includes(zone.id) ? ' g03-event-warning' : '')} style={{ left: `${(zone.x - zone.radiusX) * 100}%`, top: `${(zone.y - zone.radiusY) * 100}%`, width: `${zone.radiusX * 200}%`, height: `${zone.radiusY * 200}%`, '--g03-warning-pulse': `${G03_EVENT_WARNING.pulseSeconds}s` } as CSSProperties} />)}</div>}
        {targetAnchor?.enabled && targetAnchor.active && targetAnchor.renderer && <div className="dual-anchor-target-layer" aria-hidden="true">{targetAnchor.renderer({ targets, active: true })}</div>}
        {guard && !guardClassification && phase !== 'idle' && <div className="attention-load-guard-progress">待追踪目标：{guard.remainingCount} / 4</div>}
        {targets.map(target => { const displayY = phase === 'highlight' && target.isTarget && memoryTargetPosition?.id === target.id ? memoryTargetPosition.y : target.y; return <button key={target.id} data-mot-ball-id={useFieldHitTest ? target.id : undefined} type="button" className={'n0-target' + (identityNumbers?.[target.id] !== undefined ? ' g02-numbered-target' : '') + (phase === 'highlight' && target.isTarget ? ' marked' : '') + (showSelection && selected.includes(target.id) ? ' selected' : '') + (support === 'N1' && markedTargets.includes(target.id) ? ' n1-participant-mark' : '') + (persistentMark && markedTargets.includes(target.id) ? ' n4-participant-mark' : '') + (returnStatePulseIds.includes(target.id) && markedTargets.includes(target.id) ? ' plan-b-n3-s1-reactivated' : '') + (marking ? ' n1-hit-target' : '') + (g02TargetMarking?.ids.includes(target.id) ? ' dual-g02-marked' : '') + (guard?.removingIds.includes(target.id) ? ' attention-load-removing' : '') + (n3Bridge ? ' n3-target' : '') + (n2LiveTrail && n2Trace?.activeId === target.id ? ' n2-traced-target' : '')} style={{ ...(fixedMotFieldSize ? motDisplayPosition(target.x, displayY, fixedMotFieldSize) : { left: target.x, top: target.y }), ...(n3Bridge ? { '--n3-ring-opacity': n3Bridge.opacity * .65 } : {}), ...(returnStatePulseIds.includes(target.id) ? { '--plan-b-n3-s1-reactivation-duration': `${PLAN_B_N3_S1_REACTIVATION_MS}ms` } : {}) } as CSSProperties} disabled={!selectable && !marking && !guardSelectable && !g02Marking && !classificationActive} aria-label={showSelection ? `目标 ${target.id + 1}${selected.includes(target.id) ? '，已选' : ''}` : g02Marking ? `运动目标${g02TargetMarking?.ids.includes(target.id) ? '，已标记' : ''}` : marking ? `目标 ${target.id + 1}${markedTargets.includes(target.id) ? '，已标记' : ''}` : guardSelectable ? '运动目标' : '移动目标'} onMouseDown={classificationActive && !useFieldHitTest ? event => {
          if (event.button !== 0 && event.button !== 2) return
          const bounds = event.currentTarget.getBoundingClientRect()
          const x = (event.clientX - bounds.left) / bounds.width - .5
          const y = (event.clientY - bounds.top) / bounds.height - .5
          if (Math.hypot(x, y) <= .5) guardClassification?.(target.id, event.button === 2 ? 'right' : 'left', event.timeStamp)
        } : undefined} onPointerDown={!guardClassification && g02Marking ? event => { if (event.pointerType !== 'mouse' || event.button === 0) g02TargetMarking?.onToggleTarget(target.id) } : marking ? event => { if (event.pointerType !== 'mouse' || event.button === 0) onMarkerToggle(target.id) } : undefined} onClick={event => { if (g02Marking && event.detail === 0) g02TargetMarking?.onToggleTarget(target.id); else if (marking && event.detail === 0) onMarkerToggle(target.id); else if (guardSelectable && event.detail === 0) guard?.onTargetClick(target.id); else if (selectable) onToggle(target.id) }}>{identityNumbers?.[target.id] ?? (showSelection ? target.id + 1 : '')}{guard?.feedback?.id === target.id && <span key={guard.feedback.sequence} className={'attention-load-click-feedback ' + guard.feedback.result} aria-hidden="true" />}{persistentMark && markedTargets.includes(target.id) && !(showSelection && selected.includes(target.id)) && <span className="n4-persistent-mark" aria-hidden="true" />}{n2LiveTrail && n2Trace?.activeId === target.id && <span key={n2Trace.sequence} className="n2-live-ring" style={{ '--n2-highlight-duration': `${n2Trace.durationMs}ms` } as CSSProperties} aria-hidden="true" />}</button> })}
        {n2LiveTrail && n2Trace?.enabled && n3Bridge && <svg className="n2-anchor-hit-layer" viewBox={`0 0 ${fieldWidth} ${fieldHeight}`} preserveAspectRatio="none" aria-label="历史位置追踪">{n3Bridge.context.targets.filter(trace => !guard || targets.some(target => target.id === trace.id)).map(trace => <circle key={trace.id} className="n2-anchor-hit" cx={trace.x} cy={trace.y} r="16" role="button" tabIndex={0} aria-label={processAnchorNumbers ? `编号 ${processAnchorNumbers[trace.id]} 的历史位置锚点` : "历史位置锚点"} onClick={event => { event.stopPropagation(); n2Trace.onAnchorClick(trace.id) }} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); n2Trace.onAnchorClick(trace.id) } }} />)}</svg>}
        {spatialRegionDrawing && <div className="plan-b-region-draw-layer" onPointerDown={beginRegion} onPointerMove={moveRegion} onPointerUp={finishRegion} onPointerCancel={() => { regionStartRef.current = null; setRegionDraft(null) }} aria-label="拖拽绘制空间位置框">{regionDraft && <div className="plan-b-region-draft" style={{ left: Math.min(regionDraft.start.x, regionDraft.end.x), top: Math.min(regionDraft.start.y, regionDraft.end.y), width: Math.abs(regionDraft.end.x - regionDraft.start.x), height: Math.abs(regionDraft.end.y - regionDraft.start.y) }} />}</div>}
        {phase === 'tracking' && spatialRegions.map(region => <button key={region.spatialAnchorId} type="button" className="plan-b-region-delete" style={{ left: Math.min(fieldWidth - 18, region.x + region.width), top: Math.max(0, region.y - 8) }} aria-label="删除空间位置框" title="删除此框" onClick={() => onSpatialRegionDelete?.(region.spatialAnchorId)}>×</button>)}
        {spatialRegionDrawing && <div className="plan-b-region-prompt"><strong>拖拽框选重要空间区域</strong><span>已画 {spatialRegions.length} 个 · 可逐个删除</span><button type="button" onClick={onSpatialRegionFinish}>完成框选，处理右侧任务</button></div>}
        {g02TargetMarking && phase !== 'idle' && <div className="dual-g02-tool" role="group" aria-label="目标标记工具"><button type="button" className={'dual-g02-crosshair' + (g02Marking ? ' is-active' : '')} disabled={!g02TargetMarking.available || paused} aria-pressed={g02Marking} aria-label={g02TargetMarking.locked ? '标记已锁定' : !g02TargetMarking.available ? '标记尚未开放' : g02Marking ? '关闭标记' : '启用标记'} title={g02TargetMarking.locked ? '标记已锁定' : !g02TargetMarking.available ? '标记尚未开放' : g02Marking ? '关闭标记' : '启用标记'} onClick={g02TargetMarking.onToggleMode}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" /><path d="M12 1v4M12 19v4M1 12h4M19 12h4" /></svg></button><span className="dual-g02-mark-count">已标记：{g02TargetMarking.ids.length}/4</span>{g02TargetMarking.hint && <small role="status">{g02TargetMarking.hint}</small>}</div>}
        {markerToolVisible && supportsMarking && (!returnStateMarking || returnStateMarking.ready) && <button type="button" className={'n1-mark-tool' + (marking ? ' is-marking' : '')} aria-label="标记工具" aria-disabled={!markerAvailable} aria-pressed={marking} tabIndex={markerAvailable ? 0 : -1} onClick={onMarkerTool}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 18.5l3.8-.8L19 7.5 16.5 5 6.3 15.2 5 18.5Z"/><path d="m14.8 6.7 2.5 2.5M4.5 21h15"/></svg></button>}
        {phase === 'highlight' && !motOnly && <div className="n0-memory-prompt" aria-live="polite"><strong>请记住高亮目标</strong><span>{memoryCountdown}</span></div>}
        {phase === 'tracking' && selectionWarning && <div className="n0-end-warning" role="status">即将进入目标选择阶段</div>}
        {supportsMarking && phase === 'tracking' && (returnStateMarking ? returnStateMarking.ready && returnStateMarking.active : taskStatus === 'marking') && <div className="n1-mark-prompt"><strong>{returnStateMarking?.reviewExisting ? '可复核或调整已有标记（最多4个）' : returnStateMarking ? '请选择需要继续追踪的目标（最多4个）' : planBMarkingMode === 'spatial' ? '请记录当前空间位置' : '请标记你当前认为正在追踪的目标'}</strong><span>已标记 {planBMarkingMode === 'spatial' ? spatialAnchors.length : markedTargets.length} / 4</span></div>}
        {support === 'N4' && (taskStatus === 'active' || taskStatus === 'marking' || taskStatus === 'recorded') && <div className={'n4-task-hud-backdrop' + (taskStatus === 'recorded' ? ' is-exiting' : '')} aria-hidden="true" />}
        {!experimentOneRadar && (support === 'N2' || support === 'N4') && (taskStatus === 'active' || (support === 'N4' && taskStatus === 'marking') || taskStatus === 'recorded') && <N2TaskCard question={taskQuestion} remaining={taskRemaining} status={taskStatus} answer={taskAnswer} paused={paused} n4={support === 'N4'} onSelect={onTaskSelect} />}
        {phase === 'selection' && !motOnly && <div className="n0-selection-prompt" role="status"><strong>{guard ? '请选择仍需追踪的目标' : '请选择最初需要追踪的目标'}</strong><span>已选择 {selected.length} / {guard?.selectionCount ?? 4}</span></div>}
        {phase === 'confirmed' && <div className="n0-selection-prompt confirmed" role="status">选择已确认</div>}
      </div>
    </section>
    {!motOnly && <aside className={'n0-side-region' + (guidedTaskVisible ? ' c1-guided-layout' : '') + (radarSupport && c1Radar?.cueActive && !guidedRadarSupport ? ' c1-attention-cue' : '') + (borderCueActive ? ' experiment-one-border-cue' : '')} style={borderCueActive ? { '--experiment-one-border-cue-duration': `${borderCueDurationMs}ms` } as CSSProperties : undefined} aria-label="无人机状态与资源信息">
      {flightTrial ? <UavStabilityCard trial={flightTrial} paused={paused} uavs={uavs} droneRef={flightDroneRef} deviationGlow={uavDeviationGlow} reducedRiskGlow={reducedUavRiskGlow} /> : guidedTaskVisible ? <div className="c1-uav-overview" aria-label="UAV协同状态概览">{uavs.map(uav => <div key={uav.id} className={'c1-uav-summary' + (uav.id === 'UAV-02' ? ' is-task-source' : '') + (uav.id === 'UAV-02' && c1Radar?.cueActive ? ' is-cued' : '')}><strong>{uav.id}</strong><span><i aria-hidden="true" />{uav.id === 'UAV-02' ? '动态扫描中' : '正常'}</span></div>)}</div> : directTaskVisible ? <div className="c3-compact-uavs" aria-label="无人机简要状态">{uavs.map(uav => <span key={uav.id}><strong>{uav.id}</strong> {uav.id === 'UAV-02' ? '扫描任务' : '正常'}</span>)}</div> : <div className="n0-uav-monitor">
        {uavs.map(uav => { const n2Source = support === 'N2' && (taskStatus === 'active' || taskStatus === 'recorded') && uav.id === taskQuestion.uavId; const n4Source = support === 'N4' && (taskStatus === 'active' || taskStatus === 'marking' || taskStatus === 'recorded') && uav.id === taskQuestion.uavId; const c1Source = guidedRadarSupport && (taskStatus === 'active' || taskStatus === 'marking') && uav.id === 'UAV-02'; return <div className={'n0-uav-unit' + (n2Source ? ' n2-task-source' : '') + (c1Source ? ' c1-task-source' : '')} key={uav.id}>
          <div className="n0-unit-top"><strong>{uav.id}</strong><span className={'n0-unit-state' + (uav.status === '待命' && !n2Source ? ' standby' : '')}>{c1Source ? '扫描任务' : n2Source ? '待人工判读' : uav.status}</span></div>
          <div className="n0-unit-data"><div><span>电量</span><strong>{uav.battery}%</strong></div><div><span>信号</span><strong>{uav.signal}</strong></div><div><span>任务</span><strong>{n4Source ? '人工判读中' : uav.task}</strong></div><div><span>传感器</span><strong>{uav.sensor}</strong></div><div><span>链路</span><strong>{uav.link}</strong></div></div>
          <div className="n0-battery" aria-hidden="true"><i style={{ width: `${uav.battery}%` }} /></div>
        </div> })}
      </div>}
      {radarSupport && c1Radar?.trial && onC1TargetClick && onC1IntroComplete && (taskStatus === 'active' || taskStatus === 'marking') && <C1RadarCard trial={c1Radar.trial} directPresentation={directRadarSupport} guidedPresentation={guidedRadarSupport} intro={c1Radar.intro} elapsed={c1Radar.elapsed} capturedIds={c1Radar.capturedIds} detectedIds={c1Radar.detectedIds} wrongCount={c1Radar.wrongCount} feedback={c1Radar.feedback} paused={paused || c1Radar.introSuspended} interactionLocked={experimentOneRadar && taskStatus === 'marking'} revealVehiclesOnScan={c1Radar.revealVehiclesOnScan} onTargetClick={onC1TargetClick} onIntroComplete={onC1IntroComplete} />}
      {!flightTrial && !radarSupport && support !== 'N2' && support !== 'N4' && (taskStatus === 'active' || taskStatus === 'marking' || taskStatus === 'recorded') && <div className="n0-event-layer" role="dialog" aria-label={`${taskQuestion.uavId} 突发任务`}>
        <div className="n0-event-top"><span>突发事件 / {taskQuestion.uavId}</span><strong>{taskStatus === 'recorded' ? '✓ 已记录' : `${taskRemaining.toFixed(1)}s`}</strong></div>
        <h2>{taskQuestion.title}</h2><p>{taskQuestion.prompt}</p>
        <div className="n0-event-options" role="group" aria-label="任务方案">
          {(['A', 'B', 'C'] as Answer[]).map(key => { const option = options[key]; return <button type="button" key={key} className={'n0-event-option' + (taskAnswer === key ? ' selected' : '')} disabled={paused || (taskStatus !== 'active' && !((support === 'N1' || support === 'N5') && taskStatus === 'marking'))} aria-pressed={taskAnswer === key} onClick={() => onTaskSelect(key)}><span className="n0-event-key">{key}</span><span><strong>方案 {key} · {option.label}</strong><small>{option.taskStage} · 覆盖 {option.currentCoverage}% · 线索 {option.unconfirmedClues} · 代价 {option.arrivalCost}</small></span></button> })}
        </div>
      </div>}
    </aside>}
  </div>
}
