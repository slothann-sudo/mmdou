import sceneB01 from './dualAnchorScenes/G01-B.json' with { type: 'json' }
import sceneB02 from './dualAnchorScenes/G02-B.json' with { type: 'json' }
import sceneB03 from './dualAnchorScenes/G03-B.json' with { type: 'json' }
import sceneB04 from './dualAnchorScenes/G04-B.json' with { type: 'json' }
import sceneB05 from './dualAnchorScenes/G05-B.json' with { type: 'json' }
import sceneB06 from './dualAnchorScenes/G06-B.json' with { type: 'json' }
import sceneB07 from './dualAnchorScenes/G07-B.json' with { type: 'json' }
import sceneB08 from './dualAnchorScenes/G08-B.json' with { type: 'json' }
import { DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT, dualAnchorConditions, type DualAnchorConditionId } from './dualAnchorExperiment.ts'
import { LOW_LOAD_GUARD_ZONES } from './attentionLoadGuardZones.ts'
import { ATTENTION_LOAD_LOW } from './attentionLoadLowTrial.ts'
import { createStabilityTrial, UAV_STABILITY_LOW, UAV_STABILITY_HIGH } from './uavStabilityTrial.ts'
import revisedGuardScenes from './dualAnchorScenes/guard-timing-v6.json' with { type: 'json' }
import refinedTargetPaths from './dualAnchorScenes/guard-spatial-v1.json' with { type: 'json' }
import refinedConvergencePaths from './dualAnchorScenes/guard-convergence-v1.json' with { type: 'json' }
import refinedSceneAPaths from './dualAnchorScenes/guard-scene-a-clusters-v1.json' with { type: 'json' }
import refinedSceneABroadPaths from './dualAnchorScenes/guard-scene-a-broad-v1.json' with { type: 'json' }
import refinedSceneBGlobalPaths from './dualAnchorScenes/guard-scene-b-global-v1.json' with { type: 'json' }
import fixedStimulus from './dualAnchorFixedStimulus.json' with { type: 'json' }
import scene01 from './dualAnchorScenes/G01.json' with { type: 'json' }
import scene02 from './dualAnchorScenes/G02.json' with { type: 'json' }
import scene03 from './dualAnchorScenes/G03.json' with { type: 'json' }
import scene04 from './dualAnchorScenes/G04.json' with { type: 'json' }
import scene05 from './dualAnchorScenes/G05.json' with { type: 'json' }
import scene06 from './dualAnchorScenes/G06.json' with { type: 'json' }
import scene07 from './dualAnchorScenes/G07.json' with { type: 'json' }
import scene08 from './dualAnchorScenes/G08.json' with { type: 'json' }
import { N0_TIMING } from './n0Trial.ts'
import type { MotEngine } from '../pretests/main/motEngine.ts'

// The Float32 paths are recorded at 60 Hz, with the first coordinate at tracking time 0.
export type FixedMotBall = { id: number; ballType: 'target' | 'distractor'; isTarget: boolean; x: number; y: number; vx: number; vy: number; initialDirection: number; initialSpeed: number; path: Float32Array }
export type FixedGuardEvent = { id: string; ballId: number; ballType: 'target' | 'distractor'; zoneId: string; order: number; warningAtSeconds: number; enteredAtSeconds: number; exitedAtSeconds: number }
export type FixedUavDrift = { eventId?: number; startSeconds: number; endSeconds: number; direction: -1 | 1; strength: number; speedMultiplier: number }

const shared = Object.freeze({
  layout: 'uav-left-mot-right',
  motBallCount: 10,
  motTargetCount: 4,
  motMovement: '连续随机运动',
  motBoundary: '边界反弹',
  motOverlap: '避免完全重叠',
  motSpeedMultiplier: ATTENTION_LOAD_LOW.motSpeedMultiplier,
  motTrackingSeconds: ATTENTION_LOAD_LOW.trackingSeconds,
  motFinalSelectionSeconds: 32,
  guardZones: LOW_LOAD_GUARD_ZONES.map(zone => Object.freeze({ ...zone })),
  uavDurationSeconds: Number(UAV_STABILITY_LOW.disturbanceDurationSeconds),
  uavCorridor: Object.freeze({ halfWidth: UAV_STABILITY_LOW.corridorHalfWidth, safeHalfWidth: UAV_STABILITY_LOW.safeHalfWidth, dangerHalfWidth: UAV_STABILITY_LOW.dangerHalfWidth }),
})

