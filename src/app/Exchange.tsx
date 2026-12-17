import { useRef, useState } from 'react'
import { Frames, toFrames } from '../core/carry'
import type { Card } from '../core/group'
import type { Role } from '../core/op'
import { Camera, Code, Loop } from './Codes'
import { lang, setLang, t } from './i18n'
import { book as theBook, readCard, useBook } from './notebook'
import { Confirm, Sheet, useAction } from './ui'

type Open = { give: string[] } | 'take' | 'invite' | { card: Card } | null

export function Exchange() {
  const book = useBook(), [open, setOpen] = useState<Open>(null), { run, busy, problem } = useAction(), [said, say] = useState('')
  const others = [...book.state.devices.values()].filter((d) => d.dev !== book.me)
  const file = () => run(async () => {
    const data = await book.carry(), name = `${book.state.name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.patrolbook`
    const f = new File([data], name, { type: 'application/octet-stream' })
    if (navigator.canShare?.({ files: [f] }) && matchMedia('(pointer: coarse)').matches) { await navigator.share({ files: [f] }).catch((e: unknown) => { if (!(e instanceof DOMException && e.name === 'AbortError')) throw e }); return }
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    say(t('File saved. Only the devices that are in the group now can open it.'))
  })
  return (
    <section>
      <h1>{t('Exchange')}</h1>
      <p>{t('No internet needed. One of you shows codes, the other scans them. Then swap.')}</p>
      <div className="two"><button className="main big" onClick={() => setOpen('take')}>{t('Take changes')}</button><button className="big" disabled={busy} onClick={() => void run(async () => setOpen({ give: toFrames(await book.carry()) }))}>{t('Show all as codes')}</button><button className="big" disabled={busy} onClick={() => void file()}>{t('Send as a file')}</button></div>
      {problem}{said && <p role="status">{said}</p>}
      <h2>{t('Devices in this group')}</h2>
      <ul className="devices">
        <li><span><b>{book.restoring ? t('This device') : book.nameOf(book.me)}</b> <small>{t('this device')}{book.isOwner && `, ${t('owner')}`}</small></span></li>
        {others.map((d) => <li key={d.dev}>
          <span><b>{d.name}</b> <small>{d.removed ? t('removed') : `${t(d.role === 'leader' ? 'leader' : 'assistant')}${d.dev === book.state.owner ? `, ${t('owner')}` : ''}. ${book.hasExchanged(d.dev) ? t('{0} changes to bring', book.missingAt(d.dev)) : t('not met yet')}`}</small></span>
          {!d.removed && <span className="row">
            <button disabled={busy} onClick={() => void run(async () => setOpen({ give: toFrames(await book.carry(d.dev)) }))}>{t('Show codes')}</button>
            {book.isOwner && <><button className="quiet" onClick={() => void run(() => book.setRole(d.dev, d.role === 'leader' ? 'assistant' : 'leader'))}>{d.role === 'leader' ? t('Make assistant') : t('Make leader')}</button>
              <Confirm label={t('Remove')} question={t('Remove {0}? Notes already on that device cannot be taken back.', d.name)} onYes={() => void run(() => book.change((g) => g.putOut(d.dev)))} /></>}
          </span>}
        </li>)}
      </ul>
      {book.role === 'leader' && <><p>{book.isOwner ? t('To let someone in: scan their code with "Take changes", then show them the invitation.') : t('Only the owner, {0}, can let someone in.', book.nameOf(book.state.owner))}</p><div><button onClick={() => setOpen('invite')}>{t('Show the invitation')}</button></div></>}
      <p><label>{t('Language')} <select value={lang} onChange={(e) => setLang(e.target.value as 'en' | 'fr')}><option value="en">English</option><option value="fr">Français</option></select></label></p>
      <p><Confirm label={t('Delete everything on this device')} question={t('Delete this device\'s copy? Changes nobody else has will be lost.')} onYes={() => void run(() => book.forget())} /></p>

      <p><small>PatrolBook 0.1.0. <a href="./licences.txt">{t('Licences of the parts used')}</a></small></p>

      {open === 'take' && <Sheet title={t('Take changes')} onClose={() => setOpen(null)}><Take onCard={(card) => setOpen({ card })} /></Sheet>}
      {open === 'invite' && <Sheet title={t('Invitation')} onClose={() => setOpen(null)}><p>{t('Show this to the person you let in. It tells their device which group to join and opens nothing by itself.')}</p><Code text={book.invite} label={t('Invitation code')} /><Copy text={book.invite} /></Sheet>}
      {open && typeof open === 'object' && 'give' in open && <Sheet title={t('Show codes')} onClose={() => setOpen(null)}><Loop frames={open.give} /></Sheet>}
      {open && typeof open === 'object' && 'card' in open && <LetIn card={open.card} onClose={() => setOpen(null)} onDone={() => setOpen('invite')} />}
    </section>
  )
}

