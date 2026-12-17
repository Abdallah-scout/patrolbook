// From a set of operations to what the app shows. Pure: the same set always gives the same state, in any order that
// respects "an operation comes after everything its author had seen".
import { knew, type Body, type Kind, type Op, type Role, type Seen, type Value } from './op'

export const KINDS: readonly Kind[] = ['member', 'session', 'programme']
/** Written only by leaders and encrypted. Versions that did not know about each other all stay. */
export const SEALED = new Set(['allergies', 'medicine', 'contact'])

export interface Version { value: Value; by: string; t: number; op: string }
export interface Field extends Version {
  /** Other versions written without knowing about this one, and with a different value. */
  others: Version[]
  /** True when the app must not choose by itself. */
  undecided: boolean
}
export interface Entry { id: string; fields: Map<string, Field> }
export interface Device { dev: string; name: string; role: Role; removed: boolean; enc: string }
export interface State { name: string; owner: string; devices: Map<string, Device>; entries: Record<Kind, Map<string, Entry>>; ignored: number }

function may(role: Role | null, b: Body): boolean {
  if (!role || (b.k !== 'set' && b.k !== 'remove')) return false
  if (b.k === 'set' && SEALED.has(b.f) !== (typeof b.v === 'object' && b.v !== null) && !(SEALED.has(b.f) && b.v === null)) return false // never store a medical note readable
  return role === 'leader' || b.on === 'session' || b.on === 'programme'
}

/** A change of one device's role by the owner, and how much of that device the owner had received at that moment. */
interface Change { n: number; role: Role | null; had: number }

export class Rules {
  readonly changes = new Map<string, Change[]>()
  constructor(readonly owner: string) {}
  note(op: Op) {
    if (op.dev !== this.owner || (op.body.k !== 'grant' && op.body.k !== 'revoke')) return
    const list = this.changes.get(op.body.dev) ?? []
    list.push({ n: op.n, role: op.body.k === 'grant' ? op.body.role : null, had: op.seen[op.body.dev] ?? 0 })
    this.changes.set(op.body.dev, list)
  }
  /**
   * Allowed by the role the author knew about, and by every later role, unless the owner already had the operation when
   * changing the role. So a removed phone cannot add "old" changes afterwards.
   */
  allows(op: Op): boolean {
    if (op.dev === this.owner) return op.body.k === 'set' || op.body.k === 'remove' ? may('leader', op.body) : true
    const list = this.changes.get(op.dev) ?? [], known = op.seen[this.owner] ?? 0
    const base = list.findLast((c) => c.n <= known)
    return !!base && may(base.role, op.body) && list.every((c) => c.n <= known || c.had >= op.n || may(c.role, op.body))
  }
}

interface Draft { heads: Map<string, Op[]>; last: Seen; gone: Seen }
const newer = (a: Op, b: Op) => b.t - a.t || (a.dev < b.dev ? 1 : -1)
const same = (a: Value, b: Value) => a === b

export function materialise(ops: readonly Op[]): State {
  const first = ops[0]
  if (first?.body.k !== 'create') throw new Error('a log starts with the creation of its group')
  const rules = new Rules(first.dev)
  for (const op of ops) rules.note(op)

  const devices = new Map<string, Device>([[first.dev, { dev: first.dev, name: first.body.by, role: 'leader', removed: false, enc: first.body.enc }]])
  const drafts = Object.fromEntries(KINDS.map((k) => [k, new Map<string, Draft>()])) as Record<Kind, Map<string, Draft>>
  let ignored = 0
  for (const op of ops) {
    const b = op.body
    if (!rules.allows(op)) { ignored++; continue }
    if (b.k === 'grant' && b.dev !== first.dev) devices.set(b.dev, { dev: b.dev, name: b.name, role: b.role, removed: false, enc: b.enc })
    if (b.k === 'revoke' && devices.has(b.dev) && b.dev !== first.dev) devices.set(b.dev, { ...devices.get(b.dev)!, removed: true })
    if (b.k !== 'set' && b.k !== 'remove') continue
    const table = drafts[b.on]
    if (!table) continue // a kind from a newer version: kept in the log, not shown
    let d = table.get(b.id)
    if (!d) table.set(b.id, (d = { heads: new Map(), last: {}, gone: {} }))
    if (b.k === 'remove') {
      for (const [dev, n] of [...Object.entries(op.seen), [op.dev, op.n] as const]) d.gone[dev] = Math.max(d.gone[dev] ?? 0, n)
    } else {
      d.last[op.dev] = Math.max(d.last[op.dev] ?? 0, op.n)
      d.heads.set(b.f, [...(d.heads.get(b.f) ?? []).filter((h) => !knew(op, h)), op])
    }
  }

  const entries = Object.fromEntries(KINDS.map((k) => [k, new Map<string, Entry>()])) as Record<Kind, Map<string, Entry>>
  for (const k of KINDS) for (const [id, d] of drafts[k]) {
    if (Object.entries(d.last).every(([dev, n]) => (d.gone[dev] ?? 0) >= n)) continue // removed, and nothing unseen since
    const fields = new Map<string, Field>()
    for (const [f, heads] of d.heads) {
      const [top, ...rest] = [...heads].sort(newer).map((o): Version => ({ value: (o.body as { v: Value }).v, by: o.dev, t: o.t, op: `${o.dev}:${o.n}` }))
      const others = rest.filter((v) => !same(v.value, top!.value))
      fields.set(f, { ...top!, others, undecided: SEALED.has(f) && others.length > 0 })
    }
    entries[k].set(id, { id, fields })
  }
  return { name: first.body.name, owner: first.dev, devices, entries, ignored }
}
