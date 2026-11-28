import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { N0Workspace } from '../formal/N0Workspace'
import { advanceFixedDualAnchorMot } from '../formal/dualAnchorRunConfig'
import { LOW_LOAD_GUARD_ZONES } from '../formal/attentionLoadGuardZones'
import { guardClassificationMetrics, type GuardClassification } from '../formal/guardClassification'
import { SubTaskQuestionBank } from '../pretests/sub/SubTaskQuestionBank'
import { advanceStabilityTo, pressStabilityKey, setStabilityCorridorWidth, stabilityResult, startStabilityDisturbance, type StabilityTrial } from '../formal/uavStabilityTrial'
import { toggleG02Mark } from '../formal/g02TargetMarking'
import { advanceG03EventAnchor, createG03EventAnchorState } from '../formal/dualAnchorG03'
import { createPracticeUavTrial } from './practiceUav'
import { createPracticeClassification, createPracticeMotEngine, handlePracticeBallClick, isPracticeBallInGuardZone, practiceMot, PRACTICE_MOT_HIT_RADIUS_SCALE } from './practiceMot'

const flow = '/pretest/dual-anchor'
const ignore = () => {}
type Phase = 'idle' | 'highlight' | 'tracking' | 'completed'
const totalSeconds = practiceMot.highlightSeconds + practiceMot.base.motFinalSelectionSeconds
const formatRate = (value: number | null) => value === null ? 'N/A' : value.toFixed(1) + '%'

export type PracticeStrategy = 'target' | 'event' | 'dual'

