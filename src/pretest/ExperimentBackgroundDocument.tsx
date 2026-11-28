import { useEffect, useRef, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { experimentBackgroundText, experimentBackgroundTitle } from './experimentBackgroundContent'

type DocumentBlock = { kind: 'section' | 'subsection' | 'item' | 'condition' | 'pending' | 'note' | 'paragraph'; text: string }

function documentBlocks(text: string): DocumentBlock[] {
  const blocks: DocumentBlock[] = []
  let lines: string[] = []
  let kind: DocumentBlock['kind'] = 'paragraph'
  const finish = () => {
    if (lines.length) blocks.push({ kind, text: lines.join('') })
    lines = []
    kind = 'paragraph'
  }
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) { finish(); continue }
    const nextKind: DocumentBlock['kind'] | null = /^[一二三四五六七八九]、/.test(line) ? 'section'
      : /^(?:（[一二三四五六]）|第[一二三四五六]步：)/.test(line) ? 'subsection'
      : /^\d+\.\s*/.test(line) ? 'item'
      : /^G0[1-8]｜/.test(line) ? 'condition'
      : /^(?:研究人员姓名|联系方式|伦理审查机构|伦理审查编号)：/.test(line) ? 'pending'
      : /^(?:特别说明|请注意)：/.test(line) ? 'note' : null
    if (nextKind) { finish(); kind = nextKind }
    lines.push(line)
  }
  finish()
  return blocks
}

const blocks = documentBlocks(experimentBackgroundText)

type Props = { closing: boolean; onRead: () => void; onReturn: () => void }

export function ExperimentBackgroundDocument({ closing, onRead, onReturn }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const bodyOverflow = document.body.style.overflow
    const htmlOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    scrollRef.current?.focus()
    return () => {
      document.body.style.overflow = bodyOverflow
      document.documentElement.style.overflow = htmlOverflow
    }
  }, [])

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') { event.preventDefault(); onReturn(); return }
    if (event.key !== 'Tab') return
    const controls = dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
    if (!controls?.length) return
    const first = scrollRef.current
    const last = controls[controls.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  }

  return createPortal(<div className={'experiment-document-overlay' + (closing ? ' is-closing' : '')} onKeyDown={handleKeyDown}>
    <div ref={dialogRef} className="experiment-document-paper" role="dialog" aria-modal="true" aria-labelledby="experiment-document-title" aria-describedby="experiment-document-consent-note">
      <div ref={scrollRef} className="experiment-document-scroll" tabIndex={0}>
        <div className="experiment-document-topline">PRE-EXPERIMENT · PARTICIPANT INFORMATION</div>
        <h2 id="experiment-document-title">{experimentBackgroundTitle}</h2>
        <div className="experiment-document-rule" aria-hidden="true" />
        <div className="experiment-document-content">{blocks.map((block, index) => {
          if (block.kind === 'section') return <h3 key={index}>{block.text}</h3>
          if (block.kind === 'subsection') return <h4 key={index}>{block.text}</h4>
          return <p key={index} className={`experiment-document-${block.kind}`}>{block.text}</p>
        })}</div>
      </div>
      <footer className="experiment-document-footer"><p id="experiment-document-consent-note">阅读确认仅表示已阅读说明，不能替代正式知情同意。</p><div><button type="button" className="experiment-document-return" onClick={onReturn}>返回</button><button type="button" className="experiment-document-read" onClick={onRead}>我已阅读</button></div></footer>
    </div>
  </div>, document.body)
}
