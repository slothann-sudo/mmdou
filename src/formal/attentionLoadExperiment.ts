export const attentionLoadConditions = [
  { id: 'S1-L1', strategy: '状态锚定', load: '低负荷', name: '状态锚定 × 低负荷', baseline: false },
  { id: 'S1-L2', strategy: '状态锚定', load: '中负荷', name: '状态锚定 × 中负荷', baseline: false },
  { id: 'S1-L3', strategy: '状态锚定', load: '高负荷', name: '状态锚定 × 高负荷', baseline: false },
  { id: 'S2-L1', strategy: '过程锚定', load: '低负荷', name: '过程锚定 × 低负荷', baseline: false },
  { id: 'S2-L2', strategy: '过程锚定', load: '中负荷', name: '过程锚定 × 中负荷', baseline: false },
  { id: 'S2-L3', strategy: '过程锚定', load: '高负荷', name: '过程锚定 × 高负荷', baseline: false },
  { id: 'B-L', strategy: '无支持', load: '低负荷', name: '无支持 × 低负荷', baseline: true },
  { id: 'B-M', strategy: '无支持', load: '中负荷', name: '无支持 × 中负荷', baseline: true },
  { id: 'B-H', strategy: '无支持', load: '高负荷', name: '无支持 × 高负荷', baseline: true },
] as const

export type AttentionLoadConditionId = typeof attentionLoadConditions[number]['id']

export function attentionLoadCondition(id: string | null | undefined) {
  return attentionLoadConditions.find(condition => condition.id === id)
}

// Only conditions with a completed flight trial are mapped here.
export const attentionLoadRunProfiles = {
  'B-L': { stateAnchor: false, stabilityLoad: 'low' },
  'B-M': { stateAnchor: false, stabilityLoad: 'medium' },
  'B-H': { stateAnchor: false, stabilityLoad: 'high' },
  'S1-L1': { stateAnchor: true, stabilityLoad: 'low' },
  'S1-L2': { stateAnchor: true, stabilityLoad: 'medium' },
  'S1-L3': { stateAnchor: true, stabilityLoad: 'high' },
  'S2-L1': { stateAnchor: false, processAnchor: true, stabilityLoad: 'low' },
  'S2-L2': { stateAnchor: false, processAnchor: true, stabilityLoad: 'medium' },
  'S2-L3': { stateAnchor: false, processAnchor: true, stabilityLoad: 'high' },
} as const

export function attentionLoadRunProfile(id: string | null | undefined) {
  return id && id in attentionLoadRunProfiles ? attentionLoadRunProfiles[id as keyof typeof attentionLoadRunProfiles] : null
}
