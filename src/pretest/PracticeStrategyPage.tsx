import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { GuardClassification } from '../formal/guardClassification'
import { PracticeMotPage, type PracticeStrategy } from './PracticeMotPage'

const flow = '/pretest/dual-anchor'
const strategies = [
  { id: 'none', title: '无支持', description: '自主记忆、追踪目标，并判断警戒区事件。', instructions: '场景仅保留基础任务信息。' },
  { id: 'target', title: '目标锚点', description: '主动标记你认为需要持续关注的小球。', instructions: '左键点击警戒区外的小球可添加或取消青绿色标记，最多 4 个。十字准星可退出编辑。警戒区内优先分类，UAV 自动启动时锁定标记。' },
  { id: 'event', title: '事件锚点', description: '小球接近警戒区时，对应区域的边框会闪烁。', instructions: '目标球和干扰球都能触发提示。区域内没有小球处于预警范围时，边框停止闪烁。请自行辨认球的身份。' },
  { id: 'dual', title: '双锚点联合支持', description: '同时使用目标标记与警戒区边框提示。', instructions: '按目标锚点方式自主标记小球，同时观察警戒区闪烁。两种提示独立运行。' },
] as const

export function PracticeStrategyPage() {
  const [active, setActive] = useState<PracticeStrategy | null>(null)
  const [completed, setCompleted] = useState<Partial<Record<PracticeStrategy, GuardClassification>>>({})
  const finish = useCallback((classification: GuardClassification) => {
    if (active) setCompleted(current => ({ ...current, [active]: classification }))
    setActive(null)
  }, [active])
  const exit = useCallback(() => setActive(null), [])
  useEffect(() => { window.scrollTo(0, 0) }, [])
  if (active) return <PracticeMotPage key={active} strategy={active} onExperienceComplete={finish} onExperienceExit={exit} />
  return <main className="page dual-pretest-page practice-mot-page">
    <header className="dual-pretest-header"><h1>X.3.4 策略提示学习</h1><Link className="back-link" to={flow + '#dual-pretest-flow-heading'}>← 返回预实验流程</Link></header>
    {Object.keys(completed).length === 3 ? <section className="block practice-mot-panel" aria-live="polite">
      <h2>策略提示学习完成</h2>
      <p>你已了解无支持、目标锚点、事件锚点和双锚点联合支持四种实验策略。</p>
      <div className="practice-mot-actions">
        <button className="button button-primary" onClick={() => setCompleted({})}>重新学习</button>
        <Link className="back-link" to={flow + '#dual-pretest-flow-heading'}>返回预实验流程</Link>
        <Link className="back-link" to={flow + '#practice-test-next'}>进入 05 正式预实验测试</Link>
      </div>
    </section> : <div className="practice-strategy-grid">
      {strategies.map(strategy => <section key={strategy.id} className="block practice-mot-panel">
        <h2>{strategy.title}</h2><p>{strategy.description}</p><p>{strategy.instructions}</p>
        {strategy.id !== 'none' && <button className="button button-primary" onClick={() => setActive(strategy.id)}>
          {completed[strategy.id] ? '再次体验' : '体验该策略'}
        </button>}
      </section>)}
    </div>}
  </main>
}
