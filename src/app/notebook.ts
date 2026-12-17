// The one object behind the screens: keys and log on this device, and everything a screen may ask for.
import { useSyncExternalStore } from 'react'
import { codeFromSeed, pack, seedFromCode, unpack } from '../core/carry'
import { createKeys, deviceId, fromB64, keysFromSeed, newSecret, toB64, type Keys } from '../core/crypto'
import { Group, type Card, type Received } from '../core/group'
import type { Op, Role, Seen } from '../core/op'
import type { State } from '../core/state'

interface Meta { keys: Keys; name: string; group?: string; carry?: string; /** what each other device had, last time it sent something */ peers: Record<string, Seen>; /** owner on a new phone: must hear from someone before writing */ restoring?: boolean }

// ---- IndexedDB, the small part that is needed ----
const done = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
let opened: Promise<IDBDatabase> | null = null
const db = () => (opened ??= (() => {
  const r = indexedDB.open('patrolbook', 1)
  r.onupgradeneeded = () => { r.result.createObjectStore('meta'); r.result.createObjectStore('ops', { autoIncrement: true }) }
  return done(r)
})())
async function commit(stores: ('meta' | 'ops')[], f: (t: IDBTransaction) => void) {
  const t = (await db()).transaction(stores, 'readwrite', { durability: 'strict' })
  f(t)
  await new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error) })
}

// ---- short texts for a QR code or a message ----
const enc = (tag: string, v: unknown) => tag + toB64(new TextEncoder().encode(JSON.stringify(v)).buffer as ArrayBuffer)
function dec(tag: string, s: string): Record<string, unknown> | null {
  if (!s.startsWith(tag)) return null
  try { const v: unknown = JSON.parse(new TextDecoder().decode(fromB64(s.slice(tag.length)))); return v && typeof v === 'object' ? (v as Record<string, unknown>) : null } catch { return null }
}
const CARD = 'PBC1.', INVITE = 'PBI1.'
export function readCard(s: string): Card | null {
  const v = dec(CARD, s.trim())
  return v && typeof v.name === 'string' && v.name.length <= 100 && typeof v.sign === 'string' && typeof v.enc === 'string' ? { name: v.name, sign: v.sign, enc: v.enc } : null
}
const readInvite = (s: string) => { const v = dec(INVITE, s.trim()); return v && typeof v.g === 'string' && typeof v.c === 'string' ? { g: v.g, c: v.c } : null }

export type Stage = 'loading' | 'other-tab' | 'start' | 'joining' | 'waiting' | 'open'

export class Notebook {
  stage: Stage = 'loading'
  private meta: Meta | null = null
  private g: Group | null = null
  private version = 0
  private listeners = new Set<() => void>()
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  snapshot = () => this.version
  private changed() {
    this.stage = !this.meta ? 'start' : !this.g ? 'joining' : !this.g.log.length ? 'waiting' : 'open'
    this.version++
    this.listeners.forEach((f) => f())
  }

  async load() {
    // Two windows would both write as the same device and give one number to two different changes.
    // The second one waits, and takes over when the first is closed.
    const waiting = setTimeout(() => { this.stage = 'other-tab'; this.version++; this.listeners.forEach((f) => f()) }, 400)
    await new Promise<void>((ok) => { void navigator.locks.request('patrolbook', () => { ok(); return new Promise(() => {}) }) })
    clearTimeout(waiting)
    const t = (await db()).transaction(['meta', 'ops'])
    const [meta, ops] = await Promise.all([done(t.objectStore('meta').get('me')) as Promise<Meta | undefined>, done(t.objectStore('ops').getAll()) as Promise<Op[]>])
    this.meta = meta ?? null
    if (meta?.group) this.use(await Group.open(meta.group, meta.keys, ops))
    this.changed()
  }
  private use(g: Group) { this.g = g; g.save = (ops) => commit(['ops'], (t) => ops.forEach((o) => t.objectStore('ops').add(o))) }
  private async remember(m: Partial<Meta>) {
    this.meta = { ...this.meta!, ...m }
    await commit(['meta'], (t) => t.objectStore('meta').put(this.meta, 'me'))
  }

