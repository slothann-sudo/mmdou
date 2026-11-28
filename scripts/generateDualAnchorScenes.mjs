import fs from 'node:fs'
import { createMotEngine } from '../src/pretests/main/motEngine.ts'
import { n0MotParams } from '../src/formal/n0Trial.ts'
import { ATTENTION_LOAD_LOW } from '../src/formal/attentionLoadLowTrial.ts'
import { advanceGuardedMot, isInGuardZone, placeOutsideGuardZones, scheduleGuardMotionOpportunity, LOW_LOAD_GUARD_ZONES } from '../src/formal/attentionLoadGuardZones.ts'
import { g02BoundaryGap } from '../src/formal/continuityRevisitG02.ts'

const practice = process.argv.includes('--practice')
const durationSeconds = 32
const opportunityAt = 9
const WIDTH = 760, HEIGHT = 400, FPS = 60, FRAMES = durationSeconds * FPS
const SEEDS = { G01: 4492 }
const outputDir = new URL('../src/formal/dualAnchorScenes/', import.meta.url)

function paramsFor(seed) {
  const params = n0MotParams(seed)
  params.speed *= ATTENTION_LOAD_LOW.motSpeedMultiplier
  params.movement = '连续随机运动'
  params.trackingSeconds = 38
  return params
}

function simulate(seed, record = false) {
  const params = paramsFor(seed)
  const engine = createMotEngine(params, WIDTH, HEIGHT)
  placeOutsideGuardZones(engine, WIDTH, HEIGHT, params.diameter, ATTENTION_LOAD_LOW.initialZoneMarginPx)
  const initial = engine.targets.map(({ id, x, y, vx, vy, isTarget }) => ({ id, ballType: isTarget ? 'target' : 'distractor', x, y, vx, vy, isTarget, initialDirection: Math.atan2(vy, vx), initialSpeed: Math.hypot(vx, vy) }))
  const positions = record ? Array.from({ length: 10 }, () => new Float32Array((FRAMES + 1) * 2)) : null
  const directionChanges = record ? Array.from({ length: 10 }, () => []) : null
  const boundaryEvents = record ? Array.from({ length: 10 }, () => []) : null
  const collisionEvents = record ? [] : null
  const storeFrame = frame => {
    if (!positions) return
    for (const ball of engine.targets) {
      positions[ball.id][frame * 2] = ball.x
      positions[ball.id][frame * 2 + 1] = ball.y
    }
  }
  storeFrame(0)
  let opportunity = null
  const open = new Map(), events = []
  for (let frame = 1; frame <= FRAMES; frame++) {
    const seconds = frame / FPS
    if (frame === opportunityAt * FPS) opportunity = scheduleGuardMotionOpportunity(engine.targets, seed, WIDTH, HEIGHT, opportunityAt)
    const before = record ? engine.targets.map(({ x, y, vx, vy }) => ({ x, y, vx, vy })) : null
    advanceGuardedMot(engine, params, WIDTH, HEIGHT, 1 / FPS, seconds, opportunity, ATTENTION_LOAD_LOW.zoneHitPaddingPx)
    storeFrame(frame)
    if (record) {
      for (const ball of engine.targets) {
        const prior = before[ball.id]
        const oldAngle = Math.atan2(prior.vy, prior.vx), angle = Math.atan2(ball.vy, ball.vx)
        const turn = Math.atan2(Math.sin(angle - oldAngle), Math.cos(angle - oldAngle))
        if (Math.abs(turn) > .01) directionChanges[ball.id].push({ frame, x: Number(ball.x.toFixed(3)), y: Number(ball.y.toFixed(3)), angle: Number(angle.toFixed(5)) })
        if ((ball.x === params.diameter / 2 || ball.x === WIDTH - params.diameter / 2 || ball.y === params.diameter / 2 || ball.y === HEIGHT - params.diameter / 2) && (Math.abs(ball.vx - prior.vx) > .01 || Math.abs(ball.vy - prior.vy) > .01)) boundaryEvents[ball.id].push(frame)
      }
      for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) {
        const prior = Math.hypot(before[i].x - before[j].x, before[i].y - before[j].y)
        const current = Math.hypot(engine.targets[i].x - engine.targets[j].x, engine.targets[i].y - engine.targets[j].y)
        if (prior >= params.diameter * .5 && current < params.diameter * .5) collisionEvents.push({ frame, ballIds: [i, j] })
      }
    }
    for (const ball of engine.targets) for (const zone of LOW_LOAD_GUARD_ZONES) {
      const key = `${ball.id}:${zone.id}`
      const inside = isInGuardZone(ball, WIDTH, HEIGHT, [zone])
      if (inside && !open.has(key)) {
        const event = { id: `E${String(events.length + 1).padStart(2, '0')}`, ballId: ball.id, zoneId: zone.id, order: events.length + 1, enteredAtSeconds: seconds, exitedAtSeconds: null }
        events.push(event); open.set(key, event)
      } else if (!inside && open.has(key)) {
        open.get(key).exitedAtSeconds = seconds; open.delete(key)
      }
    }
    if (!record && events.length > 5) return null
  }
  for (const event of open.values()) event.exitedAtSeconds = durationSeconds
  const byId = new Map(initial.map(ball => [ball.id, ball]))
  if (events.length !== 5 || new Set(events.map(event => event.ballId)).size !== 5 || events.filter(event => byId.get(event.ballId).isTarget).length !== 1 || events.some((event, index) => index && events[index - 1].exitedAtSeconds + .15 >= event.enteredAtSeconds) || events.some(event => event.exitedAtSeconds - event.enteredAtSeconds < .25 || event.exitedAtSeconds >= durationSeconds - .1)) return null
  if (!record) return { seed, initial, events }
  for (const event of events) {
    const zone = LOW_LOAD_GUARD_ZONES.find(zone => zone.id === event.zoneId)
    let frame = Math.round(event.enteredAtSeconds * FPS)
    while (frame > 0 && g02BoundaryGap({ x: positions[event.ballId][frame * 2], y: positions[event.ballId][frame * 2 + 1] }, zone, WIDTH, HEIGHT) <= params.diameter * 1.25) frame--
    event.warningAtSeconds = Number(((frame + 1) / FPS).toFixed(3))
    event.enteredAtSeconds = Number(event.enteredAtSeconds.toFixed(3))
    event.exitedAtSeconds = Number(event.exitedAtSeconds.toFixed(3))
    event.ballType = byId.get(event.ballId).isTarget ? 'target' : 'distractor'
  }
  const final = engine.targets.map(ball => ({ id: ball.id, x: Number(ball.x.toFixed(3)), y: Number(ball.y.toFixed(3)), finalDirection: Number(Math.atan2(ball.vy, ball.vx).toFixed(5)), finalSpeed: Number(Math.hypot(ball.vx, ball.vy).toFixed(5)), state: 'moving' }))
  return { version: 'mot-scene-2', seed, width: WIDTH, height: HEIGHT, fps: FPS, frames: FRAMES, durationSeconds, speed: params.speed, diameter: params.diameter, movement: params.movement, boundary: params.boundary, overlap: params.overlap, initial, trajectories: positions.map(array => Buffer.from(array.buffer).toString('base64')), directionChanges, boundaryEvents, collisionEvents, final, events }
}

