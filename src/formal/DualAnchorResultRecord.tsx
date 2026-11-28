import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { DualAnchorConditionId } from './dualAnchorExperiment'
import type { FormalRecord } from '../main'
import { dualAnchorCondition } from './dualAnchorExperiment'
import { completedDualAnchorRecords, dualAnchorArchiveGroups, dualAnchorExportData, dualAnchorGuardEventResult, dualAnchorSingleEventResult, dualAnchorTrialResult, metricFields, type ExportRow } from './dualAnchorResults'
import { SINGLE_RESPONSE_RULE_VERSION } from './guardClassification'
import { createDualAnchorXlsx, zipFiles } from './dualAnchorWorkbook'

const title = '多任务并行情境下双锚点认知支持策略对任务绩效的影响研究'
const excelMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const legacyGroups: { title: string; parts: { title?: string; keys: string[] }[] }[] = [
  { title: '主任务表现（MOT）', parts: [
    { title: '目标标记表现', keys: ['target_mark_count', 'target_mark_correct_count', 'target_mark_incorrect_count', 'target_mark_accuracy_pct'] },
    { title: '最终目标指认绩效', keys: ['remaining_target_count', 'final_correct_identification_count', 'final_incorrect_identification_count', 'final_identification_accuracy_pct', 'final_identification_duration_s'] },
  ] },
  { title: 'UAV 次任务表现', parts: [
    { keys: ['uav_safe_corridor_rate_pct', 'uav_mean_lateral_deviation', 'uav_deviation_time_ratio_pct', 'uav_mean_correction_reaction_time_s', 'uav_safe_zone_exit_count', 'uav_ad_keypress_count'] },
  ] },
  { title: '警戒区目标识别表现', parts: [
    { keys: ['valid_target_entry_event_count', 'warning_correct_click_count', 'warning_target_accuracy_pct', 'warning_false_click_count', 'critical_target_response_time_s'] },
  ] },
]

const classificationGroups = [
  { title: '主任务表现（MOT）', parts: [
    { title: '分类绩效', keys: ['first_classification_accuracy_pct', 'final_classification_completion_pct', 'wrong_classification_click_count', 'correct_classification_mean_s'] },
    legacyGroups[0].parts[0],
  ] },
  legacyGroups[1],
  { title: '警戒区目标识别表现', parts: [
    { title: '进入与分类结果', keys: ['guard_event_count', 'guard_target_count', 'guard_other_count', 'first_classification_correct_count', 'first_classification_wrong_count', 'unanswered_classification_count', 'final_classification_correct_count', 'unsuccessful_classification_count'] },
    { title: '分类响应时间', keys: ['first_response_mean_s', 'first_response_sample_count', 'correct_classification_mean_s', 'correct_response_sample_count'] },
  ] },
]

const singleResponseCore = [
  'classification_accuracy_pct', 'classification_correct_count', 'classification_wrong_count',
  'unanswered_classification_count', 'classification_mean_s', 'correct_classification_mean_s',
]
const singleResponseGroups = [
  { title: '主任务表现（MOT）', parts: [{ title: '分类绩效', keys: singleResponseCore }, legacyGroups[0].parts[0]] },
  { title: legacyGroups[1].title, parts: [{ keys: ['uav_task_duration_s', ...legacyGroups[1].parts[0].keys] }] },
  { title: '警戒区目标识别表现', parts: [{ keys: [
    'guard_event_count', 'guard_target_count', 'guard_other_count', ...singleResponseCore,
    'classification_response_pct', 'response_sample_count', 'correct_response_sample_count',
  ] }] },
]

function resultGroups(record: FormalRecord) {
  if (!record.guardClassification) return legacyGroups
  return record.guardClassification.ruleVersion === SINGLE_RESPONSE_RULE_VERSION ? singleResponseGroups : classificationGroups
}

