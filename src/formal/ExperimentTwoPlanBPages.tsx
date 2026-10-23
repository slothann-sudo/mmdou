import { Link } from 'react-router-dom'
import { configureExperimentTwoPlanB, type ExperimentTwoPlanBSelection, type ExperimentTwoPlanBTrial } from './experimentTwoPlanB'

const demandOptions = [{ value: 'low', code: 'A1', label: '低注意需求' }, { value: 'high', code: 'A2', label: '高注意需求' }] as const
const sensitivityOptions = [{ value: 'low', code: 'B1', label: '低时间敏感性' }, { value: 'high', code: 'B2', label: '高时间敏感性' }] as const
const strategyOptions = [{ value: 'crossmodal_guidance', code: 'C1', label: '跨模态注意引导' }, { value: 'direct_intervention', code: 'C2', label: '视觉直接介入' }] as const

type ConfigProps = {
  selection: ExperimentTwoPlanBSelection
  setSelection: (selection: ExperimentTwoPlanBSelection) => void
  onStart: () => void
  validation: string
}

export function ExperimentTwoPlanBControls({ selection, setSelection, onStart, validation }: ConfigProps) {
  const config = configureExperimentTwoPlanB(selection)
  return <div className="experiment-two-plan-b-config" aria-label="实验二 Plan B 条件配置">
      <div className="stage-condition"><div className="condition-label"><strong>自变量一：主任务注意需求</strong></div><div className="option-group plan-b-variable-options" role="group" aria-label="主任务注意需求">{demandOptions.map(item => <button type="button" key={item.code} className={'option' + (selection.mainTaskDemand === item.value ? ' selected' : '')} aria-pressed={selection.mainTaskDemand === item.value} onClick={() => setSelection({ ...selection, mainTaskDemand: item.value })}><span>{item.code}</span> {item.label}</button>)}</div></div>
      <div className="stage-condition"><div className="condition-label"><strong>自变量二：次任务时间敏感性</strong></div><div className="option-group plan-b-variable-options" role="group" aria-label="次任务时间敏感性">{sensitivityOptions.map(item => <button type="button" key={item.code} className={'option' + (selection.secondaryTimeSensitivity === item.value ? ' selected' : '')} aria-pressed={selection.secondaryTimeSensitivity === item.value} onClick={() => setSelection({ ...selection, secondaryTimeSensitivity: item.value })}><span>{item.code}</span> {item.label}</button>)}</div></div>
      <div className="stage-condition"><div className="condition-label"><strong>自变量三：次任务介入方式</strong></div><div className="option-group plan-b-variable-options" role="group" aria-label="次任务介入方式">{strategyOptions.map(item => <button type="button" key={item.code} className={'option' + (selection.interventionStrategy === item.value ? ' selected' : '')} aria-pressed={selection.interventionStrategy === item.value} onClick={() => setSelection({ ...selection, interventionStrategy: item.value })}><span>{item.code}</span> {item.label}</button>)}</div></div>
      <div className="experiment-two-plan-b-summary" aria-live="polite"><strong>当前测试条件</strong><span>主任务注意需求：{selection.mainTaskDemand === 'low' ? '低' : '高'}</span><span>次任务时间敏感性：{selection.secondaryTimeSensitivity === 'low' ? '低' : '高'}</span><span>次任务介入方式：{selection.interventionStrategy === 'crossmodal_guidance' ? '跨模态注意引导' : '视觉直接介入'}</span><b>条件编号：{config.conditionId}</b></div>
      {validation && <p className="validation" role="alert">{validation}</p>}
      <div className="stage-footer"><button type="button" className="button button-primary large" onClick={onStart}>开始测试 <span aria-hidden="true">↗</span></button></div>
    </div>
}

export function ExperimentTwoPlanBRunPage({ trial }: { trial: ExperimentTwoPlanBTrial | null }) {
  if (!trial) return <main className="page module-page"><div className="module-header"><div><span className="section-number">正式实验 / 实验二 / PLAN B</span><h1>请先选择实验条件</h1></div><Link className="back-link" to="/#experiment-two-plan-b">← 返回条件配置</Link></div></main>
  function exportConfiguration() {
    if (!trial) return
    const columns = ['participantId', 'experiment', 'plan', 'conditionId', 'mainTaskDemand', 'secondaryTimeSensitivity', 'interventionStrategy', 'trialId', 'trialStartTimestamp', 'status'] as const
    const escape = (value: string) => `"${value.replaceAll('"', '""')}"`
    const csv = '\ufeff' + columns.map(escape).join(',') + '\r\n' + columns.map(column => escape(trial[column])).join(',') + '\r\n'
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url; link.download = `${trial.conditionId}_${trial.trialId}_configuration.csv`; link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <main className="page module-page experiment-two-plan-b">
    <div className="module-header"><div><span className="section-number">正式实验 / 实验二 / PLAN B / 统一运行框架</span><h1>实验二 · Plan B</h1><p>不同条件的具体任务交互将在后续阶段接入。</p></div><Link className="back-link" to="/#experiment-two-plan-b">← 返回条件配置</Link></div>
    <div className="experiment-two-plan-b-meta"><div><span>被试编号</span><strong>{trial.participantId}</strong></div><div><span>条件编号</span><strong>{trial.conditionId}</strong></div><div><span>主任务注意需求</span><strong>{trial.mainTaskDemand === 'low' ? '低' : '高'}</strong></div><div><span>次任务时间敏感性</span><strong>{trial.secondaryTimeSensitivity === 'low' ? '低' : '高'}</strong></div><div><span>次任务介入方式</span><strong>{trial.interventionStrategy === 'crossmodal_guidance' ? '跨模态注意引导' : '视觉直接介入'}</strong></div><div><span>框架状态</span><strong>待接入任务</strong></div></div>
    <div className="experiment-two-plan-b-workspace" aria-label="实验显示区">
      <section className="experiment-two-plan-b-task" aria-label="主任务态势监控区域"><span>主任务 / 态势监控</span><div><strong>主任务显示区</strong><small>所选注意需求参数待接入</small></div></section>
      <section className="experiment-two-plan-b-task" aria-label="无人机次任务区域"><span>次任务 / UAV</span><div><strong>无人机工作区</strong><small>时间敏感性与介入方式待接入</small></div></section>
    </div>
    <div className="module-controls"><div><span>实验控制</span><strong>任务交互待开发</strong></div><div className="control-buttons"><button type="button" className="button button-secondary" disabled>开始试次</button><button type="button" className="button button-secondary" disabled>暂停</button><button type="button" className="button button-secondary" disabled>继续</button><button type="button" className="button button-secondary" disabled>重置</button><button type="button" className="button button-secondary" onClick={exportConfiguration}>导出配置 CSV</button><Link className="button button-primary" to="/#experiment-two-plan-b">返回条件配置</Link></div></div>
  </main>
}
