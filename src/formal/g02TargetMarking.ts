export const G02_MARK_LIMIT = 4

export type G02MarkEvent = {
  eventType: 'mark' | 'unmark'
  atMs: number
  ballId: number
  x: number
  y: number
  markedBefore: boolean
  markedAfter: boolean
}

export function toggleG02Mark(ids: readonly number[], id: number, availableIds: readonly number[]) {
  if (!availableIds.includes(id)) return ids
  if (ids.includes(id)) return ids.filter(value => value !== id)
  if (ids.length >= G02_MARK_LIMIT) return ids
  return [...ids, id]
}

export function scoreG02Marks(ids: readonly number[], targetIds: readonly number[]) {
  const targetSet = new Set(targetIds)
  const correctMarkedCount = ids.filter(id => targetSet.has(id)).length
  return {
    correctMarkedCount,
    incorrectMarkedCount: ids.length - correctMarkedCount,
    markingAccuracy: ids.length ? correctMarkedCount / ids.length * 100 : null,
  }
}
