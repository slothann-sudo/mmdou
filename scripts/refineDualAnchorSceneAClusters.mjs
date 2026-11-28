import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { dualAnchorClassificationConfig, decodePath } from '../src/formal/dualAnchorRunConfig.ts'
import base from '../src/formal/dualAnchorScenes/guard-timing-v6.json' with { type: 'json' }
import spatial from '../src/formal/dualAnchorScenes/guard-spatial-v1.json' with { type: 'json' }
import convergence from '../src/formal/dualAnchorScenes/guard-convergence-v1.json' with { type: 'json' }
import sceneA from '../src/formal/dualAnchorScenes/guard-scene-a-clusters-v1.json' with { type: 'json' }
import { g02BoundaryGap } from '../src/formal/continuityRevisitG02.ts'
import { inspectConvergence, verifyConvergenceRevision } from './auditDualAnchorConvergence.mjs'
import { distance, dispersionIssues, inspectDispersion, point } from './auditDualAnchorTargetDispersion.mjs'
import { steer } from './refineDualAnchorTargetPaths.mjs'

export function sceneAClusterBaseline(config, broad = false) {
  const key = config.conditionId + 'A'
  return { ...config, motBalls: config.motBalls.map(ball => ({
    ...ball, path: decodePath((broad ? sceneA[key]?.[ball.id] ?? convergence[key]?.[ball.id] : undefined) ??
      spatial[key]?.[ball.id] ?? base[key].paths[ball.id]),
  })) }
}

export function clusters(config, stride = 3, broad = false, viewport = config.motScene.fieldSize) {
  const { fps, frames, fieldSize } = config.motScene
  const { width, height } = viewport
  const scaleX = width / fieldSize.width, scaleY = height / fieldSize.height
  const scale = Math.sqrt(scaleX * scaleY)
  const open = new Map(), found = []
  for (let frame = 0; frame <= frames; frame += stride) {
    const balls = config.motBalls.map(ball => {
      const p = point(ball.path, frame)
      return { id: ball.id, x: p.x * scaleX, y: p.y * scaleY }
    })
    const active = new Set()
    const add = (zone, group, minimum, keepArea = false) => {
      const ids = group.map(ball => ball.id)
      const key = keepArea ? zone : [zone, ...ids].join('/')
      active.add(key)
      const current = open.get(key)
      if (!current) open.set(key, { key, zone, ids, minimum, start: frame })
      else if (keepArea) current.ids = [...new Set([...current.ids, ...ids])]
    }
    const scan = (zone, group, pairLimit, tripleLimit, pairTime, tripleTime) => {
      for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) {
        const a = group[i], b = group[j], ab = distance(a, b) / scale
        if (ab <= pairLimit) add(zone, [a, b], pairTime)
        if (ab > tripleLimit) continue
        for (const c of group.slice(j + 1)) {
          if (distance(a, c) <= tripleLimit * scale && distance(b, c) <= tripleLimit * scale) add(zone, [a, b, c], tripleTime)
        }
      }
    }
    scan('场地', balls, 0, 100, Infinity, 2.4)
    for (const zone of config.base.guardZones) {
      scan(zone.id, balls.filter(ball => g02BoundaryGap(ball, zone, width, height) <= 45 * scale), 115, 150, 2.5, 1.8)
    }
    if (broad) {
      scan('场地宽范围', balls, 0, 108, Infinity, 3)
      for (const zone of config.base.guardZones) {
        const nearby = balls.filter(ball => g02BoundaryGap(ball, zone, width, height) <= 55 * scale)
        scan(zone.id + ' 外围', nearby, 115, 145, 3, 2.3)
        const paired = nearby.filter(ball => nearby.some(other => ball !== other && distance(ball, other) <= 115 * scale))
        if (paired.length) add(zone.id + ' 接续', paired, 4, true)
      }
    }
    for (const [key, visit] of open) if (!active.has(key) || frame === frames) {
      open.delete(key)
      if ((frame - visit.start) / fps >= visit.minimum - 1e-9) found.push({ ...visit, end: frame })
    }
  }
  return found.sort((a, b) => a.start - b.start)
}

