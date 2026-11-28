import fs from 'node:fs'
import { decodePath, dualAnchorRunConfig, dualAnchorClassificationTargetIds } from '../src/formal/dualAnchorRunConfig.ts'
import baseline from '../src/formal/dualAnchorScenes/guard-timing-v2.json' with { type: 'json' }
import { LOW_LOAD_GUARD_ZONES as zones } from '../src/formal/attentionLoadGuardZones.ts'
import { g02BoundaryGap } from '../src/formal/continuityRevisitG02.ts'

const data = {}
for (const [key, base] of Object.entries(baseline)) {
  const variant = key.at(-1), config = dualAnchorRunConfig(key.slice(0, 3), variant)
  const targets = dualAnchorClassificationTargetIds(config, variant)
  const { width, height } = config.motFieldSize
  const { frames, fps } = config.motScene
  const paths = base.paths.map((encoded, id) => encoded ? decodePath(encoded) : config.motBalls[id].path)
  const at = (path, f) => ({x:path[2*f],y:path[2*f+1]})
  const clear = (point, margin) => point.x >= 12 && point.x <= width-12 && point.y >= 12 && point.y <= height-12 &&
    zones.every(zone => g02BoundaryGap(point,zone,width,height) > margin)

  function shiftPath(path, offset, ballId) {
    if (!offset) return path
    const next = new Float32Array(path.length), count = Math.abs(offset)
    const backwards = offset > 0
    if (backwards) next.set(path.subarray(0, path.length-2*count), 2*count)
    else next.set(path.subarray(2*count))
    const anchor = backwards ? at(path, 0) : at(path, frames)
    const inner = backwards ? at(path, 1) : at(path, frames-1)
    const dx = anchor.x-inner.x, dy = anchor.y-inner.y
    const heading = Math.atan2(dy, dx), speed = Math.hypot(dx,dy)
    for (const turn of [0, ...Array.from({length:16}, (_,i)=>[1,-1].map(sign=>sign*(i+1)*.002)).flat()]) {
      let {x,y} = anchor, safe = true
      for (let n=1;n<=count;n++) {
        const angle = heading + (n-1)*turn
        x += speed*Math.cos(angle); y += speed*Math.sin(angle)
        if (!clear({x,y}, backwards ? 30 : 16)) { safe=false; break }
        const f = backwards ? count-n : frames-count+n
        next[2*f]=x; next[2*f+1]=y
      }
      const start = at(next,0)
      if (safe && (!targets.has(ballId) || start.x<=210 || start.x>=550 || start.y>=85)) return next
    }
    return null
  }

  let schedules = [{ exit: -Infinity, cost: 0, edits: [] }]
  for (const event of base.events) {
    const entry = Math.round(event.enteredAtSeconds * fps), exit = Math.round(event.exitedAtSeconds * fps)
    const candidates = []
    for (let offset=-85;offset<=60;offset++) {
      const path = shiftPath(paths[event.ballId], offset, event.ballId)
      if (!path || exit+offset>frames || entry+offset<=6*fps || Math.round(event.warningAtSeconds*fps)+offset<=6*fps) continue
      const previous = schedules.filter(s=>entry+offset-s.exit>=61).sort((a,b)=>a.cost-b.cost)[0]
      if (!previous) continue
      const cost = previous.cost + Math.abs(offset) + (offset ? 12 : 0)
      candidates.push({exit:exit+offset,cost,edits:[...previous.edits,{path,offset}]})
    }
    schedules = candidates
  }
  const best = schedules.sort((a,b)=>a.cost-b.cost)[0]
  if (!best) throw Error(key + ' has no safe constant-speed schedule')
  const revised = [...base.paths]
  const events = base.events.map((event,i)=>{
    const {path,offset} = best.edits[i]
    if (!offset) return event
    revised[event.ballId]=Buffer.from(path.buffer).toString('base64')
    const move = time => +((Math.round(time*fps)+offset)/fps).toFixed(3)
    return {...event, enteredAtSeconds:move(event.enteredAtSeconds),exitedAtSeconds:move(event.exitedAtSeconds),warningAtSeconds:move(event.warningAtSeconds)}
  })
  data[key]={paths:revised,events}
  console.log(key,best.edits.map(edit=>edit.offset).join('/'))
}
fs.writeFileSync(new URL('../src/formal/dualAnchorScenes/guard-timing-v4.json', import.meta.url), JSON.stringify(data)+'\n')
