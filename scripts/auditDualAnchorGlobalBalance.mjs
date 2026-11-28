import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { decodePath, dualAnchorClassificationConfig } from '../src/formal/dualAnchorRunConfig.ts'
import timing from '../src/formal/dualAnchorScenes/guard-timing-v6.json' with { type: 'json' }
import spatial from '../src/formal/dualAnchorScenes/guard-spatial-v1.json' with { type: 'json' }
import convergence from '../src/formal/dualAnchorScenes/guard-convergence-v1.json' with { type: 'json' }
import { verifyConvergenceRevision } from './auditDualAnchorConvergence.mjs'

export function globalBaseline(config) {
  const key = config.conditionId + 'B'
  return { ...config, motBalls: config.motBalls.map(ball => {
    const path = decodePath(convergence[key]?.[ball.id] ?? spatial[key]?.[ball.id] ?? timing[key].paths[ball.id])
    return { ...ball, x: path[0], y: path[1], path }
  }) }
}

const axes = ['上', '下', '左', '右']
const mean = values => values.reduce((sum, n) => sum + n, 0) / values.length
const span = (start, end, step) => ({ from: 3 + start * step, to: 3 + end * step, seconds: (end - start) * step })
const limits = { crowded: 5, offset: 12, share: .65, narrow: 4, empty: 5, corner: 4, lowerCoverage: .44 }

export function globalBalance(config, stride = 6) {
  const { frames, fps, fieldSize: { width, height } } = config.motScene
  const step = stride / fps
  const halfCounts = [0, 0, 0, 0], cellCounts = Array(9).fill(0)
  const group = [], sideRuns = {}, windows = []
  const flags = [], active = new Map()
  const mark = (name, present, frame) => {
    if (present) {
      if (!active.has(name)) active.set(name, frame)
    } else if (active.has(name)) {
      const instance = span(active.get(name), frame, step)
      if (!sideRuns[name] || instance.seconds > sideRuns[name].seconds) sideRuns[name] = instance
      active.delete(name)
    }
  }
  for (let f = 0; f < frames; f += stride) {
    const xs = config.motBalls.map(ball => ball.path[2 * f] / width), ys = config.motBalls.map(ball => ball.path[2 * f + 1] / height)
    const cx = mean(xs), cy = mean(ys)
    const upper = ys.filter(y => y < .5).length, left = xs.filter(x => x < .5).length
    const counts = [upper, 10 - upper, left, 10 - left]
    const cells = Array(9).fill(0), quadrants = Array(4).fill(0)
    for (let i = 0; i < xs.length; i++) {
      cells[Math.floor(xs[i] * 3) + Math.floor(ys[i] * 3) * 3]++
      quadrants[Number(xs[i] >= .5) + 2 * Number(ys[i] >= .5)]++
    }
    const outer = [
      cells[0] + cells[1] + cells[2], cells[6] + cells[7] + cells[8],
      cells[0] + cells[3] + cells[6], cells[2] + cells[5] + cells[8],
    ]
    const index = group.length
    counts.forEach((n, i) => {
      halfCounts[i] += n
      mark('半区' + axes[i], n >= 8, index)
      mark('重心' + axes[i], [cy < .36, cy > .64, cx < .36, cx > .64][i], index)
      mark('外侧' + axes[i], outer[i] === 0, index)
    })
    cells.forEach((n, i) => { cellCounts[i] += n })
    quadrants.forEach((n, i) => mark('角落' + i, n >= 7, index))
    group.push({ cx, cy, bits: cells.reduce((mask, count, index) => count ? mask | (1 << index) : mask, 0),
      minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) })
  }
  const samples = Math.round(3 / step)
  for (let i = 0; i + samples <= group.length; i++) {
    let minX = 1, minY = 1, maxX = 0, maxY = 0, bits = 0
    for (let j = i; j < i + samples; j++) {
      const p = group[j]
      minX = Math.min(minX, p.minX); minY = Math.min(minY, p.minY)
      maxX = Math.max(maxX, p.maxX); maxY = Math.max(maxY, p.maxY)
      bits |= p.bits
    }
    const cover = (maxX - minX) * (maxY - minY)
    let grid = 0
    for (; bits; bits &= bits - 1) grid++
    windows.push({ cover, grid })
    mark('窄窗口', cover < limits.lowerCoverage || grid <= 4, i)
  }
  for (const name of active.keys()) mark(name, false, name === '窄窗口' ? windows.length : group.length)
  const shares = halfCounts.map(n => n / (10 * group.length))
  const shareSpan = span(0, group.length, step)
  const add = (label, occurrence, limit, penalty) => {
    if (occurrence.seconds > limit + 1e-8) flags.push({ label, ...occurrence, excess: (occurrence.seconds - limit) * penalty })
  }
  for (const [name, longest] of Object.entries(sideRuns)) {
    if (name.startsWith('半区')) add(name, longest, limits.crowded, 1)
    if (name.startsWith('重心')) add(name, longest, limits.offset, .5)
    if (name.startsWith('外侧')) add(name, longest, limits.empty, .8)
    if (name.startsWith('角落')) add(name, longest, limits.corner, 1)
    if (name === '窄窗口') add(name, longest, limits.narrow, 1)
  }
  shares.forEach((share, i) => {
    if (share > limits.share + 1e-8) flags.push({ label: '整轮' + axes[i], ...shareSpan, excess: 50 * (share - limits.share) })
  })
  return { flags, shares, sideRuns, cellMean: cellCounts.map(n => n / group.length),
    center: { x: mean(group.map(p => p.cx)), y: mean(group.map(p => p.cy)), offset: mean(group.map(p => Math.hypot(p.cx - .5, p.cy - .5))) },
    window: { min: Math.min(...windows.map(p => p.cover)), mean: mean(windows.map(p => p.cover)), minCells: Math.min(...windows.map(p => p.grid)), meanCells: mean(windows.map(p => p.grid)) },
  }
}

