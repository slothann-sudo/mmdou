// Shared B-L/B-M/B-H main-task parameters. UAV stability-control parameters live in uavStabilityTrial.
export const ATTENTION_LOAD_LOW = {
  loadLevel: 'low',
  motSpeedMultiplier: .59,
  initialZoneMarginPx: 18,
  zoneHitPaddingPx: 3,
  ballHitPaddingPx: 9,
  guardRemovalDurationSeconds: .6,
  postUavMotDurationSeconds: 3,
  trackingSeconds: 38,
  triggerEarliestSeconds: 8,
  triggerLatestSeconds: 11,
} as const

function fraction(seed: number, salt: number) {
  return ((Math.imul(seed ^ salt, 1664525) + 1013904223) >>> 0) / 4294967296
}

export function attentionLoadLowTriggerAt(seed: number) {
  return ATTENTION_LOAD_LOW.triggerEarliestSeconds + fraction(seed, 0x36a7f) * (ATTENTION_LOAD_LOW.triggerLatestSeconds - ATTENTION_LOAD_LOW.triggerEarliestSeconds)
}

export function attentionLoadLowSelectionAt(scanEndedTrackingSeconds: number) {
  return scanEndedTrackingSeconds + ATTENTION_LOAD_LOW.postUavMotDurationSeconds
}

export type AttentionLoadProbe = {
  targetObjectIds: number[]
  scheduledScanSeconds: number
  startedScanSeconds: number
  startedAtMs: number
  endedAtMs: number | null
  selectedObjectIds: number[]
  clicks: { objectId: number; atMs: number; action: 'select' | 'remove' }[]
  correctCount: number
  wrongCount: number
  missedCount: number
  targetMissedCount: number
  reactionSeconds: number | null
  timedOut: boolean
  uavClicksBefore: number
  uavClicksDuring: number
  uavClicksAfter: number
}
