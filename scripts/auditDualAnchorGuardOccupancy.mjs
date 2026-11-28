import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { dualAnchorClassificationConfig, dualAnchorRunConfig, decodePath, DUAL_ANCHOR_MARK_LOCK_TRACKING_SECONDS } from '../src/formal/dualAnchorRunConfig.ts'
import baseline from '../src/formal/dualAnchorScenes/guard-timing-v5.json' with { type: 'json' }
import { isInGuardZone } from '../src/formal/attentionLoadGuardZones.ts'
import { g02BoundaryGap } from '../src/formal/continuityRevisitG02.ts'

export function inspectGuardScene(config) {
  const { fps, frames, fieldSize } = config.motScene
  const zones = config.base.guardZones
  const actual = [], active = new Map(), intervals = []
  let maxOccupants = 0, maxSpeed = 0, travel = 0, earlyWarningFrames = 0, nonEventClearance = Infinity
  const scheduled = new Set(config.guardEvents.map(e => e.ballId))
  for (let f = 0; f <= frames; f++) {
    const occupants = new Set(), inside = new Set()
    for (const ball of config.motBalls) {
      const x = ball.path[2 * f], y = ball.path[2 * f + 1]
      if (f) {
        const step = Math.hypot(x - ball.path[2 * f - 2], y - ball.path[2 * f - 1])
        maxSpeed = Math.max(maxSpeed, fps * step)
        travel += step
      }
      for (const zone of zones) {
        const rx = zone.radiusX * fieldSize.width, ry = zone.radiusY * fieldSize.height
        const u = (x - zone.x * fieldSize.width) / rx, v = (y - zone.y * fieldSize.height) / ry
        const normalized = Math.hypot(u, v)
        if (f <= DUAL_ANCHOR_MARK_LOCK_TRACKING_SECONDS * fps && g02BoundaryGap({x,y}, zone, fieldSize.width, fieldSize.height) <= 30) earlyWarningFrames++
        if (!scheduled.has(ball.id)) nonEventClearance = Math.min(nonEventClearance, (normalized - 1) * Math.min(560 * zone.radiusX, 390 * zone.radiusY) - 12)
        const key = ball.id + '/' + zone.id
        if (isInGuardZone({ x, y }, fieldSize.width, fieldSize.height, [zone])) {
          inside.add(key); occupants.add(ball.id)
          if (!active.has(key)) {
            const event = { ballId: ball.id + 1, zoneId: zone.id, isTarget: ball.isTarget, enteredAtSeconds: 3 + f / fps, exitedAtSeconds: null, fullFrames: 0, maxInteriorClearance: 0 }
            actual.push(event); active.set(key, event)
          }
          const e = active.get(key)
          const clearance = (1 - normalized) * Math.min(560 * zone.radiusX, 390 * zone.radiusY)
          e.maxInteriorClearance = Math.max(e.maxInteriorClearance, clearance)
          if (clearance >= 15) e.fullFrames++
        }
        if (f === frames) continue
        // Solve each linear playback segment against the ellipse analytically.
        const du = (ball.path[2 * f + 2] - x) / rx, dv = (ball.path[2 * f + 3] - y) / ry
        const a = du * du + dv * dv, b = 2 * (u * du + v * dv), c = u * u + v * v - 1
        const discriminant = b * b - 4 * a * c
        if (a === 0 || discriminant <= 0) continue
        const root = Math.sqrt(discriminant)
        const start = Math.max(0, (-b - root) / (2 * a)), end = Math.min(1, (-b + root) / (2 * a))
        if (end > start) intervals.push({ ballId: ball.id + 1, zoneId: zone.id, start: 3 + (f + start) / fps, end: 3 + (f + end) / fps })
      }
    }
    for (const [key, e] of active) if (!inside.has(key)) { e.exitedAtSeconds = 3 + f / fps; active.delete(key) }
    maxOccupants = Math.max(maxOccupants, occupants.size)
  }
  const merged = []
  for (const interval of intervals.sort((a,b) => a.ballId - b.ballId || a.zoneId.localeCompare(b.zoneId) || a.start - b.start)) {
    const last = merged.at(-1)
    if (last && last.ballId === interval.ballId && last.zoneId === interval.zoneId && Math.abs(last.end - interval.start) < 1e-8) last.end = interval.end
    else merged.push({ ...interval })
  }
  merged.sort((a,b) => a.start - b.start)
  const overlaps = []
  for (let i=0;i<merged.length;i++) for(let j=i+1;j<merged.length;j++) {
    const a=merged[i], b=merged[j]
    if (a.ballId !== b.ballId && b.start < a.end - 1e-9) overlaps.push({ ballIds:[a.ballId,b.ballId], start:b.start,end:Math.min(a.end,b.end) })
  }
  actual.sort((a,b)=>a.enteredAtSeconds-b.enteredAtSeconds)
  const gaps = actual.slice(1).map((e,i)=>e.enteredAtSeconds-actual[i].exitedAtSeconds)
  const continuousGaps = merged.slice(1).map((e,i)=>e.start-merged[i].end)
  return {
    actualEvents: actual.map((e,i)=>({...e,durationSeconds:e.exitedAtSeconds-e.enteredAtSeconds, fullInsideSeconds:e.fullFrames/fps, gapAfterPreviousSeconds:i?gaps[i-1]:null})),
    continuousEvents:merged, maxOccupants, overlaps, maxSpeed, meanSpeed: travel * fps / (frames * config.motBalls.length), earlyWarningFrames, nonEventClearance,
    minimumGapSeconds:Math.min(...gaps), minimumContinuousGapSeconds:Math.min(...continuousGaps),
    targetCount: actual.filter(e=>e.isTarget).length,
    extraOrRepeated:actual.length !== 5 || new Set(actual.map(e=>e.ballId)).size !== 5 || merged.length !== 5,
  }
}

