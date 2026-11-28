import fs from 'node:fs'
import previous from '../src/formal/dualAnchorScenes/guard-timing-v4.json' with { type: 'json' }
import parallelBaseline from '../src/formal/dualAnchorScenes/guard-timing-v5.json' with { type: 'json' }
import { decodePath, dualAnchorClassificationTargetIds, dualAnchorRunConfig } from '../src/formal/dualAnchorRunConfig.ts'
import { LOW_LOAD_GUARD_ZONES, isInGuardZone } from '../src/formal/attentionLoadGuardZones.ts'
import { G03_EVENT_WARNING } from '../src/formal/dualAnchorG03.ts'
import { g02BoundaryGap } from '../src/formal/continuityRevisitG02.ts'

const parallel = process.argv.includes('--parallel')
const extended = parallel || process.argv.includes('--extended')
const output = new URL(parallel ? '../src/formal/dualAnchorScenes/guard-timing-v6.json' : extended ? '../src/formal/dualAnchorScenes/guard-timing-v5.json' : '../src/formal/dualAnchorScenes/guard-timing-v2.json', import.meta.url)
const width = 760, height = 400, fps = 60, frames = (extended ? 42 : 32) * fps, stride = 12, knots = frames / stride + 1
const radius = 12, speed = 26.55, warning = radius * G03_EVENT_WARNING.approachDistanceInBallRadii
// Tracking-relative transit centers, spaced equally across all conditions.
const centerTimes = [12.8, 16.8, 20.8, 24.8, 28.8]
const zones = LOW_LOAD_GUARD_ZONES.map(zone => ({
  ...zone, cx: zone.x * width, cy: zone.y * height, rx: zone.radiusX * width, ry: zone.radiusY * height,
}))
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const underMemoryPrompt = ({ x, y }) => x > 210 && x < 550 && y < 85
const pointAt = (path, frame) => ({ x: path[2 * frame], y: path[2 * frame + 1] })
const clearance = (p, z) => (Math.hypot((p.x - z.cx) / z.rx, (p.y - z.cy) / z.ry) - 1) * Math.min(z.rx, z.ry)

const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle))
const stepLength = speed / fps
const parallelCenters = [14.55, 20.10, 26.05, 31.55, 37.25]
const sampleFrames = Array.from({ length: frames / 15 + 1 }, (_, i) => i * 15)

function spatialCost(path, id, paths, targets, reference) {
  let cost = 0
  let targetPairDistance = 0
  for (const frame of sampleFrames) {
    const p = pointAt(path, frame), old = pointAt(reference, frame)
    cost += Math.hypot(p.x - old.x, p.y - old.y) * .12
    for (const [otherId, other] of paths.entries()) {
      if (otherId === id || !other) continue
      const q = pointAt(other, frame), distance = Math.hypot(p.x - q.x, p.y - q.y)
      cost += Math.max(0, 33 - distance) * (frame === 0 ? 180 : 3)
      if (targets.has(id) && targets.has(otherId)) {
        targetPairDistance += distance
        cost += Math.max(0, 155 - distance) * (frame === 0 ? 3 : 1.55)
        cost += Math.max(0, distance - 380) * .30
        for (let thirdId = otherId + 1; thirdId < paths.length; thirdId++) {
          if (thirdId === id || !paths[thirdId] || !targets.has(thirdId)) continue
          const r = pointAt(paths[thirdId], frame)
          const diameter = Math.max(distance, Math.hypot(p.x - r.x, p.y - r.y), Math.hypot(q.x - r.x, q.y - r.y))
          cost += Math.max(0, 160 - diameter) * 4
        }
      }
    }
  }
  if (targets.has(id)) {
    const staticTargets = [...targets].filter(otherId => otherId !== id)
    for (const frame of sampleFrames) for (let i = 0; i < staticTargets.length; i++) {
      const a = pointAt(paths[staticTargets[i]], frame)
      for (const otherId of staticTargets.slice(i + 1)) {
        const b = pointAt(paths[otherId], frame)
        targetPairDistance += Math.hypot(a.x - b.x, a.y - b.y)
      }
    }
    const mean = targetPairDistance / (sampleFrames.length * 6)
    cost += (Math.max(0, 285 - mean) ** 2 + Math.max(0, mean - 330) ** 2) * 12
  }
  return cost
}