export function decodePath(encoded: string): Float32Array {
  const binary = atob(encoded)
  const bytes = Uint8Array.from(binary, character => character.charCodeAt(0))
  return new Float32Array(bytes.buffer)
}

const sceneSources = Object.freeze({ G01: scene01, G02: scene02, G03: scene03, G04: scene04, G05: scene05, G06: scene06, G07: scene07, G08: scene08 })
function fingerprint(value: string) {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619)
  return `fnv1a32:${(hash >>> 0).toString(16).padStart(8, '0')}`
}
function loadScenes(sources: typeof sceneSources) {
return Object.fromEntries(Object.entries(sources).map(([id, source]) => [id, Object.freeze({
  id,
  version: source.version,
  seed: source.seed,
  hash: fingerprint(JSON.stringify(source)),
  trajectoryFingerprint: fingerprint(source.trajectories.join('')),
  fieldSize: Object.freeze({ width: source.width, height: source.height }),
  fps: source.fps,
  frames: source.frames,
  durationSeconds: source.durationSeconds,
  speed: source.speed,
  balls: Object.freeze(source.initial.map((ball, index) => Object.freeze({ ...ball, path: decodePath(source.trajectories[index]) }))),
  events: Object.freeze(source.events.map(event => Object.freeze({ ...event }))),
  final: Object.freeze(source.final.map(ball => Object.freeze({ ...ball }))),
  directionChanges: Object.freeze(source.directionChanges.map(nodes => Object.freeze(nodes.map(node => Object.freeze({ ...node }))))),
  boundaryEvents: Object.freeze(source.boundaryEvents.map(nodes => Object.freeze([...nodes]))),
  collisionEvents: Object.freeze(source.collisionEvents.map(node => Object.freeze({ ...node, ballIds: Object.freeze([...node.ballIds]) }))),
})])) as Record<DualAnchorConditionId, {
  id: string; version: string; seed: number; hash: string; trajectoryFingerprint: string
  fieldSize: { width: number; height: number }; fps: number; frames: number; durationSeconds: number; speed: number; balls: readonly FixedMotBall[]; events: readonly FixedGuardEvent[]
  final: readonly { id: number; x: number; y: number; finalDirection: number; finalSpeed: number; state: string }[]
  directionChanges: readonly (readonly { frame: number; x: number; y: number; angle: number }[])[]
  boundaryEvents: readonly (readonly number[])[]
  collisionEvents: readonly { frame: number; ballIds: readonly number[] }[]
}>
}
const scenes = loadScenes(sceneSources)
const scenesB = loadScenes({ G01: sceneB01, G02: sceneB02, G03: sceneB03, G04: sceneB04, G05: sceneB05, G06: sceneB06, G07: sceneB07, G08: sceneB08 })
export const dualAnchorMotScenes = Object.freeze(scenes)
const lowDrifts: readonly FixedUavDrift[] = Object.freeze(fixedStimulus.lowDrifts.map(window => Object.freeze({ ...window, direction: window.direction as -1 | 1 })))
const highDrifts: readonly FixedUavDrift[] = Object.freeze(fixedStimulus.highDrifts.map(window => Object.freeze({ ...window, direction: window.direction as -1 | 1 })))

