import { useState } from 'react'
import placesJson from '../solar/places.json'
import { size, type Place } from '../solar/sun'
import { camp, power, programme, type Load } from './data'
import { monthName, t } from './i18n'
import { newId, useBook } from './notebook'
import { Confirm, Field, Sheet, formData, useAction } from './ui'

const PLACES = placesJson as Record<string, Place>
/** Usual values, to start from. The label on the device is better. */
const USUAL: [string, number, number][] = [['Phone', 10, 2.5], ['Lamp', 5, 5], ['Speaker', 10, 3], ['Laptop', 50, 2]]
const up = (x: number) => Math.ceil(x / 10) * 10
const whole = (x: number) => Math.round(x).toLocaleString()

export function Solar({ onBack }: { onBack: () => void }) {
  const book = useBook(), loads = power(book.state), { queue, problem } = useAction(), [open, setOpen] = useState<Load | 'new' | null>(null), saved = camp(book.state)
  const place = PLACES[saved.place] ? saved.place : 'Tunis', first = programme(book.state)[0]
  const month = saved.month ?? (first ? new Date(first.start) : new Date()).getMonth()
  const wh = loads.reduce((s, l) => s + l.wh, 0), s = size(PLACES[place]!, month, wh, saved.flat ? { tilt: 0 } : {})
  const keep = (f: 'place' | 'month' | 'flat', v: string | number | boolean) => queue(() => book.change((g) => g.set('power', 'camp', f, v)))
  const can = !!book.role
  return (
    <section>
      <div className="row"><h1>{t('Solar power')}</h1><button onClick={onBack}>{t('Back to the programme')}</button></div>
      <p>{t('What panel and battery keep the camp running from the sun alone?')}</p>
      {problem}
      <div className="two">
        <Field label={t('Nearest town')}><select value={place} disabled={!can} onChange={(e) => void keep('place', e.target.value)}>{Object.keys(PLACES).map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label={t('Month')}><select value={month} disabled={!can} onChange={(e) => void keep('month', +e.target.value)}>{Array.from({ length: 12 }, (_, m) => <option key={m} value={m}>{monthName(m)}</option>)}</select></Field>
      </div>
      <label className="tick"><input type="checkbox" checked={saved.flat} disabled={!can} onChange={(e) => void keep('flat', e.target.checked)} />{t('The panel lies flat, for example on a tent')}</label>
      <div className="row"><h2>{t('What needs power')}</h2>{can && <button className="main" onClick={() => setOpen('new')}>{t('Add a device')}</button>}</div>
      {loads.length ? <ul className="list">{loads.map((l) => <li key={l.id}><button disabled={!can} onClick={() => setOpen(l)}><span>{l.name}<small> {t('{0} × {1} W, {2} h a day', l.count, l.watts, l.hours)}</small></span><b>{whole(l.wh)} Wh</b></button></li>)}</ul> : <p>{t('Add the phones, lamps and other devices first.')}</p>}
      {wh > 0 && <>
        <dl className="result" aria-live="polite">
          <div><dt>{t('Used each day')}</dt><dd>{whole(wh)} Wh</dd></div>
          <div><dt>{t('Panel')}</dt><dd>{whole(up(s.panel))} W</dd></div>
          <div><dt>{t('Battery, usable')}</dt><dd>{whole(up(s.battery))} Wh</dd><dd className="also">{t('12 V lithium: {0} Ah. Lead: {1} Ah.', whole(Math.ceil(s.battery / 12.8 / 0.9)), whole(Math.ceil(s.battery / 12 / 0.5)))}</dd></div>
          <div><dt>{t('Lean the panel')}</dt><dd>{s.tilt}°</dd><dd className="also">{s.tilt ? t('from flat, facing south, without shade') : t('flat, without shade')}</dd></div>
        </dl>
        <p><small>{t('Average sun in this month: {0} kWh per m² a day. The battery covers {1} nights and arrives full. This is an estimate: clouds, shade and old batteries need more.', s.sun.toFixed(1), s.nights)}</small></p>
      </>}
      <p><small>{t('Data and calculations based on PVGIS – © European Union, Joint Research Centre. Averages of 2014 to 2023.')}</small></p>
      {open && <Device load={open === 'new' ? undefined : open} onClose={() => setOpen(null)} />}
    </section>
  )
}

function Device({ load, onClose }: { load?: Load; onClose: () => void }) {
  const book = useBook(), { run, busy, problem } = useAction(), [start, setStart] = useState({ name: load?.name ?? '', watts: load?.watts ?? 0, hours: load?.hours ?? 0 })
  const save = (v: Record<string, string>) => run(async () => {
    const id = load?.id ?? newId(), next = { name: v.name!, count: +v.count!, watts: +v.watts!, hours: +v.hours! }
    await book.change(async (g) => { for (const f of ['name', 'count', 'watts', 'hours'] as const) if (next[f] !== load?.[f]) await g.set('power', id, f, next[f]) })
    onClose()
  })
  return (
    <Sheet title={load?.name ?? t('Add a device')} onClose={onClose}>
      {!load && <div className="row">{USUAL.map(([name, watts, hours]) => <button key={name} type="button" onClick={() => setStart({ name: t(name), watts, hours })}>{t(name)}</button>)}</div>}
      <form key={start.name} onSubmit={(e) => void save(formData(e))}>
        <Field label={t('Name')}><input name="name" required maxLength={60} defaultValue={start.name} /></Field>
        <Field label={t('How many')}><input name="count" type="number" inputMode="numeric" min={1} max={999} required defaultValue={load?.count ?? 1} /></Field>
        <Field label={t('Watts of one')} hint={t('It is on the label. Volts times amperes gives watts.')}><input name="watts" type="number" inputMode="decimal" min={0.1} max={5000} step="any" required defaultValue={start.watts || ''} /></Field>
        <Field label={t('Hours a day')}><input name="hours" type="number" inputMode="decimal" min={0.1} max={24} step="any" required defaultValue={start.hours || ''} /></Field>
        {problem}
        <div className="row"><button className="main" disabled={busy}>{t('Save')}</button>
          {load && <Confirm label={t('Remove')} question={t('Remove this device from the list?')} onYes={() => void run(async () => { await book.change((g) => g.remove('power', load.id)); onClose() })} />}</div>
      </form>
    </Sheet>
  )
}
