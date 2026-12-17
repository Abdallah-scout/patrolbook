import { useState } from 'react'
import { Code } from './Codes'
import { Copy, Take } from './Exchange'
import { lang, t } from './i18n'
import { useBook } from './notebook'
import { fill } from './sample'
import { Confirm, Field, formData, Language, useAction } from './ui'

export function Start() {
  const book = useBook(), [how, setHow] = useState<'' | 'create' | 'join' | 'restore'>(''), [code, setCode] = useState(''), { run, busy, problem } = useAction(), [wrong, setWrong] = useState(false)
  if (code) return <main className="start"><h1>{t('Write this down')}</h1>
    <p>{t('If you lose this phone, only this code lets you manage the group again. It is shown once. Keep it on paper, not in a photo.')}</p>
    <p className="recovery" dir="ltr" data-testid="recovery">{code.split('-').map((x, i) => <span key={i}>{x}</span>)}</p>
    <button className="main big" onClick={() => book.begin()}>{t('I wrote it down')}</button></main>
  if (book.stage === 'joining' || book.stage === 'waiting') return <main className="start">
    <h1>{book.restoring ? t('Get a copy back') : t('Join a group')}</h1>
    {!book.restoring && <><h2>1. {t('Show this code to the owner of the group')}</h2><Code text={book.card} label={t('Code of this device')} /><Copy text={book.card} /></>}
    <h2>{book.restoring ? t('Ask another leader for the invitation and a copy') : `2. ${t('Scan the invitation, then the changes')}`}</h2>
    <Take /><p><Confirm label={t('Start over')} question={t('Delete this device\'s copy? Changes nobody else has will be lost.')} onYes={() => void book.forget()} /></p></main>
  return (
    <main className="start">
      <h1>PatrolBook</h1>
      <p className="lead">{t('A camp notebook for scout leaders. It works without internet: your phones exchange changes with each other.')}</p>
      {!how && <><div className="two"><button className="main big" onClick={() => setHow('create')}>{t('Start a group')}</button><button className="big" onClick={() => setHow('join')}>{t('Join a group')}</button></div>
        <p className="row"><button className="quiet" disabled={busy} onClick={() => void run(async () => { await book.create(t('Sample camp'), lang === 'ar' ? 'أمل' : 'Amal'); book.begin(); await fill(book) })}>{t('Try it with made-up people')}</button><button className="quiet" onClick={() => setHow('restore')}>{t('I have a recovery code')}</button></p>{problem}<Language /></>}
      {how === 'create' && <form onSubmit={(e) => { const v = formData(e); void run(async () => setCode(await book.create(v.group!, v.name!))) }}>
        <Field label={t('Name of the group')}><input name="group" required maxLength={60} /></Field><Field label={t('Your name')} hint={t('The other leaders see it next to your changes.')}><input name="name" required maxLength={60} autoComplete="name" /></Field>
        {problem}<div className="row"><button className="main" disabled={busy}>{t('Start')}</button><button type="button" className="quiet" onClick={() => setHow('')}>{t('Back')}</button></div></form>}
      {how === 'join' && <form onSubmit={(e) => { const v = formData(e); void run(() => book.askToJoin(v.name!)) }}>
        <Field label={t('Your name')} hint={t('The other leaders see it next to your changes.')}><input name="name" required maxLength={60} autoComplete="name" /></Field>
        {problem}<div className="row"><button className="main" disabled={busy}>{t('Next')}</button><button type="button" className="quiet" onClick={() => setHow('')}>{t('Back')}</button></div></form>}
      {how === 'restore' && <form onSubmit={(e) => { const v = formData(e); void run(async () => setWrong(!(await book.restore(v.code!)))) }}>
        <Field label={t('Recovery code')}><textarea name="code" dir="ltr" rows={3} required autoCapitalize="characters" spellCheck={false} /></Field>
        {wrong && <p className="alert" role="alert">{t('This code has a mistake. Check every character.')}</p>}
        {problem}<div className="row"><button className="main" disabled={busy}>{t('Next')}</button><button type="button" className="quiet" onClick={() => setHow('')}>{t('Back')}</button></div></form>}
    </main>
  )
}