export type DualAnchorRunConfig = Readonly<{
  conditionId: DualAnchorConditionId
  strategy: 'none' | 'target' | 'event' | 'dual'
  targetAnchor: boolean
  eventAnchor: boolean
  uavLoad: 'low' | 'high'
  version: string
  locked: boolean
  stimulusLoaderReady: boolean
  base: Omit<typeof shared, 'motTrackingSeconds' | 'motFinalSelectionSeconds'> & Readonly<{ motTrackingSeconds: number; motFinalSelectionSeconds: number }>
  seed: number
  uavSeed: number
  motFramesPerSecond: number
  sceneVersion: string
  sceneHash: string
  motScene: typeof scenes[DualAnchorConditionId]
  trajectoryFingerprint: string
  motHighlightSeconds?: number
  uavPhysics?: typeof UAV_STABILITY_LOW
  uavInitialVelocity?: number
  uavCorridorLimit?: number
  uavDeviationGlow?: false
  reducedUavRiskGlow?: true
  memoryTargetPosition?: { id: number; y: number }
  motFieldSize: { width: number; height: number } | null
  motBalls: readonly FixedMotBall[] | null
  guardEvents: readonly FixedGuardEvent[] | null
  warningDistancePx: number | null
  uavInitialDeviation: number | null
  uavDriftScript: readonly FixedUavDrift[] | null
  uavParameters: typeof UAV_STABILITY_LOW | typeof UAV_STABILITY_HIGH
  uavStartSeconds: number | null
  uavEndSeconds: number | null
  uavStableCooldownSeconds: readonly number[]
}>

const configs = Object.fromEntries(dualAnchorConditions.map(condition => [condition.id, Object.freeze({
  conditionId: condition.id,
  strategy: condition.supportStrategy,
  targetAnchor: condition.targetAnchor,
  eventAnchor: condition.eventAnchor,
  uavLoad: condition.uavLoad,
  version: condition.id === 'G05' ? 'G05-fixed-2-memory-1' : `${condition.id}-fixed-2`,
  ...(condition.id === 'G05' ? { memoryTargetPosition: Object.freeze({ id: 0, y: 92 }) } : {}),
  locked: true,
  stimulusLoaderReady: true,
  base: shared,
  seed: scenes[condition.id].seed,
  uavSeed: fixedStimulus.uavSeeds[condition.uavLoad],
  motFramesPerSecond: scenes[condition.id].fps,
  sceneVersion: scenes[condition.id].version,
  sceneHash: scenes[condition.id].hash,
  motScene: scenes[condition.id],
  trajectoryFingerprint: scenes[condition.id].trajectoryFingerprint,
  motFieldSize: scenes[condition.id].fieldSize,
  motBalls: scenes[condition.id].balls,
  guardEvents: scenes[condition.id].events,
  warningDistancePx: 30,
  uavInitialDeviation: 0,
  uavDriftScript: condition.uavLoad === 'low' ? lowDrifts : highDrifts,
  uavParameters: condition.uavLoad === 'low' ? UAV_STABILITY_LOW : UAV_STABILITY_HIGH,
  uavStartSeconds: 9,
  uavEndSeconds: 29,
  uavStableCooldownSeconds: condition.uavLoad === 'low' ? Object.freeze([...fixedStimulus.lowCooldowns]) : Object.freeze([]),
})])) as Record<DualAnchorConditionId, DualAnchorRunConfig>

export const dualAnchorRoundOneConfigs = Object.freeze(configs)

export const dualAnchorFixed4Configs: Readonly<Record<DualAnchorConditionId, DualAnchorRunConfig>> = Object.freeze(
  Object.fromEntries(dualAnchorConditions.map(({ id }) => {
    const previous = dualAnchorRoundOneConfigs[id]
    return [id, Object.freeze({
      ...previous,
      version: id + '-fixed-4',
      motHighlightSeconds: N0_TIMING.highlightSeconds,
      uavPhysics: UAV_STABILITY_LOW,
      uavInitialVelocity: 0,
      uavDeviationGlow: false,
    })]
  })) as Record<DualAnchorConditionId, DualAnchorRunConfig>,
)

