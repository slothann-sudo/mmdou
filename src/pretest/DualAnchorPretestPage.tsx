import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { dualAnchorPretestContent as content } from './dualAnchorPretestContent'
import { ExperimentBackgroundDocument } from './ExperimentBackgroundDocument'

type InformationField = { readonly label: string; readonly value: string | null }

function InformationList({ fields }: { fields: readonly InformationField[] }) {
  return <dl className="dual-pretest-information-list">{fields.map(field => <div key={field.label}>
    <dt>{field.label}</dt><dd className={field.value ? '' : 'is-pending'}>{field.value || '待补充'}</dd>
  </div>)}</dl>
}

export function DualAnchorPretestPage() {
  const { hash } = useLocation()
  useEffect(() => {
    if (hash === '#practice-test-next' || hash === '#dual-pretest-flow-heading' || hash === '#practice-next') document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash])
  const [documentOpen, setDocumentOpen] = useState(false)
  const [documentClosing, setDocumentClosing] = useState(false)
  const [hasRead, setHasRead] = useState(false)
  const entryRef = useRef<HTMLButtonElement>(null)
  const closeTimer = useRef<number | null>(null)

  useEffect(() => () => { if (closeTimer.current !== null) window.clearTimeout(closeTimer.current) }, [])

  function closeDocument(markRead: boolean) {
    if (closeTimer.current !== null) return
    if (markRead) setHasRead(true)
    setDocumentClosing(true)
    closeTimer.current = window.setTimeout(() => {
      setDocumentOpen(false)
      setDocumentClosing(false)
      closeTimer.current = null
      entryRef.current?.focus()
    }, 180)
  }

  return <main className="page dual-pretest-page">
    <header className="dual-pretest-header">
      <div><span className="section-number">PRE-EXPERIMENT / DUAL ANCHOR</span><h1>{content.title}</h1><p className="dual-pretest-study">{content.study}</p><p className="dual-pretest-subtitle">{content.subtitle}</p></div>
      <Link className="back-link" to="/">← 返回首页</Link>
    </header>

    <div className="dual-pretest-overview">
      <section className="block dual-pretest-panel dual-pretest-background-entry" aria-labelledby="dual-pretest-background-heading">
        <div className="block-heading"><div><span className="section-number">PARTICIPANT INFORMATION / 01</span><h2 id="dual-pretest-background-heading">{content.backgroundEntry.title}</h2></div>{hasRead && <span className="dual-pretest-read-status" role="status">已阅读</span>}</div>
        <p className="dual-pretest-panel-intro">{content.backgroundEntry.description}</p>
        <button ref={entryRef} type="button" className="dual-pretest-open-document" onClick={() => setDocumentOpen(true)} aria-haspopup="dialog">打开完整说明书 <span aria-hidden="true">↗</span></button>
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
        <article id={stage.number === 'X.3.5' ? 'practice-test-next' : undefined} className="dual-pretest-stage"><div className="dual-pretest-stage-head"><span className="dual-pretest-step">{String(index + 1).padStart(2, '0')}</span><small>{stage.number}</small></div><h3>{stage.title}</h3><p>{stage.description}</p><ul>{stage.actions.map(action => <li key={action}>{action}</li>)}</ul>{index === 0 && <Link className="back-link practice-mot-entry" to="/pretest/dual-anchor/mot">进入主任务练习</Link>}{index === 1 && <div id="practice-next"><Link className="button button-primary practice-mot-entry" to="/pretest/dual-anchor/uav">进入练习</Link></div>}{index === 2 && <Link className="button button-primary practice-mot-entry" to="/pretest/dual-anchor/dual">进入练习</Link>}{stage.number === "X.3.4" && <div id="practice-strategy-next"><Link className="button button-primary practice-mot-entry" to="/pretest/dual-anchor/strategy">进入学习</Link></div>}{stage.number === 'X.3.5' && <p>完整预实验测试尚未开放。</p>}</article>
      </li>)}</ol>
    </section>
    {documentOpen && <ExperimentBackgroundDocument closing={documentClosing} onRead={() => closeDocument(true)} onReturn={() => closeDocument(false)} />}
  </main>
}