// Keep the entry, interior transit, and exit at the baseline travel speed.
function transitPath(original, event, group, variant, attempt) {
  const path = new Float32Array((frames + 1) * 2)
  const zone = zones.find(z => z.id === event.zoneId)
  const i = event.order - 1
  const slot = parallel
    ? parallelCenters[i] + (((group * (3 + i) + (variant === 'B' ? 5 : 0) + i * 7) % 11) - 5) * .045 +
      (group === 5 && variant === 'B' && i === 4 ? .20 : 0)
    : extended ? [13.6, 19.5, 26.3, 32.15, 39.2][i] + (((group * (3 + i) + (variant === 'B' ? 5 : 0) + i * 7) % 11) - 5) * .035 : centerTimes[i]
  const middle = Math.round(slot * fps)
  const half = 144
  const tilt = ((group * 7 + event.ballId * 3 + (variant === 'B' ? 3 : 0) + attempt * 5) % 13 - 6) * .034
  const first = pointAt(original, Math.min(middle - half, original.length / 2 - 2)), last = pointAt(original, Math.min(middle + half, original.length / 2 - 1))
  const initialDirection = Math.sign((last.x - first.x) * Math.sin(tilt) + (last.y - first.y) * Math.cos(tilt)) || 1
  const direction = attempt % 2 ? -initialDirection : initialDirection
  const angle = Math.atan2(Math.cos(tilt) * direction, Math.sin(tilt) * direction)
  const write = (frame, x, y) => { path[frame * 2] = x; path[frame * 2 + 1] = y }
  for (let frame = middle - half; frame <= middle + half; frame++) {
    const d = (frame - middle) * stepLength
    write(frame, zone.cx + d * Math.cos(angle), zone.cy + d * Math.sin(angle))
  }

  for (const sign of [-1, 1]) {
    if (!steer(path, original, middle + sign * half, sign, angle + (sign < 0 ? Math.PI : 0), attempt, !extended || attempt < 18)) return null
  }
  return path
}

  function safe(x, y, frame) {
    if (x < radius || x > width - radius || y < radius || y > height - radius) return false
    const p = { x, y }
    return zones.every(z => clearance(p, z) >= 16 && (frame > 540 || g02BoundaryGap(p, z, width, height) > warning + 1))
  }

function steer(path, original, start, sign, heading, attempt, followReference = true, travelStep = stepLength) {
  const initialHeading = heading
    let { x, y } = pointAt(path, start)
    let previousTurn = 0
    for (let frame = start + sign; frame >= 0 && frame <= frames; frame += sign) {
      const offset = 55 + (attempt % 5) * 14
      const reference = pointAt(original, clamp(frame + sign * offset, 0, original.length / 2 - 1))
      const preferred = followReference ? Math.atan2(reference.y - y, reference.x - x)
        : initialHeading + Math.sin((frame - start) / 150 + attempt) * 1.2
      let best = null
      for (const turn of [-.032, -.024, -.016, -.008, 0, .008, .016, .024, .032]) {
        const h = heading + turn
        const dx = Math.cos(h), dy = Math.sin(h)
        if (!safe(x + dx * travelStep, y + dy * travelStep, frame)) continue
        let reach = 0
        for (const ahead of [8, 16, 24, 32, 40, 48, 56, 64]) {
          const turnFrames = Math.min(ahead, 45)
          const chord = turn ? Math.sin(turnFrames * turn / 2) / Math.sin(turn / 2) : turnFrames
          const midHeading = heading + (turnFrames + 1) * turn / 2
          const endHeading = heading + turnFrames * turn
          const nextX = x + travelStep * (Math.cos(midHeading) * chord + Math.cos(endHeading) * (ahead - turnFrames))
          const nextY = y + travelStep * (Math.sin(midHeading) * chord + Math.sin(endHeading) * (ahead - turnFrames))
          if (!safe(nextX, nextY, frame + sign * ahead)) break
          reach = ahead
        }
        // Look ahead for room to turn, then favor the original path and gradual steering.
        const cost = (64 - reach) * .045 + Math.abs(wrap(h + turn * 18 - preferred)) * .34 +
          Math.abs(turn - previousTurn) * 3 + Math.abs(turn) * 4
        if (!best || cost < best.cost) best = { h, dx, dy, turn, cost }
      }
      if (!best) return null
      x += best.dx * travelStep
      y += best.dy * travelStep
      heading = best.h
      previousTurn = best.turn
      path[2 * frame] = x; path[2 * frame + 1] = y
    }
  return path
}

