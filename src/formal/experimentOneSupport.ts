export const experimentOneConditions = [
  { id: 'N0', name: '无支持', detail: '次任务出现、处理和完成后，不提供额外支持。', marking: false, trajectory: false },
  { id: 'N1', name: '注意迁移前支持', detail: '次任务出现后，可主动标记需要追踪的目标。', marking: true, trajectory: false },
  { id: 'N2', name: '注意回归期支持', detail: '次任务结束后，显示历史位置与运动轨迹。', marking: false, trajectory: true },
  { id: 'N3', name: '注意迁移前＋注意回归期组合支持', detail: '迁移前主动标记，回归时显示运动轨迹。', marking: true, trajectory: true },
] as const

export type ExperimentOneConditionId = typeof experimentOneConditions[number]['id']

export function experimentOneSupport(id: string) {
  return experimentOneConditions.find(condition => condition.id === id) ?? experimentOneConditions[0]
}