function distance(a, b) {
  // Average nearest-neighbour displacement of starting positions; insensitive to ball-ID swaps.
  return a.initial.reduce((sum, ball) => sum + Math.min(...b.initial.map(other => Math.hypot(ball.x - other.x, ball.y - other.y))), 0) / 10
}

function nearSamples(scene) {
  const paths = scene.trajectories.map(encoded => {
    const bytes = Buffer.from(encoded, 'base64')
    return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
  })
  let count = 0
  for (let frame = 0; frame <= FRAMES; frame += 15) for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) {
    if (Math.hypot(paths[i][frame * 2] - paths[j][frame * 2], paths[i][frame * 2 + 1] - paths[j][frame * 2 + 1]) < 40) count++
  }
  return count
}

if (practice) {
  const original = simulate(29612, true)
  const duration = 17
  const frames = duration * FPS
  const rate = original.frames / frames
  const paths = original.trajectories.map(encoded => {
    const bytes = Buffer.from(encoded, 'base64')
    const source = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4)
    const path = new Float32Array((frames + 1) * 2)
    for (let frame = 0; frame <= frames; frame++) {
      const sourceFrame = Math.min(frame * rate, original.frames)
      const left = Math.floor(sourceFrame), right = Math.min(left + 1, original.frames)
      const fraction = sourceFrame - left
      for (let axis = 0; axis < 2; axis++) {
        const a = source[2 * left + axis], b = source[2 * right + axis]
        path[2 * frame + axis] = a + (b - a) * fraction
      }
    }
    return path
  })
  const events = original.events.map(event => {
    const zone = LOW_LOAD_GUARD_ZONES.find(zone => zone.id === event.zoneId)
    const path = paths[event.ballId]
    const point = frame => ({ x: path[frame * 2], y: path[frame * 2 + 1] })
    let entry = 1
    while (entry <= frames && !isInGuardZone(point(entry), WIDTH, HEIGHT, [zone])) entry++
    if (entry > frames) throw new Error('Missing practice entry: ' + event.id)
    let exit = entry + 1
    while (exit <= frames && isInGuardZone(point(exit), WIDTH, HEIGHT, [zone])) exit++
    let warning = entry
    while (warning > 0 && g02BoundaryGap(point(warning - 1), zone, WIDTH, HEIGHT) <= original.diameter * 1.25) warning--
    return { ...event, enteredAtSeconds: +(entry / FPS).toFixed(3), exitedAtSeconds: +(exit / FPS).toFixed(3), warningAtSeconds: +(warning / FPS).toFixed(3) }
  })
  const scene = {
    ...original, version: 'practice-mot-17-v1', durationSeconds: duration, frames, speed: original.speed * rate,
    initial: original.initial.map(ball => ({ ...ball, vx: ball.vx * rate, vy: ball.vy * rate, initialSpeed: ball.initialSpeed * rate })),
    trajectories: paths.map(path => Buffer.from(path.buffer).toString('base64')),
    directionChanges: original.directionChanges.map(nodes => nodes.map(node => ({ ...node, frame: Math.round(node.frame / rate) }))),
    boundaryEvents: original.boundaryEvents.map(nodes => nodes.map(frame => Math.round(frame / rate))),
    collisionEvents: original.collisionEvents.map(node => ({ ...node, frame: Math.round(node.frame / rate) })),
    final: original.final.map(ball => ({ ...ball, finalSpeed: ball.finalSpeed * rate })),
    events,
  }
  fs.writeFileSync(new URL('../src/pretest/practiceMotScene.json', import.meta.url), JSON.stringify(scene) + '\n')
  console.log({ duration, events })
  process.exit(0)
}

