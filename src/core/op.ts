// The one data type everything else is made of: a signed change by one device.
import { canonical, hash, type Sealed, type Wrapped } from './crypto'

export type Role = 'leader' | 'assistant'
export type Kind = 'member' | 'session' | 'programme' | 'power'
export type Value = string | number | boolean | null | (Sealed & { epoch: number })
/** Highest counter seen, per device. */
export type Seen = Record<string, number>

export type Body =
  | { k: 'create'; name: string; by: string; sign: string; enc: string }
  | { k: 'grant'; dev: string; role: Role; name: string; sign: string; enc: string }
  | { k: 'revoke'; dev: string }
  | { k: 'key'; epoch: number; to: Record<string, Wrapped> }
  | { k: 'set'; on: Kind; id: string; f: string; v: Value }
  | { k: 'remove'; on: Kind; id: string }

export interface Op { g: string; dev: string; n: number; prev: string; t: number; seen: Seen; body: Body; sig: string }

export const signedText = (o: Op) => canonical({ ...o, sig: undefined })
export const opHash = (o: Op) => hash(canonical(o))

/** Did the author of `b` know about `a` when writing `b`? This, not the clock, is what "later" means. */
export const knew = (b: Op, a: Op) => (b.dev === a.dev ? b.n > a.n : (b.seen[a.dev] ?? 0) >= a.n)

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const isCount = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0
const isText = (x: unknown, max = 200): x is string => typeof x === 'string' && x.length <= max
const isB64 = (x: unknown, min: number, max: number) => isText(x, max) && x.length >= min && /^[A-Za-z0-9_-]+$/.test(x)
/** 12 bytes of iv, at least the 16 bytes of the check value, and nothing beside them. */
const isSealed = (v: unknown, extra: string): v is Record<string, unknown> => isRecord(v) && isB64(v.iv, 16, 16) && isB64(v.ct, 22, 20_000) && Object.keys(v).sort().join() === ['ct', 'iv', extra].sort().join()

function isBody(b: unknown): b is Body {
  if (!isRecord(b)) return false
  switch (b.k) {
    case 'create': return isText(b.name) && isText(b.by) && isText(b.sign) && isText(b.enc)
    case 'grant': return isText(b.dev) && (b.role === 'leader' || b.role === 'assistant') && isText(b.name) && isText(b.sign) && isText(b.enc)
    case 'revoke': return isText(b.dev)
    case 'key': return isCount(b.epoch) && isRecord(b.to) && Object.values(b.to).every((w) => isSealed(w, 'eph') && isB64(w.eph, 43, 43))
    case 'set': return isText(b.on) && isText(b.id) && isText(b.f) && (b.v === null || isText(b.v, 5000) || typeof b.v === 'boolean' || (typeof b.v === 'number' && Number.isFinite(b.v)) || (isSealed(b.v, 'epoch') && isCount(b.v.epoch)))
    case 'remove': return isText(b.on) && isText(b.id)
    default: return false
  }
}
/** Everything that arrives from outside goes through here first. */
export function isOp(x: unknown): x is Op {
  return isRecord(x) && isText(x.g) && isText(x.dev) && isCount(x.n) && x.n > 0 && isText(x.prev) && isCount(x.t) && isText(x.sig)
    && isRecord(x.seen) && Object.keys(x.seen).length <= 500 && Object.values(x.seen).every(isCount) && x.seen[x.dev] === undefined && isBody(x.body)
}