// Fixed offsets from UAV onset. Preserve the original low-load strength and speed.
const firstLowDrift = lowDrifts[0]
const threeLowDrifts: readonly FixedUavDrift[] = Object.freeze([
  Object.freeze({ ...firstLowDrift, eventId: 1 }),
  Object.freeze({ ...firstLowDrift, eventId: 2, startSeconds: 8, endSeconds: 11.552, direction: firstLowDrift.direction === -1 ? 1 : -1 }),
  Object.freeze({ ...firstLowDrift, eventId: 3, startSeconds: 13.766, endSeconds: 17.318 }),
])

export const dualAnchorRunConfigs: typeof dualAnchorFixed4Configs = Object.freeze(
  Object.fromEntries(dualAnchorConditions.map(({ id }) => {
    const previous = dualAnchorFixed4Configs[id]
    return [id, Object.freeze({
      ...previous,
      version: id + '-fixed-5',
      reducedUavRiskGlow: true,
      uavDriftScript: previous.uavLoad === 'low' ? threeLowDrifts : previous.uavDriftScript,
    })]
  })) as Record<DualAnchorConditionId, DualAnchorRunConfig>,
)

export type DualAnchorSceneVersion = 'A' | 'B'

const configsB = Object.freeze(Object.fromEntries(dualAnchorConditions.map(({ id }) => {
  const { memoryTargetPosition: _memoryPosition, ...original } = dualAnchorRunConfigs[id]
  const scene = scenesB[id]
  return [id, Object.freeze({
    ...original, version: original.version + '-B',
    motScene: scene, sceneVersion: scene.version, sceneHash: scene.hash,
    trajectoryFingerprint: scene.trajectoryFingerprint, motFieldSize: scene.fieldSize,
    motBalls: scene.balls, guardEvents: scene.events, motFramesPerSecond: scene.fps,
  })]
})) as Record<DualAnchorConditionId, DualAnchorRunConfig>)

export function dualAnchorRunConfig(id: string | null | undefined, variant: DualAnchorSceneVersion = 'A'): DualAnchorRunConfig | null {
  if (!id || !Object.hasOwn(dualAnchorRunConfigs, id)) return null
  return (variant === 'B' ? configsB : dualAnchorRunConfigs)[id as DualAnchorConditionId]
}

// Fixed identity swaps preserve all sampled paths and entry windows.
const guardTimingV2IdentitySwaps = {
  G01: { A: [], B: [[2, 1], [3, 4]] },
  G02: { A: [[1, 4]], B: [] },
  G03: { A: [[0, 9], [2, 1]], B: [[7, 3]] },
  G04: { A: [[0, 2]], B: [[5, 6], [8, 7]] },
  G05: { A: [[1, 4], [2, 7]], B: [] },
  G06: { A: [[6, 2], [8, 1]], B: [[9, 5]] },
  G07: { A: [], B: [[3, 8]] },
  G08: { A: [], B: [[5, 0]] },
} as const

const balancedIdentitySwaps: Partial<Record<string, readonly (readonly [number, number])[]>> = {
  G01A: [[2, 7]],
  G02B: [[1, 2], [5, 9]],
  G05B: [[1, 4]],
  G07A: [[3, 9], [4, 0]],
  G08A: [[3, 6], [5, 0]],
}

export function dualAnchorClassificationTargetIds(original: DualAnchorRunConfig, variant: DualAnchorSceneVersion, revision: 'current' | 'guard-timing-v2' = 'current') {
  const targetIds = new Set(original.motScene.balls.filter(ball => ball.isTarget).map(ball => ball.id))
  const laterSwaps = revision === 'current' ? balancedIdentitySwaps[original.conditionId + variant] ?? [] : []
  for (const [from, to] of [...guardTimingV2IdentitySwaps[original.conditionId][variant], ...laterSwaps]) {
    targetIds.delete(from)
    targetIds.add(to)
  }
  return targetIds
}

