// Shared B-L/B-M/B-H flight parameters; adjust after the pretest.
export const UAV_STABILITY_LOW = {
  disturbanceDurationSeconds: 20,
  automaticRecoverySeconds: 0,
  corridorHalfWidth: 1,
  safeHalfWidth: .3,
  mildHalfWidth: .55,
  dangerHalfWidth: .82,
  driftAcceleration: .3,
  correctionImpulse: .4,
  correctionPositionStep: .09,
  minimumCorrectionSpeed: .13,
  velocityDamping: 1.2,
  maximumSpeed: .4,
  stableCenteringAcceleration: .17,
  automaticReturnSpeed: .8,
  optionalSecondDriftChance: .25,
  // Visible rotor span: (44.5 / 64) of the rendered 58px SVG, including stroke.
  droneVisualWidthPx: 40.4,
  referenceCorridorWidthPx: 250,
} as const

// Flight physics and controls remain shared; B-H also biases successive drift directions to alternate.
export const UAV_STABILITY_MEDIUM = {
  firstStartSeconds: [1.8, 2.9],
  secondStartSeconds: [7.3, 8.6],
  thirdStartSeconds: [13.2, 14.5],
  driftDurationSeconds: [2.8, 3.4],
} as const

// Randomized stable protection after a return to SAFE; B-H keeps its existing schedule.
export const UAV_STABILITY_STABLE_INTERVAL = {
  lowSeconds: [6, 8],
  mediumSeconds: [3, 4],
} as const

export const UAV_STABILITY_HIGH = {
  firstStartSeconds: [1.3, 1.7],
  secondStartSeconds: [5.0, 5.4],
  thirdStartSeconds: [8.7, 9.1],
  fourthStartSeconds: [12.4, 12.8],
  fifthStartSeconds: [16.1, 16.5],
  driftDurationSeconds: [3.0, 3.15],
  directionSwitchProbability: .8,
  maximumSameDirectionRun: 2,
} as const

export type StabilityDeviationEnhancement = {
  probability: number
  multiplier: number
  speedMultiplier: number
  maximumCorridorFraction: number
}

export type StabilityLoad = 'low' | 'medium' | 'high'

export type StabilityKey = 'A' | 'D'
export type StabilityPress = { key: StabilityKey; atMs: number; disturbanceSeconds: number; deviation: number }
export type StabilityDriftWindow = { startSeconds: number; endSeconds: number; direction: -1 | 1; strength: number; eventId?: number; triggeredAtMs?: number; endedAtMs?: number; deviationType?: 'normal' | 'enhanced'; baseDriftStrength?: number; actualDriftStrength?: number; isEnhancedDeviation?: boolean; enhancementMultiplier?: number; speedMultiplier?: number; baseSpeedLimit?: number; actualSpeedLimit?: number; observedPeakDeviation?: number; observedPeakSpeed?: number }
export type StabilityZone = 'green' | 'orange' | 'red'
export type StabilityState = 'SAFE' | 'WARNING' | 'DANGER'
export type StabilityDirection = 'LEFT' | 'NONE' | 'RIGHT'
export type StabilityPositionSample = { atMs: number; disturbanceSeconds: number; deviation: number; zone: StabilityZone; direction: 'left' | 'center' | 'right'; uavCenterX: number; uavLeft: number; uavRight: number; currentState: StabilityState; currentDeviationDirection: StabilityDirection }
export type StabilityZoneTransition = { atMs: number; from: StabilityZone; to: StabilityZone; deviation: number }
export type StabilityBoundaryEvent = { leftGreenAtMs: number; direction: 'left' | 'right'; correctKey: StabilityKey; returnedGreenAtMs: number | null; firstCorrectKeyAtMs: number | null; reactionTimeSeconds: number | null }
export type StabilityTrial = {
  loadLevel: StabilityLoad
  fixedDriftScript?: boolean
  durationSeconds?: number
  fixedCorridorLimit?: number
  practiceDurationSeconds?: number
  phase: 'automatic' | 'disturbance' | 'recovered'
  startedAtMs: number | null
  endedAtMs: number | null
  pausedAtMs: number | null
  pausedDurationMs: number
  elapsedSeconds: number
  deviation: number
  velocity: number
  driftWindows: StabilityDriftWindow[]
  deviationEnhancement?: StabilityDeviationEnhancement
  enhancedRecoveryActive?: boolean
  activeDriftWindowIndex: number
  nextDriftWindowIndex: number
  nextEligibleDriftSeconds: number
  stableCooldownSeconds: number[]
  corridorWidthPx: number
  insideCorridorSeconds: number
  insideSafeSeconds: number
  warningSeconds: number
  redSeconds: number
  absoluteDeviationSeconds: number
  normalizedDeviationSeconds: number
  maximumDeviation: number
  boundaryCrossings: number
  outOfBoundsSeconds: number
  outside: boolean
  presses: StabilityPress[]
  zone: StabilityZone
  positions: StabilityPositionSample[]
  zoneTransitions: StabilityZoneTransition[]
  boundaryEvents: StabilityBoundaryEvent[]
}

