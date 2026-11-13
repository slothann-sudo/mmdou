import { Link } from 'react-router-dom'
import { dualAnchorPretestContent as content } from './dualAnchorPretestContent'

type InformationField = { readonly label: string; readonly value: string | null }

function InformationList({ fields }: { fields: readonly InformationField[] }) {
  return <dl className="dual-pretest-information-list">{fields.map(field => <div key={field.label}>
    <dt>{field.label}</dt><dd className={field.value ? '' : 'is-pending'}>{field.value || '待补充'}</dd>
  </div>)}</dl>
}

export function DualAnchorPretestPage() {
  return <main className="page dual-pretest-page">
    <header className="dual-pretest-header">
      <div><span className="section-number">PRE-EXPERIMENT / DUAL ANCHOR</span><h1>{content.title}</h1><p className="dual-pretest-study">{content.study}</p><p className="dual-pretest-subtitle">{content.subtitle}</p></div>
      <Link className="back-link" to="/">← 返回首页</Link>
    </header>

    <div className="dual-pretest-overview">
      <section className="block dual-pretest-panel" aria-labelledby="dual-pretest-purpose-heading">
        <div className="block-heading"><div><span className="section-number">PURPOSE / 01</span><h2 id="dual-pretest-purpose-heading">X.1 预实验目的</h2></div></div>
        <p className="dual-pretest-panel-intro">通过任务理解、操作体验与系统运行检查，为正式实验提供调整依据。</p>
        <ol className="dual-pretest-purpose-list">{content.purposes.map((purpose, index) => <li key={purpose.title}><span>{String(index + 1).padStart(2, '0')}</span><div><strong>{purpose.title}</strong><p>{purpose.description}</p></div></li>)}</ol>
      </section>

      <section className="block dual-pretest-panel" aria-labelledby="dual-pretest-context-heading">
        <div className="block-heading"><div><span className="section-number">CONTEXT / 02</span><h2 id="dual-pretest-context-heading">X.2 预实验对象与实验环境</h2></div></div>
        <p className="dual-pretest-panel-intro">具体被试与设备信息将在研究方案确定后补充。</p>
        <div className="dual-pretest-context-grid">
          <section aria-labelledby="dual-pretest-participants-heading"><h3 id="dual-pretest-participants-heading">预实验对象</h3><InformationList fields={content.participants} /></section>
          <section aria-labelledby="dual-pretest-environment-heading"><h3 id="dual-pretest-environment-heading">实验设备与环境</h3><InformationList fields={content.environment} /></section>
        </div>
      </section>
    </div>

    <section className="block dual-pretest-flow" aria-labelledby="dual-pretest-flow-heading">
      <div className="block-heading"><div><span className="section-number">PROCEDURE / 03</span><h2 id="dual-pretest-flow-heading">X.3 预实验任务与流程</h2></div><p>从单任务熟悉到完整预实验测试</p></div>
      <ol className="dual-pretest-timeline">{content.stages.map((stage, index) => <li key={stage.number}>
        <article className="dual-pretest-stage"><div className="dual-pretest-stage-head"><span className="dual-pretest-step">{String(index + 1).padStart(2, '0')}</span><small>{stage.number}</small></div><h3>{stage.title}</h3><p>{stage.description}</p><ul>{stage.actions.map(action => <li key={action}>{action}</li>)}</ul></article>
      </li>)}</ol>
    </section>
  </main>
}
