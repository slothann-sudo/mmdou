import { useState } from 'react'
import { continuityRevisitCondition, continuityRevisitConditions, type ContinuityRevisitConditionId } from './continuityRevisitExperiment'

type Props = {
  selectedId: ContinuityRevisitConditionId | null
  onSelect: (id: ContinuityRevisitConditionId) => void
  onEnter: () => void
  entryError: string
}

export function ContinuityRevisitOverview({ selectedId, onSelect, onEnter, entryError }: Props) {
  const [visibleLoad, setVisibleLoad] = useState<'低' | '高'>('低')
  const selected = continuityRevisitCondition(selectedId)

  return <section id="continuity-revisit" className="block continuity-revisit-block" aria-labelledby="continuity-revisit-heading">
    <div className="block-heading"><div><span className="section-number">NEW EXPERIMENT / FORMAL</span><h2 id="continuity-revisit-heading">实验：多任务并行情境下主任务连续性支持与注意回访引导策略对动态注意力分配的影响研究</h2></div></div>
    <p className="continuity-revisit-intro">在主任务持续运行与次任务并行处理的情境下，通过不同主任务连续性支持、注意回访引导方式及次任务负荷组合，研究界面策略对动态注意力分配的影响。</p>

    <div className="continuity-revisit-current" role="status" aria-live="polite">
      <span>当前实验条件</span>
      {selected ? <div className="continuity-revisit-selection">
        <strong>{selected.id}</strong>
        <span>｜{selected.continuitySupport} × {selected.revisitGuidance === '无引导' ? '无引导' : `${selected.revisitGuidance}引导`} × {selected.secondaryLoad}负荷</span>
      </div> : <strong className="continuity-revisit-empty">请选择一个实验条件</strong>}
    </div>

    <div className="continuity-revisit-tabs" role="tablist" aria-label="次任务负荷">
      {(['低', '高'] as const).map(load => <button key={load} id={`continuity-revisit-tab-${load}`} type="button" role="tab"
        aria-selected={visibleLoad === load} aria-controls="continuity-revisit-panel"
        className={'continuity-revisit-tab' + (visibleLoad === load ? ' active' : '')}
        onClick={() => setVisibleLoad(load)}>{load}负荷</button>)}
    </div>

    <div id="continuity-revisit-panel" className="continuity-revisit-list" role="tabpanel" aria-labelledby={`continuity-revisit-tab-${visibleLoad}`}>
      {continuityRevisitConditions.filter(condition => condition.secondaryLoad === visibleLoad).map(condition => <button
        className={'continuity-revisit-row' + (condition.continuitySupport === '无支持' ? ' baseline' : '') + (selectedId === condition.id ? ' selected' : '')}
        type="button" key={condition.id} aria-pressed={selectedId === condition.id}
        aria-label={`${condition.id}，${condition.continuitySupport} × ${condition.revisitGuidance === '无引导' ? '无引导' : `${condition.revisitGuidance}引导`} × ${condition.secondaryLoad}负荷`}
        onClick={() => onSelect(condition.id)}
      >
        <strong>{condition.id}</strong>
        <span>{condition.continuitySupport} × {condition.revisitGuidance === '无引导' ? '无引导' : `${condition.revisitGuidance}引导`}</span>
      </button>)}
    </div>

    <div className="continuity-revisit-footer">
      <p role={entryError ? 'alert' : 'status'}>{entryError || (selected ? `已选择：${selected.id}` : '请选择一个实验条件')}</p>
      <button type="button" className="button button-primary large" disabled={!selected} onClick={onEnter}>进入实验</button>
    </div>
  </section>
}
