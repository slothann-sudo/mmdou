export const continuityRevisitConditions = [
  { id: 'G01', continuitySupport: '无支持', revisitGuidance: '无引导', secondaryLoad: '低', displayName: '无支持 × 无引导 × 低负荷' },
  { id: 'G02', continuitySupport: '身份锚点', revisitGuidance: '纯视觉', secondaryLoad: '低', displayName: '身份锚点 × 纯视觉 × 低负荷' },
  { id: 'G03', continuitySupport: '身份锚点', revisitGuidance: '视听联合', secondaryLoad: '低', displayName: '身份锚点 × 视听联合 × 低负荷' },
  { id: 'G04', continuitySupport: '过程锚点', revisitGuidance: '纯视觉', secondaryLoad: '低', displayName: '过程锚点 × 纯视觉 × 低负荷' },
  { id: 'G05', continuitySupport: '过程锚点', revisitGuidance: '视听联合', secondaryLoad: '低', displayName: '过程锚点 × 视听联合 × 低负荷' },
  { id: 'G06', continuitySupport: '无支持', revisitGuidance: '无引导', secondaryLoad: '高', displayName: '无支持 × 无引导 × 高负荷' },
  { id: 'G07', continuitySupport: '身份锚点', revisitGuidance: '纯视觉', secondaryLoad: '高', displayName: '身份锚点 × 纯视觉引导 × 高负荷' },
  { id: 'G08', continuitySupport: '身份锚点', revisitGuidance: '视听联合', secondaryLoad: '高', displayName: '身份锚点 × 视听联合 × 高负荷' },
  { id: 'G09', continuitySupport: '过程锚点', revisitGuidance: '纯视觉', secondaryLoad: '高', displayName: '过程锚点 × 纯视觉引导 × 高负荷' },
  { id: 'G10', continuitySupport: '过程锚点', revisitGuidance: '视听联合', secondaryLoad: '高', displayName: '过程锚点 × 视听联合 × 高负荷' },
] as const

export type ContinuityRevisitConditionId = typeof continuityRevisitConditions[number]['id']

export function continuityRevisitCondition(id: ContinuityRevisitConditionId | null) {
  return continuityRevisitConditions.find(condition => condition.id === id) ?? null
}

// Reuse the completed task mechanics without inheriting their support strategies or record IDs.
export const continuityRevisitRunProfiles = {
  G01: { conditionId: 'G01', continuitySupport: 'none', revisitGuidance: 'none', secondaryLoad: 'low', reusedTaskCondition: 'B-L' },
  G02: { conditionId: 'G02', continuitySupport: 'identity', revisitGuidance: 'visual', secondaryLoad: 'low', reusedTaskCondition: 'B-L' },
  G04: { conditionId: 'G04', continuitySupport: 'process', revisitGuidance: 'visual', secondaryLoad: 'low', reusedTaskCondition: 'B-L' },
  G06: { conditionId: 'G06', continuitySupport: 'none', revisitGuidance: 'none', secondaryLoad: 'high', reusedTaskCondition: 'B-H' },
  G07: { conditionId: 'G07', continuitySupport: 'identity', revisitGuidance: 'visual', secondaryLoad: 'high', reusedTaskCondition: 'B-H' },
  G09: { conditionId: 'G09', continuitySupport: 'process', revisitGuidance: 'visual', secondaryLoad: 'high', reusedTaskCondition: 'B-H' },
} as const

export function continuityRevisitRunProfile(id: string | null | undefined) {
  return id && id in continuityRevisitRunProfiles ? continuityRevisitRunProfiles[id as keyof typeof continuityRevisitRunProfiles] : null
}
