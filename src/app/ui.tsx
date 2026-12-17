import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { phones } from './data'
import { LANGS, lang, setLang, t, type Lang } from './i18n'

/**
 * Runs an action and shows why it failed. `run` ignores a second call while the first is busy, for forms and buttons that
 * must not act twice. `queue` ignores nothing: for taps and choices, where each one counts.
 */
export function useAction() {
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState('')
  const run = async (f: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    await queue(f); setBusy(false)
  }
  const queue = async (f: () => Promise<unknown>) => {
    setProblem('')
    try { await f() } catch (e) { setProblem(e instanceof Error && e.name === 'QuotaExceededError' ? t('This device has no free space left.') : t('That did not work. Nothing was changed.')); console.error(e) }
  }
  return { busy, run, queue, problem: problem && <p className="alert" role="alert">{problem}</p> }
}
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{hint && <small>{hint}</small>}{children}</label>
}
export const formData = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v).trim()])) as Record<string, string> }

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose() }}>
      <div className="sheet-head"><h2>{title}</h2><button className="quiet" onClick={onClose}>{t('Close')}</button></div>
      {children}
    </dialog>
  )
}
/** Asks in place instead of opening a second window. */
export function Confirm({ label, question, onYes }: { label: string; question: string; onYes: () => void }) {
  const [ask, setAsk] = useState(false)
  return ask ? <span className="confirm" role="group" aria-label={question}><span>{question}</span><button type="button" className="danger" autoFocus onClick={onYes}>{label}</button><button type="button" className="quiet" onClick={() => setAsk(false)}>{t('Cancel')}</button></span>
    : <button type="button" className="quiet" onClick={() => setAsk(true)}>{label}</button>
}
/** The scarf of a patrol: one of eight colour pairs that stay apart in sunlight. The name is always written too. */
const SCARVES = [['#c4281c', '#ffffff'], ['#1c4fa1', '#ffc52e'], ['#ffc52e', '#1b1b1b'], ['#2e7d32', '#ffffff'], ['#6a2c91', '#ffc52e'], ['#e0701a', '#1b1b1b'], ['#0b7f8c', '#ffffff'], ['#1b1b1b', '#ffffff']]
export function scarf(patrol: string) {
  const [a, b] = patrol ? SCARVES[[...patrol].reduce((h, c) => (h * 31 + c.codePointAt(0)!) >>> 0, 7) % 8]! : ['#8a9692', '#ffffff']
  return { '--scarf': a, '--edge': b } as React.CSSProperties
}

export function Language() {
  return <p><label>{t('Language')} <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>{Object.entries(LANGS).map(([l, name]) => <option key={l} value={l} lang={l}>{name}</option>)}</select></label></p>
}
/** In Arabic text a number like 22 333 444 is shown with its groups in reverse. Here it always reads from the left. */
export function Calls({ text }: { text: string }) {
  const found = phones(text)
  return found.length > 0 && <p className="row">{found.map((n) => <a key={n} className="call" href={`tel:${n.replace(/[^+\d]/g, '')}`}>{t('Call')} <bdo dir="ltr">{n}</bdo></a>)}</p>
}