function extendSafePath(original) {
  const last = original.length / 2 - 1
  // Retain as much of the original playback as possible while giving the ball room to turn.
  for (let join = last; join >= last - 180; join -= 12) {
    const p = pointAt(original, join), q = pointAt(original, join - 1)
    const dx = p.x - q.x, dy = p.y - q.y
    const path = new Float32Array((frames + 1) * 2)
    path.set(original.subarray(0, (join + 1) * 2))
    for (let attempt = 0; attempt < 8; attempt++) {
      if (steer(path, original, join, 1, Math.atan2(dy, dx), attempt, false, Math.hypot(dx, dy))) return path
    }
  }
  throw Error('Could not extend safe trajectory')
}

// Keep the original samples when they already clear the guard and the prompt.
function revisePath(original, isTarget) {
  let safe = true
  for (let frame = 0; safe && frame <= frames; frame++) {
    const p = pointAt(original, frame)
    safe = zones.every(z => clearance(p, z) >= 16 && (frame > 540 || g02BoundaryGap(p, z, width, height) > warning))
  }
  if (safe && (!isTarget || !underMemoryPrompt(pointAt(original, 0)))) return original
  const reference = Array.from({ length: knots }, (_, index) => pointAt(original, index * stride))
  if (isTarget && underMemoryPrompt(reference[0])) {
    const { x, y } = reference[0]
    const candidates = [{ x: 208, y }, { x: 552, y }, { x, y: 87 }].filter(p => zones.every(z => g02BoundaryGap(p, z, width, height) >= warning + 3))
    candidates.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
    if (candidates.length) {
      const initial = candidates[0]
      for (let i = 0; i < 24; i++) {
        const t = i / 24, weight = 1 - t * t * (3 - 2 * t)
        reference[i].x += (initial.x - x) * weight
        reference[i].y += (initial.y - y) * weight
      }
    }
  }
  function constrain(point, index) {
    let { x, y } = point
    if (index === 0 && isTarget && underMemoryPrompt(point)) {
      const candidates = [{ x: 210, y }, { x: 550, y }, { x, y: 85 }].filter(candidate => zones.every(z => g02BoundaryGap(candidate, z, width, height) >= warning + 3))
      if (candidates.length) {
        candidates.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
        ;({ x, y } = candidates[0])
      }
    }
    for (const z of zones) {
      const angle = Math.atan2(y - z.cy, x - z.cx)
      const boundary = 1 / Math.hypot(Math.cos(angle) / z.rx, Math.sin(angle) / z.ry)
      const margin = index * stride <= 540 ? Math.max(warning + 3, boundary * 17 / Math.min(z.rx, z.ry)) : boundary * 17 / Math.min(z.rx, z.ry)
      if (Math.hypot(x - z.cx, y - z.cy) < boundary + margin) {
        x = z.cx + Math.cos(angle) * (boundary + margin)
        y = z.cy + Math.sin(angle) * (boundary + margin)
      }
    }
    return { x: clamp(x, radius, width - radius), y: clamp(y, radius, height - radius) }
  }
  let points = reference.map(constrain)
  for (let step = 0; step < 650; step++) {
    const previous = points
    points = previous.map((p, i) => {
      const a = previous[i - 1], b = previous[i + 1], source = reference[i]
      let x = p.x + (source.x - p.x) * .011, y = p.y + (source.y - p.y) * .011
      if (a && b) {
        const oldA = reference[i - 1], oldB = reference[i + 1]
        x += .18 * ((a.x + b.x) / 2 - p.x - (oldA.x + oldB.x - 2 * source.x) * .28)
        y += .18 * ((a.y + b.y) / 2 - p.y - (oldA.y + oldB.y - 2 * source.y) * .28)
      }
      for (const j of [i - 1, i + 1]) {
        const neighbor = previous[j]
        if (!neighbor) continue
        const dx = neighbor.x - p.x, dy = neighbor.y - p.y, length = Math.hypot(dx, dy)
        if (length < .01) continue
        const adjustment = .23 * (length - clamp(length, 4.8, 6.35)) / length
        x += dx * adjustment
        y += dy * adjustment
      }
      return constrain({ x, y }, i)
    })
  }
  const path = new Float32Array((frames + 1) * 2)
  for (let frame = 0; frame <= frames; frame++) {
    const i = Math.floor(frame / stride), t = (frame % stride) / stride
    for (const [axis, key, cap] of [[0, 'x', width], [1, 'y', height]]) {
      const b = points[i][key], c = points[Math.min(i + 1, knots - 1)][key]
      const a = points[i - 1]?.[key] ?? (2 * b - c), d = points[i + 2]?.[key] ?? (2 * c - b)
      const sample = b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * b - a - 3 * c + d)))
      path[frame * 2 + axis] = clamp(sample, radius, cap - radius)
    }
  }
  return path
}

