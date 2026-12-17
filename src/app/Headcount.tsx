import { useState } from 'react'
import { byPatrol, noteTrouble, people, sessions } from './data'
import { clock, day, t } from './i18n'
import { newId, useBook } from './notebook'
import { scarf, useAction } from './ui'

export function Headcount() {
  const book = useBook(), list = sessions(book.state), all = people(book.state)
  const [picked, pick] = useState(''), { run, queue, problem, busy } = useAction()
  const s = list.find((x) => x.id === picked) ?? list[0]
  const start = () => run(async () => {
    const id = newId()
    await book.change(async (g) => { await g.set('session', id, 'title', ''); await g.set('session', id, 'start', new Date().toISOString()) })
    pick(id)
  })
  if (!all.length) return <section className="empty"><h1>{t('Headcount')}</h1><p>{t('Add the children first, under Children. Then you can count them here.')}</p></section>
  const here = s ? all.filter((m) => s.here(m.id)?.value === true).length : 0, trouble = noteTrouble(book.state)
  return (
    <section><h1 className="visually-hidden">{t('Headcount')}</h1>
      <div className="row">
        {s ? <label className="pick"><span className="visually-hidden">{t('Headcount')}</span>
          <select value={s.id} onChange={(e) => pick(e.target.value)}>{list.map((x) => <option key={x.id} value={x.id}>{day(x.start)}, {clock(x.start)}</option>)}</select></label> : <h1>{t('Headcount')}</h1>}
        <button className="main" disabled={busy || !book.role} onClick={start}>{t('New headcount')}</button>
      </div>
      {problem}
      {trouble > 0 && <p className="alert">{t('{0} medical notes disagree. Open Children to decide.', trouble)}</p>}
      {s && <>
        <p className={`count ${here === all.length ? 'all' : ''}`} role="status"><b>{here}</b> <span>{here === all.length ? t('All here') : t('of {0} here, {1} missing', all.length, all.length - here)}</span></p>
        {byPatrol(all).map(([patrol, members]) => (
          <div key={patrol} className="patrol" style={scarf(patrol)}>
            <h2>{patrol || t('No patrol')} <small>{members.filter((m) => s.here(m.id)?.value === true).length}/{members.length}</small></h2>
            <ul className="tiles">{members.map((m) => {
              const f = s.here(m.id), on = f?.value === true, other = f?.others[0]
              return <li key={m.id}>
                <button className="tile" aria-pressed={on} disabled={!book.role} onClick={() => queue(() => book.change((g) => g.set('session', s.id, `here:${m.id}`, g.state.entries.session.get(s.id)?.fields.get(`here:${m.id}`)?.value !== true)))}>
                  <span>{m.name}</span>
                  {other && <small>{other.value ? t('{0} says: here', book.nameOf(other.by)) : t('{0} says: not here', book.nameOf(other.by))}</small>}
                </button></li>
            })}</ul>
          </div>))}
      </>}
      {!s && <p>{t('Start a headcount, then tap every child you see.')}</p>}
    </section>
  )
}