// Timing offsets below are relative to the end of the 3-second memory phase.
export const DUAL_ANCHOR_MARK_LOCK_TRACKING_SECONDS = 9
export const DUAL_ANCHOR_TRACKING_SECONDS = 42
const formalUavStart = 12
const formalUavDuration = 28
const formalHighOffsets = [1.447, 6.6, 11.65, 17.4, 22.65]
const formalLowOffsets = [firstLowDrift.startSeconds, 10.8, 20.15]
const roundSeconds = (seconds: number) => Number(seconds.toFixed(3))
const formalLowDrifts = Object.freeze(threeLowDrifts.map((window, index) => Object.freeze({
  ...window,
  startSeconds: formalLowOffsets[index],
  endSeconds: roundSeconds(formalLowOffsets[index] + window.endSeconds - window.startSeconds),
})))
const formalHighDrifts = Object.freeze(highDrifts.map((window, index) => Object.freeze({
  ...window,
  eventId: index + 1,
  startSeconds: formalHighOffsets[index],
  endSeconds: roundSeconds(formalHighOffsets[index] + window.endSeconds - window.startSeconds + .65),
  strength: Number((window.strength * 1.30).toFixed(5)),
  speedMultiplier: Number((window.speedMultiplier * 1.24).toFixed(3)),
})))

export function createDualAnchorStabilityTrial(config: DualAnchorRunConfig) {
  const high = config.uavLoad === 'high'
  const enhancement = high ? DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT : undefined
  const trial = createStabilityTrial(config.uavSeed, config.uavLoad, enhancement)
  trial.fixedDriftScript = true
  trial.durationSeconds = config.base.uavDurationSeconds
  trial.deviation = config.uavInitialDeviation ?? 0
  trial.velocity = config.uavInitialVelocity ?? 0
  trial.fixedCorridorLimit = config.uavCorridorLimit
  trial.stableCooldownSeconds = [...config.uavStableCooldownSeconds]
  trial.driftWindows = (config.uavDriftScript ?? []).map((window, index) => {
    const previous = trial.driftWindows[index]
    if (!high) return { ...previous, ...window }
    const baseDriftStrength = highDrifts[index].strength / (previous?.enhancementMultiplier ?? 1)
    return {
      ...previous, ...window, baseDriftStrength, actualDriftStrength: window.strength,
      enhancementMultiplier: window.strength / baseDriftStrength,
      actualSpeedLimit: UAV_STABILITY_LOW.maximumSpeed * window.speedMultiplier,
    }
  })
  return trial
}

const classificationRevision = '-classification-3'

type GuardSceneRevision = { events: FixedGuardEvent[]; paths: (string | null)[] }
const guardSceneRevisions = revisedGuardScenes as Record<string, GuardSceneRevision>
const spatialRevisions: Partial<Record<string, Partial<Record<number, string>>>> = refinedTargetPaths
const convergenceRevisions: typeof spatialRevisions = refinedConvergencePaths
const sceneAClusterRevisions: typeof spatialRevisions = refinedSceneAPaths
const sceneABroadRevisions: typeof spatialRevisions = refinedSceneABroadPaths
const sceneBGlobalRevisions: typeof spatialRevisions = refinedSceneBGlobalPaths

