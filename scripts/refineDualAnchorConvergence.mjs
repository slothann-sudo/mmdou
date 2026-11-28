import fs from 'node:fs'
import { dualAnchorClassificationConfig } from '../src/formal/dualAnchorRunConfig.ts'
import { convergenceBaseline, inspectConvergence } from './auditDualAnchorConvergence.mjs'
import { distance, dispersionIssues, inspectDispersion, point } from './auditDualAnchorTargetDispersion.mjs'
import { steer } from './refineDualAnchorTargetPaths.mjs'

const output = {}
for (let index = 1; index <= 8; index++) for (const variant of ['A', 'B']) {
  const id = 'G0' + index, key = id + variant
  let config = convergenceBaseline(dualAnchorClassificationConfig(id, variant), key)
  const { frames, fps } = config.motScene
  let original = inspectConvergence(config).episodes
  if (!original.length) continue
  const eventIds = new Set(config.guardEvents.map(event => event.ballId))
  const identity = episode => [episode.kind, episode.zone, ...episode.balls].join('/')
  const paths = {}
  while (original.length) {
    const involved = new Set(original.flatMap(episode => episode.balls.map(id => id - 1)))
    const prior = new Set(original.map(identity))
    let best
    for (const ball of config.motBalls.filter(ball => involved.has(ball.id) && !eventIds.has(ball.id) && !paths[ball.id])) {
      const affected = original.filter(episode => episode.balls.includes(ball.id + 1))
      const onset = Math.min(...affected.map(episode => episode.first))
      const speed = Float64Array.from({ length: frames + 1 }, (_, f) => f ? distance(point(ball.path, f), point(ball.path, f - 1)) : 0)
      for (const lead of [.5, 1, 1.5, 2.5, 4, 6]) {
        const start = Math.max(1, Math.round(onset - lead * fps))
        for (const magnitude of [30, 55, 85]) for (let direction = 0; direction < 12; direction++) {
          const angle = direction * Math.PI / 6
          const shift = { x: magnitude * Math.cos(angle), y: magnitude * Math.sin(angle) }
          const path = steer(config, ball.path, speed, start, 1, shift, onset + fps, 2.5 * fps)
          if (!path) continue
          const candidate = { ...config, motBalls: config.motBalls.map(other => other.id === ball.id ? { ...other, path } : other) }
          let cost = 0
          for (let f = start; f <= frames; f += 6) {
            const p = point(path, f)
            cost += distance(p, point(ball.path, f))
            for (const other of config.motBalls) if (other.id !== ball.id) cost += Math.max(0, 24 - distance(p, point(other.path, f))) * 5
          }
          const episodes = inspectConvergence(candidate, 12).episodes
          if (episodes.some(episode => !prior.has(identity(episode))) || episodes.length >= original.length ||
            dispersionIssues(inspectDispersion(candidate, 12)).length) continue
          const checked = inspectConvergence(candidate).episodes
          if (checked.length >= original.length || checked.some(episode => !prior.has(identity(episode)))) continue
          if (best && (checked.length > best.episodes.length || (checked.length === best.episodes.length && cost >= best.cost))) continue
          if (dispersionIssues(inspectDispersion(candidate)).length) continue
          best = { ball, start, path, cost, candidate, episodes: checked }
        }
      }
    }
    if (!best) throw Error(key + ' requires further trajectory planning')
    paths[best.ball.id] = Buffer.from(best.path.buffer).toString('base64')
    config = best.candidate
    original = best.episodes
    console.log(key, 'ball', best.ball.id + 1, 'first edit near', 3 + best.start / fps)
  }
  output[key] = paths
}
fs.writeFileSync(new URL('../src/formal/dualAnchorScenes/guard-convergence-v1.json', import.meta.url), JSON.stringify(output) + '\n')