export function stabilityReading(trial: StabilityTrial) {
  // The SVG's visible rotor span is narrower than its 58px element box.
  const bodyHalfWidth = UAV_STABILITY_LOW.droneVisualWidthPx / trial.corridorWidthPx * UAV_STABILITY_LOW.corridorHalfWidth
  const uavLeft = trial.deviation - bodyHalfWidth
  const uavRight = trial.deviation + bodyHalfWidth
  const state: StabilityState = uavLeft >= -UAV_STABILITY_LOW.safeHalfWidth && uavRight <= UAV_STABILITY_LOW.safeHalfWidth ? 'SAFE'
    : uavLeft < -UAV_STABILITY_LOW.dangerHalfWidth || uavRight > UAV_STABILITY_LOW.dangerHalfWidth ? 'DANGER' : 'WARNING'
  const zone: StabilityZone = state === 'SAFE' ? 'green' : state === 'DANGER' ? 'red' : 'orange'
  const direction: StabilityDirection = trial.deviation < 0 ? 'LEFT' : trial.deviation > 0 ? 'RIGHT' : 'NONE'
  return { uavCenterX: trial.deviation, uavLeft, uavRight, bodyHalfWidth, state, zone, direction }
}

export function setStabilityCorridorWidth(trial: StabilityTrial, widthPx: number, atMs: number) {
  if (!Number.isFinite(widthPx) || widthPx <= 0 || Math.abs(trial.corridorWidthPx - widthPx) < .5) return
  trial.corridorWidthPx = widthPx
  if (trial.phase === 'disturbance') recordStabilityPosition(trial, atMs)
}

function recordStabilityPosition(trial: StabilityTrial, atMs: number) {
  const reading = stabilityReading(trial)
  const { zone } = reading
  if (zone !== trial.zone) {
    trial.zoneTransitions.push({ atMs, from: trial.zone, to: zone, deviation: trial.deviation })
    if (trial.zone === 'green') {
      trial.boundaryEvents.push({ leftGreenAtMs: atMs, direction: trial.deviation < 0 ? 'left' : 'right',
        correctKey: trial.deviation < 0 ? 'D' : 'A', returnedGreenAtMs: null, firstCorrectKeyAtMs: null, reactionTimeSeconds: null })
    } else if (zone === 'green') {
      const current = trial.boundaryEvents.at(-1)
      if (current && current.returnedGreenAtMs === null) {
        current.returnedGreenAtMs = atMs
        if (trial.loadLevel !== 'high' && !trial.fixedDriftScript) {
          const active = trial.driftWindows[trial.activeDriftWindowIndex]
          if (active) active.endSeconds = Math.min(active.endSeconds, trial.elapsedSeconds)
          trial.activeDriftWindowIndex = -1
          trial.velocity = 0
          trial.nextEligibleDriftSeconds = trial.elapsedSeconds + (trial.stableCooldownSeconds[trial.boundaryEvents.length - 1] ?? 0)
        }
      }
    }
    trial.zone = zone
  }
  trial.positions.push({ atMs, disturbanceSeconds: trial.elapsedSeconds, deviation: trial.deviation, zone,
    direction: trial.deviation < 0 ? 'left' : trial.deviation > 0 ? 'right' : 'center',
    uavCenterX: reading.uavCenterX, uavLeft: reading.uavLeft, uavRight: reading.uavRight,
    currentState: reading.state, currentDeviationDirection: reading.direction })
}

