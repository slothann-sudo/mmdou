import type { CSSProperties, RefObject } from 'react'
import { stabilityCorridorPositionPercent, stabilityPositionLabel, stabilityReading, stabilityTimeDisplay, UAV_STABILITY_LOW, type StabilityTrial } from './uavStabilityTrial'

type UavInfo = { id: string; battery: number; signal: string; status: string; task: string; sensor: string; link: string }

function DroneIcon() {
  return <svg className="uav-stability-icon" viewBox="0 0 64 48" aria-hidden="true">
    <path d="M32 12v25M22 23h20M18 13l28 20M46 13 18 33"/><circle cx="32" cy="24" r="6"/>
    <circle cx="15" cy="12" r="4"/><circle cx="49" cy="12" r="4"/><circle cx="15" cy="35" r="4"/><circle cx="49" cy="35" r="4"/>
  </svg>
}

export function UavStabilityCard({ trial, paused, uavs, droneRef, deviationGlow = true, reducedRiskGlow = false }: { trial: StabilityTrial; paused: boolean; deviationGlow?: boolean; reducedRiskGlow?: boolean; uavs: readonly UavInfo[]; droneRef?: RefObject<HTMLDivElement | null> }) {
  const active = trial.phase === 'disturbance'
  const recovering = trial.phase === 'recovered' && Math.abs(trial.deviation) > .02
  const controlVisible = active || recovering
  const time = stabilityTimeDisplay(trial)
  const safeWidth = UAV_STABILITY_LOW.safeHalfWidth / UAV_STABILITY_LOW.corridorHalfWidth * 100
  const dangerWidth = UAV_STABILITY_LOW.dangerHalfWidth / UAV_STABILITY_LOW.corridorHalfWidth * 100
  const reading = stabilityReading(trial)
  const position = stabilityCorridorPositionPercent(trial.deviation)
  const warningSideWidth = (dangerWidth - safeWidth) / 2
  const dangerSideWidth = (100 - dangerWidth) / 2
  const offset = Math.abs(trial.deviation)
  const clamp = (value: number) => Math.max(0, Math.min(1, value))
  const safeCenterLimit = UAV_STABILITY_LOW.safeHalfWidth - reading.bodyHalfWidth
  const dangerCenterLimit = UAV_STABILITY_LOW.dangerHalfWidth - reading.bodyHalfWidth
  const warningProgress = clamp((offset - safeCenterLimit) / Math.max(.001, dangerCenterLimit - safeCenterLimit))
  const safeHighlight = reducedRiskGlow ? .18 : reading.state === 'SAFE' ? 1 : .15
  const mildHighlight = reading.state === 'WARNING' ? .55 + .45 * warningProgress : 0
  const dangerHighlight = reading.state === 'DANGER' ? .8 + .2 * clamp((offset - dangerCenterLimit) / (UAV_STABILITY_LOW.corridorHalfWidth - UAV_STABILITY_LOW.dangerHalfWidth)) : 0
  const boundaryStrength = reading.state === 'DANGER' ? .55 + .45 * clamp((offset - dangerCenterLimit) / (UAV_STABILITY_LOW.corridorHalfWidth - UAV_STABILITY_LOW.dangerHalfWidth)) : 0
  const glowState = reading.state === 'DANGER' ? ' is-offset is-high-risk' : reading.state === 'WARNING' ? ' is-offset' : ''
  const riskOpacity = reducedRiskGlow ? .18 : 1
  const offsetStart = Math.min(50, position)
  const offsetWidth = Math.abs(position - 50)
  const flightProgress = clamp(time.progressPercent / 100)
  const corridorStyle = { '--uav-flight-y': `${78 - 56 * flightProgress}%` } as CSSProperties
  return <div className={'uav-stability-card' + (controlVisible ? ' is-control-active' : '') + (recovering ? ' is-recovering' : '') + (paused ? ' is-paused' : '')} aria-label="无人机状态与航线稳定控制">
    {uavs.map(uav => <section key={uav.id} className={'uav-stability-unit' + (uav.id === 'UAV-02' ? ' is-source' : '')} aria-label={`${uav.id} 状态`}>
      <div className="uav-stability-unit-top"><strong>{uav.id}</strong><span>{uav.id === 'UAV-02' && active ? '人工接管中' : uav.id === 'UAV-02' && recovering ? '自动恢复中' : uav.status}</span></div>
      <div className="uav-stability-unit-facts"><div><span>电量</span><strong>{uav.battery}%</strong></div><div><span>信号</span><strong>{uav.signal}</strong></div><div><span>任务</span><strong>{uav.id === 'UAV-02' && trial.phase === 'recovered' ? '航线正常' : uav.task}</strong></div><div><span>传感器</span><strong>{uav.sensor}</strong></div><div><span>链路</span><strong>{uav.link}</strong></div></div>
      <div className="uav-stability-battery" aria-hidden="true"><i style={{ width: `${uav.battery}%` }}/></div>
      {uav.id === 'UAV-02' && <div className="uav-stability-expanded" aria-hidden={!controlVisible}>
        <div className="uav-stability-head"><strong>UAV-02｜航线稳定控制</strong><p>扰动期间请保持无人机处于安全航道内</p></div>
        <div className="uav-stability-progress"><div><span>{paused ? '已暂停' : recovering ? '自动恢复中' : '稳定控制中'}</span><strong>剩余时间 {time.remainingLabel}s</strong></div><div className="uav-stability-progress-track"><i style={{ width: `${time.progressPercent}%` }}/></div></div>
        <div className="uav-stability-flight-area"><div className={'uav-stability-corridor' + (reducedRiskGlow ? ' has-reduced-risk-glow' : '')} style={corridorStyle}>
          <div className="uav-stability-danger-band" style={{ left: 0, width: '100%' }}/>
          <div className="uav-stability-mild-band" style={{ left: `${(100 - dangerWidth) / 2}%`, width: `${dangerWidth}%` }}/>
          <div className="uav-stability-safe-band" style={{ left: `${(100 - safeWidth) / 2}%`, width: `${safeWidth}%` }}/>
          <div className="uav-stability-centerline"/>
          <div className="uav-stability-flow" aria-hidden="true"/>
          <div className="uav-stability-center-reference" aria-hidden="true"/>
          <div className="uav-stability-offset-span" aria-hidden="true" style={{ left: `${offsetStart}%`, width: `${offsetWidth}%`, opacity: Math.min(1, offsetWidth / 8) }}/>
          <div className="uav-stability-zone-highlight is-safe" aria-hidden="true" style={{ left: `${(100 - safeWidth) / 2}%`, width: `${safeWidth}%`, opacity: safeHighlight }}/>
          <div className="uav-stability-zone-highlight is-mild" aria-hidden="true" style={{ left: `${(100 - dangerWidth) / 2}%`, width: `${warningSideWidth}%`, opacity: reading.direction === 'LEFT' ? mildHighlight * riskOpacity : 0 }}/>
          <div className="uav-stability-zone-highlight is-mild" aria-hidden="true" style={{ left: `${(100 + safeWidth) / 2}%`, width: `${warningSideWidth}%`, opacity: reading.direction === 'RIGHT' ? mildHighlight * riskOpacity : 0 }}/>
          <div className="uav-stability-zone-highlight is-danger" aria-hidden="true" style={{ left: 0, width: `${dangerSideWidth}%`, opacity: reading.direction === 'LEFT' ? dangerHighlight * riskOpacity : 0 }}/>
          <div className="uav-stability-zone-highlight is-danger" aria-hidden="true" style={{ right: 0, width: `${dangerSideWidth}%`, opacity: reading.direction === 'RIGHT' ? dangerHighlight * riskOpacity : 0 }}/>
          <div className="uav-stability-edge-alert is-left" style={{ opacity: reading.direction === 'LEFT' && !reducedRiskGlow ? boundaryStrength : 0 }}/>
          <div className="uav-stability-edge-alert is-right" style={{ opacity: reading.direction === 'RIGHT' && !reducedRiskGlow ? boundaryStrength : 0 }}/>
          <div className={'uav-stability-drone' + (deviationGlow ? glowState : '')} ref={droneRef} style={{ left: `${position}%` }}><DroneIcon/></div>
        </div></div>
        <div className="uav-stability-bottom"><span role="status">{stabilityPositionLabel(trial)}</span><div className="uav-stability-keys"><span><kbd>A</kbd> 左修正</span><span><kbd>D</kbd> 右修正</span></div></div>
      </div>}
    </section>)}
  </div>
}
