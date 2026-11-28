import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { UavStabilityCard } from '../formal/UavStabilityCard'
import { advanceStabilityTo, pauseStabilityClock, pressStabilityKey, resumeStabilityClock, stabilityResult, stabilityTimeDisplay, startStabilityDisturbance } from '../formal/uavStabilityTrial'
import { createPracticeUavTrial, practiceUavDuration } from './practiceUav'

const flow = '/pretest/dual-anchor'
const aircraft = [{ id: 'UAV-02', battery: 64, signal: '良好', status: '执行中', task: '区域搜索', sensor: '可见光', link: '正常' }] as const

function timeLabel(seconds: number) {
  return '00:' + String(Math.ceil(seconds)).padStart(2, '0')
}

export function PracticeUavPage() {
  const runtime = useRef<ReturnType<typeof createPracticeUavTrial> | null>(null)
  const [trial, setTrial] = useState<ReturnType<typeof createPracticeUavTrial> | null>(null)
  const paused = trial?.pausedAtMs != null
  const active = trial?.phase === 'disturbance'
  const result = trial?.phase === 'recovered' ? stabilityResult(trial) : null

  useEffect(() => { window.scrollTo(0, 0) }, [])

  useEffect(() => {
    if (!active || paused) return
    let frame = 0
    function tick(now: number) {
      const current = runtime.current
      if (!current || current.pausedAtMs !== null || current.phase !== 'disturbance') return
      advanceStabilityTo(current, now)
      setTrial({ ...current })
      if (current.phase === 'disturbance') frame = requestAnimationFrame(tick)
    }
    function handleKey(event: KeyboardEvent) {
      const key = event.key.toUpperCase()
      if (key !== 'A' && key !== 'D') return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, [contenteditable="true"]')) return
      const current = runtime.current
      if (!current || current.phase !== 'disturbance' || current.pausedAtMs !== null) return
      event.preventDefault()
      if (event.repeat) return
      const now = performance.now()
      advanceStabilityTo(current, now)
      pressStabilityKey(current, key, now)
      setTrial({ ...current })
    }
    frame = requestAnimationFrame(tick)
    window.addEventListener('keydown', handleKey)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', handleKey)
    }
  }, [active, paused])

  function start() {
    if (runtime.current) return
    const current = createPracticeUavTrial()
    startStabilityDisturbance(current, performance.now())
    runtime.current = current
    setTrial({ ...current })
  }

  function pause() {
    const current = runtime.current
    if (!current || current.phase !== 'disturbance' || current.pausedAtMs !== null) return
    const now = performance.now()
    advanceStabilityTo(current, now)
    pauseStabilityClock(current, now)
    setTrial({ ...current })
  }

  function resume() {
    const current = runtime.current
    if (!current || current.pausedAtMs === null) return
    resumeStabilityClock(current, performance.now())
    setTrial({ ...current })
  }

  function reset() {
    runtime.current = null
    setTrial(null)
  }

  return <main className="page dual-pretest-page practice-mot-page practice-uav-page">
    <header className="dual-pretest-header">
      <h1>X.3.2 次任务熟悉</h1>
      <Link className="back-link" to={flow + '#dual-pretest-flow-heading'}>← 返回预实验流程</Link>
    </header>
    {result ? <section className="block practice-mot-panel" aria-live="polite">
      <h2>次任务熟悉练习完成</h2>
      <p>你已完成本轮 UAV 航线控制练习。</p>
      <dl><div><dt>安全航道保持率</dt><dd>{result.safeLaneRate === null ? 'N/A' : result.safeLaneRate.toFixed(1) + '%'}</dd></div>
        <div><dt>A/D 按键次数</dt><dd>{result.totalPressCount} 次</dd></div></dl>
      <div className="practice-mot-actions">
        <button className="button button-primary" onClick={reset}>重新练习</button>
        <Link className="back-link" to={flow + '#dual-pretest-flow-heading'}>返回预实验流程</Link>
        <Link className="back-link" to={flow + '/dual'}>进入 03 双任务熟悉</Link>
      </div>
    </section> : !trial ? <section className="block practice-mot-panel">
      <h2>练习说明</h2>
      <p>无人机会受扰动逐渐向左或向右偏移。请观察无人机位置，按 A 向左修正，按 D 向右修正。</p>
      <p>尽量保持在中央绿色安全航道。橙色表示偏离，红色表示偏离更严重。</p>
      <span>练习剩余时间：{timeLabel(practiceUavDuration)}</span>
      <button className="button button-primary" onClick={start}>开始练习</button>
    </section> : <div className="practice-uav-console">
      <div className="practice-mot-status" role="status">
        <span>{paused ? '已暂停 · ' : ''}当前阶段：UAV 航线控制</span>
        <span className="practice-mot-countdown">练习剩余时间：{timeLabel(stabilityTimeDisplay(trial).remainingSeconds)}</span>
      </div>
      <div className="practice-uav-card">
        <UavStabilityCard trial={trial} paused={paused} uavs={aircraft} deviationGlow={false} reducedRiskGlow />
      </div>
      <footer className="n0-frame-controls practice-mot-actions">
        <button className="button button-primary" disabled>开始</button>
        <button className="button button-secondary" disabled={paused} onClick={pause}>暂停</button>
        <button className="button button-secondary" disabled={!paused} onClick={resume}>继续</button>
        <button className="button button-secondary" onClick={reset}>重置</button>
      </footer>
    </div>}
  </main>
}