function candidateCuts(config, ball, visits) {
  const { fps, frames } = config.motScene
  const event = config.guardEvents.find(event => event.ballId === ball.id)
  const cuts = new Map()
  const add = (start, direction, focus) => {
    if (start > 0 && start < frames) cuts.set(start + '/' + direction, [start, direction, focus])
  }
  for (const visit of visits) {
    const focus = (visit.start + visit.end) / 2
    if (!event || visit.start >= (event.exitedAtSeconds + 1.35) * fps) {
      for (const lead of [0.5, 2, 4]) add(Math.max(event ? Math.ceil((event.exitedAtSeconds + 1.35) * fps) : 1,
        Math.round(visit.start - lead * fps)), 1, focus)
    }
    if (event && visit.end < (event.warningAtSeconds - .7) * fps) {
      add(Math.floor((event.warningAtSeconds - .7) * fps), -1, focus)
      add(Math.min(Math.floor((event.warningAtSeconds - .7) * fps), visit.end + 90), -1, focus)
    }
  }
  return cuts.values()
}

const displaySizes = [{ width: 560, height: 390 }, { width: 1037, height: 762 }]

function scanForRepair(config, stride, broad, display) {
  const views = display ? [config.motScene.fieldSize, ...displaySizes] : [config.motScene.fieldSize]
  return views.flatMap(view => clusters(config, stride, broad, view).map(visit => ({ ...visit, key: view.width + ':' + visit.key })))
}

