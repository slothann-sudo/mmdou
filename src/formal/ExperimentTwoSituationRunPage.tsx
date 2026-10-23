import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import type { FormalRecord, FormalSession, Platform } from '../main'
import { C1RadarCard } from './C1RadarCard'
import { C1_SCAN_DEFAULTS, c1TriggerAt, classifyScanClick, createC1ScanTrial, isInScan, scanResult, type ScanClick, type ScanResult, type ScanTargetTiming, type ScanTrial } from './c1RadarTrial'
import { EXPERIMENT_ONE_BORDER_CUE_MS, playCrossModalArrivalCue } from './attentionGuidance'
import { statsForRecord, upsertFormalRecord } from './resultRecords'
import { A1_SITUATION_PARAMS, advanceSituation, confirmSituationTarget, createSituationTrial, situationMetrics, situationReading, situationTargetStatus, type SituationTrial } from './situationMonitoring'
import { matchedA1B1StimulusSeed } from './experimentTwoPlanB'

type ScanRuntime = {
  trial: ScanTrial; triggeredAtMs: number; elapsedSeconds: number; lastInside: Set<string>
  detectedIds: Set<string>; capturedIds: string[]; timings: ScanTargetTiming[]; clicks: ScanClick[]; ended: boolean
}

export function ExperimentTwoSituationRunPage({ state, setState, session }: Platform & { session: FormalSession }) {
  const navigate = useNavigate()
  const direct = session.conditions.intervention === 'S2'
  const conditionId = direct ? 'PB-A1-B1-C2' : 'PB-A1-B1-C1'
  const [phase, setPhase] = useState<'idle' | 'running' | 'completed'>(session.status === '已完成' ? 'completed' : 'idle')
  const [paused, setPaused] = useState(false)
  const [trial, setTrial] = useState<SituationTrial | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [scanTrial, setScanTrial] = useState<ScanTrial | null>(null)
  const [scanElapsed, setScanElapsed] = useState(0)
  const [detectedIds, setDetectedIds] = useState<string[]>([])
  const [capturedIds, setCapturedIds] = useState<string[]>([])
  const [scanWrong, setScanWrong] = useState(0)
  const [scanFeedback, setScanFeedback] = useState<{ targetId: string; atSeconds: number } | null>(null)
  const [cueActive, setCueActive] = useState(false)
  const [borderCueActive, setBorderCueActive] = useState(false)
  const [scanDone, setScanDone] = useState(false)
  const trialRef = useRef<SituationTrial | null>(null)
  const scanRef = useRef<ScanRuntime | null>(null)
  const scanOutcomeRef = useRef<ScanResult | null>(null)
  const elapsedRef = useRef(0)
  const lastPaintRef = useRef(0)
  const triggerAtRef = useRef(0)
  const startedAtRef = useRef<number | null>(null)
  const startedAtIsoRef = useRef('')
  const audioRef = useRef<AudioContext | null>(null)
  const finishedRef = useRef(false)

  useEffect(() => () => { if (audioRef.current) void audioRef.current.close().catch(() => {}) }, [])
  useEffect(() => {
    if (!borderCueActive) return
    const timer = window.setTimeout(() => setBorderCueActive(false), EXPERIMENT_ONE_BORDER_CUE_MS)
    return () => window.clearTimeout(timer)
  }, [borderCueActive])

  function updateScanWindows(runtime: ScanRuntime, seconds: number, atMs: number) {
    const inside = new Set<string>()
    let newDetection = false
    for (const target of runtime.trial.targets) {
      if (isInScan(runtime.trial, target, seconds)) inside.add(target.id)
      const timing = runtime.timings.find(item => item.targetId === target.id)!
      const planned = runtime.trial.plannedWindows.find(item => item.targetId === target.id)?.enteredAtSeconds
      if (planned !== null && planned !== undefined && seconds >= planned && !runtime.detectedIds.has(target.id)) {
        runtime.detectedIds.add(target.id)
        timing.enteredAtMs = atMs
        newDetection = true
      }
      if (!inside.has(target.id) && runtime.lastInside.has(target.id) && timing.exitedAtMs === null) timing.exitedAtMs = atMs
    }
    runtime.lastInside = inside
    if (newDetection) setDetectedIds([...runtime.detectedIds])
  }

  function endScan(atMs: number) {
    const runtime = scanRef.current
    if (!runtime || runtime.ended) return
    runtime.ended = true
    runtime.elapsedSeconds = runtime.trial.params.durationSeconds
    updateScanWindows(runtime, runtime.elapsedSeconds, atMs)
    for (const target of runtime.trial.targets) {
      if (target.kind !== 'vehicle') continue
      const timing = runtime.timings.find(item => item.targetId === target.id)!
      if (timing.capturedAtMs === null) timing.missedAtMs = atMs
    }
    scanOutcomeRef.current = scanResult(runtime.trial, runtime.triggeredAtMs, direct ? null : runtime.triggeredAtMs, runtime.triggeredAtMs, atMs, runtime.clicks, runtime.timings, runtime.triggeredAtMs, direct)
    setScanElapsed(runtime.elapsedSeconds)
    setScanDone(true)
    setCueActive(false)
  }

  function startScan(now: number, seed: number) {
    const radar = createC1ScanTrial(seed, { targetRetention: true })
    const runtime: ScanRuntime = { trial: radar, triggeredAtMs: now, elapsedSeconds: 0, lastInside: new Set(), detectedIds: new Set(), capturedIds: [], clicks: [], timings: radar.targets.map(target => ({ targetId: target.id, enteredAtMs: null, exitedAtMs: null, capturedAtMs: null, missedAtMs: null })), ended: false }
    scanRef.current = runtime
    setScanTrial(radar)
    updateScanWindows(runtime, 0, now)
    if (!direct) {
      setCueActive(true)
      setBorderCueActive(true)
      playCrossModalArrivalCue(audioRef.current)
    }
  }

  function captureScanTarget(targetId: string) {
    const runtime = scanRef.current
    if (!runtime || runtime.ended || paused || phase !== 'running') return
    const target = runtime.trial.targets.find(item => item.id === targetId)
    if (!target) return
    const atMs = startedAtRef.current! + elapsedRef.current * 1000
    const seconds = runtime.elapsedSeconds
    updateScanWindows(runtime, seconds, atMs)
    const result = classifyScanClick(runtime.trial, target, seconds, runtime.capturedIds, runtime.detectedIds)
    runtime.clicks.push({ targetId, atMs, elapsedSeconds: seconds, result })
    const timing = runtime.timings.find(item => item.targetId === targetId)!
    if (result === 'capture') { runtime.capturedIds.push(targetId); timing.capturedAtMs = atMs; setCapturedIds([...runtime.capturedIds]) }
    if (result === 'wrong') setScanWrong(runtime.clicks.filter(click => click.result === 'wrong').length)
    if (result === 'capture' || result === 'wrong') setScanFeedback({ targetId, atSeconds: seconds })
  }

  function confirmTarget(targetId: string) {
    const current = trialRef.current
    if (!current || phase !== 'running' || paused) return
    const now = startedAtRef.current! + elapsedRef.current * 1000
    advanceSituation(current, elapsedRef.current, now, Boolean(scanRef.current && !scanRef.current.ended))
    confirmSituationTarget(current, targetId, now, Boolean(scanRef.current && !scanRef.current.ended))
    setTrial({ ...current })
  }

  function start() {
    if (phase !== 'idle') return
    const conditionRunOrder = state.experimentTwoPlanBTrials.filter(item => item.conditionId === conditionId).length
    const completedPairs = state.formalRecords.filter(item => item.stage === 'two-plan-b' && item.experimentTwoSituationData).map(item => ({ conditionId: item.conditionId, seed: item.experimentTwoSituationData!.seed }))
    const seed = matchedA1B1StimulusSeed(conditionId, conditionRunOrder, completedPairs, Math.floor(Math.random() * 2_147_483_647))
    const created = createSituationTrial(seed)
    const now = performance.now()
    trialRef.current = created; setTrial(created)
    elapsedRef.current = 0; lastPaintRef.current = 0; setElapsed(0)
    startedAtRef.current = now; startedAtIsoRef.current = new Date().toISOString(); finishedRef.current = false
    triggerAtRef.current = c1TriggerAt(seed)
    scanRef.current = null; scanOutcomeRef.current = null; setScanTrial(null); setScanElapsed(0); setScanDone(false)
    setDetectedIds([]); setCapturedIds([]); setScanWrong(0); setScanFeedback(null); setCueActive(false); setBorderCueActive(false)
    setPaused(false); setPhase('running')
    if (!direct) {
      const context = audioRef.current ?? new AudioContext()
      audioRef.current = context
      void context.resume().catch(() => {})
    }
    setState(previous => {
      const current = previous.experimentTwoPlanBTrial
      if (!current || current.trialId !== session.experimentTwoPlanBTrial?.trialId) return previous
      const started = { ...current, trialStartTimestamp: startedAtIsoRef.current, status: 'trial_started' as const }
      return { ...previous, experimentTwoPlanBTrial: started, experimentTwoPlanBTrials: previous.experimentTwoPlanBTrials.map(item => item.trialId === started.trialId ? started : item), activeFormal: previous.activeFormal ? { ...previous.activeFormal, status: '进行中', experimentTwoPlanBTrial: started } : null }
    })
  }

  function finish(now: number) {
    const current = trialRef.current
    if (!current || finishedRef.current) return
    finishedRef.current = true
    advanceSituation(current, current.params.durationSeconds, now, false)
    if (scanRef.current && !scanRef.current.ended) endScan(now)
    const scan = scanOutcomeRef.current
    const main = situationMetrics(current, scan?.triggeredAtMs ?? null, scan?.endedAtMs ?? null)
    const currentTrial = state.experimentTwoPlanBTrial ?? session.experimentTwoPlanBTrial
    const record: FormalRecord = {
      participantId: session.participantId, trialId: currentTrial?.trialId ?? '001', trialOrder: Number(currentTrial?.trialId ?? '1'), stage: 'two-plan-b', conditionId, intervention: direct ? 'S2' : 'S1', timeSensitivity: 'T2', support: '', status: '已完成', completedAt: new Date().toISOString(),
      mainTaskResult: `异常确认 ${main.correct}/${current.events.length}；误确认 ${main.wrong}；遗漏 ${main.missed}；正确率 ${Math.round(main.accuracy * 100)}%`,
      subTaskResult: scan ? `车辆捕获 ${scan.capturedCount}/${scan.vehicleTargetCount}；误选 ${scan.wrongCount}；错失 ${scan.missedCount}` : '未触发',
      attentionReturnResult: '无额外主任务支持', c1Radar: scan ?? undefined,
      experimentTwoSituationData: {
        experiment: 'Experiment2', plan: 'PlanB', conditionId, mainTaskType: 'situation_monitoring', mainTaskDemand: 'low', secondaryTaskType: 'T2', secondaryTimeSensitivity: 'low', interventionStrategy: direct ? 'direct_intervention' : 'crossmodal_guidance',
        clockOriginEpochMs: performance.timeOrigin, trialStartTimestamp: startedAtIsoRef.current, trialStartAtMs: startedAtRef.current!, trialEndAtMs: now, seed: current.seed, params: current.params,
        events: current.events.map(event => ({ ...event })), clicks: current.clicks.map(click => ({ ...click })), ...main,
        directInterventionTriggeredAt: direct ? scan?.triggeredAtMs ?? null : null,
        directInterventionVisibleAt: direct ? scan?.presentedAtMs ?? null : null,
        directInterventionEndedAt: direct ? scan?.endedAtMs ?? null : null,
      },
      stats: {
        mainAccuracy: main.accuracy, mainCorrect: main.correct, mainWrong: main.wrong, mainMissed: main.missed, selectionSeconds: null,
        subTriggered: scan ? 1 : 0, subCorrect: scan?.capturedCount ?? null, subWrong: scan?.wrongCount ?? null, subMissed: scan?.missedCount ?? null,
        subAccuracy: scan?.captureAccuracy ?? null, subMissRate: scan ? scan.missedCount / scan.vehicleTargetCount : null, subAverageResponseSeconds: null,
      },
    }
    record.stats = statsForRecord(record)
    setState(previous => {
      const completedTrial = previous.experimentTwoPlanBTrial ? { ...previous.experimentTwoPlanBTrial, status: 'completed' as const } : null
      return { ...previous, activeFormal: previous.activeFormal ? { ...previous.activeFormal, status: '已完成' } : null, experimentTwoPlanBTrial: completedTrial ?? previous.experimentTwoPlanBTrial, experimentTwoPlanBTrials: completedTrial ? previous.experimentTwoPlanBTrials.map(item => item.trialId === completedTrial.trialId ? completedTrial : item) : previous.experimentTwoPlanBTrials, formalRecords: upsertFormalRecord(previous.formalRecords, record) }
    })
    setTrial({ ...current }); setElapsed(current.params.durationSeconds); setPhase('completed'); setCueActive(false); setBorderCueActive(false)
    if (audioRef.current) { void audioRef.current.close().catch(() => {}); audioRef.current = null }
  }

  useEffect(() => {
    if (phase !== 'running' || paused) return
    let frame = 0, last = 0
    const tick = (now: number) => {
      if (!last) last = now
      const dt = Math.min((now - last) / 1000, .05); last = now
      const current = trialRef.current
      if (!current) return
      elapsedRef.current = Math.min(current.params.durationSeconds, elapsedRef.current + dt)
      const taskNow = startedAtRef.current! + elapsedRef.current * 1000
      if (!scanRef.current && elapsedRef.current >= triggerAtRef.current) startScan(taskNow, current.seed)
      const scan = scanRef.current
      if (scan && !scan.ended) {
        scan.elapsedSeconds = Math.min(scan.trial.params.durationSeconds, scan.elapsedSeconds + dt)
        updateScanWindows(scan, scan.elapsedSeconds, taskNow)
        setScanElapsed(scan.elapsedSeconds)
        if (scan.elapsedSeconds >= scan.trial.params.durationSeconds) endScan(taskNow)
      }
      advanceSituation(current, elapsedRef.current, taskNow, Boolean(scanRef.current && !scanRef.current.ended))
      if (now - lastPaintRef.current >= 100) { lastPaintRef.current = now; setTrial({ ...current }); setElapsed(elapsedRef.current) }
      if (elapsedRef.current >= current.params.durationSeconds) { finish(taskNow); return }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [phase, paused])

  function reset() {
    if (phase === 'completed') return
    trialRef.current = null; scanRef.current = null; scanOutcomeRef.current = null; elapsedRef.current = 0
    setTrial(null); setScanTrial(null); setElapsed(0); setScanElapsed(0); setPaused(false); setPhase('idle'); setCueActive(false); setBorderCueActive(false); setScanDone(false)
    setState(previous => {
      const current = previous.experimentTwoPlanBTrial
      if (!current) return previous
      const pending = { ...current, status: 'framework_started' as const }
      return { ...previous, experimentTwoPlanBTrial: pending, experimentTwoPlanBTrials: previous.experimentTwoPlanBTrials.map(item => item.trialId === pending.trialId ? pending : item), activeFormal: previous.activeFormal ? { ...previous.activeFormal, status: '待开始', experimentTwoPlanBTrial: pending } : null }
    })
  }

  function returnToConfig() {
    setState(previous => ({ ...previous, activeFormal: null }))
    navigate('/#experiment-two-plan-b')
  }

  const main = trial ? situationMetrics(trial, scanRef.current?.triggeredAtMs ?? null, scanOutcomeRef.current?.endedAtMs ?? null) : null
  const status = phase === 'completed' ? '已完成' : phase === 'idle' ? '待开始' : paused ? '已暂停' : '进行中'
  const vehicleProgress = phase === 'idle' ? 0 : Math.min(100, elapsed * A1_SITUATION_PARAMS.vehicleSpeedPercentPerSecond)
  const directActive = direct && Boolean(scanTrial && !scanDone)
  return <main className="n0-page situation-page">
    <header className="n0-page-header"><button className="n0-home-button" onClick={returnToConfig}>← 返回条件配置</button><div className="n0-frame-status"><div><span>被试编号</span><strong>{session.participantId}</strong></div><div><span>当前实验条件</span><strong>实验二 Plan B｜{conditionId}｜低注意需求 × 低时间敏感性 × {direct ? '视觉直接介入' : '跨模态注意引导'}</strong></div><div><span>实验状态</span><strong>{status} · {Math.max(0, A1_SITUATION_PARAMS.durationSeconds - elapsed).toFixed(0)}s</strong></div></div></header>
    <section className="n0-experiment-frame" aria-label="有人车协同态势监控与 UAV 次任务 16比9实验画布"><div className={'n0-workspace situation-workspace' + (direct ? ' c3-layout' : '') + (directActive ? ' c3-direct-active' : '')}>
      <section className="n0-main-region situation-main" aria-label="有人车协同态势持续监控主任务">
        <div className="situation-map"><div className="situation-section-head"><span>主任务 / 有人车协同态势图</span><strong>路线进度 {Math.round(vehicleProgress)}%</strong></div><div className="situation-map-field">
          <div className="situation-route"><span className="situation-route-passed" style={{ width: `${vehicleProgress}%` }} /><span className="situation-vehicle" style={{ left: `${vehicleProgress}%` }} aria-label="有人车当前位置">▰</span></div>
          {trial?.targets.map(target => { const reading = situationReading(trial, target, elapsed); const targetStatus = situationTargetStatus(trial, target.id); return <div key={target.id} className={`situation-map-target ${targetStatus}`} style={{ left: `${reading.x}%`, top: `${reading.y}%` }}><span className="situation-map-marker" aria-hidden="true" /><strong>{target.id}</strong><small>{targetStatus === 'pending' ? '待确认' : targetStatus === 'confirmed' ? '已确认' : '正常'}</small></div> })}
          {!trial && <div className="situation-map-empty">开始后显示有人车路线与 4 个监控目标</div>}
        </div></div>
        <div className="situation-monitor"><div className="situation-section-head"><span>目标持续监控</span><strong>异常阈值 ≥ {A1_SITUATION_PARAMS.anomalyThreshold} · 确认窗口 {A1_SITUATION_PARAMS.anomalyResponseWindowSeconds}s</strong></div><div className="situation-cards">{trial ? trial.targets.map(target => { const reading = situationReading(trial, target, elapsed); const targetStatus = situationTargetStatus(trial, target.id); return <article key={target.id} className={`situation-card ${targetStatus}`}><div className="situation-card-top"><strong>{target.id}</strong><span>{targetStatus === 'pending' ? '● 待确认' : targetStatus === 'confirmed' ? '✓ 已确认' : '◇ 正常'}</span></div><div className="situation-card-readings"><span>速度 <b>{reading.speed} km/h</b></span><span>距离 <b>{reading.distance} m</b></span><span>风险指数 <b>{reading.risk}</b></span></div><button type="button" disabled={phase !== 'running' || paused || targetStatus === 'confirmed'} onClick={() => confirmTarget(target.id)}>确认异常</button></article> }) : Array.from({ length: 4 }, (_, index) => <article key={index} className="situation-card idle"><div className="situation-card-top"><strong>T-{String(index + 1).padStart(2, '0')}</strong><span>待开始</span></div><div className="situation-card-readings"><span>速度 <b>—</b></span><span>距离 <b>—</b></span><span>风险指数 <b>—</b></span></div><button disabled>确认异常</button></article>)}</div></div>
      </section>
      <aside className={'n0-side-region situation-side' + (!directActive ? ' c1-guided-layout' : '') + (borderCueActive ? ' experiment-one-border-cue' : '')} style={borderCueActive ? { '--experiment-one-border-cue-duration': `${EXPERIMENT_ONE_BORDER_CUE_MS}ms` } as CSSProperties : undefined} aria-label="无人机状态与次任务工作区">
        {directActive ? <div className="c3-compact-uavs" aria-label="无人机简要状态">{['UAV-01', 'UAV-02', 'UAV-03'].map(id => <span key={id}><strong>{id}</strong> {id === 'UAV-02' ? '扫描任务' : '正常'}</span>)}</div> : <div className="c1-uav-overview" aria-label="UAV协同状态概览">{['UAV-01', 'UAV-02', 'UAV-03'].map(id => <div key={id} className={'c1-uav-summary' + (id === 'UAV-02' ? ' is-task-source' : '') + (id === 'UAV-02' && cueActive ? ' is-cued' : '')}><strong>{id}</strong><span><i aria-hidden="true" />{id === 'UAV-02' && scanTrial ? scanDone ? '扫描完成' : '动态扫描中' : '正常'}</span></div>)}</div>}
        {scanTrial && !scanDone ? <C1RadarCard trial={scanTrial} directPresentation={direct} guidedPresentation={!direct} intro={false} elapsed={scanElapsed} capturedIds={capturedIds} detectedIds={detectedIds} wrongCount={scanWrong} feedback={scanFeedback} paused={paused} onTargetClick={captureScanTarget} onIntroComplete={() => {}} /> : <div className="situation-uav-standby"><span>UAV-02 / 侦察工作区</span><strong>{scanDone ? '扫描任务已结束' : '等待次任务'}</strong><p>{scanDone ? `捕获 ${capturedIds.length} / ${C1_SCAN_DEFAULTS.vehicleCount} · 误选 ${scanWrong}` : '突发任务将在此区域显示。请持续监控左侧目标态势。'}</p></div>}
      </aside>
    </div></section>
    <div className="situation-status"><span>主任务 · {main ? `正确 ${main.correct} / 误确认 ${main.wrong} / 遗漏 ${main.missed}` : '等待开始'}</span><span>次任务 · {scanTrial ? scanDone ? '扫描完成' : `扫描中 ${Math.max(0, scanTrial.params.durationSeconds - scanElapsed).toFixed(1)}s` : '待触发'}</span><span>目标状态持续更新</span></div>
    <footer className="n0-frame-controls"><button className="button button-primary" disabled={phase !== 'idle'} onClick={start}>开始</button><button className="button button-secondary" disabled={phase !== 'running' || paused} onClick={() => setPaused(true)}>暂停</button><button className="button button-secondary" disabled={phase !== 'running' || !paused} onClick={() => setPaused(false)}>继续</button><button className="button button-secondary" disabled={phase === 'completed'} onClick={reset}>重置</button>{phase === 'completed' && <button className="button button-primary" onClick={() => navigate('/#results')}>查看结果</button>}</footer>
  </main>
}
