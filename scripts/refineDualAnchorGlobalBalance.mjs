import fs from 'node:fs'
import { dualAnchorClassificationConfig } from '../src/formal/dualAnchorRunConfig.ts'
import { globalBalance, globalBaseline } from './auditDualAnchorGlobalBalance.mjs'
import { inspectConvergence } from './auditDualAnchorConvergence.mjs'
import { distance, dispersionIssues, inspectDispersion, point } from './auditDualAnchorTargetDispersion.mjs'
import { steer } from './refineDualAnchorTargetPaths.mjs'

const directions = { 上: [0, 1], 下: [0, -1], 左: [1, 0], 右: [-1, 0] }
const burden = stats => stats.flags.reduce((sum, flag) => sum + flag.excess + 1, 0)
const id = process.argv[2]
if (!/^G0[1-8]$/.test(id ?? '')) throw Error('Provide one B condition ID')
let config = globalBaseline(dualAnchorClassificationConfig(id, 'B'))
const output = {}
const { fps, frames } = config.motScene
const key = id + 'B'
for (let round = 0; round < 12; round++) {
  const baseline = globalBalance(config, 3)
  if (!baseline.flags.length) break
  const current = burden(baseline), picks = []
  for (const ball of config.motBalls) {
    const event = config.guardEvents.find(e => e.ballId === ball.id)
    const speed = Float64Array.from({ length: frames + 1 }, (_, f) => f ? distance(point(ball.path, f), point(ball.path, f - 1)) : 0)
    const probes = new Map()
    for (const flag of baseline.flags) {
      const side = flag.label.at(-1)
      let direction = directions[side]
      if (flag.label.startsWith('外侧') && direction) direction = direction.map(v => -v)
      if (!direction) continue
      const interval = [Math.round((flag.from - 3) * fps), Math.round((flag.to - 3) * fps)]
      const coreStart = event ? Math.floor((event.warningAtSeconds - .7) * fps) : frames
      const coreEnd = event ? Math.ceil((event.exitedAtSeconds + 1.35) * fps) : 0
      const add = (start, forward, lo, hi) => {
        if (hi - lo < 1.2 * fps || start < 0 || start >= frames) return
        const mid = Math.round((lo + hi) / 2)
        probes.set([start, forward, ...direction, Math.round(mid / 90)].join('/'), { start, forward, direction, mid, spread: Math.max(3 * fps, (hi - lo) * .55) })
      }
      if (!event || interval[1] > coreEnd) {
        const first = Math.max(coreEnd, interval[0])
        for (const lead of [1.5, 4, 7]) add(Math.max(coreEnd, first - Math.round(lead * fps)), 1, first, interval[1])
      }
      if (event && interval[0] < coreStart) {
        const last = Math.min(coreStart - 1, interval[1])
        add(Math.min(last + 3 * fps, coreStart), -1, interval[0], last)
      }
    }
    for (const probe of probes.values()) {
      const { start, forward, direction, mid, spread } = probe
      const aim = Math.atan2(direction[1], direction[0])
      for (const distancePx of [60, 125, 215, 310]) for (const turn of [-.65, 0, .65]) {
        const shift = { x: distancePx * Math.cos(aim + turn), y: distancePx * Math.sin(aim + turn) }
        const path = steer(config, ball.path, speed, start, forward, shift, mid, spread)
        if (!path) continue
        const begin = point(path, 0)
        if (ball.isTarget && begin.x > 210 && begin.x < 550 && begin.y < 85) continue
        if (config.motBalls.some(other => other.id !== ball.id && distance(begin, point(other.path, 0)) < 24)) continue
        const candidate = { ...config, motBalls: config.motBalls.map(other => other.id === ball.id ? { ...other, ...begin, path } : other) }
        if (burden(globalBalance(candidate, 12)) > current + .3) continue
        const checked = globalBalance(candidate, 3), score = burden(checked)
        if (score >= current - .05) continue
        let change = 0
        for (let f = 0; f <= frames; f += 24) change += distance(point(ball.path, f), point(path, f))
        picks.push({ score, cost: score + change * .0003 + (event ? 1.8 : 0), ball, path, candidate, checked })
      }
    }
  }
  picks.sort((a, b) => a.cost - b.cost)
  const selected = picks.find(pick => !inspectConvergence(pick.candidate).episodes.length &&
    !dispersionIssues(inspectDispersion(pick.candidate, 5)).length &&
    burden(globalBalance(pick.candidate, 1)) < burden(globalBalance(config, 1)) - .01)
  if (!selected) {
    console.log('Remaining', baseline.flags)
    break
  }
  config = selected.candidate
  output[selected.ball.id] = Buffer.from(selected.path.buffer).toString('base64')
  console.log(key, 'ball', selected.ball.id + 1, baseline.flags.map(x => x.label), '→', selected.checked.flags.map(x => x.label))
}
const remaining = globalBalance(config, 1).flags
fs.writeFileSync(new URL('./global-balance-' + id + '-candidate.json', import.meta.url), JSON.stringify({ [key]: output }) + '\n')
if (remaining.length) {
  console.log(key, 'unresolved', remaining)
  process.exitCode = 1
}