  get group(): Group { return this.g! }
  get state(): State { return this.g!.state }
  get me() { return this.meta!.keys.dev }
  get isOwner() { return this.stage === 'open' && this.state.owner === this.me }
  get role(): Role | null { return this.meta?.restoring ? null : this.g!.myRole }
  nameOf(dev: string) { return this.state.devices.get(dev)?.name ?? '?' }

  // ---- beginning ----
  /** Returns the recovery code. It is shown once and not stored. */
  async create(group: string, by: string): Promise<string> {
    const seed = crypto.getRandomValues(new Uint8Array(32)), keys = await keysFromSeed(seed)
    const g = await Group.create(group, by, { keys })
    this.meta = { keys, name: by, group: g.id, carry: newSecret(), peers: {} }
    await commit(['meta', 'ops'], (t) => { t.objectStore('meta').put(this.meta, 'me'); g.log.forEach((o) => t.objectStore('ops').add(o)) })
    void navigator.storage?.persist?.()
    this.use(g)
    return codeFromSeed(seed)
  }
  /** `create` waits with the first screen until the recovery code has been written down. */
  begin() { this.changed() }
  async askToJoin(name: string) { this.meta = { keys: await createKeys(), name, peers: {} }; await this.remember({}); void navigator.storage?.persist?.(); this.changed() }
  async restore(code: string): Promise<boolean> {
    const seed = await seedFromCode(code)
    if (!seed) return false
    this.meta = { keys: await keysFromSeed(seed), name: '', peers: {}, restoring: true }; await this.remember({}); this.changed()
    return true
  }
  get restoring() { return !!this.meta?.restoring }
  async forget() { await commit(['meta', 'ops'], (t) => { t.objectStore('meta').clear(); t.objectStore('ops').clear() }); location.reload() }

  // ---- exchange ----
  get card() { return enc(CARD, { name: this.meta!.name, sign: this.meta!.keys.signPub, enc: this.meta!.keys.encPub }) }
  get invite() { return enc(INVITE, { g: this.g!.id, c: this.meta!.carry }) }
  async acceptInvite(text: string): Promise<boolean> {
    const i = readInvite(text)
    if (!i || this.g) return false
    await this.remember({ group: i.g, carry: i.c })
    this.use(Group.join(i.g, this.meta!.keys)); this.changed()
    return true
  }
  /** For one device: only what it lacked last time. For everybody: all of it. */
  carry(dev?: string) { return pack(this.group.bundleFor(dev ? this.meta!.peers[dev] : undefined), this.meta!.carry!) }
  async take(data: Uint8Array<ArrayBuffer>): Promise<(Received & { from: string }) | null> {
    if (!this.g) return null
    const b = await unpack(data, this.meta!.carry!, this.g.id)
    if (!b) return null
    const r = await this.g.receive(b.ops), peers = { ...this.meta!.peers }
    if (typeof b.from === 'string' && this.g.log.length && this.state.devices.has(b.from)) peers[b.from] = b.have
    await this.remember({ peers, restoring: this.meta!.restoring && !((this.g.have[this.me] ?? 0) > 0) })
    this.changed()
    return { ...r, from: this.g.log.length && typeof b.from === 'string' ? this.nameOf(b.from) : '' }
  }
  hasExchanged(dev: string) { return !!this.meta!.peers[dev] }
  /** Changes here that this device did not have when it last sent something. */
  missingAt(dev: string) { const had = this.meta!.peers[dev] ?? {}; return this.group.log.filter((o) => o.n > (had[o.dev] ?? 0)).length }

  // ---- writing ----
  async change<T>(f: (g: Group) => Promise<T>): Promise<T> {
    if (this.restoring) throw new Error('restoring')
    try { return await f(this.group) } finally { this.changed() }
  }
  letIn(card: Card, role: Role) { return this.change((g) => g.letIn(card, role)) }
  async setRole(dev: string, role: Role) {
    const grant = this.group.log.findLast((o) => o.body.k === 'grant' && o.body.dev === dev)?.body
    if (grant?.k === 'grant') await this.letIn({ name: grant.name, sign: grant.sign, enc: grant.enc }, role)
  }
  knows(card: Card) { return deviceId(card.sign).then((d) => this.state.devices.get(d)) }
}

export const book = new Notebook()
export function useBook() { useSyncExternalStore(book.subscribe, book.snapshot); return book }
export const newId = () => toB64(crypto.getRandomValues(new Uint8Array(9)).buffer as ArrayBuffer)