export function createStabilityTrial(seed: number, loadLevel: StabilityLoad = 'low', deviationEnhancement?: StabilityDeviationEnhancement): StabilityTrial {
  const firstDirection = (seed & 1) ? 1 : -1
  const seededUnit = (salt: number) => {
    let value = Math.imul(seed ^ salt, 0x45d9f3b)
    value ^= value >>> 16
    value = Math.imul(value, 0x45d9f3b)
    value ^= value >>> 16
    return (value >>> 0) / 0x100000000
  }
  const firstStart = 2.2 + seededUnit(11) * 2.2
  const secondStart = 13 + seededUnit(29) * 2
  const driftWindows: StabilityDriftWindow[] = [
    { startSeconds: firstStart, endSeconds: firstStart + 3.1 + seededUnit(17) * .7, direction: firstDirection, strength: .9 + seededUnit(23) * .22 },
  ]
  if (seededUnit(43) < UAV_STABILITY_LOW.optionalSecondDriftChance) {
    driftWindows.push({ startSeconds: secondStart, endSeconds: secondStart + 1.5 + seededUnit(37) * .5, direction: firstDirection === 1 ? -1 : 1, strength: .55 + seededUnit(41) * .1 })
  }
  const scheduledWindow = (range: readonly [number, number], durationRange: readonly [number, number], startSalt: number, durationSalt: number, strengthSalt: number, direction: -1 | 1): StabilityDriftWindow => {
    const startSeconds = range[0] + seededUnit(startSalt) * (range[1] - range[0])
    return { startSeconds,
      endSeconds: startSeconds + durationRange[0] + seededUnit(durationSalt) * (durationRange[1] - durationRange[0]),
      direction, strength: .9 + seededUnit(strengthSalt) * .22 }
  }
  const secondDirection: -1 | 1 = firstDirection === 1 ? -1 : 1
  const thirdDirection: -1 | 1 = seededUnit(61) < .5 ? secondDirection : firstDirection
  const highDirections: (-1 | 1)[] = [firstDirection]
  let sameDirectionRun = 1
  for (const salt of [107, 109, 113, 191]) {
    const previous = highDirections[highDirections.length - 1]
    const switchDirection = sameDirectionRun >= UAV_STABILITY_HIGH.maximumSameDirectionRun || seededUnit(salt) < UAV_STABILITY_HIGH.directionSwitchProbability
    highDirections.push(switchDirection ? previous === 1 ? -1 : 1 : previous)
    sameDirectionRun = switchDirection ? 1 : sameDirectionRun + 1
  }
  const scheduledDrifts = loadLevel === 'medium' ? [
    scheduledWindow(UAV_STABILITY_MEDIUM.firstStartSeconds, UAV_STABILITY_MEDIUM.driftDurationSeconds, 71, 73, 23, firstDirection),
    scheduledWindow(UAV_STABILITY_MEDIUM.secondStartSeconds, UAV_STABILITY_MEDIUM.driftDurationSeconds, 79, 83, 89, secondDirection),
    scheduledWindow(UAV_STABILITY_MEDIUM.thirdStartSeconds, UAV_STABILITY_MEDIUM.driftDurationSeconds, 97, 101, 103, thirdDirection),
  ] : loadLevel === 'high' ? [
    scheduledWindow(UAV_STABILITY_HIGH.firstStartSeconds, UAV_STABILITY_HIGH.driftDurationSeconds, 127, 131, 23, firstDirection),
    scheduledWindow(UAV_STABILITY_HIGH.secondStartSeconds, UAV_STABILITY_HIGH.driftDurationSeconds, 137, 139, 89, highDirections[1]),
    scheduledWindow(UAV_STABILITY_HIGH.thirdStartSeconds, UAV_STABILITY_HIGH.driftDurationSeconds, 149, 151, 103, highDirections[2]),
    scheduledWindow(UAV_STABILITY_HIGH.fourthStartSeconds, UAV_STABILITY_HIGH.driftDurationSeconds, 157, 163, 167, highDirections[3]),
    scheduledWindow(UAV_STABILITY_HIGH.fifthStartSeconds, UAV_STABILITY_HIGH.driftDurationSeconds, 173, 179, 181, highDirections[4]),
  ] : driftWindows
  if (loadLevel === 'high' && deviationEnhancement) {
    let consecutiveEnhanced = 0
    scheduledDrifts.forEach((window, index) => {
      const baseDriftStrength = window.strength
      const isEnhancedDeviation = consecutiveEnhanced < 2 && seededUnit(227 + index * 43) < deviationEnhancement.probability
      consecutiveEnhanced = isEnhancedDeviation ? consecutiveEnhanced + 1 : 0
      window.eventId = index + 1
      window.baseDriftStrength = baseDriftStrength
      window.isEnhancedDeviation = isEnhancedDeviation
      window.deviationType = isEnhancedDeviation ? 'enhanced' : 'normal'
      window.enhancementMultiplier = isEnhancedDeviation ? deviationEnhancement.multiplier : 1
      window.speedMultiplier = isEnhancedDeviation ? deviationEnhancement.speedMultiplier : 1
      window.baseSpeedLimit = UAV_STABILITY_LOW.maximumSpeed
      window.actualSpeedLimit = UAV_STABILITY_LOW.maximumSpeed * window.speedMultiplier
      window.strength = baseDriftStrength * window.enhancementMultiplier
      window.actualDriftStrength = window.strength
      window.observedPeakDeviation = 0
      window.observedPeakSpeed = 0
    })
  }
  const cooldownRange = loadLevel === 'low' ? UAV_STABILITY_STABLE_INTERVAL.lowSeconds : loadLevel === 'medium' ? UAV_STABILITY_STABLE_INTERVAL.mediumSeconds : null
  const stableCooldownSeconds = cooldownRange ? scheduledDrifts.map((_, index) => cooldownRange[0] + seededUnit(211 + index * 37) * (cooldownRange[1] - cooldownRange[0])) : []
  return { loadLevel, phase: 'automatic', startedAtMs: null, endedAtMs: null, pausedAtMs: null, pausedDurationMs: 0, elapsedSeconds: 0, deviation: 0, velocity: 0,
    driftWindows: scheduledDrifts, ...(loadLevel === 'high' && deviationEnhancement ? { deviationEnhancement: { ...deviationEnhancement }, enhancedRecoveryActive: false } : {}), activeDriftWindowIndex: -1, nextDriftWindowIndex: 0, nextEligibleDriftSeconds: 0, stableCooldownSeconds,
    corridorWidthPx: UAV_STABILITY_LOW.referenceCorridorWidthPx,
    insideCorridorSeconds: 0, insideSafeSeconds: 0, warningSeconds: 0, redSeconds: 0, absoluteDeviationSeconds: 0, normalizedDeviationSeconds: 0, maximumDeviation: 0,
    boundaryCrossings: 0, outOfBoundsSeconds: 0, outside: false, presses: [],
    zone: 'green', positions: [], zoneTransitions: [], boundaryEvents: [] }
}

