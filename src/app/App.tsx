import { useState } from 'react'
import { Children } from './Children'
import { Exchange } from './Exchange'
import { Headcount } from './Headcount'
import { t } from './i18n'
import { useBook } from './notebook'
import { Programme } from './Programme'
import { Start } from './Start'

const TABS = [['headcount', 'Headcount', Headcount], ['children', 'Children', Children], ['programme', 'Programme', Programme], ['exchange', 'Exchange', Exchange]] as const

export function App() {
  const book = useBook(), [tab, setTab] = useState<(typeof TABS)[number][0]>('headcount')
  if (book.stage === 'loading') return null
  if (book.stage === 'other-tab') return <main className="start"><h1>PatrolBook</h1><p>{t('PatrolBook is already open in another window. Use that one, so your changes stay in one line.')}</p></main>
  if (book.stage !== 'open') return <Start />
  const Screen = TABS.find(([id]) => id === tab)![2]
  return (
    <div className="app">
      <header>
        <strong>{book.state.name}</strong>
        <nav aria-label={t('Screens')}>{TABS.map(([id, label]) => <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>{t(label)}</button>)}</nav>
      </header>
      <main>
        {book.restoring && <p className="alert">{t('Take a copy from every leader before you change anything. The first copy unlocks this device, but only the others may have your latest changes.')}</p>}
        {!book.role && !book.restoring && <p className="alert">{t('This device was removed from the group. Changes made here are no longer used by the others.')}</p>}
        {book.group.forked.size > 0 && <p className="alert">{t('The copy of {0} went back in time, perhaps from an old backup. Remove that device and let it in again.', [...book.group.forked].map((d) => book.nameOf(d)).join(', '))}</p>}
        <Screen />
      </main>
    </div>
  )
}