function metric(row: ExportRow, key: string) {
  const field = metricFields.find(item => item.key === key)!
  const value = row[key]
  if (typeof value !== 'number') return { label: field.label, value: 'N/A' }
  const formatted = field.type === '整数' ? String(value)
    : ['critical_target_response_time_s', 'first_response_mean_s', 'classification_mean_s', 'correct_classification_mean_s'].includes(key) ? value.toFixed(3)
    : field.unit === '%' || key === 'uav_mean_correction_reaction_time_s' ? value.toFixed(1) : value.toFixed(2)
  const unit = field.unit === '秒' ? 's' : field.unit
  return { label: field.label, value: formatted + (unit === '%' ? unit : ' ' + unit) }
}

function metadata(row: ExportRow) {
  return [
    ['被试编号', row.participant_id], ['实验条件', row.condition_id],
    ['支持策略', row.support_strategy_name], ['UAV 负荷', row.uav_load === 'high' ? '高负荷' : '低负荷'],
    ['试次编号', row.scene_version ? String(row.trial_id) + ' · 场景 ' + row.scene_version : row.trial_id], ['完成状态', row.completion_status],
    ['开始时间', row.trial_start_time], ['结束时间', row.trial_end_time],
  ].map(([label, value]) => ({ label: String(label), value: String(value ?? 'N/A') }))
}

async function resultPng(record: FormalRecord) {
  const row = dualAnchorTrialResult(record)
  await document.fonts?.ready
  const canvas = document.createElement('canvas')
  canvas.width = 1800
  const groups = resultGroups(record)
  canvas.height = record.guardClassification ? 970 : 880
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前浏览器无法生成 PNG。')
  const text = (value: string, x: number, y: number, size: number, color: string, bold = false, maxWidth = 1680) => {
    ctx.font = (bold ? '700 ' : '400 ') + size + 'px "Microsoft YaHei", sans-serif'
    ctx.fillStyle = color
    ctx.fillText(value, x, y, maxWidth)
  }
  ctx.fillStyle = '#0b1921'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  text(title, 48, 66, 36, '#e4f2f0', true)
  metadata(row).forEach(({ label, value }, i) => text(label + '  ' + value, 48 + (i % 4) * 430, 124 + Math.floor(i / 4) * 44, 23, '#bedaD8', false, 400))
  groups.forEach((group, i) => {
    const x = 48 + i * 574
    ctx.fillStyle = '#142a33'
    ctx.fillRect(x, 212, 552, canvas.height - 272)
    text(group.title, x + 26, 263, 30, '#8bdccd', true)
    let y = 305
    for (const part of group.parts) {
      if (part.title) { text(part.title, x + 26, y, 22, '#8bdccd', true); y += 35 }
      for (const key of part.keys) {
        const item = metric(row, key)
        text(item.label, x + 26, y, 22, '#b9d0d3', false, 240)
        text(item.value, x + 280, y, 23, '#f0faf8', key === 'critical_target_response_time_s', 246)
        y += 40
      }
      y += 16
    }
  })
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG 编码失败。')), 'image/png'))
}

