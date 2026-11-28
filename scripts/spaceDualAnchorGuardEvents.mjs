import fs from 'node:fs'
import { dualAnchorRunConfig, dualAnchorClassificationTargetIds, decodePath } from '../src/formal/dualAnchorRunConfig.ts'
import source from '../src/formal/dualAnchorScenes/guard-timing-v2.json' with { type: 'json' }
import { isInGuardZone, LOW_LOAD_GUARD_ZONES } from '../src/formal/attentionLoadGuardZones.ts'
import { g02BoundaryGap } from '../src/formal/continuityRevisitG02.ts'

const fps = 60, frames = 1920
const output = {}
for (const [key, previous] of Object.entries(source)) {
  const original = dualAnchorRunConfig(key.slice(0, 3), key.at(-1))
  const paths = previous.paths.map((encoded, id) => encoded ? decodePath(encoded) : original.motBalls[id].path)
  const revised = [...previous.paths]
  let lastExit = -Infinity
  const events = []
  const changes = []
  for (const event of previous.events) {
    const entry = Math.round(event.enteredAtSeconds * fps), exit = Math.round(event.exitedAtSeconds * fps)
    // One extra frame also guarantees a full second between continuous crossings.
    const delay = Math.max(0, lastExit + 61 - entry)
    if (delay) {
      const path = paths[event.ballId], next = new Float32Array(path.length)
      const rampStart = 9 * fps, rampEnd = entry - fps + delay
      for (let f = 0; f <= frames; f++) {
        const t = Math.max(0, Math.min(1, (f - rampStart) / (rampEnd - rampStart)))
        const index = f - delay * t * t * (3 - 2 * t)
        const left = Math.floor(index), right = Math.min(left + 1, frames), fraction = index - left
        for (let axis = 0; axis < 2; axis++) next[2 * f + axis] = path[2 * left + axis] + (path[2 * right + axis] - path[2 * left + axis]) * fraction
      }
      revised[event.ballId] = Buffer.from(next.buffer).toString('base64')
      paths[event.ballId] = next
      changes.push({ ballId: event.ballId + 1, delaySeconds: delay / fps })
    }
    const zone = LOW_LOAD_GUARD_ZONES.find(zone => zone.id === event.zoneId)
    const p = paths[event.ballId]
    const at = f => ({ x: p[2 * f], y: p[2 * f + 1] })
    let actualEntry = 0
    while (actualEntry <= frames && !isInGuardZone(at(actualEntry), 760, 400, [zone])) actualEntry++
    let actualExit = actualEntry
    while (actualExit <= frames && isInGuardZone(at(actualExit), 760, 400, [zone])) actualExit++
    if (actualEntry !== entry + delay || actualExit !== exit + delay || actualExit > frames) throw Error(key + ' timing mismatch')
    let warning = actualEntry
    while (warning > 0 && g02BoundaryGap(at(warning - 1), zone, 760, 400) <= 30) warning--
    const seconds = frame => +(frame / fps).toFixed(3)
    events.push({ ...event, enteredAtSeconds: seconds(actualEntry), exitedAtSeconds: seconds(actualExit), warningAtSeconds: seconds(warning) })
    lastExit = actualExit
  }
  output[key] = { paths: revised, events }
  console.log(key, changes.length ? JSON.stringify(changes) : 'unchanged')
}
fs.writeFileSync(new URL('../src/formal/dualAnchorScenes/guard-timing-v3.json', import.meta.url), JSON.stringify(output) + '\n')