export function startStabilityDisturbance(trial: StabilityTrial, atMs: number) {
  trial.phase = 'disturbance'; trial.startedAtMs = atMs; trial.pausedAtMs = null; trial.pausedDurationMs = 0; trial.elapsedSeconds = 0
  recordStabilityPosition(trial, atMs)
}

export function pauseStabilityClock(trial: StabilityTrial, atMs: number) {
  if (trial.phase === 'disturbance' && trial.pausedAtMs === null) trial.pausedAtMs = atMs
}

export function resumeStabilityClock(trial: StabilityTrial, atMs: number) {
  if (trial.pausedAtMs === null) return
  trial.pausedDurationMs += Math.max(0, atMs - trial.pausedAtMs)
  trial.pausedAtMs = null
}

export function stabilityTimeDisplay(trial: StabilityTrial) {
  const duration = stabilityDuration(trial)
  const elapsed = Math.max(0, Math.min(duration, trial.elapsedSeconds))
  const remaining = duration - elapsed
  return {
    remainingSeconds: remaining,
    remainingLabel: (Math.ceil(remaining * 10 - 1e-9) / 10).toFixed(1),
    progressPercent: elapsed / duration * 100,
  }
}

function stabilityDuration(trial: StabilityTrial) {
  return trial.durationSeconds ?? trial.practiceDurationSeconds ?? UAV_STABILITY_LOW.disturbanceDurationSeconds
}

