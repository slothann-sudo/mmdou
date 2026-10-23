import type { MotTargetState } from '../pretests/main/motEngine.ts'
import type { N3Context } from './n3Trial.ts'

export type PlanBConditionId = 'N1_S1' | 'N1_S2' | 'N2_S1' | 'N2_S2' | 'N3_S1' | 'N3_S2' | 'N0' | 'no_support_reference' | 'state_process_reference' | 'spatial_process_reference' | 'C0' | 'C1' | 'C2' | 'C3' | 'C4' | 'C5' | 'C6'
export type PlanBPreSupport = 'none' | 'state_identity' | 'process_history' | 'fixed_spatial_anchor'
export type PlanBReturnSupport = 'none' | 'state_identity' | 'process_history'
export type PlanBStage = 'none' | 'N1' | 'N2' | 'N3'
export type PlanBAnchorStrategy = 'none' | 'S1' | 'S2' | 'S1+S2'
export type PlanBReferenceType = 'none' | 'no_support' | 'spatial_process' | 'no_support_reference' | 'state_process_reference' | 'spatial_process_reference'
export type PlanBCondition = {
  id: PlanBConditionId; name: string; stage: PlanBStage; anchorStrategy: PlanBAnchorStrategy
  preTransferSupport: PlanBPreSupport; returnSupport: PlanBReturnSupport
  baselineType: 'none' | 'no_support' | 'additional_combination_reference'
  secondaryTaskMode: 'T1'; guidanceMode: 'S1_cross_modal'; detail: string
  referenceType?: PlanBReferenceType; implemented?: boolean; implementationNote?: string
}

export const PLAN_B_PRE_HISTORY_SECONDS = 3
export const PLAN_B_PRE_TRAIL_DISPLAY_SECONDS = 3
export const PLAN_B_TRAIL_SAMPLE_SECONDS = 1 / 30
export const PLAN_B_N3_S1_REACTIVATION_MS = 1500
export const PLAN_B_N1_S2_TRAIL = {
  historyDurationMs: 2500,
  visibleDurationMs: 1800,
  hiddenDurationMs: 600,
  fadeInDurationMs: 200,
  fadeOutDurationMs: 400,
  widthPx: 2,
  dashPattern: [6, 3],
  pulseEnabled: true,
  gradientEnabled: true,
  color: '#63d8ed',
  tailOpacity: 0.2,
  headOpacity: 0.86,
  glowWidthPx: 4,
  glowOpacity: 0.16,
  gradientSegments: 16,
} as const

export const PLAN_B_N1_S2_VISIBLE_SECONDS = PLAN_B_N1_S2_TRAIL.visibleDurationMs / 1000
export const PLAN_B_N1_S2_HIDDEN_SECONDS = PLAN_B_N1_S2_TRAIL.hiddenDurationMs / 1000
export const PLAN_B_N1_S2_HISTORY_SECONDS = PLAN_B_N1_S2_TRAIL.historyDurationMs / 1000

export function planBN1S2TrailOpacity(trackingSeconds: number) {
  const cycleMs = PLAN_B_N1_S2_TRAIL.visibleDurationMs + PLAN_B_N1_S2_TRAIL.hiddenDurationMs
  const phaseMs = (trackingSeconds * 1000) % cycleMs
  if (phaseMs >= PLAN_B_N1_S2_TRAIL.visibleDurationMs) return 0
  const fadeIn = Math.min(1, phaseMs / PLAN_B_N1_S2_TRAIL.fadeInDurationMs)
  const fadeOut = Math.min(1, (PLAN_B_N1_S2_TRAIL.visibleDurationMs - phaseMs) / PLAN_B_N1_S2_TRAIL.fadeOutDurationMs)
  const pulse = PLAN_B_N1_S2_TRAIL.pulseEnabled ? 0.94 + 0.06 * Math.sin(phaseMs / PLAN_B_N1_S2_TRAIL.visibleDurationMs * Math.PI * 4) : 1
  return Math.max(0, Math.min(fadeIn, fadeOut) * pulse)
}

