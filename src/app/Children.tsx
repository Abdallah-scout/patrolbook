import { useEffect, useState } from 'react'
import type { Field as Stored, Version } from '../core/state'
import { NOTES, byPatrol, people, undecided, type Person } from './data'
import { clock, day, t } from './i18n'
import { newId, useBook } from './notebook'
import { Calls, Confirm, Field, Sheet, formData, scarf, useAction } from './ui'

const LABEL = { allergies: 'Allergies', medicine: 'Medicine', contact: 'Emergency contact' }

export function Children() {
  const book = useBook(), all = people(book.state), [open, setOpen] = useState<string | null>(null)
  const leader = book.role === 'leader', person = all.find((p) => p.id === open)
  return (
    <section>
      <div className="row"><h1>{t('Children')} <small>{all.length}</small></h1>{leader && <button className="main" onClick={() => setOpen('new')}>{t('Add a child')}</button>}</div>
      {!all.length && <p>{leader ? t('Nobody here yet. A name and a patrol are enough to begin.') : t('Nobody here yet. A leader can add the children.')}</p>}
      {byPatrol(all).map(([patrol, members]) => (
        <div key={patrol} className="patrol" style={scarf(patrol)}>
          <h2>{patrol || t('No patrol')}</h2>
          <ul className="list">{members.map((m) => {
            const has = NOTES.filter((f) => m.entry.fields.get(f) && m.entry.fields.get(f)!.value !== null && f !== 'contact'), bad = undecided(m).length > 0
            return <li key={m.id}><button onClick={() => setOpen(m.id)}><span>{m.name}</span>{bad ? <em className="mark bad">{t('Notes disagree')}</em> : has.length > 0 && <em className="mark">{has.map((f) => t(LABEL[f])).join(', ')}</em>}</button></li>
          })}</ul>
        </div>))}
      {open && (open === 'new' || person) && <Child key={open} person={person} patrols={[...new Set(all.map((p) => p.patrol).filter(Boolean))]} onClose={() => setOpen(null)} />}
    </section>
  )
}

function Child({ person, patrols, onClose }: { person?: Person; patrols: string[]; onClose: () => void }) {
  const book = useBook(), { run, busy, problem } = useAction(), leader = book.role === 'leader'
  const texts = useNotes(person)
  if (!leader) return <Sheet title={person?.name ?? ''} onClose={onClose}>
    <p>{person?.patrol}</p>
    {NOTES.filter((f) => person?.entry.fields.get(f)?.value).map((f) => <p key={f} className="alert">{t('There is a note about: {0}. Ask a leader.', t(LABEL[f]).toLowerCase())}</p>)}
  </Sheet>
  if (!texts) return null
  const save = (v: Record<string, string>) => run(async () => {
    const id = person?.id ?? newId()
    await book.change(async (g) => {
      for (const f of ['name', 'patrol'] as const) if (v[f] !== (person?.[f] ?? '')) await g.set('member', id, f, v[f]!)
      for (const f of NOTES) if (!person?.entry.fields.get(f)?.undecided && v[f] !== (texts[f]?.[0]?.text ?? '')) await g.set('member', id, f, v[f] || null)
    })
    onClose()
  })
  return (
    <Sheet title={person ? person.name : t('Add a child')} onClose={onClose}>
      {person && undecided(person).map((f) => <Decide key={f} id={person.id} f={f} versions={texts[f]!} />)}
      <form onSubmit={(e) => void save(formData(e))}>
        <Field label={t('Name')}><input name="name" required maxLength={100} autoComplete="off" defaultValue={person?.name} /></Field>
        <Field label={t('Patrol')}><input name="patrol" maxLength={60} autoComplete="off" list="patrols" defaultValue={person?.patrol} /></Field>
        <datalist id="patrols">{patrols.map((p) => <option key={p} value={p} />)}</datalist>
        <fieldset><legend>{t('Only leaders can read this')}</legend>
          {NOTES.map((f) => !(person && undecided(person).includes(f)) && <Field key={f} label={t(LABEL[f])} hint={texts[f]?.[0]?.locked ? t('This device has no key for this note yet. Exchange with the owner of the group.') : undefined}>
            <textarea name={f} rows={2} maxLength={2000} dir="auto" defaultValue={texts[f]?.[0]?.text} readOnly={texts[f]?.[0]?.locked} /></Field>)}
          <Calls text={texts.contact?.map((v) => v.text).join('\n') ?? ''} />
        </fieldset>
        {problem}
        <div className="row"><button className="main" disabled={busy}>{t('Save')}</button>
          {person && <Confirm label={t('Remove')} question={t('Remove {0} from the list?', person.name)} onYes={() => void run(async () => { await book.change((g) => g.remove('member', person.id)); onClose() })} />}</div>
      </form>
    </Sheet>
  )
}

interface Readable { text: string; by: string; t: number; locked: boolean }
function useNotes(person?: Person) {
  const book = useBook(), [texts, set] = useState<Partial<Record<(typeof NOTES)[number], Readable[]>> | null>(person ? null : {})
  useEffect(() => {
    if (!person) return
    let live = true
    const read = async (f: string, v: Version): Promise<Readable> => { const text = v.value === null ? '' : await book.group.read(person.id, f, v.value); return { text: text ?? '', locked: text === null, by: v.by, t: v.t } }
    void Promise.all(NOTES.map(async (f) => { const x: Stored | undefined = person.entry.fields.get(f); return [f, x ? await Promise.all([x, ...x.others].map((v) => read(f, v))) : []] as const })).then((r) => { if (live) set(Object.fromEntries(r)) })
    return () => { live = false }
  }, [book, person?.entry]) // eslint-disable-line react-hooks/exhaustive-deps -- the entry is the part that changes
  return texts
}

/** Two leaders wrote different notes without knowing about each other. The app does not choose. */
function Decide({ id, f, versions }: { id: string; f: (typeof NOTES)[number]; versions: Readable[] }) {
  const book = useBook(), { run, busy, problem } = useAction(), [text, setText] = useState('')
  const choose = (v: string) => run(() => book.change((g) => g.set('member', id, f, v || null)))
  return (
    <div className="decide" role="group" aria-label={t('{0}: which note is right?', t(LABEL[f]))}>
      <h3>{t('{0}: which note is right?', t(LABEL[f]))}</h3>
      {versions.map((v, i) => <div key={i} className="version"><p dir="auto">{v.locked ? t('Not readable on this device') : v.text || t('(empty)')}</p><small>{book.nameOf(v.by)}, {day(v.t)}, {clock(v.t)}</small>
        <button type="button" disabled={busy || v.locked} onClick={() => void choose(v.text)}>{t('Keep this one')}</button></div>)}
      <Field label={t('Or write what is right')}><textarea rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      <button type="button" disabled={busy || !text.trim()} onClick={() => void choose(text.trim())}>{t('Use my text')}</button>
      {problem}
    </div>
  )
}