// The monotonic start timestamp determines time. Frames only advance physics and refresh the UI.
export function advanceStabilityTo(trial: StabilityTrial, atMs: number, elapsedSeconds?: number) {
  if (trial.phase !== 'disturbance' || trial.startedAtMs === null || trial.pausedAtMs !== null) return
  const duration = stabilityDuration(trial)
  const targetElapsed = Math.max(trial.elapsedSeconds, Math.min(duration, elapsedSeconds ?? (atMs - trial.startedAtMs - trial.pausedDurationMs) / 1000))
  while (trial.phase === 'disturbance' && targetElapsed - trial.elapsedSeconds > 1e-9) {
    const step = Math.min(1 / 60, targetElapsed - trial.elapsedSeconds)
    const sampleAtMs = atMs - (targetElapsed - trial.elapsedSeconds - step) * 1000
    advanceStabilityTrial(trial, step, sampleAtMs)
  }
  if (trial.phase === 'disturbance' && targetElapsed > trial.elapsedSeconds) {
    advanceStabilityTrial(trial, targetElapsed - trial.elapsedSeconds, atMs)
  }
}

export function pressStabilityKey(trial: StabilityTrial, key: StabilityKey, atMs: number) {
  if (trial.phase !== 'disturbance') return false
  const current = trial.boundaryEvents.at(-1)
  if (current && current.returnedGreenAtMs === null && current.firstCorrectKeyAtMs === null && current.correctKey === key) {
    current.firstCorrectKeyAtMs = atMs
    current.reactionTimeSeconds = Math.max(0, (atMs - current.leftGreenAtMs) / 1000)
  }
  const correctedVelocity = trial.velocity + (key === 'A' ? -1 : 1) * UAV_STABILITY_LOW.correctionImpulse
  trial.velocity = Math.max(-UAV_STABILITY_LOW.maximumSpeed, Math.min(UAV_STABILITY_LOW.maximumSpeed,
    key === 'A' ? Math.min(-UAV_STABILITY_LOW.minimumCorrectionSpeed, correctedVelocity) : Math.max(UAV_STABILITY_LOW.minimumCorrectionSpeed, correctedVelocity)))
  trial.deviation += (key === 'A' ? -1 : 1) * UAV_STABILITY_LOW.correctionPositionStep
  trial.presses.push({ key, atMs, disturbanceSeconds: trial.elapsedSeconds, deviation: trial.deviation })
  recordStabilityPosition(trial, atMs)
  return true
}

