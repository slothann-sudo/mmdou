import { useState } from 'react'
import { dualAnchorBOrder, dualAnchorCondition, dualAnchorConditions, type DualAnchorConditionId } from './dualAnchorExperiment'

type Props = {
  selectedId: DualAnchorConditionId
  onSelect: (id: DualAnchorConditionId) => void
  onEnter: () => void
  onEnterB: (id: DualAnchorConditionId) => void
  canEnterScene: (id: DualAnchorConditionId, scene: 'A' | 'B') => boolean
  secondEntryError: string
  entryError: string
}

export function DualAnchorOverview({ selectedId, onSelect, onEnter, onEnterB, canEnterScene, entryError, secondEntryError }: Props) {
  const [visibleLoad, setVisibleLoad] = useState<'low' | 'high'>(() => dualAnchorCondition(selectedId)?.uavLoad ?? 'low')
  const selected = dualAnchorCondition(selectedId)!

  function selectLoad(load: 'low' | 'high') {
    setVisibleLoad(load)
    if (selected.uavLoad !== load) onSelect(load === 'low' ? 'G01' : 'G05')
  }

  return <section id="dual-anchor" className="block continuity-revisit-block dual-anchor-block" aria-labelledby="dual-anchor-heading">
    <div className="block-heading"><div><span className="section-number">NEW EXPERIMENT / FORMAL</span><h2 id="dual-anchor-heading">实验：多任务并行情境下双锚点认知支持策略对任务绩效的影响研究</h2></div></div>
    <p className="continuity-revisit-intro">在主任务与 UAV 次任务并行执行的情境下，通过目标锚点、事件锚点及其联合支持策略，研究不同认知支持方式与次任务负荷对任务绩效的影响。</p>
    <h3>A场景 · 独立测试版本</h3>
    <p className="continuity-revisit-intro">A 场景可以重复测试，每次独立保存。两种场景每轮 45 秒，目标锚点条件在第 12 秒锁定标记，UAV 在第 20–40 秒运行。</p>
    <div className="continuity-revisit-current" role="status" aria-live="polite"><span>当前实验条件</span><div className="continuity-revisit-selection"><strong>{selected.id}</strong><span>｜{selected.displayName}</span></div></div>
    <div className="continuity-revisit-tabs" role="tablist" aria-label="次任务负荷">
      {(['low', 'high'] as const).map(load => <button key={load} id={`dual-anchor-tab-${load}`} type="button" role="tab" aria-selected={visibleLoad === load} aria-controls="dual-anchor-panel" className={'continuity-revisit-tab' + (visibleLoad === load ? ' active' : '')} onClick={() => selectLoad(load)}>{load === 'low' ? '低负荷' : '高负荷'}</button>)}
    </div>
    <div id="dual-anchor-panel" className="continuity-revisit-list" role="tabpanel" aria-labelledby={`dual-anchor-tab-${visibleLoad}`}>
      {dualAnchorConditions.filter(condition => condition.uavLoad === visibleLoad).map(condition => <button key={condition.id} type="button" className={'continuity-revisit-row' + (selectedId === condition.id ? ' selected' : '')} aria-pressed={selectedId === condition.id} onClick={() => onSelect(condition.id)}><strong>{condition.id}</strong><span>{condition.displayName}</span></button>)}
    </div>
    <div className="continuity-revisit-footer"><p role={entryError ? 'alert' : 'status'}>{entryError || `已选择：${selected.id}`}</p><button type="button" className="button button-primary large" onClick={onEnter}>进入 A 场景</button></div>
    <section id="dual-anchor-scene-b" className="dual-anchor-second-round" aria-labelledby="dual-anchor-scene-b-heading">
      <div className="block-heading"><h3 id="dual-anchor-scene-b-heading">B场景 · 独立测试版本</h3></div>
      <p className="continuity-revisit-intro">与A场景采用相同的实验规则，但小球运动场景不同。可根据实验安排选择进入。</p>
      <div className="continuity-revisit-list">
        {dualAnchorBOrder.map(id => {
          const condition = dualAnchorCondition(id)!
          const available = canEnterScene(condition.id, 'B')
          return <button key={condition.id} id={`dual-anchor-scene-b-${condition.id}`} type="button" className="continuity-revisit-row" disabled={!available} onClick={() => onEnterB(condition.id)}>
            <strong>{condition.id}</strong><span>{condition.displayName}</span>
            <small>{available ? '进入 B 场景' : 'B 场景已完成'}</small>
          </button>
        })}
      </div>
      {secondEntryError && <p role="alert">{secondEntryError}</p>}
    </section>
  </section>
}
