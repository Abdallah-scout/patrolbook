// Reading helpers: from the merged state to the lists the screens show.
import type { Entry, Field, State } from '../core/state'

const text = (e: Entry, f: string) => { const v = e.fields.get(f)?.value; return typeof v === 'string' ? v : '' }
export interface Person { id: string; name: string; patrol: string; entry: Entry }
export const people = (s: State): Person[] => [...s.entries.member.values()].map((entry) => ({ id: entry.id, name: text(entry, 'name') || '?', patrol: text(entry, 'patrol'), entry })).sort((a, b) => a.name.localeCompare(b.name))
export const byPatrol = (p: Person[]) => [...Map.groupBy(p, (m) => m.patrol)].sort(([a], [b]) => +!a - +!b || a.localeCompare(b))
export interface Session { id: string; start: string; here: (member: string) => Field | undefined }
export const sessions = (s: State): Session[] => [...s.entries.session.values()].map((e) => ({ id: e.id, start: valid(text(e, 'start')), here: (m: string) => e.fields.get(`here:${m}`) })).sort((a, b) => b.start.localeCompare(a.start))
export interface Item { id: string; title: string; start: string; end: string; place: string; note: string; by: string }
export const programme = (s: State): Item[] => [...s.entries.programme.values()].map((e) => ({ id: e.id, title: text(e, 'title'), start: valid(text(e, 'start')), end: text(e, 'end'), place: text(e, 'place'), note: text(e, 'note'), by: e.fields.get('title')?.by ?? '' })).sort((a, b) => a.start.localeCompare(b.start))
/** A changed app may have stored anything as a date. */
const valid = (d: string) => (Number.isNaN(Date.parse(d)) ? new Date(0).toISOString() : d)
export const NOTES = ['allergies', 'medicine', 'contact'] as const
export const undecided = (p: Person) => NOTES.filter((f) => p.entry.fields.get(f)?.undecided)
export const noteTrouble = (s: State) => people(s).reduce((n, p) => n + undecided(p).length, 0)

/** A device that needs power. `wh` is for one day. */
export interface Load { id: string; name: string; count: number; watts: number; hours: number; wh: number }
const number = (e: Entry, f: string, max: number) => { const v = e.fields.get(f)?.value; return typeof v === 'number' && v > 0 && v <= max ? v : 0 }
export const power = (s: State): Load[] => [...s.entries.power.values()].filter((e) => e.id !== 'camp').map((e) => { const count = number(e, 'count', 999), watts = number(e, 'watts', 5000), hours = number(e, 'hours', 24); return { id: e.id, name: text(e, 'name') || '?', count, watts, hours, wh: count * watts * hours } }).sort((a, b) => b.wh - a.wh || a.name.localeCompare(b.name))
export function camp(s: State) {
  const e = s.entries.power.get('camp'), m = e?.fields.get('month')?.value
  return { place: e ? text(e, 'place') : '', month: typeof m === 'number' && Number.isInteger(m) && m >= 0 && m < 12 ? m : null, flat: e?.fields.get('flat')?.value === true }
}

/** Phone numbers in a free text, also when written with the digits ٠ to ٩. */
export function phones(text: string): string[] {
  const plain = text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
  return [...new Set((plain.match(/\+?\d[\d ().\u00a0-]{5,18}\d/g) ?? []).map((n) => n.trim()).filter((n) => n.replace(/\D/g, '').length >= 8))]
}