export function isPlanBN1S2TrailVisible(trackingSeconds: number) {
  const cycleSeconds = PLAN_B_N1_S2_VISIBLE_SECONDS + PLAN_B_N1_S2_HIDDEN_SECONDS
  return trackingSeconds % cycleSeconds + 1e-9 < PLAN_B_N1_S2_VISIBLE_SECONDS
}

export const planBConditions: PlanBCondition[] = [
  { id: 'C0', name: '无支持基线', stage: 'none', anchorStrategy: 'none', preTransferSupport: 'none', returnSupport: 'none', baselineType: 'no_support', secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '无状态、过程或空间锚点。' },
  { id: 'C1', name: '迁移前 × 状态锚点', stage: 'N1', anchorStrategy: 'S1', preTransferSupport: 'state_identity', returnSupport: 'none', baselineType: 'none', secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '被试主动标记对象身份，标记随小球持续移动。' },
  { id: 'C2', name: '迁移前 × 过程锚点', stage: 'N1', anchorStrategy: 'S2', preTransferSupport: 'process_history', returnSupport: 'none', baselineType: 'none', secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '次任务出现时呈现此前最近三秒的真实运动轨迹。' },
  { id: 'C3', name: '回归期 × 过程锚点', stage: 'N2', anchorStrategy: 'S2', preTransferSupport: 'none', returnSupport: 'process_history', baselineType: 'none', secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '次任务期间记录真实路径，回归时展示并允许历史位置点击追踪。' },
  { id: 'C4', name: '迁移前＋回归期 × 过程锚点', stage: 'N3', anchorStrategy: 'S2', preTransferSupport: 'process_history', returnSupport: 'process_history', baselineType: 'none', secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '迁移前展示此前路径，回归时展示次任务期间的路径。' },
  { id: 'C5', name: '迁移前状态＋回归期过程', stage: 'N3', anchorStrategy: 'S1+S2', preTransferSupport: 'state_identity', returnSupport: 'process_history', baselineType: 'none', secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '持续对象身份标记与回归期真实运动轨迹组合。' },
  { id: 'C6', name: '迁移前空间＋回归期过程', stage: 'N3', anchorStrategy: 'S2', preTransferSupport: 'fixed_spatial_anchor', returnSupport: 'process_history', baselineType: 'additional_combination_reference', secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '被试保存固定空间位置，回归时结合真实运动轨迹；附加组合参照。' },
]

// The old C0–C6 definitions remain readable for results from earlier sessions.
// New selections use the stage × anchor configuration IDs below.
export const planBConfigurations: PlanBCondition[] = [
  { id: 'N1_S1', name: '迁移前状态锚点', stage: 'N1', anchorStrategy: 'S1', preTransferSupport: 'state_identity', returnSupport: 'none', baselineType: 'none', referenceType: 'none', implemented: true, secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '迁移前主动标记对象身份。' },
  { id: 'N1_S2', name: '迁移前过程锚点', stage: 'N1', anchorStrategy: 'S2', preTransferSupport: 'process_history', returnSupport: 'none', baselineType: 'none', referenceType: 'none', implemented: true, secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '迁移前显示已发生的运动轨迹。' },
  { id: 'N2_S1', name: '回归期状态锚点', stage: 'N2', anchorStrategy: 'S1', preTransferSupport: 'none', returnSupport: 'state_identity', baselineType: 'none', referenceType: 'none', implemented: true, secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '次任务结束后主动标记需要继续追踪的对象身份。' },
  { id: 'N2_S2', name: '回归期过程锚点', stage: 'N2', anchorStrategy: 'S2', preTransferSupport: 'none', returnSupport: 'process_history', baselineType: 'none', referenceType: 'none', implemented: true, secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '回归期显示次任务期间的真实路径。' },
  { id: 'N3_S1', name: '迁移前＋回归期状态锚点', stage: 'N3', anchorStrategy: 'S1', preTransferSupport: 'state_identity', returnSupport: 'state_identity', baselineType: 'none', referenceType: 'none', implemented: true, secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '迁移前主动标记，回归期短暂强调同一批标记并允许调整。' },
  { id: 'N3_S2', name: '迁移前＋回归期过程锚点', stage: 'N3', anchorStrategy: 'S2', preTransferSupport: 'process_history', returnSupport: 'process_history', baselineType: 'none', referenceType: 'none', implemented: true, secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '迁移前周期性显示短时尾迹，次任务触发后显示真实历史轨迹并支持回归期点击追踪。' },
  { id: 'no_support_reference', name: '无支持基线', stage: 'none', anchorStrategy: 'none', preTransferSupport: 'none', returnSupport: 'none', baselineType: 'no_support', referenceType: 'no_support_reference', implemented: true, secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '无额外标记或轨迹支持。' },
  { id: 'state_process_reference', name: '状态＋过程组合参照', stage: 'N3', anchorStrategy: 'S1+S2', preTransferSupport: 'state_identity', returnSupport: 'process_history', baselineType: 'additional_combination_reference', referenceType: 'state_process_reference', implemented: true, secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '迁移前主动标记对象身份，回归期沿真实运动路径追踪。' },
  { id: 'spatial_process_reference', name: '空间位置＋过程锚点', stage: 'N3', anchorStrategy: 'S2', preTransferSupport: 'fixed_spatial_anchor', returnSupport: 'process_history', baselineType: 'additional_combination_reference', referenceType: 'spatial_process_reference', implemented: true, secondaryTaskMode: 'T1', guidanceMode: 'S1_cross_modal', detail: '迁移前固定空间坐标，回归期真实运动路径。' },
]