export function PracticeMotPage({ dual = false, strategy, onExperienceComplete, onExperienceExit }: {
  dual?: boolean
  strategy?: PracticeStrategy
  onExperienceComplete?: (classification: GuardClassification) => void
  onExperienceExit?: () => void
}) {
  const targetSupport = strategy === 'target' || strategy === 'dual'
  const eventSupport = strategy === 'event' || strategy === 'dual'
  const showUav = dual || targetSupport
  const [marking, setMarking] = useState(false)
  const [marks, setMarks] = useState<number[]>([])
  const [markHint, setMarkHint] = useState('')
  const [markLocked, setMarkLocked] = useState(false)
  const [warningZones, setWarningZones] = useState<string[]>([])
  const warningState = useRef(createG03EventAnchorState())
  const uavOnset = useRef<number | null>(null)
  const strategyUavStart = 5
  const [phase, setPhase] = useState<Phase>('idle')
  const [paused, setPaused] = useState(false)
  const [targets, setTargets] = useState(() => createPracticeMotEngine().targets)
  const [countdown, setCountdown] = useState(totalSeconds)
  const flight = useRef<StabilityTrial | null>(null)
  const drone = useRef<HTMLDivElement>(null)
  const [flightView, setFlightView] = useState<StabilityTrial | null>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const engine = useRef(createPracticeMotEngine())
  const elapsed = useRef(0)
  const lastTick = useRef(0)
  const classification = useRef<GuardClassification | null>(null)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    if (paused || (phase !== 'highlight' && phase !== 'tracking')) return
    let animation = requestAnimationFrame(tick)
    function tick(now: number) {
      const dt = Math.max(0, now - lastTick.current) / 1000
      lastTick.current = now
      elapsed.current = Math.min(totalSeconds, elapsed.current + dt)
      setCountdown(Math.ceil(totalSeconds - elapsed.current))
      if (phase === 'highlight') {
        if (elapsed.current >= practiceMot.highlightSeconds) {
          if (targetSupport) setMarking(true)
          if (flight.current && !targetSupport) {
            uavOnset.current = 0
            startStabilityDisturbance(flight.current, now - (elapsed.current - practiceMot.highlightSeconds) * 1000)
            setFlightView({ ...flight.current })
          }
          setPhase('tracking')
          return
        }
      } else {
        const current = engine.current
        const finalFrame = practiceMot.base.motFinalSelectionSeconds * practiceMot.motFramesPerSecond
        const trackingSeconds = elapsed.current - practiceMot.highlightSeconds
        if (targetSupport && flight.current && uavOnset.current === null && trackingSeconds >= strategyUavStart) {
          uavOnset.current = strategyUavStart
          flight.current.practiceDurationSeconds = practiceMot.base.motFinalSelectionSeconds - strategyUavStart
          startStabilityDisturbance(flight.current, now - (trackingSeconds - strategyUavStart) * 1000)
          setMarking(false)
          setMarkLocked(true)
          setMarkHint('')
        }
        if (flight.current && uavOnset.current !== null) {
          setStabilityCorridorWidth(flight.current, drone.current?.parentElement?.clientWidth ?? 0, now)
          advanceStabilityTo(flight.current, now, trackingSeconds - uavOnset.current)
          setFlightView({ ...flight.current })
        }
        const frame = Math.min(finalFrame, Math.floor(trackingSeconds * practiceMot.motFramesPerSecond + 1e-9))
        while (current.step < frame) {
          advanceFixedDualAnchorMot(current, practiceMot)
          if (eventSupport) {
            const { width, height } = practiceMot.field
            const zones = advanceG03EventAnchor(warningState.current, current.targets, LOW_LOAD_GUARD_ZONES, width, height, practiceMot.diameter / 2, current.step * 1000 / practiceMot.motFramesPerSecond)
            setWarningZones(previous => previous.join() === zones.join() ? previous : zones)
          }
        }
        setTargets(current.targets.map(target => ({ ...target })))
        if (current.step === finalFrame) {
          setWarningZones([])
          if (onExperienceComplete && classification.current) onExperienceComplete(classification.current)
          else setPhase('completed')
          return
        }
      }
      animation = requestAnimationFrame(tick)
    }
    function handleKey(event: KeyboardEvent) {
      const key = event.key.toUpperCase()
      if (key !== 'A' && key !== 'D') return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, [contenteditable="true"]')) return
      const current = flight.current
      if (!current || current.phase !== 'disturbance') return
      event.preventDefault()
      if (event.repeat) return
      pressStabilityKey(current, key, performance.now())
      setFlightView({ ...current })
    }
    if (showUav && phase === 'tracking') window.addEventListener('keydown', handleKey)
    return () => {
      cancelAnimationFrame(animation)
      window.removeEventListener('keydown', handleKey)
    }
  }, [phase, paused, showUav, targetSupport, eventSupport, onExperienceComplete])

  function reset(next: Phase = 'idle') {
    warningState.current = createG03EventAnchorState()
    setWarningZones([])
    setMarks([]); setMarkHint(''); setMarking(false); setMarkLocked(false)
    uavOnset.current = null
    flight.current = showUav && next === 'highlight' ? createPracticeUavTrial('dual') : null
    setFlightView(flight.current)
    engine.current = createPracticeMotEngine()
    elapsed.current = 0
    lastTick.current = performance.now()
    classification.current = next === 'highlight' ? createPracticeClassification() : null
    setTargets(engine.current.targets.map(target => ({ ...target })))
    setCountdown(totalSeconds)
    setPaused(false)
    setPhase(next)
  }
  function togglePracticeMark(id: number) {
    if (!marking || markLocked || paused || uavOnset.current !== null) return
    const target = engine.current.targets.find(ball => ball.id === id)
    const displayedTarget = targets.find(ball => ball.id === id)
    if (!target || !displayedTarget || isPracticeBallInGuardZone(target) || isPracticeBallInGuardZone(displayedTarget)) return
    const next = toggleG02Mark(marks, id, engine.current.targets.map(ball => ball.id))
    setMarkHint(next === marks ? '已达到标记上限（4个）' : '')
    if (next !== marks) setMarks([...next])
  }

  function clickTarget(id: number, button: 'left' | 'right', clickedAtMs: number) {
    if (phase !== 'tracking' || paused || !classification.current) return
    const displayedTarget = targets.find(ball => ball.id === id)
    if (!displayedTarget) return
    const activeMs = elapsed.current * 1000 + Math.max(0, clickedAtMs - lastTick.current)
    const result = handlePracticeBallClick(engine.current, classification.current, id, button, activeMs, displayedTarget)
    if (result === 'correct') setTargets(engine.current.targets.map(target => ({ ...target })))
    else if (result === 'outside' && button === 'left') togglePracticeMark(id)
  }
  const result = phase === 'completed' && classification.current ? guardClassificationMetrics(classification.current.events) : null

  const uavResult = result && flightView ? stabilityResult(flightView) : null

  return <main className="page dual-pretest-page practice-mot-page">
    <header className="dual-pretest-header"><h1>{strategy ? 'X.3.4 策略提示学习' : dual ? 'X.3.3 双任务熟悉' : 'X.3.1 主任务熟悉'}</h1>{strategy ? <button className="button button-secondary" onClick={onExperienceExit}>← 返回策略学习</button> : <Link className="back-link" to={flow + '#dual-pretest-flow-heading'}>← 返回预实验流程</Link>}</header>
    {result ? <section className="block practice-mot-panel" aria-live="polite">
      <h2>{dual ? '双任务熟悉练习完成' : '主任务熟悉练习完成'}</h2>{!dual && <p>你已完成本轮主任务练习。</p>}
      <dl>{dual ? <>
        <div><dt>MOT 首次分类正确率</dt><dd>{formatRate(result.first_classification_accuracy_pct)}</dd></div>
        <div><dt>MOT 最终分类完成率</dt><dd>{formatRate(result.final_classification_completion_pct)}</dd></div>
        <div><dt>UAV 安全航道保持率</dt><dd>{formatRate(uavResult?.safeLaneRate ?? null)}</dd></div>
      </> : <>
        <div><dt>首次分类正确数量</dt><dd>{result.first_classification_correct_count} / {result.guard_event_count}</dd></div>
        <div><dt>最终正确分类数量</dt><dd>{result.final_classification_correct_count} / {result.guard_event_count}</dd></div>
        <div><dt>错误分类点击次数</dt><dd>{result.wrong_classification_click_count} 次</dd></div>
      </>}</dl>
      <div className="practice-mot-actions"><button className="button button-primary" onClick={() => reset()}>重新练习</button>
        <Link className="back-link" to={flow + '#dual-pretest-flow-heading'}>返回预实验流程</Link>
        <Link className="back-link" to={flow + (dual ? '/strategy' : '/uav')}>{dual ? '进入 04 策略提示学习' : '进入 02 次任务熟悉'}</Link></div>
    </section> : phase === 'idle' ? <section className="block practice-mot-panel">
      <h2>{strategy === 'target' ? '目标锚点体验' : strategy === 'event' ? '事件锚点体验' : strategy === 'dual' ? '双锚点联合支持体验' : '练习说明'}</h2>
      <p>画面中有 10 个小球。开始时，请记住高亮的 4 个关键目标。</p>
      <p>持续追踪这 4 个目标。小球进入警戒区后，右键判为关键目标，左键判为其他球。正确时小球移除，判断错误时可在小球离开前重试。</p>
      {targetSupport && <p>追踪开始后，在警戒区外左键点击小球可添加或取消标记，最多 4 个。十字准星可切换编辑模式。UAV 自动启动时，已有标记会锁定并继续随球移动。</p>}
      {eventSupport && <p>观察靠近警戒区的小球。关键目标和干扰球都能触发边框闪烁。</p>}
      {dual && <p>记忆结束后，左侧 UAV 开始航线控制。请一边追踪小球，一边观察无人机位置，按 A 向左修正、按 D 向右修正。</p>}
      <span>练习剩余时间：00:{totalSeconds}</span>
      <button className="button button-primary" onClick={() => reset('highlight')}>开始练习</button>
    </section> : <>
      <div className="practice-mot-status" role="status">{paused ? '已暂停 · ' : ''}{phase === 'highlight' ? '当前阶段：目标记忆 · 请记住高亮目标' : '追踪与分类 · 右键：关键目标 · 左键：其他球'}{(phase === 'highlight' || phase === 'tracking') && <span className="practice-mot-countdown">练习剩余时间：00:{String(countdown).padStart(2, '0')}</span>}</div>
      <div className={'practice-mot-canvas' + (showUav ? ' practice-dual-canvas' : '')}>
        <N0Workspace motOnly={!showUav} reverseTaskSides={showUav} flightTrial={flightView} flightDroneRef={drone} uavDeviationGlow={false} reducedUavRiskGlow areaRef={areaRef} phase={phase} targets={targets} selected={[]}
          support="N0" fixedMotFieldSize={practiceMot.field} markedTargets={[]} markerUsed={false} crossModalGuidance={false}
          borderCueActive={false} borderCueDurationMs={0} n3Bridge={null} memoryCountdown={Math.max(1, countdown - practiceMot.base.motFinalSelectionSeconds)} selectionWarning={false}
          paused={paused} taskStatus="standby" taskQuestion={SubTaskQuestionBank[3]} taskAnswer={null} taskRemaining={0}
          onToggle={ignore} onMarkerTool={ignore} onMarkerToggle={ignore} onTaskSelect={ignore}
          g02TargetMarking={targetSupport ? { available: phase === 'tracking' && !markLocked, locked: markLocked, marking, ids: marks, hint: markHint, onToggleMode: () => { if (paused || uavOnset.current !== null) return; setMarking(!marking); setMarkHint('') }, onToggleTarget: togglePracticeMark } : undefined}
          eventWarningZoneIds={eventSupport ? warningZones : undefined} eventAnchorPaused={eventSupport && paused}
          guardClassification={clickTarget} guardHitRadiusScale={PRACTICE_MOT_HIT_RADIUS_SCALE}
          guard={{ zones: LOW_LOAD_GUARD_ZONES, remainingCount: 0, selectionCount: 0, active: false,
            onTargetClick: ignore, onFieldClick: ignore, removingIds: [], feedback: null }} />
      </div>
      <footer className="n0-frame-controls practice-mot-actions">
        <button className="button button-primary" disabled>开始</button>
        <button className="button button-secondary" disabled={paused || (phase !== 'highlight' && phase !== 'tracking')} onClick={() => setPaused(true)}>暂停</button>
        <button className="button button-secondary" disabled={!paused} onClick={() => { lastTick.current = performance.now(); setPaused(false) }}>继续</button>
        <button className="button button-secondary" onClick={() => reset()}>重置</button>
      </footer>
    </>}
  </main>
}
