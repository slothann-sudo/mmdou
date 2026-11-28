import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { decodePath, dualAnchorClassificationConfig } from '../src/formal/dualAnchorRunConfig.ts'
import baseline from '../src/formal/dualAnchorScenes/guard-timing-v6.json' with { type: 'json' }
import { g02BoundaryGap } from '../src/formal/continuityRevisitG02.ts'
import { inspectGuardScene, validateGuardAudit } from './auditDualAnchorGuardOccupancy.mjs'

export const dispersionLimits = { zoneMargin: 45, zoneTotal: 5, zoneRun: 3.5, tripleAtZone: 1, cornerRun: 3, halfShare: .82 }
export const point = (path, frame) => ({ x: path[2 * frame], y: path[2 * frame + 1] })
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

function episodeTracker() {
  let start = null
  const intervals = []
  return {
    observe(active, time) {
      if (active && start === null) start = time
      if (!active && start !== null) { intervals.push([start, time]); start = null }
    },
    result(duration) {
      this.observe(false, duration)
      const total = intervals.reduce((sum, [a, b]) => sum + b - a, 0)
      return { total, ratio: total / duration, longest: Math.max(0, ...intervals.map(([a, b]) => b - a)), intervals }
    },
  }
}

export function inspectDispersion(config, sampleStep = 1) {
  const { fps, frames, fieldSize: { width, height } } = config.motScene
  const targets = config.motBalls.filter(ball => ball.isTarget)
  const others = config.motBalls.filter(ball => !ball.isTarget)
  const zones = config.base.guardZones
  const near = zones.map(() => episodeTracker()), triple = zones.map(() => episodeTracker())
  const corner = Array.from({ length: 4 }, episodeTracker)
  const packed = episodeTracker()
  const nearest = [], quadrants = [0, 0, 0, 0]
  let totalDistance = 0, coverage = 0, nearestOther = 0, samples = 0, closePairs = 0
  for (let frame = 0; frame < frames; frame += sampleStep) {
    const p = targets.map(ball => point(ball.path, frame)), time = frame / fps
    const q = others.map(ball => point(ball.path, frame))
    const xs = p.map(ball => ball.x), ys = p.map(ball => ball.y)
    coverage += (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) / (width * height)
    nearestOther += p.reduce((sum, a) => sum + Math.min(...q.map(b => distance(a, b))), 0) / p.length
    const d = p.map(a => p.map(b => distance(a, b)))
    const pairs = [d[0][1], d[0][2], d[0][3], d[1][2], d[1][3], d[2][3]]
    totalDistance += pairs.reduce((sum, value) => sum + value, 0) / 6
    nearest.push(Math.min(...pairs))
    closePairs += pairs.filter(value => value < 24).length
    packed.observe([[0,1,2], [0,1,3], [0,2,3], [1,2,3]].some(([a,b,c]) => Math.max(d[a][b], d[b][c], d[a][c]) < 145), time)
    zones.forEach((zone, index) => {
      const count = p.filter(ball => g02BoundaryGap(ball, zone, width, height) <= dispersionLimits.zoneMargin).length
      near[index].observe(count >= 2, time)
      triple[index].observe(count >= 3, time)
    })
    const cornerCounts = [0, 0, 0, 0]
    for (const {x, y} of p) {
      const i = Number(x > width / 2) + 2 * Number(y > height / 2)
      quadrants[i]++
      if (Math.abs(x - width / 2) > .1 * width && Math.abs(y - height / 2) > .1 * height) cornerCounts[i]++
    }
    corner.forEach((tracker, i) => tracker.observe(cornerCounts[i] >= 3, time))
    samples++
  }
  const duration = frames / fps
  const quadrantShares = quadrants.map(n => n / (samples * 4))
  const [tl, tr, bl, br] = quadrantShares
  nearest.sort((a, b) => a - b)
  return {
    averageDistance: totalDistance / samples, minDistance: nearest[0], p05Nearest: nearest[Math.floor(.05 * samples)],
    avgCoverage: coverage / samples, nearestDistractor: nearestOther / samples, targetClosePairs: closePairs / samples,
    quadrantShares, dominantHalf: Math.max(tl + tr, bl + br, tl + bl, tr + br),
    packed: packed.result(duration), corners: corner.map(t => t.result(duration)),
    zones: zones.map((zone, i) => ({ id: zone.id, pair: near[i].result(duration), triple: triple[i].result(duration) })),
  }
}

