// One device's copy of a group: accepts, checks, stores, writes and exchanges operations.
import { createKeys, deviceId, newSecret, seal, sign, unseal, unwrap, verify, wrap, type Keys, type Sealed } from './crypto'
import { isOp, opHash, signedText, type Body, type Kind, type Op, type Role, type Seen, type Value } from './op'
import { SEALED, materialise, type State } from './state'

export interface Bundle { patrolbook: 1; group: string; from: string; have: Seen; ops: Op[] }
/** What a new device shows to the owner, who then lets it in. */
export interface Card { name: string; sign: string; enc: string }
export interface Received { added: number; waiting: number; refused: number }

/** Per device, so that one device cannot take the room of the others. */
const MAX_WAITING = 5000
const noteAt = (group: string, id: string, f: string) => `${group}/${id}/${f}`

export class Group {
  private ops: Op[] = []
  private index = new Map<string, Op>()
  private counts = new Map<string, number>()
  private heads = new Map<string, { hash: string; seen: Seen }>()
  private signers = new Map<string, string>()
  /** Signed operations of known devices whose causes have not arrived, by device. */
  private waiting = new Map<string, Map<string, Op>>()
  private secrets = new Map<number, string>()
  private cache: State | null = null
  private turn: Promise<unknown> = Promise.resolve()
  private outer: Promise<unknown> = Promise.resolve()
  private gathering = false
  /** Devices that signed two different operations with one number, for example after restoring an old backup. */
  readonly forked = new Set<string>()

  /** Called with every accepted operation before anyone hears of it, so that nothing is shared and then lost in a crash. */
  save: (ops: readonly Op[]) => Promise<void> = async () => {}

  private constructor(readonly keys: Keys, readonly id: string, private now: () => number) {}

  static async create(name: string, by: string, opts: { keys?: Keys; now?: () => number } = {}): Promise<Group> {
    const keys = opts.keys ?? (await createKeys()), now = opts.now ?? Date.now
    const op = await Group.signed(keys, { g: '', dev: keys.dev, n: 1, prev: '', t: now(), seen: {}, body: { k: 'create', name, by, sign: keys.signPub, enc: keys.encPub } })
    const g = new Group(keys, await opHash(op), now)
    await g.receive([op])
    await g.write({ k: 'key', epoch: 1, to: { [keys.dev]: await wrap(newSecret(), keys.encPub, `${g.id}/1`) } })
    return g
  }
  /** Joining needs the group's id from the owner. It is the hash of the first operation, so a false group is noticed. */
  static join(id: string, keys: Keys, now: () => number = Date.now) { return new Group(keys, id, now) }

  /** From this device's own storage, in the stored order. These operations were checked when they arrived. */
  static async open(id: string, keys: Keys, ops: readonly Op[], now: () => number = Date.now): Promise<Group> {
    const g = new Group(keys, id, now)
    for (const op of ops) await g.accept(op)
    await g.readSecrets(g.ops)
    return g
  }

  private static async signed(k: Keys, o: Omit<Op, 'sig'>): Promise<Op> { return { ...o, sig: await sign(k, signedText({ ...o, sig: '' })) } }
  /** One thing at a time: checking is asynchronous, and two writes must not take the same number. */
  private locked<T>(f: () => Promise<T>): Promise<T> { const p = this.turn.then(f, f); this.turn = p.catch(() => {}); return p }

  /**
   * Several changes that belong together: all of them are stored, or none is. When storing fails, this copy goes back to
   * what is on the disk. Otherwise the next start would give the same number to a different change.
   */
  together<T>(f: () => Promise<T>): Promise<T> {
    const p = this.outer.then(async () => {
      const before = this.ops.length
      this.gathering = true
      try {
        const r = await f()
        if (this.ops.length > before) await this.save(this.ops.slice(before))
        return r
      } catch (e) { await this.backTo(before); throw e } finally { this.gathering = false }
    })
    this.outer = p.catch(() => {})
    return p
  }
  private async backTo(length: number) {
    const ops = this.ops.slice(0, length)
    this.ops = []; this.cache = null
    for (const m of [this.index, this.counts, this.heads, this.signers, this.secrets]) m.clear()
    for (const op of ops) await this.accept(op)
    await this.readSecrets(ops)
  }

