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
