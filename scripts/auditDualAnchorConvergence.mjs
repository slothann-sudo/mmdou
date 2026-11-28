import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { advanceFixedDualAnchorMot, dualAnchorClassificationConfig, decodePath } from '../src/formal/dualAnchorRunConfig.ts'
import { g02BoundaryGap } from '../src/formal/continuityRevisitG02.ts'
import { inspectGuardScene, validateGuardAudit } from './auditDualAnchorGuardOccupancy.mjs'
import { dispersionIssues, distance, inspectDispersion, point } from './auditDualAnchorTargetDispersion.mjs'
import { motDisplayPosition, motLogicalPosition } from '../src/formal/dualAnchorViewport.ts'
import spatial from '../src/formal/dualAnchorScenes/guard-spatial-v1.json' with { type: 'json' }
import timing from '../src/formal/dualAnchorScenes/guard-timing-v6.json' with { type: 'json' }

export function convergenceBaseline(config, key) {
  return { ...config, motBalls: config.motBalls.map(ball => ({
    ...ball, path: decodePath(spatial[key]?.[ball.id] ?? timing[key].paths[ball.id]),
  })) }
}

// 24 px ball diameter, 30 px warning band, about 40 px of travel in 1.5 s.
const proximity = 45, compact = 96, approachTime = .5, forecastTime = 1.5
const minAngleCos = Math.cos(Math.PI / 4)
const elapsedFrames = (seconds, fps) => Math.round(seconds * fps)
const pairDistance = (group, sample) => Math.max(...group.flatMap((a, i) => group.slice(i + 1).map(b => distance(a[sample], b[sample]))))