const classificationConfigs = new Map<string, DualAnchorRunConfig>()
export function dualAnchorClassificationConfig(id: string | null | undefined, variant: DualAnchorSceneVersion = 'A') {
  const original = dualAnchorRunConfig(id, variant)
  if (!original) return null
  const key = original.conditionId + variant
  const cached = classificationConfigs.get(key)
  if (cached) return cached
  const targetIds = dualAnchorClassificationTargetIds(original, variant)
  const baselineRevision = guardSceneRevisions[key]
  const targetPaths = spatialRevisions[key]
  const convergencePaths = convergenceRevisions[key]
  const sceneAPaths = sceneAClusterRevisions[key]
  const sceneABroadPaths = sceneABroadRevisions[key]
  const sceneBGlobalPaths = variant === 'B' ? sceneBGlobalRevisions[key] : undefined
  const revision = targetPaths || convergencePaths || sceneAPaths || sceneABroadPaths || sceneBGlobalPaths
    ? { ...baselineRevision, paths: baselineRevision.paths.map((path, ballId) =>
      sceneBGlobalPaths?.[ballId] ?? sceneABroadPaths?.[ballId] ?? sceneAPaths?.[ballId] ?? convergencePaths?.[ballId] ?? targetPaths?.[ballId] ?? path) }
    : baselineRevision
  const ballType = (id: number) => targetIds.has(id) ? 'target' as const : 'distractor' as const
  const balls = Object.freeze(original.motScene.balls.map(ball => {
    const updated = revision.paths[ball.id]
    const identity = { isTarget: targetIds.has(ball.id), ballType: ballType(ball.id) }
    if (!updated) return Object.freeze({ ...ball, ...identity })
    const path = decodePath(updated)
    const vx = (path[2] - path[0]) * original.motFramesPerSecond
    const vy = (path[3] - path[1]) * original.motFramesPerSecond
    return Object.freeze({ ...ball, ...identity, path, x: path[0], y: path[1], vx, vy, initialDirection: Math.atan2(vy, vx), initialSpeed: Math.hypot(vx, vy) })
  }))
  const events = Object.freeze(revision.events.map(event => Object.freeze({ ...event, ballType: ballType(event.ballId) })))
  const timingRevision = '-45s-v6' + (targetPaths ? '-spatial-1' : '') + (convergencePaths ? '-convergence-1' : '') +
    (sceneAPaths ? '-scene-a-clusters-1' : '') + (sceneABroadPaths ? '-scene-a-broad-1' : '') + (sceneBGlobalPaths ? '-scene-b-global-1' : '')
  const version = original.sceneVersion + classificationRevision + timingRevision
  const trajectoryFingerprint = fingerprint(JSON.stringify([original.trajectoryFingerprint, revision.paths]))
  const hash = fingerprint(JSON.stringify([version, original.sceneHash, trajectoryFingerprint, [...targetIds], events]))
  const playback = { frames: DUAL_ANCHOR_TRACKING_SECONDS * original.motFramesPerSecond, durationSeconds: DUAL_ANCHOR_TRACKING_SECONDS }
  const metadata = revisedMotionMetadata(original, balls, revision, playback.frames)
  const motScene = Object.freeze({ ...original.motScene, ...metadata, ...playback, version, hash, trajectoryFingerprint, balls, events })
  const config = Object.freeze({
    ...original, version: original.version + classificationRevision + timingRevision, sceneVersion: version,
    base: Object.freeze({ ...original.base, motTrackingSeconds: DUAL_ANCHOR_TRACKING_SECONDS, motFinalSelectionSeconds: DUAL_ANCHOR_TRACKING_SECONDS, uavDurationSeconds: formalUavDuration }),
    uavStartSeconds: formalUavStart, uavEndSeconds: formalUavStart + formalUavDuration,
    uavDriftScript: original.uavLoad === 'high' ? formalHighDrifts : formalLowDrifts,
    ...(original.uavLoad === 'high' ? { uavCorridorLimit: DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT.maximumCorridorFraction } : {}),
    sceneHash: hash, trajectoryFingerprint, motScene, motBalls: balls, guardEvents: events,
    // The edited scene already keeps the first frame clear of the memory prompt.
    memoryTargetPosition: undefined,
  })
  classificationConfigs.set(key, config)
  return config
}

