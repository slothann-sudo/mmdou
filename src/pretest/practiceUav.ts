import { createStabilityTrial, UAV_STABILITY_LOW } from '../formal/uavStabilityTrial.ts'

export const practiceUavDuration = UAV_STABILITY_LOW.disturbanceDurationSeconds

// Same low-load strength, duration and speed as the formal drift profile.
const driftDuration = 3.552
const practiceWindows = [
  { eventId: 1, startSeconds: 1.5, direction: 1 },
  { eventId: 2, startSeconds: 7.1, direction: -1 },
  { eventId: 3, startSeconds: 13.4, direction: 1 },
] as const

const dualPracticeWindows = [
  { eventId: 1, startSeconds: 1.1, direction: 1 },
  { eventId: 2, startSeconds: 6.1, direction: -1 },
  { eventId: 3, startSeconds: 11.2, direction: 1 },
] as const

export function createPracticeUavTrial(mode: 'solo' | 'dual' = 'solo') {
  const trial = createStabilityTrial(0, 'low')
  trial.fixedDriftScript = true
  if (mode === 'dual') trial.practiceDurationSeconds = 17
  const windows = mode === 'dual' ? dualPracticeWindows : practiceWindows
  trial.driftWindows = windows.map(event => ({
    ...event,
    endSeconds: Number((event.startSeconds + driftDuration).toFixed(3)),
    strength: .973,
    speedMultiplier: 1,
  }))
  return trial
}