export function inspectConvergence(config, stride = 6) {
  const { fps, frames, fieldSize: { width, height } } = config.motScene
  const starts = new Map(), episodes = []
  const orbiting = new Map()
  const eventIds = new Set(config.guardEvents.map(event => event.ballId))
  const zoneDensity = config.base.guardZones.map(zone => ({ zone: zone.id, samples: 0, sum: 0, max: 0 }))
  let areaSum = 0, samples = 0, outsideLongest = null
  for (let f = 0; f <= frames; f += stride) {
    const active = new Set()
    const nearbyGroups = []
    const balls = config.motBalls.map(ball => {
      const past = point(ball.path, Math.max(0, f - elapsedFrames(approachTime, fps)))
      const now = point(ball.path, f), future = point(ball.path, Math.min(frames, f + elapsedFrames(forecastTime, fps)))
      const mid = point(ball.path, Math.min(frames, f + elapsedFrames(forecastTime / 2, fps)))
      return { id: ball.id, target: ball.isTarget, past, now, mid, future, dx: now.x - past.x, dy: now.y - past.y,
        speed: distance(past, now) }
    })
    const xs = balls.map(ball => ball.now.x), ys = balls.map(ball => ball.now.y)
    areaSum += (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) / (width * height)
    samples++
    const add = (kind, zone, group) => {
      const ids = group.map(b => b.id + 1)
      const key = [kind, zone, ...ids].join('/')
      active.add(key)
      if (!starts.has(key)) starts.set(key, { kind, zone, balls: ids, targets: group.filter(b => b.target).map(b => b.id + 1), first: f })
    }
    for (const [index, zone] of config.base.guardZones.entries()) {
      const gap = p => g02BoundaryGap(p, zone, width, height)
      const nearby = balls.filter(ball => gap(ball.now) <= proximity)
      nearbyGroups.push(new Set(nearby))
      for (const ball of balls) {
        if (eventIds.has(ball.id)) continue
        const key = zone.id + '/' + ball.id
        const prior = orbiting.get(key)
        if (f < frames && nearby.includes(ball)) {
          const angle = Math.atan2(ball.now.y - zone.y * height, ball.now.x - zone.x * width)
          const turn = prior ? angle - prior.angle : 0
          orbiting.set(key, { first: prior?.first ?? f, angle, sweep: (prior?.sweep ?? 0) + Math.atan2(Math.sin(turn), Math.cos(turn)) })
        } else if (prior) {
          const duration = (f - prior.first) / fps
          if (duration >= 10 && Math.abs(prior.sweep) >= 2 * Math.PI / 3) {
            episodes.push({ kind: 'orbit', zone: zone.id, balls: [ball.id + 1], targets: ball.target ? [ball.id + 1] : [],
              first: prior.first, start: 3 + prior.first / fps, end: 3 + f / fps, duration, sweepDegrees: prior.sweep * 180 / Math.PI })
          }
          orbiting.delete(key)
        }
      }
      const density = zoneDensity[index]
      density.samples++; density.sum += nearby.length; density.max = Math.max(density.max, nearby.length)
      const approaching = f >= elapsedFrames(approachTime, fps) && f + elapsedFrames(forecastTime, fps) <= frames
        ? balls.filter(ball => {
          const now = gap(ball.now), future = gap(ball.future)
          return now >= 0 && ball.speed >= 5 && gap(ball.past) - now >= 6 && future <= proximity &&
            gap(ball.mid) <= now - 4 && future <= now - 6
        }) : []
      for (const [i, a] of approaching.entries()) for (const [j, b] of approaching.entries()) {
        if (j <= i) continue
        const similar = (a.dx * b.dx + a.dy * b.dy) / (a.speed * b.speed) >= minAngleCos
        const futureGap = distance(a.future, b.future), currentGap = distance(a.now, b.now)
        if (futureGap <= compact && (similar ? futureGap <= currentGap + 8 : currentGap - futureGap >= 28)) add('approach', zone.id, [a, b])
      }
      for (const [i, a] of nearby.entries()) for (const [j, b] of nearby.entries()) {
        if (j <= i) continue
        for (const c of nearby.slice(j + 1)) if (pairDistance([a, b, c], 'now') <= compact) add('density', zone.id, [a, b, c])
      }
      if (approaching.length >= 2) {
        const entering = balls.filter(ball => gap(ball.future) <= proximity)
        for (let i = 0; i < entering.length; i++) for (let j = i + 1; j < entering.length; j++) for (let k = j + 1; k < entering.length; k++) {
          const group = [entering[i], entering[j], entering[k]]
          if (group.filter(ball => approaching.includes(ball)).length >= 2 && pairDistance(group, 'future') <= compact &&
            pairDistance(group, 'future') <= pairDistance(group, 'now') + 8) add('approach', zone.id, group)
        }
      }
    }
    // Away from a shared guard, use three ball diameters so ordinary crossings are kept.
    for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], b = balls[j]
      if (distance(a.now, b.now) > 72) continue
      for (const c of balls.slice(j + 1)) {
        if (distance(a.now, c.now) <= 72 && distance(b.now, c.now) <= 72 &&
          !nearbyGroups.some(group => group.has(a) && group.has(b) && group.has(c))) add('outside', '其他区域', [a, b, c])
      }
    }
    for (const [key, current] of starts) if (!active.has(key) || f === frames) {
      starts.delete(key)
      const duration = (f - current.first) / fps
      const span = { ...current, start: 3 + current.first / fps, end: 3 + f / fps, duration }
      if (current.kind === 'outside' && duration > (outsideLongest?.duration ?? 0)) outsideLongest = span
      const minimum = current.kind === 'outside' ? 3 : current.kind === 'density' ? 1.5 : current.balls.length === 3 || current.targets.length === 2 ? 1.0 : 1.5
      if (duration + 1e-8 >= minimum) episodes.push(span)
    }
  }
  return { episodes: episodes.sort((a, b) => a.start - b.start || a.zone.localeCompare(b.zone)), allCoverage: areaSum / samples, outsideLongest,
    zoneDensity: zoneDensity.map(({ zone, samples, sum, max }) => ({ zone, mean: sum / samples, max })) }
}