const data = {}
for (let group = 1; group <= 8; group++) for (const variant of ['A', 'B']) {
  const key = 'G0' + group + variant
  const source = dualAnchorRunConfig(key.slice(0, 3), variant)
  const targets = dualAnchorClassificationTargetIds(source, variant, extended ? 'current' : 'guard-timing-v2')
  const baseline = parallel ? parallelBaseline[key] : previous[key]
  const original = source.motBalls.map(ball => extended && baseline.paths[ball.id] ? decodePath(baseline.paths[ball.id]) : ball.path)
  const paths = original.map((path, id) => source.guardEvents.some(event => event.ballId === id) ? null : parallel ? path : extended ? extendSafePath(path) : revisePath(path, targets.has(id)))
  const alternatives = new Map()
  for (const event of source.guardEvents) {
    let best = null
    const candidates = []
    for (let attempt = 0; attempt < (extended ? 36 : 18); attempt++) {
      const path = transitPath(original[event.ballId], event, group, variant, attempt)
      if (!path || (targets.has(event.ballId) && underMemoryPrompt(pointAt(path, 0)))) continue
      if (parallel) {
        candidates.push(path)
        if (candidates.length >= 18) break
        continue
      }
      let cost = 0
      for (let frame = 0; frame <= frames; frame += 12) {
        const p = pointAt(path, frame), old = pointAt(original[event.ballId], Math.min(frame, original[event.ballId].length / 2 - 1))
        cost += Math.hypot(p.x - old.x, p.y - old.y) * .12
        for (const other of paths) if (other) {
          const q = pointAt(other, frame), distance = Math.hypot(p.x - q.x, p.y - q.y)
          cost += Math.max(0, 30 - distance) * (frame === 0 ? 400 : 4)
        }
      }
      if (!best || cost < best.cost) best = { path, cost }
    }
    if (parallel && candidates.length) {
      alternatives.set(event.ballId, candidates)
      best = { path: candidates[0] }
    }
    if (!best) throw Error(key + ' no transit for ' + event.id)
    paths[event.ballId] = best.path
  }
  if (parallel) {
    // Change non-event paths only if a small translation improves separation and clears all boundaries.
    for (const id of targets) {
      if (alternatives.has(id)) continue
      const reference = original[id]
      const candidates = [reference]
      for (const offset of [20, 40, 65]) for (let direction = 0; direction < 16; direction++) {
        const dx = offset * Math.cos(direction * Math.PI / 8), dy = offset * Math.sin(direction * Math.PI / 8)
        const path = reference.map((value, index) => value + (index % 2 ? dy : dx))
        if (underMemoryPrompt(pointAt(path, 0))) continue
        let clear = true
        for (let frame = 0; clear && frame <= frames; frame++) {
          const { x, y } = pointAt(path, frame)
          clear = safe(x, y, frame)
        }
        if (clear) candidates.push(path)
      }
      // Compare a few smooth alternatives at the same standard speed when the
      // original route cannot be translated far enough without hitting a guard.
      const start = pointAt(reference, 0), next = pointAt(reference, 1)
      const heading = Math.atan2(next.y - start.y, next.x - start.x)
      let traveled = 0
      for (let frame = 1; frame <= frames; frame++) {
        const p = pointAt(reference, frame), q = pointAt(reference, frame - 1)
        traveled += Math.hypot(p.x - q.x, p.y - q.y)
      }
      const travelStep = traveled / frames
      for (let attempt = 0; attempt < 24; attempt++) {
        const angle = attempt * Math.PI / 6
        const offset = attempt < 12 ? (attempt % 2 ? 55 : 35) : (attempt % 2 ? 95 : 75)
        const x = start.x + offset * Math.cos(angle), y = start.y + offset * Math.sin(angle)
        if (underMemoryPrompt({ x, y }) || !safe(x, y, 0)) continue
        const path = new Float32Array(reference.length)
        path[0] = x; path[1] = y
        if (steer(path, reference, 0, 1, heading + Math.sin(angle) * .65, attempt, true, travelStep)) candidates.push(path)
      }
      alternatives.set(id, candidates)
    }
    for (let pass = 0; pass < 4; pass++) {
      for (const [id, candidates] of alternatives) {
        let bestCost = Infinity
        for (const candidate of candidates) {
          const cost = spatialCost(candidate, id, paths, targets, original[id])
          if (cost < bestCost) {
            bestCost = cost
            paths[id] = candidate
          }
        }
      }
    }
  }
  const events = source.guardEvents.map(old => {
    const zone = zones.find(z => z.id === old.zoneId), path = paths[old.ballId]
    let entry = 0
    while (entry <= frames && !isInGuardZone(pointAt(path, entry), width, height, [zone])) entry++
    if (entry > frames) throw Error(key + ' missing entry')
    let exit = entry
    while (exit <= frames && isInGuardZone(pointAt(path, exit), width, height, [zone])) exit++
    let approach = entry
    while (approach > 0 && g02BoundaryGap(pointAt(path, approach - 1), zone, width, height) <= warning) approach--
    const seconds = frame => +(frame / fps).toFixed(3)
    return { ...old, enteredAtSeconds: seconds(entry), exitedAtSeconds: seconds(exit), warningAtSeconds: seconds(approach) }
  })
  let early = Infinity, minimumClearance = Infinity, extra = 0, speedTotal = 0, maxSpeed = 0
  for (const [id, path] of paths.entries()) {
    const event = events.find(e => e.ballId === id)
    for (let frame = 0; frame <= frames; frame++) {
      const p = pointAt(path, frame)
      if (frame) {
        const q = pointAt(path, frame - 1), s = fps * Math.hypot(p.x - q.x, p.y - q.y)
        maxSpeed = Math.max(maxSpeed, s)
        speedTotal += s
      }
      for (const zone of zones) {
        const gap = g02BoundaryGap(p, zone, width, height)
        if (frame < 540) early = Math.min(early, gap)
        if (!event) minimumClearance = Math.min(minimumClearance, clearance(p, zone))
        if (gap <= 0 && (event?.zoneId !== zone.id || frame < Math.round(event.enteredAtSeconds * fps) || frame >= Math.round(event.exitedAtSeconds * fps))) extra++
      }
    }
  }
  console.log(key, events.map(e => (3 + e.enteredAtSeconds).toFixed(2)).join('/'), 'early/clear', early.toFixed(2), minimumClearance.toFixed(2), 'extra', extra, 'mean/max speed', (speedTotal / (frames * 10)).toFixed(1), maxSpeed.toFixed(1))
  if (extra || early <= warning || minimumClearance < 16 || maxSpeed > 40 || paths.some((path, id) => targets.has(id) && underMemoryPrompt(pointAt(path, 0)))) throw Error(key + ' failed trajectory checks')
  data[key] = { events, paths: paths.map((path, id) => path === original[id] ? parallel ? baseline.paths[id] : null : Buffer.from(path.buffer).toString('base64')) }
}
fs.writeFileSync(output, JSON.stringify(data) + '\n')