  get log(): readonly Op[] { return this.ops }
  get state(): State { return (this.cache ??= materialise(this.ops)) }
  get have(): Seen { return Object.fromEntries(this.counts) }
  get myRole(): Role | null { const d = this.ops.length ? this.state.devices.get(this.keys.dev) : undefined; return d && !d.removed ? d.role : null }

  // ---- exchange ----
  bundleFor(theirs: Seen = {}): Bundle {
    return { patrolbook: 1, group: this.id, from: this.keys.dev, have: this.have, ops: this.ops.filter((o) => o.n > (theirs[o.dev] ?? 0)) }
  }
  receive(incoming: readonly unknown[]): Promise<Received> { return this.together(() => this.locked(() => this.take(incoming))) }
  /** The public keys of the devices that may open a file from here: one, or all that are in the group. */
  readers(dev?: string): string[] { return [...this.state.devices.values()].filter((d) => !d.removed && (!dev || d.dev === dev)).map((d) => d.enc) }

  private async take(incoming: readonly unknown[]): Promise<Received> {
    const before = this.ops.length
    let refused = 0
    // What a device had seen only grows, so this order puts causes before effects and one pass is normally enough.
    const weight = (x: unknown) => (isOp(x) ? x.n + Object.values(x.seen).reduce((a, b) => a + b, 0) : 0)
    for (const x of incoming.map((x) => [weight(x), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x)) {
      const op = isOp(x) ? structuredClone(x) : null, r = op ? await this.check(op) : 'bad'
      if (r === 'bad' || (r === 'later' && !(await this.keep(op!)))) refused++
    }
    for (let moved = true; moved; ) {
      moved = false
      for (const queue of this.waiting.values()) for (const [key, op] of queue) {
        const r = await this.check(op)
        if (r === 'later') continue
        queue.delete(key)
        if (r === 'bad') refused++
        if (r === 'ok') moved = true
      }
    }
    if (this.ops.length > before) {
      this.cache = null
      const fresh = this.ops.slice(before)
      if (!this.gathering) try { await this.save(fresh) } catch (e) { await this.backTo(before); throw e }
      await this.readSecrets(fresh)
    }
    return { added: this.ops.length - before, waiting: [...this.waiting.values()].reduce((n, q) => n + q.size, 0), refused }
  }
  /** Strangers are not kept: if the owner lets them in, the next exchange brings their operations again. */
  private async keep(op: Op): Promise<boolean> {
    const signer = this.signers.get(op.dev)
    if (!signer || op.g !== this.id || !(await verify(signer, op.sig, signedText(op)))) return false
    const queue = this.waiting.get(op.dev) ?? new Map<string, Op>()
    this.waiting.set(op.dev, queue)
    if (queue.size >= MAX_WAITING) return false
    queue.set(`${op.n}:${op.sig}`, op)
    return true
  }

  private async check(op: Op): Promise<'ok' | 'later' | 'known' | 'bad'> {
    const mine = this.counts.get(op.dev) ?? 0
    if (op.n <= mine) {
      const old = this.index.get(`${op.dev}:${op.n}`)!
      if (old.sig === op.sig && signedText(old) === signedText(op)) return 'known'
      if (await verify(this.signers.get(op.dev)!, op.sig, signedText(op))) this.forked.add(op.dev)
      return 'bad'
    }
    if (op.body.k === 'create') {
      if (this.ops.length || op.n !== 1 || op.g !== '' || (await opHash(op)) !== this.id) return 'bad'
      if ((await deviceId(op.body.sign)) !== op.dev || !(await verify(op.body.sign, op.sig, signedText(op)))) return 'bad'
      return this.accept(op)
    }
    if (op.g !== this.id) return 'bad'
    if (op.n !== mine + 1 || Object.entries(op.seen).some(([d, n]) => (this.counts.get(d) ?? 0) < n)) return 'later'
    const signer = this.signers.get(op.dev)
    if (!signer) return 'later' // not let in yet, as far as this device knows
    if (!(await verify(signer, op.sig, signedText(op)))) return 'bad'
    const head = this.heads.get(op.dev)
    if (op.prev !== (head?.hash ?? '')) { this.forked.add(op.dev); return 'bad' }
    if (head && Object.entries(head.seen).some(([d, n]) => (op.seen[d] ?? 0) < n)) return 'bad' // a device cannot unlearn
    if (op.body.k === 'grant' && (await deviceId(op.body.sign)) !== op.body.dev) return 'bad'
    return this.accept(op)
  }
  private async accept(op: Op): Promise<'ok'> {
    if (op.body.k === 'create') this.signers.set(op.dev, op.body.sign)
    if (op.body.k === 'grant' && op.dev === this.ops[0]!.dev) this.signers.set(op.body.dev, op.body.sign)
    this.ops.push(op)
    this.index.set(`${op.dev}:${op.n}`, op)
    this.counts.set(op.dev, op.n)
    this.heads.set(op.dev, { hash: await opHash(op), seen: op.seen })
    return 'ok'
  }

  // ---- writing ----
  write(body: Body): Promise<Op> {
    return this.locked(async () => {
      const { [this.keys.dev]: own = 0, ...seen } = this.have
      const op = await Group.signed(this.keys, { g: this.id, dev: this.keys.dev, n: own + 1, prev: this.heads.get(this.keys.dev)?.hash ?? '', t: Math.max(0, Math.round(this.now())), seen, body })
      const r = await this.take([op])
      if (!r.added) throw new Error('this device may not write in the group')
      return op
    })
  }
  async set(on: Kind, id: string, f: string, v: string | number | boolean | null) {
    let value: Value = v
    if (SEALED.has(f) && v !== null) {
      const epoch = Math.max(...this.secrets.keys()), secret = this.secrets.get(epoch)
      if (!secret) throw new Error('only leaders can write medical notes')
      value = { epoch, ...(await seal(secret, String(v), noteAt(this.id, id, f))) }
    }
    return this.write({ k: 'set', on, id, f, v: value })
  }
  remove(on: Kind, id: string) { return this.write({ k: 'remove', on, id }) }
  /** The text of a medical note, or null when this device has no key for it. */
  async read(id: string, f: string, v: Value): Promise<string | null> {
    if (v === null || typeof v !== 'object') return null
    const secret = this.secrets.get(v.epoch)
    return secret ? unseal(secret, v as Sealed, noteAt(this.id, id, f)) : null
  }

  // ---- devices, owner only ----
  async letIn(card: Card, role: Role) {
    const dev = await deviceId(card.sign), before = this.state.devices.get(dev)
    await this.write({ k: 'grant', dev, role, name: card.name, sign: card.sign, enc: card.enc })
    if (role === 'leader') for (const [epoch, secret] of this.secrets) await this.write({ k: 'key', epoch, to: { [dev]: await wrap(secret, card.enc, `${this.id}/${epoch}`) } })
    else if (before?.role === 'leader' && !before.removed) await this.newSecret()
    return dev
  }
  async putOut(dev: string) {
    const was = this.state.devices.get(dev)
    await this.write({ k: 'revoke', dev })
    if (was?.role === 'leader') await this.newSecret()
  }
  /** Later notes use a key the removed device never gets. Notes it could already read cannot be taken back. */
  private async newSecret() {
    const epoch = Math.max(0, ...this.secrets.keys()) + 1, secret = newSecret(), to: Record<string, Awaited<ReturnType<typeof wrap>>> = {}
    for (const d of this.state.devices.values()) if (d.role === 'leader' && !d.removed) to[d.dev] = await wrap(secret, d.enc, `${this.id}/${epoch}`)
    await this.write({ k: 'key', epoch, to })
  }
  private async readSecrets(ops: readonly Op[]) {
    for (const { dev, body } of ops) {
      const w = body.k === 'key' && dev === this.ops[0]!.dev ? body.to[this.keys.dev] : undefined
      if (!w || body.k !== 'key') continue
      const secret = await unwrap(this.keys, w, `${this.id}/${body.epoch}`)
      if (secret) this.secrets.set(body.epoch, secret)
    }
  }
}

/** Both sides end up with everything. In the app each half travels in a file or in QR codes. */
export async function exchange(a: Group, b: Group) {
  await b.receive(a.bundleFor(b.have).ops)
  await a.receive(b.bundleFor(a.have).ops)
}