export function inspectTargetDistribution(config) {
  const { fps, frames, fieldSize } = config.motScene
  const paths = config.motBalls
  const targets = paths.filter(ball => ball.isTarget)
  const others = paths.filter(ball => !ball.isTarget)
  let pairSum = 0, samples = 0, coverage = 0, nearestOther = 0, closeAll = 0
  let minimum = Infinity, initialMinimum, packedFrames = 0, packedRun = 0, longestPackedRun = 0
  const point = (ball, frame) => [ball.path[2 * frame], ball.path[2 * frame + 1]]
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const sampleStep = fps / 4
  for (let frame = 0; frame <= frames; frame += sampleStep) {
    const points = targets.map(ball => point(ball, frame))
    const distractors = others.map(ball => point(ball, frame))
    const pairs = points.flatMap((a, i) => points.slice(i + 1).map(b => distance(a, b)))
    const min = Math.min(...pairs)
    if (frame === 0) initialMinimum = min
    minimum = Math.min(minimum, min)
    pairSum += pairs.reduce((sum, d) => sum + d, 0) / pairs.length
    const x = points.map(p => p[0]), y = points.map(p => p[1])
    coverage += (Math.max(...x) - Math.min(...x)) * (Math.max(...y) - Math.min(...y)) / (fieldSize.width * fieldSize.height)
    nearestOther += points.reduce((sum, p) => sum + Math.min(...distractors.map(d => distance(p, d))), 0) / points.length
    const allPoints = [...points, ...distractors]
    closeAll += allPoints.reduce((sum, p, i) => sum + allPoints.slice(i + 1).filter(q => distance(p, q) < 40).length, 0)
    const packed = points.some((a, i) => points.some((b, j) => j > i && distance(a, b) < 145 &&
      points.some((c, k) => k > j && distance(a, c) < 145 && distance(b, c) < 145)))
    if (packed) { packedFrames++; packedRun++ }
    else packedRun = 0
    longestPackedRun = Math.max(longestPackedRun, packedRun)
    samples++
  }
  let sharpTurns = 0
  for (const ball of paths) {
    let prior
    for (let frame = sampleStep; frame <= frames; frame += sampleStep) {
      const [x, y] = point(ball, frame), [prevX, prevY] = point(ball, frame - sampleStep)
      const heading = Math.atan2(y - prevY, x - prevX)
      if (prior !== undefined && Math.abs(Math.atan2(Math.sin(heading - prior), Math.cos(heading - prior))) > .35) sharpTurns++
      prior = heading
    }
  }
  return { meanPairDistance: pairSum / samples, minimumPairDistance: minimum, initialMinimumPairDistance: initialMinimum,
    meanCoveragePct: coverage / samples * 100, meanNearestDistractor: nearestOther / samples, meanClosePairs: closeAll / samples, sharpTurns,
    packedPct: packedFrames / samples * 100, longestPackedSeconds: longestPackedRun * sampleStep / fps }
}