function revisedMotionMetadata(original: DualAnchorRunConfig, balls: readonly FixedMotBall[], revision: GuardSceneRevision, frames: number) {
  const { fps, fieldSize } = original.motScene
  const directionChanges = balls.map(ball => {
    if (!revision.paths[ball.id]) return original.motScene.directionChanges[ball.id]
    const nodes = []
    let angle = ball.initialDirection
    for (let frame = 1; frame <= frames; frame++) {
      const x = ball.path[2 * frame], y = ball.path[2 * frame + 1]
      const next = Math.atan2(y - ball.path[2 * frame - 1], x - ball.path[2 * frame - 2])
      const turn = Math.atan2(Math.sin(next - angle), Math.cos(next - angle))
      if (Math.abs(turn) > .01) nodes.push(Object.freeze({ frame, x, y, angle: next }))
      angle = next
    }
    return Object.freeze(nodes)
  })
  const final = balls.map(ball => {
    if (!revision.paths[ball.id]) return original.motScene.final[ball.id]
    const x = ball.path[2 * frames], y = ball.path[2 * frames + 1]
    const vx = (x - ball.path[2 * frames - 2]) * fps, vy = (y - ball.path[2 * frames - 1]) * fps
    return Object.freeze({ id: ball.id, x, y, finalDirection: Math.atan2(vy, vx), finalSpeed: Math.hypot(vx, vy), state: 'moving' })
  })
  const touchesEdge = (path: Float32Array, frame: number) => {
    const x = path[2 * frame], y = path[2 * frame + 1]
    return x <= 12 || x >= fieldSize.width - 12 || y <= 12 || y >= fieldSize.height - 12
  }
  const boundaryEvents = balls.map(ball => {
    if (!revision.paths[ball.id]) return original.motScene.boundaryEvents[ball.id]
    const nodes = []
    for (let frame = 1; frame <= frames; frame++) {
      if (touchesEdge(ball.path, frame) && !touchesEdge(ball.path, frame - 1)) nodes.push(frame)
    }
    return Object.freeze(nodes)
  })
  const collisionEvents = []
  for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
    const a = balls[i].path, b = balls[j].path
    let near = false
    for (let frame = 0; frame <= frames; frame++) {
      const next = Math.hypot(a[frame * 2] - b[frame * 2], a[frame * 2 + 1] - b[frame * 2 + 1]) < 12
      if (next && !near) collisionEvents.push(Object.freeze({ frame, ballIds: Object.freeze([balls[i].id, balls[j].id]) }))
      near = next
    }
  }
  collisionEvents.sort((a, b) => a.frame - b.frame)
  return {
    directionChanges: Object.freeze(directionChanges), final: Object.freeze(final),
    boundaryEvents: Object.freeze(boundaryEvents), collisionEvents: Object.freeze(collisionEvents),
  }
}

export function advanceFixedDualAnchorMot(engine: MotEngine, config: { motBalls: DualAnchorRunConfig['motBalls']; motFramesPerSecond: number; base: { motFinalSelectionSeconds: number } }) {
  if (!config.motBalls) return
  const lastFrame = config.base.motFinalSelectionSeconds * config.motFramesPerSecond
  const nextFrame = Math.min(lastFrame, engine.step + 1)
  const previousFrame = engine.step
  for (const target of engine.targets) {
    const fixed = config.motBalls[target.id]
    if (!fixed || nextFrame * 2 + 1 >= fixed.path.length) continue
    const x = fixed.path[nextFrame * 2], y = fixed.path[nextFrame * 2 + 1]
    const oldX = fixed.path[previousFrame * 2], oldY = fixed.path[previousFrame * 2 + 1]
    target.x = x; target.y = y
    target.vx = (x - oldX) * config.motFramesPerSecond
    target.vy = (y - oldY) * config.motFramesPerSecond
  }
  engine.step = nextFrame
}

// Stable manifest fingerprint for exported trial provenance.
export function dualAnchorConfigHash(config: DualAnchorRunConfig): string {
  const { motScene, motBalls, ...manifest } = config
  return fingerprint(JSON.stringify({ ...manifest, sceneHash: motScene.hash, motBalls: motBalls?.map(({ id, isTarget, x, y, vx, vy }) => ({ id, isTarget, x, y, vx, vy })) }))
}