export function verifyConvergenceRevision(config, baseline, { allowEventPathEdits = false, allowAdditionalRepairs = false } = {}) {
  const { frames, fps, fieldSize } = config.motScene
  const before = inspectConvergence(baseline, 1), after = inspectConvergence(config, 1)
  const dispersionBefore = inspectDispersion(baseline), dispersionAfter = inspectDispersion(config)
  const guard = inspectGuardScene(config), baselineGuard = inspectGuardScene(baseline)
  const errors = [...dispersionIssues(dispersionAfter), ...validateGuardAudit(config, guard)]
  if (JSON.stringify(guard.continuousEvents) !== JSON.stringify(baselineGuard.continuousEvents)) errors.push('入圈或自然离圈时刻变化')
  if (after.episodes.length) errors.push('存在达到阈值的汇聚或绕行')
  const changed = []
  const planned = new Set(config.guardEvents.map(e => e.ballId))
  for (const ball of config.motBalls) {
    const old = baseline.motBalls[ball.id].path
    const first = ball.path.findIndex((value, i) => value !== old[i])
    if (first < 0) continue
    if (planned.has(ball.id) && !allowEventPathEdits) errors.push('计划入圈球轨迹变化')
    let maxSpeedDelta = 0, maxTurn = 0
    for (let frame = Math.max(1, Math.floor(first / 2)); frame <= frames; frame++) {
      const oldA = point(old, frame - 1), oldB = point(old, frame)
      const a = point(ball.path, frame - 1), b = point(ball.path, frame)
      maxSpeedDelta = Math.max(maxSpeedDelta, Math.abs(distance(oldA, oldB) - distance(a, b)) * fps)
      if (frame > 1 && distance(a, b) > 1e-5) {
        const p = point(ball.path, frame - 2)
        const oldP = point(old, frame - 2)
        if (distance(a, p) > 1e-5 && (distance(p, oldP) > 0 || distance(a, oldA) > 0 || distance(b, oldB) > 0)) {
          const turn = Math.atan2(b.y - a.y, b.x - a.x) - Math.atan2(a.y - p.y, a.x - p.x)
          maxTurn = Math.max(maxTurn, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))))
        }
      }
    }
    if (maxSpeedDelta > .015 || maxTurn > .035) errors.push('逐帧步长或方向连续性异常，球 ' + (ball.id + 1))
    changed.push({ ball: ball.id + 1, target: ball.isTarget, firstChange: 3 + Math.floor(first / 2) / fps, maxSpeedDelta, maxTurn })
  }
  if (changed.length && !before.episodes.length && !allowAdditionalRepairs) errors.push('改动了未发现异常的场景')
  // Use the runner and the workspace coordinate transform, at both tested viewport sizes.
  const engine = { targets: config.motBalls.map(ball => ({ ...ball })), step: 0, random: () => { throw Error('固定回放不应生成随机数') } }
  for (let frame = 0; frame <= frames; frame++) {
    if (frame) advanceFixedDualAnchorMot(engine, config)
    for (const ball of engine.targets) {
      const expected = point(config.motBalls[ball.id].path, frame)
      if (ball.x !== expected.x || ball.y !== expected.y) throw Error('运行帧位置与固定轨迹不一致')
      const style = motDisplayPosition(ball.x, ball.y, fieldSize)
      for (const viewport of [{ width: 560, height: 390 }, { width: 1037, height: 762 }]) {
        const mapped = motLogicalPosition(parseFloat(style.left) * viewport.width / 100, parseFloat(style.top) * viewport.height / 100, viewport, fieldSize)
        if (distance(mapped, expected) > 1e-6) throw Error('渲染坐标换算不一致')
      }
    }
  }
  return { before, after, changed, dispersionBefore, dispersionAfter, guard, errors }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = []
  const reload = await import('../src/formal/dualAnchorRunConfig.ts?convergence-audit-reload')
  for (let i = 1; i <= 8; i++) for (const variant of ['A', 'B']) {
    const key = 'G0' + i + variant, config = dualAnchorClassificationConfig(key.slice(0, 3), variant)
    const hasAdditionalRepair = config.sceneVersion.includes('-scene-a-clusters-1') ||
      config.sceneVersion.endsWith('-scene-a-broad-1') || config.sceneVersion.endsWith('-scene-b-global-1')
    const audit = verifyConvergenceRevision(config, convergenceBaseline(config, key),
      { allowEventPathEdits: hasAdditionalRepair, allowAdditionalRepairs: hasAdditionalRepair })
    const replay = reload.dualAnchorClassificationConfig(key.slice(0, 3), variant)
    if (replay.sceneHash !== config.sceneHash || replay.motBalls.some((b, i) => !b.path.every((v, index) => v === config.motBalls[i].path[index]))) audit.errors.push('重载轨迹不一致')
    rows.push({ scene: key.slice(0, 3) + '-' + variant, hash: config.sceneHash, trajectoryFingerprint: config.trajectoryFingerprint, ...audit })
    console.log(key, audit.before.episodes.length, '→', audit.after.episodes.length, audit.changed.map(b => b.ball), audit.errors)
  }
  if (new Set(rows.map(row => row.hash)).size !== rows.length || new Set(rows.map(row => row.trajectoryFingerprint)).size !== rows.length) throw Error('A/B 固定场景有重复')
  fs.writeFileSync(new URL('../docs/guard-convergence-audit.json', import.meta.url), JSON.stringify(rows, null, 2) + '\n')
  const duration = n => n.toFixed(2)
  const pct = n => (n * 100).toFixed(1) + '%'
  const density = n => n.zoneDensity.map(z => z.mean.toFixed(2)).join(' / ')
  const kind = { approach: '方向汇聚', density: '三球局部高密度', orbit: '非事件球沿边绕行', outside: '其他区域三球聚集' }
  const describe = e => `${kind[e.kind]} / ${e.zone} / 球 ${e.balls.join('、')} / 关键球 ${e.targets.join('、') || '无'} / ${duration(e.start)}–${duration(e.end)} 秒（${duration(e.duration)} 秒）${e.sweepDegrees ? '，绕行 ' + Math.abs(e.sweepDegrees).toFixed(0) + '°' : ''}`
  const lines = [
    '# G01—G08 A/B 正式场景方向汇聚复核',
    '',
    '对 760×400 场地中全部 10 球进行 60 Hz 无点击回放。以下以开始按钮为第 0 秒，追踪覆盖 3–45 秒。警戒区附近按球心到边界的径向距离 45 px 定义，约为球径的两倍。96 px 是局部组内最大间距，约为四个球径。',
    '',
    '方向检测用过去 0.5 秒估算速度，并读取未来 0.75 和 1.5 秒的固定位置。双球须共同接近且方向差不超过 45°，或从不同方向明显收拢至少 28 px。预测三球组须有至少两球在靠近。混合双球持续至少 1.5 秒、双关键球或预测三球持续至少 1 秒才记为方向汇聚。实际局部三球须持续至少 1.5 秒。非事件球在同警戒区附近连续至少 10 秒并净转过 120° 才标记绕行。',
    '',
    '警戒区以外的三球聚集采用 72 px 组内最大间距和 3 秒持续阈值。覆盖率为球群包围矩形占整个画布的平均比例。表中数值均为修正前 → 修正后。',
    '',
    '| 场景 | 方向汇聚 / 三球密度 / 绕行 | 修改球及首次变更 | 关键球平均间距 px | 关键球覆盖率 | 全部球覆盖率 | 关键球局部聚集比例 | G1 / G2 / G3 平均球数 | 复核 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(r => {
      const count = stats => ['approach', 'density', 'orbit'].map(k => stats.episodes.filter(e => e.kind === k).length).join(' / ')
      const b = r.dispersionBefore, a = r.dispersionAfter
      return `| ${r.scene} | ${count(r.before)} → ${count(r.after)} | ${r.changed.map(x => '球 ' + x.ball + ' / ' + duration(x.firstChange) + ' s').join('，') || '原路径'} | ${b.averageDistance.toFixed(1)} → ${a.averageDistance.toFixed(1)} | ${pct(b.avgCoverage)} → ${pct(a.avgCoverage)} | ${pct(r.before.allCoverage)} → ${pct(r.after.allCoverage)} | ${pct(b.packed.ratio)} → ${pct(a.packed.ratio)} | ${density(r.before)} → ${density(r.after)} | ${r.errors.join('、') || '通过'} |`
    }),
    '',
    '## 修正前的实际片段',
    '',
    ...rows.flatMap(r => r.before.episodes.map(e => '- ' + r.scene + '　' + describe(e))),
    '',
    `其他区域三球最长连续接近 ${duration(Math.max(...rows.map(r => r.after.outsideLongest?.duration ?? 0)))} 秒。各场景球号和起止时间记录于 JSON。`,
    '',
    '## 回归验证',
    '',
    '- 以正式版本的播放函数推进 16 套场景，逐帧比对坐标、时间索引以及两个视口尺寸的渲染映射。A/B 轨迹指纹和 Hash 各不相同，重载后轨迹逐帧一致。',
    '- 逐次比较连续线段与警戒椭圆交点。原来的进圈、自然离圈、事件身份及完整入圈阶段保持一致，所有事件处于 UAV 运行窗口内。',
    `- 新改路径的逐帧速度最大差 ${Math.max(0, ...rows.flatMap(r => r.changed.map(b => b.maxSpeedDelta))).toFixed(4)} px/s。场景 A 的 G03 和 G04 另做更宽范围的聚集复核，详见 scene-a-cluster-audit.md。`,
  ]
  fs.writeFileSync(new URL('../docs/guard-convergence-audit.md', import.meta.url), lines.join('\n') + '\n')
  if (rows.some(row => row.errors.length)) process.exitCode = 1
}