function writeReport(rows) {
  const pct = n => (n * 100).toFixed(1) + '%'
  const range = ({from, to, seconds}) => `${from.toFixed(2)}–${to.toFixed(2)} 秒（${seconds.toFixed(2)} 秒）`
  const halves = scores => scores.shares.map(pct).join(' / ')
  const cover = scores => pct(scores.window.min) + ' / ' + pct(scores.window.mean)
  const peak = (scores, key) => {
    const entries = Object.entries(scores.sideRuns).filter(([name]) => name.startsWith(key)).sort((a,b) => b[1].seconds - a[1].seconds)
    return entries.length ? entries[0][0].slice(key.length) + ' ' + entries[0][1].seconds.toFixed(2) + ' s' : '0 s'
  }
  const lines = [
    '# B 场景 MOT 全局空间分布专项报告', '',
    '对 16 套轨迹做 60 Hz 无点击回放，从点击开始后第 3–45 秒计算。每帧等权，半区、网格均只用于离线检查。覆盖为每个 3 秒滑窗内全部球心包围矩形占画布的比例。重心偏移使用宽、高分别归一化后的坐标。',
    '',
    '可见 A 场景存在自然的局部偏向，也有少数更强的偏向，因此以 A 的覆盖范围和动态量级为参考。B 的排查线采用至少 8 球同半区连续超过 5 秒、群体重心超出中间 28% 连续超过 12 秒、整轮单半区占用超过 65%，或外侧三分之一连续空白超过 5 秒。另检查单象限七球持续超过 4 秒或窄覆盖窗口连续超过 4 秒。窄窗口指覆盖低于 44% 或九格中只覆盖四格及以下。',
    '',
    '| 场景 | 上 / 下 / 左 / 右占比（前→后） | 重心偏移（前→后） | 3 秒覆盖 最小 / 平均（前→后） | 8 球同半区最长（前→后） | 外侧空白最长（前→后） | 修改球 |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(({id,globalBefore:b,globalAfter:a,changed}) =>
      `| ${id}-B | ${halves(b)} → ${halves(a)} | ${pct(b.center.offset)} → ${pct(a.center.offset)} | ${cover(b)} → ${cover(a)} | ${peak(b,'半区')} → ${peak(a,'半区')} | ${peak(b,'外侧')} → ${peak(a,'外侧')} | ${changed.map(ball => ball.ball).join('、') || '原轨迹'} |`),
    '',
    '## A 对照与 B 的关键目标', '',
    '| 条件 | A 的 3 秒覆盖 最小 / 平均 | B 关键目标均距 px（前→后） | B 关键目标三球局部聚集（前→后） | B 方向汇聚、局部高密度与绕行命中（前→后） |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map(r => `| ${r.id} | ${cover(r.reference)} | ${r.dispersionBefore.averageDistance.toFixed(1)} → ${r.dispersionAfter.averageDistance.toFixed(1)} | ${pct(r.dispersionBefore.packed.ratio)} → ${pct(r.dispersionAfter.packed.ratio)} | ${r.before.episodes.length} → ${r.after.episodes.length} |`),
    '',
    '## 修正前偏移时段', '',
    ...rows.flatMap(r => r.globalBefore.flags.map(flag => '- ' + r.id + '-B ' + flag.label + '，' + range(flag))),
    '',
    '## 回归验证', '',
    '- B 场景无点击回放逐帧比对正式播放函数和两种视口换算，核对五次进圈、自然离圈、进圈段轨迹、清晰入圈以及边界安全距离。',
    '- JSON 附件记录每套 A/B 的算术重心、九格平均球数、各方向最长片段、滑窗覆盖、速度变化和修正前后明细。',
    `- 本轮替换路径的逐帧速度最大差 ${Math.max(0,...rows.flatMap(r => r.changed.map(b => b.maxSpeedDelta))).toFixed(4)} px/s。`,
    '',
  ]
  fs.writeFileSync(new URL('../docs/scene-b-global-balance-audit.md', import.meta.url), lines.join('\n'))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = []
  for (let i = 1; i <= 8; i++) {
    const id = 'G0' + i, a = dualAnchorClassificationConfig(id, 'A'), b = dualAnchorClassificationConfig(id, 'B')
    const baseline = globalBaseline(b)
    const reference = globalBalance(a, 1), before = globalBalance(baseline, 1), after = globalBalance(b, 1)
    const audit = verifyConvergenceRevision(b, baseline, { allowEventPathEdits: true, allowAdditionalRepairs: true })
    const { fps } = b.motScene
    for (const event of b.guardEvents) {
      const start = Math.floor(event.warningAtSeconds * fps) * 2, end = (Math.ceil(event.exitedAtSeconds * fps) + 1) * 2
      const prev = baseline.motBalls[event.ballId].path, next = b.motBalls[event.ballId].path
      if (!next.subarray(start, end).every((x, i) => x === prev[start + i])) audit.errors.push('事件接近和通过轨迹有变化')
    }
    if (after.flags.length) audit.errors.push('仍有全局偏移')
    if (audit.changed.length && !before.flags.length) audit.errors.push('改动了已通过的 B 场景')
    if (a.sceneHash === b.sceneHash || a.trajectoryFingerprint === b.trajectoryFingerprint) audit.errors.push('A/B 轨迹重复')
    rows.push({ id, reference, aHash: a.sceneHash, bHash: b.sceneHash, ...audit, globalBefore: before, globalAfter: after })
    console.log(id, 'A', reference.flags.map(f => f.label), 'B', before.flags.map(f => f.label), '→', after.flags.map(f => f.label), audit.changed.map(p => p.ball), audit.errors)
  }
  fs.writeFileSync(new URL('../docs/scene-b-global-balance-audit.json', import.meta.url), JSON.stringify(rows, null, 2) + '\n')
  writeReport(rows)
  if (rows.some(row => row.errors.length)) process.exitCode = 1
}
