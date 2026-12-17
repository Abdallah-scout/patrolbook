import { useState } from 'react'
import { programme, type Item } from './data'
import { clock, day, t } from './i18n'
import { newId, useBook } from './notebook'
import { Solar } from './Solar'
import { Confirm, Field, Sheet, formData, useAction } from './ui'

/** What a date input needs: local time without a zone. */
const local = (iso: string) => { if (!iso || Number.isNaN(Date.parse(iso))) return ''; const d = new Date(iso); return new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }

export function Programme() {
  const book = useBook(), items = programme(book.state), [open, setOpen] = useState<Item | 'new' | null>(null), now = Date.now(), [solar, setSolar] = useState(false)
  const days = [...Map.groupBy(items, (i) => new Date(i.start).toDateString()).values()]
  if (solar) return <Solar onBack={() => setSolar(false)} />
  return (
    <section>
      <div className="row"><h1>{t('Programme')}</h1>{book.role && <button className="main" onClick={() => setOpen('new')}>{t('Add an activity')}</button>}</div>
      {!items.length && <p>{t('Nothing planned yet.')}</p>}
      {days.map((list) => <div key={list[0]!.start}><h2>{day(list[0]!.start)}</h2>
        <ul className="list plan">{list.map((i) => {
          const on = Date.parse(i.start) <= now && now < Date.parse(i.end)
          return <li key={i.id}><button disabled={!book.role} onClick={() => setOpen(i)}><time dateTime={i.start}>{clock(i.start)}</time><span>{i.title}{on && <em className="mark">{t('Now')}</em>}<small>{[i.end && !Number.isNaN(Date.parse(i.end)) && t('until {0}', clock(i.end)), i.place, i.note].filter(Boolean).join(' · ')}</small></span></button></li>
        })}</ul></div>)}
      <div><button onClick={() => setSolar(true)}>{t('Solar power')}</button></div>
      {open && <Activity item={open === 'new' ? undefined : open} onClose={() => setOpen(null)} />}
    </section>
  )
}

function Activity({ item, onClose }: { item?: Item; onClose: () => void }) {
  const book = useBook(), { run, busy, problem } = useAction()
  const save = (v: Record<string, string>) => run(async () => {
    const id = item?.id ?? newId(), next: Record<string, string> = { ...v, start: new Date(v.start!).toISOString(), end: v.end ? new Date(v.end).toISOString() : '' }
    await book.change(async (g) => { for (const f of ['title', 'start', 'end', 'place', 'note'] as const) if (next[f] !== (item?.[f] ?? '')) await g.set('programme', id, f, next[f]!) })
    onClose()
  })
  return (
    <Sheet title={item?.title ?? t('Add an activity')} onClose={onClose}>
      <form onSubmit={(e) => void save(formData(e))}>
        <Field label={t('What')}><input name="title" required maxLength={120} defaultValue={item?.title} /></Field>
        <Field label={t('Begins')}><input name="start" type="datetime-local" required defaultValue={local(item?.start ?? new Date().toISOString())} /></Field>
        <Field label={t('Ends')}><input name="end" type="datetime-local" defaultValue={local(item?.end ?? '')} /></Field>
        <Field label={t('Where')}><input name="place" maxLength={120} defaultValue={item?.place} /></Field>
        <Field label={t('Note')} hint={t('Every device of the group can read this. Do not write medical things here.')}><textarea name="note" rows={2} maxLength={2000} defaultValue={item?.note} /></Field>
        {problem}
        <div className="row"><button className="main" disabled={busy}>{t('Save')}</button>
          {item && <Confirm label={t('Remove')} question={t('Remove this activity?')} onYes={() => void run(async () => { await book.change((g) => g.remove('programme', item.id)); onClose() })} />}</div>
      </form>
    </Sheet>
  )
}