function safeName(value: string) {
  return value.replace(/[^\p{L}\p{N}_-]/gu, '_') || '_'
}
function prefix(record: FormalRecord) {
  return [record.participantId, record.conditionId ?? '', record.trialId, ...(record.sceneVersion ? [record.sceneVersion] : [])].map(safeName).join('_')
}
function download(name: string, contents: Blob | Uint8Array, type: string) {
  const url = URL.createObjectURL(contents instanceof Blob ? contents : new Blob([new Uint8Array(contents)], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function DualAnchorArchiveButton({ records, participantId, markExported }: { records: FormalRecord[]; participantId: string; markExported?: (records: FormalRecord[]) => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const selected = completedDualAnchorRecords(records, participantId)
  const conditionGroups = dualAnchorArchiveGroups(records, participantId)
  const [conditionId, setConditionId] = useState('')
  const currentGroup = conditionGroups.find(group => group.conditionId === conditionId) ?? conditionGroups[0]
  function exportCondition() {
    if (!currentGroup) return
    setError('')
    try {
      const { trials, conditionId } = currentGroup
      download(safeName(participantId.trim()) + '_' + conditionId + '_实验结果.xlsx', createDualAnchorXlsx(dualAnchorExportData(trials)), excelMime)
      markExported?.(trials)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '条件导出失败。')
    }
  }
  async function exportArchive() {
    setBusy(true)
    setError('')
    try {
      const files: { name: string; data: Uint8Array }[] = []
      for (const { conditionId, trials } of dualAnchorArchiveGroups(records, participantId)) {
        const condition = dualAnchorCondition(conditionId)!
        const folder = safeName(participantId.trim()) + '_正式实验数据/' + condition.id + '_' + safeName(condition.label) + '_' + (condition.uavLoad === 'high' ? '高负荷' : '低负荷')
        files.push({ name: folder + '/' + condition.id + '_实验结果.xlsx', data: createDualAnchorXlsx(dualAnchorExportData(trials)) })
        for (const trial of trials) files.push({ name: folder + '/' + prefix(trial) + '_结果图片.png', data: new Uint8Array(await (await resultPng(trial)).arrayBuffer()) })
      }
      download(safeName(participantId.trim()) + '_正式实验数据.zip', zipFiles(files), 'application/zip')
      markExported?.(selected)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '归档导出失败。')
    } finally { setBusy(false) }
  }
  return <>{currentGroup && <><select aria-label="选择要导出的实验条件" value={currentGroup.conditionId} onChange={event => setConditionId(event.target.value)}>
    {conditionGroups.map(group => <option key={group.conditionId} value={group.conditionId}>{group.conditionId}（{group.trials.length} 次）</option>)}
  </select><button type="button" className="button button-secondary" disabled={busy} onClick={exportCondition}>导出所选条件 Excel</button></>}<button type="button" className="button button-secondary" disabled={!selected.length || busy} onClick={exportArchive}>{busy ? '正在打包…' : '导出该被试全部实验数据'}</button>{error && <p role="alert">{error}</p>}</>
}

function secondsLabel(seconds: number | null) {
  return seconds === null ? 'N/A' : seconds.toFixed(3) + ' s'
}

function trialTimeLabel(milliseconds: number | null) {
  return secondsLabel(milliseconds === null ? null : milliseconds / 1000)
}

export function DualAnchorResultRecord({ record, markExported, onBack, nextBCondition }: { nextBCondition?: DualAnchorConditionId; record: FormalRecord; markExported?: (records: FormalRecord[]) => void; onBack?: () => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const row = dualAnchorTrialResult(record)
  const groups = resultGroups(record)
  const critical = record.dualAnchorMot?.guardRecognition.events.filter(event => event.isTarget) ?? []
  async function exportResult(format: 'xlsx' | 'png') {
    setBusy(true)
    setError('')
    try {
      const data = dualAnchorExportData([record])
      if (format === 'xlsx') {
        download(prefix(record) + '_实验结果.xlsx', createDualAnchorXlsx(data), excelMime)
        markExported?.([record])
      } else download(prefix(record) + '_结果图片.png', await resultPng(record), 'image/png')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '导出失败。')
    } finally { setBusy(false) }
  }
  return <article className="result-record dual-round-result">
    <header className="result-record-head"><h2>本轮实验结果</h2><div className="dual-anchor-export-actions">
      {nextBCondition && <Link className="button button-secondary" to={`/#dual-anchor-scene-b-${nextBCondition}`}>下一条件 · {nextBCondition}</Link>}
      {onBack && <button type="button" className="button button-secondary" onClick={onBack}>返回</button>}
      <button type="button" className="button button-secondary" disabled={busy} onClick={() => exportResult('xlsx')}>导出 Excel</button>
      <button type="button" className="button button-secondary" disabled={busy} onClick={() => exportResult('png')}>导出结果图片</button>
    </div></header>
    <dl className="dual-result-meta">{metadata(row).map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
    <div className="result-record-stats dual-result-modules">{groups.map(group => <section key={group.title}><h3>{group.title}</h3>
      {group.parts.map(part => <div key={part.keys[0]} className="continuity-main-module">
        {part.title && <h4>{part.title}</h4>}
        <dl>{part.keys.map(key => { const item = metric(row, key); return <div key={key}><dt>{item.label}</dt><dd>{item.value}</dd></div> })}</dl>
      </div>)}
    </section>)}</div>
    <details className="dual-result-details"><summary>查看详细数据</summary>
      {record.guardClassification ? <ol className="dual-guard-event-list">{record.guardClassification.events.map((event, index) => {
        if (record.guardClassification?.ruleVersion === SINGLE_RESPONSE_RULE_VERSION) {
          const detail = dualAnchorSingleEventResult(event)
          const outcome = detail.classification_result === 'correct' ? '正确' : detail.classification_result === 'wrong' ? '错误' : '未响应'
          const closed = detail.window_end_reason === 'clicked' ? '有效点击' : detail.window_end_reason === 'left_zone' ? '离开警戒区' : '运动阶段结束'
          return <li key={event.eventId}>
            <h4>事件 {event.eventId} · 球 {detail.ball_id} · {detail.zone_id} · {detail.is_target_ball ? '关键目标' : '非关键目标'}</h4>
            <dl>
              <div><dt>正式进入时间</dt><dd>{trialTimeLabel(detail.formal_zone_entry_time_ms)}</dd></div>
              <div><dt>有效点击</dt><dd>{detail.has_response ? '有' : '无'}</dd></div>
              <div><dt>点击时间</dt><dd>{trialTimeLabel(detail.classification_click_time_ms)}</dd></div>
              <div><dt>鼠标按键</dt><dd>{detail.classification_button === 'left' ? '左键' : detail.classification_button === 'right' ? '右键' : 'N/A'}</dd></div>
              <div><dt>分类结果</dt><dd>{outcome}</dd></div>
              <div><dt>分类响应时长</dt><dd>{secondsLabel(detail.classification_response_time_s)}</dd></div>
              <div><dt>小球状态</dt><dd>{detail.removed_on_response ? '已移除' : '未因点击移除'}</dd></div>
              <div><dt>窗口关闭原因</dt><dd>{closed}</dd></div>
            </dl>
          </li>
        }
        const detail = dualAnchorGuardEventResult(event)
        const outcome = detail.response_status === 'success' ? '成功' : detail.response_status === 'wrong_only' ? '未成功（仅有错误点击）' : '未响应'
        return <li key={event.eventId}>
          <h4>事件 {index + 1} · 球 {detail.ball_id} · {detail.zone_id} · {detail.is_target_ball ? '关键目标' : '其他球'}</h4>
          <dl>
            <div><dt>正式进入时间</dt><dd>{trialTimeLabel(detail.formal_zone_entry_time_ms)}</dd></div>
            <div><dt>首次有效点击时间</dt><dd>{trialTimeLabel(detail.first_click_time_ms)}</dd></div>
            <div><dt>首次点击响应时长</dt><dd>{secondsLabel(detail.first_response_time_s)}</dd></div>
            <div><dt>首次分类</dt><dd>{detail.first_click_correct === null ? 'N/A' : detail.first_click_correct ? '正确' : '错误'}</dd></div>
            <div><dt>最终正确点击时间</dt><dd>{trialTimeLabel(detail.response_click_time_ms)}</dd></div>
            <div><dt>正确分类响应时长</dt><dd>{secondsLabel(detail.response_time_s)}</dd></div>
            <div><dt>错误点击次数</dt><dd>{detail.wrong_click_count} 次</dd></div>
            <div><dt>最终分类结果</dt><dd>{outcome}</dd></div>
          </dl>
        </li>
      })}</ol> : critical.length === 1 ? <p>球 {critical[0].ballId} · {critical[0].zoneId} · 正式进圈 T1 {critical[0].entryTimeMs.toFixed(3)} ms · 正确点击 T2 {row.critical_target_response_time_s === null ? 'N/A' : critical[0].responseTimeMs?.toFixed(3) + ' ms'}</p> : <p>记录中没有唯一的关键目标事件。</p>}
      <p>{record.guardClassification ? '分类时间以试次开始为零点，暂停时间不计入。' : '时间戳来自同一试次的单调时钟。'}完整明细可在 Excel 中查看。</p>
    </details>
    {error && <p role="alert" className="dual-result-details">{error}</p>}
  </article>
}
