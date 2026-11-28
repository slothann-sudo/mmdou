import type { ReactNode } from 'react'
import type { MotTargetState } from '../pretests/main/motEngine'

export const DUAL_ANCHOR_EXPERIMENT_ID = 'dual-anchor-cognitive-support' as const

// Applies only to this experiment's four high-load UAV conditions.
export const DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT = {
  probability: 0.15,
  multiplier: 1.30,
  speedMultiplier: 1.25,
  maximumCorridorFraction: 0.78,
} as const

export type TargetAnchorRenderer = (context: { targets: readonly MotTargetState[]; active: boolean }) => ReactNode
export type TargetAnchorConfig = {
  enabled: boolean
  activation: 'uav-trigger'
  ending: 'trial-end'
  renderer: TargetAnchorRenderer | null
}

// The target-anchor renderer is deliberately unset until its visual treatment is approved.
export const targetAnchorConfig: TargetAnchorConfig = {
  enabled: true,
  activation: 'uav-trigger',
  ending: 'trial-end',
  renderer: null,
}

const definitions = [
  ['G01', '无支持', 'none', false, false, 'low'],
  ['G02', '目标锚点', 'target', true, false, 'low'],
  ['G03', '事件锚点', 'event', false, true, 'low'],
  ['G04', '双锚点联合支持', 'dual', true, true, 'low'],
  ['G05', '无支持', 'none', false, false, 'high'],
  ['G06', '目标锚点', 'target', true, false, 'high'],
  ['G07', '事件锚点', 'event', false, true, 'high'],
  ['G08', '双锚点联合支持', 'dual', true, true, 'high'],
] as const

export const dualAnchorConditions = definitions.map(([id, label, supportStrategy, targetAnchor, eventAnchor, uavLoad]) => ({
  experimentId: DUAL_ANCHOR_EXPERIMENT_ID,
  id, label, supportStrategy, targetAnchor, eventAnchor, uavLoad,
  displayName: `${label} × ${uavLoad === 'low' ? '低' : '高'}负荷`,
  reusedTaskCondition: uavLoad === 'low' ? 'B-L' as const : 'B-H' as const,
  eventAnchorScope: eventAnchor ? 'mot-running' as const : 'uav-active' as const,
}))

export type DualAnchorConditionId = typeof dualAnchorConditions[number]['id']
export const dualAnchorBOrder = ['G03', 'G06', 'G08', 'G01', 'G07', 'G04', 'G02', 'G05'] as const satisfies readonly DualAnchorConditionId[]

export function dualAnchorCondition(id: string | null | undefined) {
  return dualAnchorConditions.find(condition => condition.id === id) ?? null
}
