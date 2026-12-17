import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { t } from './i18n'

/** Runs an action once at a time and shows why it failed. */
export function useAction() {
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState('')
  const run = async (f: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true); setProblem('')
    try { await f() } catch (e) { setProblem(e instanceof Error && e.name === 'QuotaExceededError' ? t('This device has no free space left.') : t('That did not work. Nothing was changed.')); console.error(e) } finally { setBusy(false) }
  }
  return { busy, run, problem: problem && <p className="alert" role="alert">{problem}</p> }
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