export function validateGuardAudit(config, audit) {
  const errors = []
  if (audit.maxOccupants > 1 || audit.overlaps.length) errors.push('Overlapping occupancy')
  if (audit.extraOrRepeated) errors.push('Extra or repeated entry')
  if (audit.minimumGapSeconds < 2 - 1e-9 || audit.minimumContinuousGapSeconds < 2 - 1e-9) errors.push('Gap shorter than two seconds')
  if (![2,3].includes(audit.targetCount)) errors.push('Invalid identity count')
  const start = config.motHighlightSeconds + config.uavStartSeconds
  const end = config.motHighlightSeconds + config.uavEndSeconds
  if (audit.actualEvents.some(event => event.exitedAtSeconds === null || event.enteredAtSeconds <= start || event.exitedAtSeconds >= end) ||
    audit.continuousEvents.some(event => event.start <= start || event.end >= end)) errors.push('Visit outside UAV window')
  if (audit.earlyWarningFrames) errors.push('Pre-lock warning')
  if (audit.nonEventClearance < 3) errors.push('Insufficient non-event clearance')
  if (audit.maxSpeed > 40) errors.push('Excessive speed')
  audit.actualEvents.forEach((e,i)=>{
    const planned=config.guardEvents[i]
    if(!planned || e.ballId !== planned.ballId+1 || e.zoneId !== planned.zoneId || Math.abs(e.enteredAtSeconds-3-planned.enteredAtSeconds)>.001 || Math.abs(e.exitedAtSeconds-3-planned.exitedAtSeconds)>.001) errors.push('Declared timing differs from playback')
    if(e.durationSeconds<1.5 || e.fullInsideSeconds<1 || e.exitedAtSeconds > 3 + config.motScene.durationSeconds) errors.push('Invalid response opportunity')
  })
  return errors
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const reports = []
  for(let n=1;n<=8;n++)for(const variant of ['A','B']){
    const id='G0'+n, config=dualAnchorClassificationConfig(id,variant), old=baseline[id+variant], original=dualAnchorRunConfig(id,variant)
    const balls=original.motBalls.map(ball=>({...ball,isTarget:config.motBalls[ball.id].isTarget,path:old.paths[ball.id]?decodePath(old.paths[ball.id]):ball.path}))
    const previousConfig={...config,motBalls:balls,guardEvents:old.events}
    const before=inspectGuardScene(previousConfig)
    const after=inspectGuardScene(config), errors=validateGuardAudit(config,after)
    const spatialBefore=inspectTargetDistribution(previousConfig), spatialAfter=inspectTargetDistribution(config)
    if (Math.abs(after.meanSpeed - before.meanSpeed) > .5) errors.push('Average speed changed beyond tolerance')
    if (spatialAfter.meanPairDistance < 255 || spatialAfter.meanPairDistance > 350 ||
      spatialAfter.initialMinimumPairDistance < 60 || spatialAfter.longestPackedSeconds > 2) errors.push('Unbalanced target distribution')
    const changedBallIds=config.motBalls.filter((b,i)=>b.path.length !== balls[i].path.length || !b.path.every((x,j)=>x===balls[i].path[j])).map(b=>b.id+1)
    reports.push({scene:id+'-'+variant,sceneHash:config.sceneHash,before,after,changedBallIds,
      spatialBefore,spatialAfter,errors,passed:!errors.length})
  }
  fs.mkdirSync(new URL('../docs/',import.meta.url),{recursive:true})
  fs.writeFileSync(new URL('../docs/guard-occupancy-audit.json',import.meta.url),JSON.stringify(reports,null,2))
  const headers=['Scene','EventCount','Targets','Others','BallIDs','ZoneIDs','EntrySeconds','NaturalExitSeconds','MinGapSeconds','ContinuousMinGapSeconds','GapsSeconds','Overlaps','ExtraOrRepeated','Pass']
  const rows=reports.map(r=>[r.scene,r.after.actualEvents.length,r.after.targetCount,5-r.after.targetCount,r.after.actualEvents.map(e=>e.ballId).join('/'),r.after.actualEvents.map(e=>e.zoneId).join('/'),r.after.actualEvents.map(e=>e.enteredAtSeconds.toFixed(3)).join('/'),r.after.actualEvents.map(e=>e.exitedAtSeconds.toFixed(3)).join('/'),r.after.minimumGapSeconds.toFixed(3),r.after.minimumContinuousGapSeconds.toFixed(3),r.after.actualEvents.slice(1).map(e=>e.gapAfterPreviousSeconds.toFixed(3)).join('/'),r.after.overlaps.length,r.after.extraOrRepeated,r.passed])
  fs.writeFileSync(new URL('../docs/guard-occupancy-audit.csv',import.meta.url),'\uFEFF'+[headers,...rows].map(row=>row.join(',')).join('\r\n'))
  const format = value => value.toFixed(3)
  const join = values => values.map(format).join(' / ')
  const report = [
    '# 正式实验 G01—G08 A/B 场景复核',
    '',
    '时间从点击开始计。0–3 秒记忆，3–12 秒追踪并允许目标锚点组标记，第 12 秒锁定。第 15–43 秒运行 UAV，第 45 秒结束 MOT。',
    '',
    '以下为完整无点击轨迹的 60 Hz 实际判定时间。自然空档从前一球离圈计到下一球入圈。另对相邻帧之间的直线段求交，复核连续占用和最短空档。',
    '',
    '| 场景 | 关键目标＋其他球 | 五次入圈时间（秒） | 五次自然离圈时间（秒） | 四次自然空档（秒） |',
    '| --- | --- | --- | --- | --- |',
    ...reports.map(({scene,after}) => {
      const events = after.actualEvents
      return `| ${scene} | ${after.targetCount}＋${5-after.targetCount} | ${join(events.map(e=>e.enteredAtSeconds))} | ${join(events.map(e=>e.exitedAtSeconds))} | ${join(events.slice(1).map(e=>e.gapAfterPreviousSeconds))} |`
    }),
    '',
    '## MOT 空间分布与速度',
    '',
    '空间指标每 0.25 秒在固定 760×400 画布上取样。聚集定义为至少三个关键目标两两距离均小于 145 px。覆盖率是四个关键目标包围矩形的平均面积占比。近邻球对为全场间距小于 40 px 的球对数。统计基于无移除的基准轨迹。',
    '',
    '| 场景 | 目标平均间距（原→新，px） | 初始最小 / 回放最小间距（px） | 目标覆盖率 | 新版聚集比例 / 最长持续 | 最近干扰球均值（px） | 平均近邻球对 | 大转向次数 | 平均速度（原→新，px/s） |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...reports.map(({scene,before,after,spatialBefore:p,spatialAfter:s}) =>
      `| ${scene} | ${p.meanPairDistance.toFixed(1)} → ${s.meanPairDistance.toFixed(1)} | ${s.initialMinimumPairDistance.toFixed(1)} / ${s.minimumPairDistance.toFixed(1)} | ${s.meanCoveragePct.toFixed(1)}% | ${s.packedPct.toFixed(1)}% / ${s.longestPackedSeconds.toFixed(2)} s | ${s.meanNearestDistractor.toFixed(1)} | ${s.meanClosePairs.toFixed(2)} | ${s.sharpTurns} | ${before.meanSpeed.toFixed(2)} → ${after.meanSpeed.toFixed(2)} |`),
    '',
    '完整逐事件入圈深度、完整入圈时间、连续帧交点、配置 Hash 和校验结果见同目录下的 guard-occupancy-audit.json。',
    '',
  ]
  fs.writeFileSync(new URL('../docs/formal-dual-task-audit.md',import.meta.url),report.join('\n'))
  console.log(rows.map(row=>row.join(' | ')).join('\n'))
  if(reports.some(r=>!r.passed))process.exitCode=1
}