export function advanceStabilityTrial(trial: StabilityTrial, dt: number, atMs: number) {
  if (trial.phase === 'recovered') {
    trial.deviation += Math.sign(-trial.deviation) * Math.min(Math.abs(trial.deviation), UAV_STABILITY_LOW.automaticReturnSpeed * dt)
    return
  }
  if (trial.phase !== 'disturbance') return
  const duration = stabilityDuration(trial)
  const step = Math.min(dt, duration - trial.elapsedSeconds)
  if (step <= 0) return
  let driftWindow: StabilityDriftWindow | undefined
  if (trial.loadLevel === 'high' || trial.fixedDriftScript) {
    const driftWindowIndex = trial.driftWindows.findIndex(window => trial.elapsedSeconds >= window.startSeconds && trial.elapsedSeconds < window.endSeconds)
    driftWindow = trial.driftWindows[driftWindowIndex]
    if (driftWindowIndex !== trial.activeDriftWindowIndex) {
      const previousWindow = trial.driftWindows[trial.activeDriftWindowIndex]
      if (previousWindow?.eventId !== undefined && previousWindow.endedAtMs === undefined) previousWindow.endedAtMs = atMs
      // Keep the existing high-load guard against compounding an unresolved departure.
      if (!trial.fixedDriftScript && driftWindow && Math.abs(trial.deviation) > UAV_STABILITY_LOW.safeHalfWidth && Math.sign(trial.deviation) === driftWindow.direction) {
        driftWindow.direction = driftWindow.direction === 1 ? -1 : 1
      }
      if (driftWindow?.eventId !== undefined) driftWindow.triggeredAtMs = atMs
      if (driftWindow?.isEnhancedDeviation) trial.enhancedRecoveryActive = true
      else if (driftWindow) trial.enhancedRecoveryActive = false
      trial.activeDriftWindowIndex = driftWindowIndex
    }
  } else {
    driftWindow = trial.driftWindows[trial.activeDriftWindowIndex]
    if (driftWindow && trial.elapsedSeconds >= driftWindow.endSeconds) {
      trial.activeDriftWindowIndex = -1
      driftWindow = undefined
    }
    const next = trial.driftWindows[trial.nextDriftWindowIndex]
    if (!driftWindow && next && trial.zone === 'green' && trial.elapsedSeconds >= next.startSeconds && trial.elapsedSeconds >= trial.nextEligibleDriftSeconds) {
      const duration = next.endSeconds - next.startSeconds
      next.startSeconds = trial.elapsedSeconds
      next.endSeconds = trial.elapsedSeconds + duration
      trial.activeDriftWindowIndex = trial.nextDriftWindowIndex++
      driftWindow = next
    }
  }
  // The extra factor accelerates only the environmental drift, never A/D input or frame displacement.
  trial.velocity += (driftWindow ? driftWindow.direction * driftWindow.strength * (driftWindow.speedMultiplier ?? 1) * UAV_STABILITY_LOW.driftAcceleration : -trial.deviation * UAV_STABILITY_LOW.stableCenteringAcceleration) * step
  trial.velocity *= Math.exp(-UAV_STABILITY_LOW.velocityDamping * step)
  const maximumSpeed = UAV_STABILITY_LOW.maximumSpeed * (driftWindow?.speedMultiplier ?? 1)
  trial.velocity = Math.max(-maximumSpeed, Math.min(maximumSpeed, trial.velocity))
  if (driftWindow?.eventId !== undefined) driftWindow.observedPeakSpeed = Math.max(driftWindow.observedPeakSpeed ?? 0, Math.abs(trial.velocity))
  const nextDeviation = trial.deviation + trial.velocity * step
  const corridorLimit = trial.fixedCorridorLimit ?? (trial.enhancedRecoveryActive ? trial.deviationEnhancement?.maximumCorridorFraction : undefined)
  if (corridorLimit !== undefined) {
    const bodyHalfWidth = stabilityReading(trial).bodyHalfWidth
    const maxDeviation = Math.max(0, Math.min(UAV_STABILITY_LOW.corridorHalfWidth * corridorLimit, UAV_STABILITY_LOW.corridorHalfWidth - bodyHalfWidth - .03))
    trial.deviation = Math.max(-maxDeviation, Math.min(maxDeviation, nextDeviation))
    if (trial.deviation !== nextDeviation && Math.sign(trial.velocity) === Math.sign(nextDeviation)) trial.velocity = 0
  } else trial.deviation = nextDeviation
  trial.elapsedSeconds += step
  if (driftWindow?.eventId !== undefined) driftWindow.observedPeakDeviation = Math.max(driftWindow.observedPeakDeviation ?? 0, Math.abs(trial.deviation))
  if (!driftWindow?.isEnhancedDeviation && trial.enhancedRecoveryActive && stabilityReading(trial).state === 'SAFE') trial.enhancedRecoveryActive = false
  const absolute = Math.abs(trial.deviation)
  const outside = absolute > UAV_STABILITY_LOW.corridorHalfWidth
  if (outside && !trial.outside) trial.boundaryCrossings++
  trial.outside = outside
  if (outside) trial.outOfBoundsSeconds += step
  else trial.insideCorridorSeconds += step
  const reading = stabilityReading(trial)
  if (reading.state === 'SAFE') trial.insideSafeSeconds += step
  if (reading.state === 'WARNING') trial.warningSeconds += step
  if (reading.state === 'DANGER') trial.redSeconds += step
  trial.absoluteDeviationSeconds += absolute * step
  trial.normalizedDeviationSeconds += absolute / Math.max(.001, UAV_STABILITY_LOW.corridorHalfWidth - reading.bodyHalfWidth) * step
  trial.maximumDeviation = Math.max(trial.maximumDeviation, absolute)
  recordStabilityPosition(trial, atMs)
  if (trial.elapsedSeconds >= duration - 1e-8) {
    trial.elapsedSeconds = duration
    trial.phase = 'recovered'; trial.endedAtMs = atMs; trial.velocity = 0
  }
}