function LetIn({ card, onClose, onDone }: { card: Card; onClose: () => void; onDone: () => void }) {
  const book = useBook(), { run, busy, problem } = useAction()
  const go = (role: Role) => run(async () => { await book.letIn(card, role); onDone() })
  return <Sheet title={t('Let {0} in?', card.name)} onClose={onClose}>
    {book.isOwner ? <><p>{t('Check that this code came from {0}, best from their own screen.', card.name)}</p>
      <div className="two"><button className="big main" disabled={busy} onClick={() => void go('leader')}><b>{t('As a leader')}</b><small>{t('Edits everything and reads medical notes')}</small></button>
        <button className="big" disabled={busy} onClick={() => void go('assistant')}><b>{t('As an assistant')}</b><small>{t('Headcount and programme. Sees that a medical note exists, not its text')}</small></button></div>{problem}</>
      : <p>{t('Only the owner, {0}, can let someone in.', book.nameOf(book.state.owner))}</p>}
  </Sheet>
}

export function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  return <details><summary>{t('As text')}</summary><textarea readOnly rows={4} value={text} aria-label={t('As text')} onFocus={(e) => e.target.select()} /><button onClick={() => void navigator.clipboard.writeText(text).then(() => setDone(true))}>{done ? t('Copied') : t('Copy')}</button></details>
}

/** Takes whatever comes: a card, an invitation, one code of many, a file or pasted text. */
export function Take({ onCard, onTaken }: { onCard?: (c: Card) => void; onTaken?: () => void }) {
  const frames = useRef(new Frames()), [status, setStatus] = useState(''), [bad, setBad] = useState(''), [camera, setCamera] = useState(false), { run, problem } = useAction()
  const bundle = async (data: Uint8Array<ArrayBuffer>) => {
    const r = await theBook.take(data)
    if (!r) { setStatus(''); setBad(theBook.stage === 'joining' ? t('Scan the invitation first.') : t('This does not open. It is damaged, comes from another group, or the sender does not know this device yet. In that case send them your changes first.')); return }
    setBad(''); setStatus([r.added ? t('{0} new changes from {1}.', r.added, r.from || '?') : t('Nothing new. You already have everything from this copy.'), r.waiting ? t('{0} changes wait for something that is still missing. Ask for a file with everything.', r.waiting) : ''].join(' '))
    onTaken?.()
  }
  const text = (s: string) => run(async () => {
    const card = readCard(s)
    if (card) { if (onCard) onCard(card); else setBad(t('This is the code of a new device, not of a group.')); return }
    if (s.trim().startsWith('PBI1.')) { setBad(''); if (await theBook.acceptInvite(s)) setStatus(t('Invitation accepted. Now take the changes: scan the codes or open the file.')); else setBad(t('You are already in a group on this device.')); return }
    const data = frames.current.add(s)
    if (data) await bundle(data)
    else if (s.startsWith('PB1/')) { setBad(''); setStatus(t('{0} of {1} codes', frames.current.got, frames.current.total)) } else setBad(t('This is not a PatrolBook code.'))
  })
  return <div className="take">
    {camera ? <Camera onText={text} /> : <button className="main big" onClick={() => setCamera(true)}>{t('Scan with the camera')}</button>}
    <p role="status">{status}</p>{bad && <p className="alert" role="alert">{bad}</p>}{problem}
    <label className="file">{t('Open a file')}<input type="file" accept=".patrolbook" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void run(async () => bundle(new Uint8Array(await f.arrayBuffer()))) }} /></label>
    <details><summary>{t('Paste a text')}</summary><form onSubmit={(e) => { e.preventDefault(); const s = String(new FormData(e.currentTarget).get('text')); void text(s); e.currentTarget.reset() }}><textarea name="text" rows={3} required aria-label={t('Paste a text')} /><button>{t('Use it')}</button></form></details>
  </div>
}