export function validateDualAnchorRunConfig(config: DualAnchorRunConfig | null): string[] {
  if (!config) return ['实验条件配置不存在']
  const missing: string[] = []
  if (!config.version) missing.push('配置版本')
  if (!config.sceneVersion || !config.sceneHash || config.motScene.id !== config.conditionId || config.sceneHash !== config.motScene.hash) missing.push('MOT 场景版本与 Hash')
  if (!config.motFieldSize) missing.push('MOT 固定场景尺寸')
  if (!config.motBalls || config.motBalls.length !== 10 || config.motBalls.filter(ball => ball.isTarget).length !== 4 || new Set(config.motBalls.map(ball => ball.id)).size !== 10 || config.motBalls.some(ball => ball.ballType !== (ball.isTarget ? 'target' : 'distractor') || Math.abs(ball.initialSpeed - Math.hypot(ball.vx, ball.vy)) > .001 || ball.path.length !== (config.base.motFinalSelectionSeconds * config.motFramesPerSecond + 1) * 2 || Math.abs(ball.path[0] - ball.x) > .001 || Math.abs(ball.path[1] - ball.y) > .001)) missing.push('10 个小球的身份、初始位置和完整轨迹')
  if (config.base.guardZones.length !== 3) missing.push('三个警戒区域')
  const events = config.guardEvents
  const ballById = new Map(config.motBalls?.map(ball => [ball.id, ball]) ?? [])
  const minimumEventTargets = config.version.includes(classificationRevision) ? 2 : 1
  const eventTargets = events?.filter(event => ballById.get(event.ballId)?.isTarget).length ?? 0
  const eventDistractors = events?.filter(event => ballById.get(event.ballId)?.isTarget === false).length ?? 0
  if (!events || events.length !== 5 || new Set(events.map(event => event.ballId)).size !== 5 || eventTargets < minimumEventTargets || eventTargets > 3 || eventDistractors !== 5 - eventTargets || events.some(event => event.ballType !== (ballById.get(event.ballId)?.isTarget ? 'target' : 'distractor') || !config.base.guardZones.some(zone => zone.id === event.zoneId) || event.warningAtSeconds > event.enteredAtSeconds || event.enteredAtSeconds >= event.exitedAtSeconds) || events.some((event, index) => events.some((other, otherIndex) => index !== otherIndex && event.enteredAtSeconds < other.exitedAtSeconds && other.enteredAtSeconds < event.exitedAtSeconds))) missing.push(minimumEventTargets === 2 ? '两至三个重点目标的五次互斥进入事件' : '一至三个重点目标的五次互斥进入事件')
  if (config.warningDistancePx === null) missing.push('预警触发参数')
  if (config.uavInitialDeviation === null || !config.uavDriftScript?.length) missing.push('UAV 固定初始位置和扰动脚本')
  if (config.uavStartSeconds === null || config.uavEndSeconds === null || config.uavEndSeconds - config.uavStartSeconds !== config.base.uavDurationSeconds) missing.push('UAV 固定开始和结束时间')
  const { uavStartSeconds, uavEndSeconds } = config
  if (config.version.includes(classificationRevision) && uavStartSeconds !== null && uavEndSeconds !== null &&
    (events?.some(event => event.enteredAtSeconds <= uavStartSeconds || event.exitedAtSeconds >= uavEndSeconds) ||
      config.uavDriftScript?.some(window => window.startSeconds < 0 || window.endSeconds > config.base.uavDurationSeconds || window.startSeconds >= window.endSeconds))) missing.push('警戒事件与 UAV 扰动的固定运行窗口')
  if (!config.locked) missing.push('配置锁定确认')
  if (!config.stimulusLoaderReady) missing.push('固定轨迹与扰动脚本的运行接入')
  return missing
}

export function dualAnchorRunConfigError(id: string | null | undefined, variant: DualAnchorSceneVersion = 'A'): string | null {
  const missing = validateDualAnchorRunConfig(dualAnchorClassificationConfig(id, variant))
  return missing.length ? `${id ?? '未知条件'} 固定刺激配置未完成（${missing.join('、')}）。请由研究人员确认后再启动。` : null
}