function repair(config, broad, display) {
  const { fps, frames } = config.motScene
  const changed = {}
  let incidents = scanForRepair(config, display ? 6 : 3, broad, display)
  let rounds = 0
  while (incidents.length) {
    if (++rounds > 14) throw Error(config.conditionId + ' repair did not converge')
    const previous = new Set(incidents.map(visit => visit.key))
    let best
    for (const ball of config.motBalls) {
      const visits = incidents.filter(visit => visit.ids.includes(ball.id))
      if (!visits.length) continue
      const event = config.guardEvents.some(event => event.ballId === ball.id)
      const speed = Float64Array.from({ length: frames + 1 }, (_, f) => f ? distance(point(ball.path, f), point(ball.path, f - 1)) : 0)
      for (const [start, direction, focus] of candidateCuts(config, ball, visits)) {
        for (const magnitude of [45, 95, 165]) for (let angle = 0; angle < 8; angle++) {
          const shift = { x: magnitude * Math.cos(angle * Math.PI / 4), y: magnitude * Math.sin(angle * Math.PI / 4) }
          const path = steer(config, ball.path, speed, start, direction, shift, focus, 3 * fps)
          if (!path) continue
          const p = point(path, 0)
          if (ball.isTarget && p.x > 210 && p.x < 550 && p.y < 85) continue
          if (config.motBalls.some(other => other.id !== ball.id && distance(p, point(other.path, 0)) < 24)) continue
          const candidate = { ...config, motBalls: config.motBalls.map(other => other.id === ball.id ? {
            ...other, x: p.x, y: p.y, path,
          } : other) }
          const quick = scanForRepair(candidate, 12, broad, display)
          if (quick.length > incidents.length + 1) continue
          const remaining = scanForRepair(candidate, display ? 6 : 3, broad, display)
          if (remaining.length >= incidents.length || remaining.some(visit => !previous.has(visit.key))) continue
          let cost = event ? 3000 : 0
          for (let f = 0; f <= frames; f += 12) cost += distance(point(path, f), point(ball.path, f))
          if (best && (remaining.length > best.remaining.length || (remaining.length === best.remaining.length && cost >= best.cost))) continue
          if (dispersionIssues(inspectDispersion(candidate)).length || inspectConvergence(candidate).episodes.length) continue
          best = { candidate, remaining, cost, ball, path }
        }
      }
    }
    if (!best) throw Error(config.conditionId + ' unresolved: ' + incidents.map(visit => visit.key).join(', '))
    config = best.candidate
    incidents = best.remaining
    changed[best.ball.id] = Buffer.from(best.path.buffer).toString('base64')
    console.log(config.conditionId, 'ball', best.ball.id + 1, 'remaining', incidents.length)
  }
  return changed
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const broad = process.argv.includes('--broad')
  const generate = process.argv.includes('--generate')
  const display = process.argv.includes('--display')
  const only = process.argv.find(arg => arg.startsWith('--only='))?.slice(7)
  const results = {}, patches = {}
  const ids = broad ? ['G04', 'G05', 'G08'] : ['G03', 'G04']
  for (const id of ids) {
    if (generate && only && only !== id) continue
    const config = dualAnchorClassificationConfig(id, 'A')
    const before = sceneAClusterBaseline(config, broad)
    if (generate) {
      patches[id + 'A'] = repair(display ? config : before, broad, display)
      continue
    }
    const audit = verifyConvergenceRevision(config, before, { allowEventPathEdits: true, allowAdditionalRepairs: true })
    const { fps } = config.motScene
    for (const event of config.guardEvents) {
      const start = Math.floor(event.warningAtSeconds * fps), end = Math.ceil(event.exitedAtSeconds * fps)
      const range = path => path.subarray(start * 2, (end + 1) * 2)
      assert.deepEqual(range(config.motBalls[event.ballId].path), range(before.motBalls[event.ballId].path),
        id + ' event approach and transit must match the baseline: ' + event.ballId)
    }
    const afterClusters = clusters(config, 1, broad)
    results[id] = { ...audit, clustersBefore: clusters(before, 1, broad), clustersAfter: afterClusters }
    if (broad) {
      results[id].viewports = displaySizes.map(viewport => ({
        ...viewport, before: clusters(before, 1, true, viewport), after: clusters(config, 1, true, viewport),
      }))
    }
    console.log(id, results[id].clustersBefore.map(v => [v.zone, v.ids.map(id => id + 1), 3 + v.start / 60, 3 + v.end / 60]), 'remaining', afterClusters.length, audit.errors)
    assert.deepEqual(audit.errors, [])
    assert.equal(afterClusters.length, 0)
  }
  if (generate) {
    const name = broad ? 'guard-scene-a-broad-v1' : 'guard-scene-a-clusters-v1'
    const output = only ? './scene-a-' + only + (display ? '-followup' : '-candidate') + '.json' : '../src/formal/dualAnchorScenes/' + name + '.json'
    fs.writeFileSync(new URL(output, import.meta.url), JSON.stringify(patches) + '\n')
  } else {
    const reportName = broad ? 'scene-a-broad-cluster-audit' : 'scene-a-cluster-audit'
    fs.writeFileSync(new URL('../docs/' + reportName + '.json', import.meta.url), JSON.stringify(results, null, 2) + '\n')
    const lines = ['# 场景 A 的 G03、G04 聚集复核', '',
      '无点击回放 60 Hz，以点击开始为第 0 秒。全场三球最大相距 100 px 且持续至少 2.4 秒时记为结团。同一警戒区边界 45 px 邻域内，双球相距至多 115 px 且持续至少 2.5 秒，或三球相距至多 150 px 且持续至少 1.8 秒时，记为区边聚集。', '']
    if (broad) {
      lines[0] = '# 场景 A 的 G04、G05、G08 聚集复核'
      lines.push('补充检查全场 108 px 内持续 3 秒的三球组，以及警戒边界 55 px 外围中持续靠近的双球与三球。警戒区内即使球号接续变化，只要相近双球连续存在达到 4 秒，仍算同一段。另用两个不同画布比例检查显示后的坐标。', '')
    }
    for (const [id, report] of Object.entries(results)) {
      lines.push('## ' + id + '-A', '', '修正前发现的片段', '',
        ...report.clustersBefore.map(visit => `- ${visit.zone}，球 ${visit.ids.map(id => id + 1).join('、')}，第 ${(3 + visit.start / 60).toFixed(2)}–${(3 + visit.end / 60).toFixed(2)} 秒`),
        '', '局部修改球号为 ' + report.changed.map(ball => ball.ball).join('、') + '。修正后上述标准下剩余 0 段。', '')
      for (const viewport of report.viewports ?? []) {
        lines.push(`- ${viewport.width}×${viewport.height} 模拟显示区的聚集片段数 ${viewport.before.length} → ${viewport.after.length}。`)
      }
      if (report.viewports) lines.push('')
    }
    lines.push('本次处理场景原定警戒区事件的球号、进圈和自然离圈时刻均一致。回放、方向汇聚、速度、警戒区安全距离与渲染坐标映射复核通过。', '')
    fs.writeFileSync(new URL('../docs/' + reportName + '.md', import.meta.url), lines.join('\n'))
  }
}