export function dispersionIssues(stats) {
  const limit = dispersionLimits
  const issues = []
  for (const { id, pair, triple } of stats.zones) {
    if (pair.total > limit.zoneTotal + 1e-8 || pair.longest > limit.zoneRun + 1e-8 || triple.total > limit.tripleAtZone + 1e-8) issues.push(id + ' 警戒区附近多目标聚集')
  }
  if (stats.corners.some(corner => corner.longest > limit.cornerRun)) issues.push('角落内三球持续聚集')
  if (stats.dominantHalf > limit.halfShare) issues.push('目标活动过度偏向同一半场')
  if (stats.averageDistance < 255 || stats.averageDistance > 350 || stats.avgCoverage < .27 || stats.avgCoverage > .47 || stats.packed.longest > 2) issues.push('整体距离、覆盖或局部聚集超出参考区间')
  return issues
}

export function baselineConfig(config, key) {
  return { ...config, motBalls: config.motBalls.map(ball => ({ ...ball, path: decodePath(baseline[key].paths[ball.id]) })) }
}

function writeReport(results) {
  const pct = ratio => (100 * ratio).toFixed(1) + '%'
  const seconds = value => value.toFixed(2) + ' 秒'
  const px = value => value.toFixed(1)
  const detail = stats => stats.zones.map(z => `${z.id} ${z.pair.total.toFixed(2)}/${z.pair.longest.toFixed(2)}/${z.triple.total.toFixed(2)}`).join(' · ')
  const intervalDetail = (stats, trackingStart) => stats.zones.map(z => {
    const intervals = z.pair.intervals.filter(([from, to]) => to - from >= 1).map(([from, to]) =>
      `${(from + trackingStart).toFixed(2)}–${(to + trackingStart).toFixed(2)}`)
    return intervals.length ? z.id + ' ' + intervals.join('、') : ''
  }).filter(Boolean).join(' · ') || '无 ≥1 秒区间'
  const lines = [
    '# G01—G08 关键目标空间分散逐帧复核',
    '',
    '以点击开始后第 3–45 秒的固定 760×400 场景为范围，按 60 Hz 无点击回放，四个关键目标始终参加统计。空间覆盖以四球包围矩形的平均面积占画布比例表示。最近距离 P05 是逐帧最近目标间距的第 5 百分位。',
    '',
    '警戒区附近包括球心在区内或距边界径向距离不超过 45 px。双球累计超过 5 秒、持续超过 3.5 秒，或三球累计超过 1 秒时列为异常。一般局部聚集指三球两两距离均小于 145 px。角落持续聚集指同一外侧角落有至少三球持续超过 3 秒。半场占比超过 82% 也列入复查。阈值仅用于离线检查，正式警戒判定和预警参数沿用现有设置。',
    '',
    '## 16 套场景',
    '',
    '| 场景 | 平均目标间距 px | 最小 / P05 px | 平均覆盖 | 局部聚集比例 | 同一警戒区附近多目标（累计双球 / 最长连续 / 累计三球，秒） | 最长角落聚集 / 最大半场占比 | 最近干扰球均距 px | 结论 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...results.map(({ scene, after: a, issues, errors, changed }) =>
      `| ${scene} | ${px(a.averageDistance)} | ${px(a.minDistance)} / ${px(a.p05Nearest)} | ${pct(a.avgCoverage)} | ${pct(a.packed.ratio)} | ${detail(a)} | ${seconds(Math.max(...a.corners.map(c => c.longest)))} / ${pct(a.dominantHalf)} | ${px(a.nearestDistractor)} | ${issues.length || errors.length ? '待修正' : changed.length ? '第 ' + changed.join('、') + ' 球修正后通过' : '原轨迹通过'} |`),
    '',
    '## 实际修改的场景',
    '',
    '| 场景 | 原异常 | 平均间距 / 覆盖（前→后） | 同区累计双球 / 最长连续 / 累计三球（前→后，秒） | 角落最长 / 半场占比（前→后） |',
    '| --- | --- | --- | --- | --- |',
    ...results.filter(result => result.changed.length).map(({ scene, before: b, after: a, beforeIssues }) =>
      `| ${scene} | ${beforeIssues.join('、')} | ${px(b.averageDistance)} / ${pct(b.avgCoverage)} → ${px(a.averageDistance)} / ${pct(a.avgCoverage)} | ${detail(b)} → ${detail(a)} | ${seconds(Math.max(...b.corners.map(c => c.longest)))} / ${pct(b.dominantHalf)} → ${seconds(Math.max(...a.corners.map(c => c.longest)))} / ${pct(a.dominantHalf)} |`),
    '',
    '同区双球聚集的连续区间，以点击开始为 0 秒，仅列持续至少 1 秒的片段。',
    '',
    ...results.filter(result => result.changed.length).map(({ scene, before, after }) =>
      `- ${scene}　${intervalDetail(before, 3)} → ${intervalDetail(after, 3)}`),
    '',
    '## 按策略和 UAV 负荷比较',
    '',
    '| 分组 | 平均目标间距 px（前→后） | 平均覆盖（前→后） | 场景数 |',
    '| --- | --- | --- | --- |',
  ]
  const mean = (rows, phase, key) => rows.reduce((sum, r) => sum + r[phase][key], 0) / rows.length
  for (const [name, filter] of [
    ['无支持', r => r.strategy === 'none'], ['目标锚点', r => r.strategy === 'target'],
    ['事件锚点', r => r.strategy === 'event'], ['双锚点', r => r.strategy === 'dual'],
    ['低负荷', r => r.load === 'low'], ['高负荷', r => r.load === 'high'],
  ]) {
    const rows = results.filter(filter)
    lines.push(`| ${name} | ${px(mean(rows, 'before', 'averageDistance'))} → ${px(mean(rows, 'after', 'averageDistance'))} | ${pct(mean(rows, 'before', 'avgCoverage'))} → ${pct(mean(rows, 'after', 'avgCoverage'))} | ${rows.length} |`)
  }
  const auditErrors = results.flatMap(r => r.errors.map(error => r.scene + ' ' + error))
  const maxSpeedError = Math.max(0, ...results.flatMap(r => r.speedErrors))
  const guards = results.map(r => r.guard)
  lines.push('', '## 约束复核', '',
    `- ${results.filter(r => !r.issues.length && !r.errors.length).length}/16 套通过空间与警戒事件校验。16 套场景的 Hash 各不相同。`,
    `- 逐帧速度最大绝对差 ${maxSpeedError.toFixed(4)} px/s，为 Float32 坐标舍入量级。`,
    `- 进圈和自然离圈的逐帧与连续插值时刻与修正前一致。最短自然空档 ${seconds(Math.min(...guards.map(g => g.minimumContinuousGapSeconds)))}。`,
    '- 每套恰好五个不同球进入警戒区，身份组合为 2＋3 或 3＋2。各事件完整落在第 15–43 秒并行窗口内，任一时刻最多一球在圈内。保留了完整入圈阶段和非进圈球与区边界的安全距离。',
    '- 逐场景球号、警戒事件、同区停留区间、前后指标与约束数据见同目录的 target-dispersion-audit.json。')
  if (auditErrors.length) lines.push('', ...auditErrors.map(error => '- ' + error))
  fs.writeFileSync(new URL('../docs/target-dispersion-audit.md', import.meta.url), lines.join('\n') + '\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const results = []
  for (let i = 1; i <= 8; i++) for (const version of ['A', 'B']) {
    const id = 'G0' + i, key = id + version, config = dualAnchorClassificationConfig(id, version), previous = baselineConfig(config, key)
    const before = inspectDispersion(previous), after = inspectDispersion(config)
    const beforeIssues = dispersionIssues(before), issues = dispersionIssues(after)
    const guard = inspectGuardScene(config), oldGuard = inspectGuardScene(previous)
    const errors = validateGuardAudit(config, guard)
    if (JSON.stringify(guard.continuousEvents) !== JSON.stringify(oldGuard.continuousEvents)) errors.push('Existing entry or exit time changed')
    const changed = [], speedErrors = []
    config.motBalls.forEach((ball, i) => {
      const old = previous.motBalls[i].path, path = ball.path
      if (path.every((x, index) => x === old[index])) return
      changed.push(ball.id + 1)
      let maxSpeedChange = 0
      for (let f = 1; f <= config.motScene.frames; f++) {
        maxSpeedChange = Math.max(maxSpeedChange, Math.abs(distance(point(old, f), point(old, f - 1)) - distance(point(path, f), point(path, f - 1))) * config.motScene.fps)
      }
      speedErrors.push(maxSpeedChange)
      if (maxSpeedChange > .015) errors.push('Per-frame speed changed for ball ' + (ball.id + 1))
    })
    if (changed.length && !beforeIssues.length) errors.push('Changed a scene that already passed')
    results.push({scene: id + '-' + version, strategy: config.strategy, load: config.uavLoad, hash: config.sceneHash, changed, speedErrors, before, after, beforeIssues, issues, errors, guard})
    console.log(id + version, changed, beforeIssues, '=>', issues, errors)
  }
  if (new Set(results.map(r => r.hash)).size !== results.length) throw Error('Duplicate scene hash')
  fs.writeFileSync(new URL('../docs/target-dispersion-audit.json', import.meta.url), JSON.stringify(results, null, 2) + '\n')
  writeReport(results)
  if (results.some(result => result.issues.length || result.errors.length)) process.exitCode = 1
}