const selected = []
const original = JSON.parse(fs.readFileSync(new URL('../src/formal/dualAnchorFixedStimulus.json', import.meta.url)))
selected.push({ seed: SEEDS.G01, initial: original.initial, events: original.events })
for (let seed = 4493; selected.length < 8 && seed < 200000; seed++) {
  const candidate = simulate(seed)
  if (!candidate) continue
  if (candidate.events[0].enteredAtSeconds > 10 || candidate.events[4].enteredAtSeconds > 29 || selected.some(scene => distance(scene, candidate) < 52 || Math.abs(scene.events[0].enteredAtSeconds - candidate.events[0].enteredAtSeconds) < .2 && distance(scene, candidate) < 70)) continue
  const full = simulate(seed, true)
  const closeApproaches = full ? nearSamples(full) : 0
  if (!full || full.collisionEvents.length > 55 || closeApproaches < 70 || closeApproaches > 140) continue
  selected.push({ ...candidate, full })
  console.log(`selected G${String(selected.length).padStart(2, '0')}: seed ${seed}`)
}
if (selected.length !== 8) throw new Error(`Only ${selected.length} valid scenes found`)
fs.mkdirSync(outputDir, { recursive: true })
for (let i = 0; i < selected.length; i++) {
  const id = `G${String(i + 1).padStart(2, '0')}`
  const scene = selected[i].full ?? simulate(selected[i].seed, true)
  if (!scene) throw new Error(`${id} changed during recording`)
  fs.writeFileSync(new URL(`${id}.json`, outputDir), JSON.stringify({ conditionId: id, ...scene }) + '\n')
  console.log(JSON.stringify({ id, seed: scene.seed, targets: scene.initial.filter(ball => ball.isTarget).map(ball => ball.id), initial: scene.initial.map(ball => [Math.round(ball.x), Math.round(ball.y)]), final: scene.final.map(ball => [Math.round(ball.x), Math.round(ball.y)]), eventTimes: scene.events.map(event => event.enteredAtSeconds), eventBalls: scene.events.map(event => event.ballId), zones: scene.events.map(event => event.zoneId), directionChanges: scene.directionChanges.map(nodes => nodes.length).reduce((a, b) => a + b), collisions: scene.collisionEvents.length, nearSamples: nearSamples(scene) }))
}