export function stabilityPositionLabel(trial: StabilityTrial) {
  if (trial.phase !== 'disturbance') return trial.phase === 'recovered' ? '自动飞行恢复' : '自动飞行稳定'
  const reading = stabilityReading(trial)
  if (Math.abs(trial.deviation) > UAV_STABILITY_LOW.corridorHalfWidth) return '偏移过大'
  if (reading.state === 'SAFE') return '航线稳定'
  if (reading.state === 'DANGER') return '危险边界'
  if (Math.abs(trial.deviation) <= UAV_STABILITY_LOW.mildHalfWidth) return '轻微偏移'
  return '需要修正'
}

export function stabilityCorridorPositionPercent(deviation: number) {
  return 50 + deviation / UAV_STABILITY_LOW.corridorHalfWidth * 50
}

export function stabilityResult(trial: StabilityTrial) {
  const duration = trial.elapsedSeconds
  const deviationDurationSeconds = trial.warningSeconds + trial.redSeconds
  const answered = trial.boundaryEvents.filter(event => event.reactionTimeSeconds !== null)
  return {
    loadLevel: trial.loadLevel,
    startedAtMs: trial.startedAtMs, endedAtMs: trial.endedAtMs,
    driftWindows: trial.driftWindows.map(window => ({ ...window })),
    ...(trial.deviationEnhancement ? { deviationEventCounts: {
      normal: trial.driftWindows.filter(window => !window.isEnhancedDeviation).length,
      enhanced: trial.driftWindows.filter(window => window.isEnhancedDeviation).length,
    } } : {}),
    durationSeconds: duration,
    taskDurationSeconds: duration,
    warningDurationSeconds: trial.warningSeconds,
    dangerDurationSeconds: trial.redSeconds,
    deviationDurationSeconds,
    deviationRate: duration ? deviationDurationSeconds / duration * 100 : null,
    corridorTimeRatio: duration ? trial.insideCorridorSeconds / duration : null,
    safeTimeRatio: duration ? trial.insideSafeSeconds / duration : null,
    meanAbsoluteDeviation: duration ? trial.absoluteDeviationSeconds / duration : null,
    maximumDeviation: trial.maximumDeviation,
    boundaryCrossings: trial.boundaryCrossings,
    outOfBoundsSeconds: trial.outOfBoundsSeconds,
    firstCorrectionReactionMs: trial.presses.length ? trial.presses[0].disturbanceSeconds * 1000 : null,
    aPressCount: trial.presses.filter(press => press.key === 'A').length,
    dPressCount: trial.presses.filter(press => press.key === 'D').length,
    totalPressCount: trial.presses.length,
    presses: [...trial.presses],
    safeLaneRate: duration ? trial.insideSafeSeconds / duration * 100 : null,
    averageDeviation: duration ? trial.normalizedDeviationSeconds / duration : null,
    dangerZoneRate: duration ? trial.redSeconds / duration * 100 : null,
    averageCorrectionRTSeconds: answered.length ? answered.reduce((sum, event) => sum + event.reactionTimeSeconds!, 0) / answered.length : null,
    boundaryEventCount: trial.boundaryEvents.length,
    safeDepartureEventCount: trial.boundaryEvents.length,
    unansweredBoundaryEventCount: trial.boundaryEvents.length - answered.length,
    greenDurationSeconds: trial.insideSafeSeconds,
    redDurationSeconds: trial.redSeconds,
    positions: trial.positions.map(position => ({ ...position })),
    zoneTransitions: trial.zoneTransitions.map(transition => ({ ...transition })),
    boundaryEvents: trial.boundaryEvents.map(event => ({ ...event, missedResponse: event.firstCorrectKeyAtMs === null })),
  }
}
export type StabilityResult = ReturnType<typeof stabilityResult>
