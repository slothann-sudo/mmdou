import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { dualAnchorClassificationConfig } from '../src/formal/dualAnchorRunConfig.ts'
import { g02BoundaryGap } from '../src/formal/continuityRevisitG02.ts'
import { baselineConfig, dispersionIssues, distance, inspectDispersion, point } from './auditDualAnchorTargetDispersion.mjs'

const angles = Array.from({ length: 16 }, (_, index) => index * Math.PI / 8)
const turns = [-.032, -.024, -.016, -.008, 0, .008, .016, .024, .032]
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle))
const output = {}

function safePosition(config, x, y, frame) {
  const { fps, fieldSize: { width, height } } = config.motScene
  if (x < 12 || x > width - 12 || y < 12 || y > height - 12) return false
  const p = { x, y }
  return config.base.guardZones.every(zone => {
    const normalized = Math.hypot((x / width - zone.x) / zone.radiusX, (y / height - zone.y) / zone.radiusY)
    return (normalized - 1) * Math.min(560 * zone.radiusX, 390 * zone.radiusY) >= 15.15 &&
      (frame > 9 * fps || g02BoundaryGap(p, zone, width, height) > 30.1)
  })
}

export function steer(config, original, speed, start, direction, shift, offset, spread) {
  const { frames } = config.motScene
  const result = original.slice()
  let { x, y } = point(original, start)
  const toward = point(original, start === 0 ? 1 : start - direction)
  let heading = Math.atan2(y - toward.y, x - toward.x) + (start === 0 ? Math.PI : 0)
  if (start === 0 && direction === 1) {
    x += shift.x * .75; y += shift.y * .75
    if (!safePosition(config, x, y, 0)) return null
    result[0] = x; result[1] = y
  }
  let lastTurn = 0
  for (let frame = start + direction; frame >= 0 && frame <= frames; frame += direction) {
    const frameSpeed = speed[direction < 0 ? frame + 1 : frame]
    const lookahead = Math.min(frames, Math.max(0, frame + direction * 75))
    const reference = point(original, lookahead)
    const weight = Math.exp(-(((lookahead - offset) / spread) ** 2) / 2)
    const preferred = Math.atan2(reference.y + shift.y * weight - y, reference.x + shift.x * weight - x)
    let best
    for (const turn of turns) {
      const angle = heading + turn
      const dx = Math.cos(angle) * frameSpeed, dy = Math.sin(angle) * frameSpeed
      if (!safePosition(config, x + dx, y + dy, frame)) continue
      let reach = 0
      for (const ahead of [12, 24, 36, 48, 60]) {
        const n = Math.min(42, ahead), chord = turn ? Math.sin(n * turn / 2) / Math.sin(turn / 2) : n
        const mid = heading + (n + 1) * turn / 2, end = heading + n * turn
        const step = Math.max(.30, frameSpeed)
        const a = x + step * (Math.cos(mid) * chord + Math.cos(end) * (ahead - n))
        const b = y + step * (Math.sin(mid) * chord + Math.sin(end) * (ahead - n))
        if (!safePosition(config, a, b, frame + direction * ahead)) break
        reach = ahead
      }
      const cost = (60 - reach) * .05 + Math.abs(wrap(angle + 18 * turn - preferred)) * .42 + Math.abs(turn - lastTurn) * 3 + Math.abs(turn) * 4
      if (!best || cost < best.cost) best = { angle, dx, dy, turn, cost }
    }
    if (!best) return null
    x += best.dx; y += best.dy
    result[2 * frame] = x; result[2 * frame + 1] = y
    heading = best.angle; lastTurn = best.turn
  }
  return result
}

function* alternatives(config, ball) {
  const { frames, fps } = config.motScene
  const path = ball.path
  const event = config.guardEvents.find(e => e.ballId === ball.id)
  const magnitudes = event ? [65, 125, 210] : [35, 65, 110, 180, 270]
  const shifts = magnitudes.flatMap(m => angles.map(a => ({ x: m * Math.cos(a), y: m * Math.sin(a) })))
  const speed = Float64Array.from({ length: frames + 1 }, (_, i) => i ? distance(point(path, i), point(path, i - 1)) : 0)
  if (!event) {
    for (const shift of shifts) {
      const copy = path.map((value, i) => value + (i % 2 ? shift.y : shift.x))
      let valid = true
      for (let f = 0; valid && f <= frames; f++) {
        const { x, y } = point(copy, f)
        valid = safePosition(config, x, y, f)
      }
      if (valid) yield copy
    }
  }
  // Anchor outside the protected transit. Entry, exit and the existing warning approach are kept verbatim.
  const cuts = event ? [
    [Math.floor((event.warningAtSeconds - .7) * fps), -1],
    [Math.ceil((event.exitedAtSeconds + 1.35) * fps), 1],
  ] : [[0, 1], [Math.round(6 * fps), 1], [Math.round(13 * fps), 1]]
  for (const [start, direction] of cuts) {
    if ((start < 1 && event) || start >= frames) continue
    for (const shift of shifts) {
      const mid = direction < 0 ? .4 * start : (start + frames) / 2
      const path = steer(config, ball.path, speed, start, direction, shift, mid, (frames + 1) / 2.5)
      if (path) yield path
    }
  }
}

function pathCost(candidate, original, config, ballId) {
  let cost = 0
  const { frames } = config.motScene
  for (let f = 0; f <= frames; f += 12) {
    const p = point(candidate, f)
    cost += distance(p, point(original, f))
    for (const ball of config.motBalls) {
      if (ball.id !== ballId) cost += Math.max(0, 24 - distance(p, point(ball.path, f))) * (f === 0 ? 70 : 3)
    }
  }
  return cost
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
for (let i = 1; i <= 8; i++) for (const variant of ['A', 'B']) {
  const id = 'G0' + i, key = id + variant
  const config = baselineConfig(dualAnchorClassificationConfig(id, variant), key)
  const issues = dispersionIssues(inspectDispersion(config))
  if (!issues.length) continue
  let best
  for (const ball of config.motBalls.filter(ball => ball.isTarget)) {
    for (const path of alternatives(config, ball)) {
      const { x, y } = point(path, 0)
      if (x > 210 && x < 550 && y < 85) continue
      if (!safePosition(config, x, y, 0)) continue
      if (config.motBalls.some(other => other.id !== ball.id && distance({ x, y }, point(other.path, 0)) < 24)) continue
      const candidate = { ...config, motBalls: config.motBalls.map(other => other.id === ball.id ? { ...other, path } : other) }
      if (dispersionIssues(inspectDispersion(candidate, 12)).length) continue
      const cost = pathCost(path, ball.path, config, ball.id)
      if (best && cost >= best.cost) continue
      const stats = inspectDispersion(candidate)
      if (dispersionIssues(stats).length) continue
      best = { id: ball.id, path, cost, stats }
    }
  }
  if (!best) throw Error(key + ' has no single-ball refinement')
  output[key] = { [best.id]: Buffer.from(best.path.buffer).toString('base64') }
  console.log(key, 'ball', best.id + 1, 'mean', best.stats.averageDistance.toFixed(1), best.stats.zones.map(z => z.pair.total.toFixed(2)))
}
fs.writeFileSync(new URL('../src/formal/dualAnchorScenes/guard-spatial-v1.json', import.meta.url), JSON.stringify(output) + '\n')
}
