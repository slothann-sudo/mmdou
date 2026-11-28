import fs from 'node:fs'
import { LOW_LOAD_GUARD_ZONES, isInGuardZone } from '../src/formal/attentionLoadGuardZones.ts'

const directory = new URL('../src/formal/dualAnchorScenes/', import.meta.url)
const smooth = value => {
  const u = Math.max(0, Math.min(1, value))
  return u * u * (3 - 2 * u)
}
const round = value => +value.toFixed(3)

function createVariant(a, angle) {
  const { width, height, frames, fps, diameter } = a
  const r = diameter / 2
  const dx = Math.cos(angle) * 51, dy = Math.sin(angle) * 51
  function map(x, y) {
    const edgeX = smooth((dx < 0 ? x - r : width - r - x) / 60)
    const edgeY = smooth((dy < 0 ? y - r : height - r - y) / 60)
    const guardDistance = Math.min(...LOW_LOAD_GUARD_ZONES.map(zone =>
      Math.abs(Math.hypot((x - zone.x * width) / (zone.radiusX * width), (y - zone.y * height) / (zone.radiusY * height)) - 1) *
      Math.min(zone.radiusX * width, zone.radiusY * height)))
    // Maximum displacement stays below the conservative distance to each formal boundary.
    const weight = 1 - Math.exp(-guardDistance / 54)
    return {
      x: Math.max(r, Math.min(width - r, x + dx * edgeX * weight * (.8 + .2 * Math.cos(y / 61)))),
      y: Math.max(r, Math.min(height - r, y + dy * edgeY * weight * (.95 + .05 * Math.sin(x / 94)))),
    }
  }
  const paths = a.trajectories.map(encoded => {
    const bytes = Buffer.from(encoded, 'base64')
    const source = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4)
    const next = new Float32Array(source.length)
    for (let i = 0; i < source.length; i += 2) {
      const point = map(source[i], source[i + 1])
      next[i] = point.x
      next[i + 1] = point.y
    }
    return next
  })
  const at = (id, frame) => ({ x: paths[id][2 * frame], y: paths[id][2 * frame + 1] })
  const initial = a.initial.map(ball => {
    const point = at(ball.id, 0), next = at(ball.id, 1)
    const direction = Math.atan2(next.y - point.y, next.x - point.x)
    return { ...ball, ...point, vx: ball.initialSpeed * Math.cos(direction), vy: ball.initialSpeed * Math.sin(direction), initialDirection: direction }
  })
  const final = a.final.map(ball => {
    const point = at(ball.id, frames), prior = at(ball.id, frames - 1)
    return { ...ball, ...point, finalDirection: Math.atan2(point.y - prior.y, point.x - prior.x) }
  })
  if (initial.some(ball => ball.isTarget && ball.y < 66 && Math.abs(ball.x - width / 2) < 102)) return null
  if (initial.some((ball, id) => Math.hypot(ball.x - a.initial[id].x, ball.y - a.initial[id].y) < .02) ||
      final.some((ball, id) => Math.hypot(ball.x - a.final[id].x, ball.y - a.final[id].y) < .02)) return null
  if (initial.some((ball, id) => initial.slice(id + 1).some(other => Math.hypot(ball.x - other.x, ball.y - other.y) < diameter * .55))) return null
  const events = []
  const open = new Map()
  for (let frame = 0; frame <= frames; frame++) {
    for (const ball of initial) for (const zone of LOW_LOAD_GUARD_ZONES) {
      const key = ball.id + '/' + zone.id
      if (isInGuardZone(at(ball.id, frame), width, height, [zone])) {
        if (!open.has(key)) {
          const event = { ballId: ball.id, zoneId: zone.id, enteredAtSeconds: round(frame / fps), exitedAtSeconds: null }
          open.set(key, event)
          events.push(event)
        }
      } else if (open.has(key)) {
        open.get(key).exitedAtSeconds = round(frame / fps)
        open.delete(key)
      }
    }
    if (open.size > 1) return null
  }
  if (events.length !== 5 || events.some((event, i) => Object.keys(event).some(key => a.events[i]?.[key] !== event[key]))) return null
  return {
    ...a, version: 'mot-scene-b-1', initial, final,
    trajectories: paths.map(path => Buffer.from(path.buffer).toString('base64')),
    directionChanges: a.directionChanges.map((nodes, id) => nodes.map(node => ({ ...node, ...at(id, node.frame) }))),
    events: a.events,
  }
}

for (let number = 1; number <= 8; number++) {
  const id = 'G0' + number
  const source = JSON.parse(fs.readFileSync(new URL(id + '.json', directory), 'utf8'))
  const candidates = Array.from({ length: 48 }, (_, index) => createVariant(source, number * .71 + index * Math.PI / 24))
    .filter(Boolean)
  if (!candidates.length) throw new Error(id + ' has no validated B scene')
  const score = scene => scene.initial.reduce((sum, ball, i) => sum + Math.hypot(ball.x - source.initial[i].x, ball.y - source.initial[i].y), 0)
  candidates.sort((left, right) => score(right) - score(left))
  const scene = candidates[0]
  fs.writeFileSync(new URL(id + '-B.json', directory), JSON.stringify(scene) + '\n')
  console.log(id + '-B', 'mean start displacement', round(score(scene) / 10), 'events', scene.events.map(event => event.enteredAtSeconds))
}