const legacyN0Configuration: PlanBCondition = { ...planBConfigurations[6], id: 'N0', referenceType: 'no_support' }

export function planBCondition(id: string | undefined) {
  return planBConfigurations.find(condition => condition.id === id) ?? (id === 'N0' ? legacyN0Configuration : planBConditions.find(condition => condition.id === id) ?? null)
}

export function planBCombination(stage: Exclude<PlanBStage, 'none'>, anchor: 'S1' | 'S2') {
  return planBCondition(`${stage}_${anchor}`)
}

export function usesPlanBIntermittentPreTrail(conditionId: string | undefined) {
  return conditionId === 'N1_S2' || conditionId === 'N3_S2'
}

export function usesPlanBLiveReturnTrail(conditionId: string | undefined) {
  return conditionId === 'N2_S2' || conditionId === 'N3_S2' || conditionId === 'state_process_reference' || conditionId === 'spatial_process_reference'
}

export function isPlanBN2S1ReturnMarkerReady(conditionId: string | undefined, scanEnded: boolean) {
  return conditionId === 'N2_S1' && scanEnded
}

export type FixedSpatialAnchor = { x: number; y: number; spatialAnchorId: string; createdAtMs: number; clickedObjectId: number }
export type SpatialRegionAnchor = { spatialAnchorId: string; createdAtMs: number; x: number; y: number; width: number; height: number }
export type PlanBAction = { atMs: number; action: 'add' | 'remove' | 'reactivate'; objectId?: number; objectIds?: number[]; spatialAnchorId?: string; phase?: 'pre_transfer' | 'return'; returnModificationCount?: number; returnObjectIds?: number[]; x?: number; y?: number; width?: number; height?: number }
export type PlanBAnchorClick = { atMs: number; objectId: number }

type TimedPoint = { x: number; y: number; atSeconds: number }
export type RollingMotionHistory = { width: number; height: number; targets: { id: number; path: TimedPoint[] }[] }
export type PlanBN1S2Trail = { width: number; height: number; targets: { id: number; segments: { points: string; opacity: number; recent: boolean }[] }[] }

