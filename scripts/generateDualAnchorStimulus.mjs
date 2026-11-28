import fs from 'node:fs'
import { createMotEngine } from '../src/pretests/main/motEngine.ts'
import { n0MotParams } from '../src/formal/n0Trial.ts'
import { ATTENTION_LOAD_LOW } from '../src/formal/attentionLoadLowTrial.ts'
import { advanceGuardedMot, isInGuardZone, placeOutsideGuardZones, scheduleGuardMotionOpportunity, LOW_LOAD_GUARD_ZONES } from '../src/formal/attentionLoadGuardZones.ts'
import { createStabilityTrial } from '../src/formal/uavStabilityTrial.ts'
import { DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT } from '../src/formal/dualAnchorExperiment.ts'
import { g02BoundaryGap } from '../src/formal/continuityRevisitG02.ts'

const seed = 4492
const width = 760
const height = 400
const frames = 32 * 60
const params = n0MotParams(seed)
params.speed *= ATTENTION_LOAD_LOW.motSpeedMultiplier
params.movement = '连续随机运动'
params.trackingSeconds = 38
const engine = createMotEngine(params, width, height)
placeOutsideGuardZones(engine, width, height, params.diameter, ATTENTION_LOAD_LOW.initialZoneMarginPx)
const initial = engine.targets.map(({ id, x, y, vx, vy, isTarget }) => ({ id, x, y, vx, vy, isTarget }))
const positions = Array.from({ length: 10 }, () => new Float32Array((frames + 1) * 2))
const storeFrame = frame => {
  for (const ball of engine.targets) {
    positions[ball.id][frame * 2] = ball.x
    positions[ball.id][frame * 2 + 1] = ball.y
  }
}
storeFrame(0)
let opportunity = null
const open = new Map()
const events = []
for (let frame = 1; frame <= frames; frame++) {
  const seconds = frame / 60
  if (frame === 9 * 60) opportunity = scheduleGuardMotionOpportunity(engine.targets, seed, width, height, 9)
  advanceGuardedMot(engine, params, width, height, 1 / 60, seconds, opportunity, ATTENTION_LOAD_LOW.zoneHitPaddingPx)
  storeFrame(frame)
  for (const ball of engine.targets) for (const zone of LOW_LOAD_GUARD_ZONES) {
    const key = `${ball.id}:${zone.id}`
    const inside = isInGuardZone(ball, width, height, [zone])
    if (inside && !open.has(key)) {
      const event = { id: `E${String(events.length + 1).padStart(2, '0')}`, ballId: ball.id, zoneId: zone.id, order: events.length + 1, enteredAtSeconds: seconds, exitedAtSeconds: null }
      events.push(event)
      open.set(key, event)
    } else if (!inside && open.has(key)) {
      open.get(key).exitedAtSeconds = seconds
      open.delete(key)
    }
  }
}
for (const event of open.values()) event.exitedAtSeconds = 32
for (const event of events) {
  const zone = LOW_LOAD_GUARD_ZONES.find(item => item.id === event.zoneId)
  let frame = Math.round(event.enteredAtSeconds * 60)
  while (frame > 0 && g02BoundaryGap({ x: positions[event.ballId][frame * 2], y: positions[event.ballId][frame * 2 + 1] }, zone, width, height) <= params.diameter / 2 * 2.5) frame--
  event.warningAtSeconds = Number(((frame + 1) / 60).toFixed(3))
  event.enteredAtSeconds = Number(event.enteredAtSeconds.toFixed(3))
  event.exitedAtSeconds = Number(event.exitedAtSeconds.toFixed(3))
}
const uavSeeds = { low: seed, high: 4 }
const flight = load => createStabilityTrial(uavSeeds[load], load, load === 'high' ? DUAL_ANCHOR_HIGH_UAV_ENHANCEMENT : undefined)
const windows = load => flight(load).driftWindows.map(window => ({ startSeconds: Number(window.startSeconds.toFixed(3)), endSeconds: Number(window.endSeconds.toFixed(3)), direction: window.direction, strength: Number(window.strength.toFixed(5)), speedMultiplier: window.speedMultiplier ?? 1 }))
const data = {
  seed, uavSeeds, width, height, fps: 60, frames, speed: params.speed, initial,
  trajectories: positions.map(array => Buffer.from(array.buffer).toString('base64')),
  events, lowDrifts: windows('low'), highDrifts: windows('high'),
  lowCooldowns: flight('low').stableCooldownSeconds.map(value => Number(value.toFixed(3))),
}
fs.writeFileSync(new URL('../src/formal/dualAnchorFixedStimulus.json', import.meta.url), JSON.stringify(data) + '\n')
console.log(JSON.stringify({ seed, uavSeeds, field: [width, height], speed: params.speed, initial, events, lowDrifts: data.lowDrifts, highDrifts: data.highDrifts, lowCooldowns: data.lowCooldowns }, null, 2))