export function snapshotPlanBN1S2Trail(history: RollingMotionHistory, targets: MotTargetState[], atSeconds: number): PlanBN1S2Trail {
  const positions = new Map(targets.map(target => [target.id, target]))
  return {
    width: history.width, height: history.height,
    targets: history.targets.map(trace => {
      const path = trace.path.filter(point => point.atSeconds >= atSeconds - PLAN_B_N1_S2_HISTORY_SECONDS)
      const current = positions.get(trace.id)
      if (current && (!path.length || path.at(-1)!.atSeconds < atSeconds)) path.push({ x: current.x, y: current.y, atSeconds })
      const span = Math.max(path.at(-1)!.atSeconds - path[0].atSeconds, 0.001)
      const step = Math.max(1, Math.ceil((path.length - 1) / PLAN_B_N1_S2_TRAIL.gradientSegments))
      const segments = []
      for (let start = 0; start < path.length - 1; start += step) {
        const end = Math.min(path.length - 1, start + step)
        const age = ((path[start].atSeconds + path[end].atSeconds) / 2 - path[0].atSeconds) / span
        const opacity = PLAN_B_N1_S2_TRAIL.gradientEnabled
          ? PLAN_B_N1_S2_TRAIL.tailOpacity + (PLAN_B_N1_S2_TRAIL.headOpacity - PLAN_B_N1_S2_TRAIL.tailOpacity) * age
          : PLAN_B_N1_S2_TRAIL.headOpacity
        segments.push({ points: path.slice(start, end + 1).map(point => `${point.x},${point.y}`).join(' '), opacity, recent: age > 0.72 })
      }
      return { id: trace.id, segments }
    }),
  }
}

export function createRollingMotionHistory(targets: MotTargetState[], width: number, height: number): RollingMotionHistory {
  return { width, height, targets: targets.map(target => ({ id: target.id, path: [{ x: target.x, y: target.y, atSeconds: 0 }] })) }
}

export function appendRollingMotionHistory(history: RollingMotionHistory, targets: MotTargetState[], atSeconds: number, windowSeconds = PLAN_B_PRE_HISTORY_SECONDS) {
  const positions = new Map(targets.map(target => [target.id, target]))
  for (const trace of history.targets) {
    const target = positions.get(trace.id)
    if (!target) continue
    trace.path.push({ x: target.x, y: target.y, atSeconds })
    while (trace.path.length > 1 && trace.path[1].atSeconds < atSeconds - windowSeconds) trace.path.shift()
  }
}

export function snapshotPreTransferTrail(history: RollingMotionHistory, targets: MotTargetState[], atSeconds: number, windowSeconds = PLAN_B_PRE_HISTORY_SECONDS): N3Context {
  const positions = new Map(targets.map(target => [target.id, target]))
  return {
    width: history.width, height: history.height,
    targets: history.targets.map(trace => {
      const current = positions.get(trace.id)
      const path = trace.path.filter(point => point.atSeconds >= atSeconds - windowSeconds).map(({ x, y }) => ({ x, y }))
      if (current) path.push({ x: current.x, y: current.y })
      const first = path[0] ?? { x: current?.x ?? 0, y: current?.y ?? 0 }
      return { id: trace.id, x: first.x, y: first.y, path, end: null }
    }),
  }
}

export function toggleFixedSpatialAnchor(current: Map<number, FixedSpatialAnchor>, target: MotTargetState, limit = 4, createdAtMs = 0, spatialAnchorId = `${target.id}:${createdAtMs}`) {
  const next = new Map(current)
  if (next.has(target.id)) next.delete(target.id)
  else if (next.size < limit) next.set(target.id, { x: target.x, y: target.y, spatialAnchorId, createdAtMs, clickedObjectId: target.id + 1 })
  return next
}

export function createSpatialRegionAnchor(start: { x: number; y: number }, end: { x: number; y: number }, bounds: { width: number; height: number }, spatialAnchorId: string, createdAtMs: number): SpatialRegionAnchor | null {
  const clamp = (value: number, max: number) => Math.max(0, Math.min(value, max))
  const x1 = clamp(start.x, bounds.width), x2 = clamp(end.x, bounds.width)
  const y1 = clamp(start.y, bounds.height), y2 = clamp(end.y, bounds.height)
  const width = Math.abs(x2 - x1), height = Math.abs(y2 - y1)
  if (width < 6 || height < 6) return null
  return { spatialAnchorId, createdAtMs, x: Math.min(x1, x2), y: Math.min(y1, y2), width, height }
}
