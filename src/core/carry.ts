// How a bundle travels without internet: one encrypted file, or a row of QR codes. And the owner's recovery code.
import { fromB64, newSecret, sealBytes, toB64, unsealBytes, unwrap, wrap, type Keys } from './crypto'
import type { Bundle } from './group'

type Bytes = Uint8Array<ArrayBuffer>
const te = new TextEncoder(), td = new TextDecoder()
const MAX_UNPACKED = 64_000_000

async function through(data: Bytes, how: CompressionStream | DecompressionStream, limit = Infinity): Promise<Bytes> {
  const out: Uint8Array[] = [], reader = new Blob([data]).stream().pipeThrough(how).getReader()
  let size = 0
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    size += r.value.length
    if (size > limit) { await reader.cancel(); throw new Error('too large') } // a small file can unpack to gigabytes
    out.push(r.value)
  }
  return new Uint8Array(await new Blob(out as Bytes[]).arrayBuffer())
}

const MAX_DEVICES = 500 // a made-up file must not keep a phone busy with thousands of keys
const PLACE = 103 // one wrapped key: 32 bytes of public key, 12 of iv, 43 characters of key, 16 of seal
const lid = (group: string) => `lid ${group}`
/**
 * The carrier (a messenger, a USB stick) learns only the size and how many devices can open it: names of children are
 * inside. Every file has its own key, wrapped for each device in `to`, so a removed device cannot open later files.
 */
export async function pack(b: Bundle, to: readonly string[]): Promise<Bytes> {
  if (to.length > MAX_DEVICES) throw new Error('too many devices')
  const zipped = await through(te.encode(JSON.stringify(b)), new CompressionStream('gzip'))
  const key = newSecret(), s = await sealBytes(key, zipped, `carry ${b.group}`)
  const lids = await Promise.all(to.map(async (pub) => { const w = await wrap(key, pub, lid(b.group)); return [w.eph, w.iv, w.ct].map(fromB64) }))
  return new Uint8Array(await new Blob(['PB1', s.iv, new Uint8Array([to.length >> 8, to.length & 255]), ...lids.flat(), s.ct]).arrayBuffer())
}
/** Null when the file is damaged, is for other devices or another group, or is no PatrolBook file. Contents are checked by `Group.receive`. */
export async function unpack(data: Bytes, keys: Keys, group: string): Promise<Bundle | null> {
  try {
    if (td.decode(data.slice(0, 3)) !== 'PB1') return null
    const count = data[15]! * 256 + data[16]!, end = 17 + count * PLACE
    if (count > MAX_DEVICES) return null
    let zipped: Bytes | null = null
    for (let at = 17; at < end && end < data.length && !zipped; at += PLACE) {
      const key = await unwrap(keys, { eph: toB64(data.slice(at, at + 32)), iv: toB64(data.slice(at + 32, at + 44)), ct: toB64(data.slice(at + 44, at + PLACE)) }, lid(group))
      if (key) zipped = await unsealBytes(key, data.slice(3, 15), data.slice(end), `carry ${group}`)
    }
    if (!zipped) return null
    const b = JSON.parse(td.decode(await through(zipped, new DecompressionStream('gzip'), MAX_UNPACKED))) as Partial<Bundle>
    return b.patrolbook === 1 && b.group === group && Array.isArray(b.ops) && !!b.have && typeof b.have === 'object' ? (b as Bundle) : null
  } catch { return null }
}

// ---- QR codes: Base45 (RFC 9285) fits the dense "alphanumeric" mode of QR codes ----
const B45 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:'
export function toB45(b: Uint8Array): string {
  let s = ''
  for (let i = 0; i < b.length; i += 2) {
    let n = i + 1 < b.length ? b[i]! * 256 + b[i + 1]! : b[i]!
    for (let k = i + 1 < b.length ? 3 : 2; k; k--) { s += B45[n % 45]; n = Math.floor(n / 45) }
  }
  return s
}
export function fromB45(s: string): Bytes | null {
  if (s.length % 3 === 1) return null
  const out: number[] = []
  for (let i = 0; i < s.length; i += 3) {
    const d = s.slice(i, i + 3).split('').map((c) => B45.indexOf(c))
    if (d.includes(-1)) return null
    const n = d[0]! + d[1]! * 45 + (d[2] ?? 0) * 2025
    if (n > (d.length === 3 ? 65535 : 255)) return null
    if (d.length === 3) out.push(n >> 8, n & 255); else out.push(n)
  }
  return new Uint8Array(out)
}

/** 450 bytes per code keeps it readable for an ordinary phone camera. */
export function toFrames(data: Bytes, size = 450): string[] {
  const total = Math.max(1, Math.ceil(data.length / size)), tag = toB45(data.slice(3, 7)) // start of the random iv: which file a code belongs to
  return Array.from({ length: total }, (_, i) => `PB1/${tag}/${i}/${total}/${toB45(data.slice(i * size, (i + 1) * size))}`)
}
/** Collects codes in any order. Codes of another file start a new collection. */
export class Frames {
  private tag = ''
  private parts: (Bytes | undefined)[] = []
  got = 0
  get total() { return this.parts.length }
  add(text: string): Bytes | null {
    // The label has a fixed length because Base45 text may itself contain a slash.
    const m = /^PB1\/(.{6})\/(\d{1,4})\/(\d{1,4})\/(.*)$/s.exec(text), part = m ? fromB45(m[4]!) : null
    if (!m || !part) return null
    const i = +m[2]!, total = +m[3]!
    if (!total || i >= total) return null
    if (m[1] !== this.tag || total !== this.total) { this.tag = m[1]!; this.parts = Array.from({ length: total }, () => undefined); this.got = 0 }
    if (!this.parts[i]) { this.parts[i] = part; this.got++ }
    return this.got === total ? new Uint8Array(this.parts.flatMap((p) => [...p!])) : null
  }
}

// ---- recovery code: 32 random bytes as text a person can write down ----
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ' // Crockford: no I, L, O, U
const check = async (b: Bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', b)).slice(0, 3)
export async function codeFromSeed(seed: Bytes): Promise<string> {
  const all = [...seed, ...(await check(seed))]
  let bits = 0, n = 0, s = ''
  for (const x of all) { n = (n << 8) | x; bits += 8; while (bits >= 5) { s += B32[(n >> (bits -= 5)) & 31]; n &= (1 << bits) - 1 } }
  return s.match(/.{1,7}/g)!.join('-')
}
/** Null when a character was copied wrongly. */
export async function seedFromCode(code: string): Promise<Bytes | null> {
  const s = code.toUpperCase().replace(/[\s-]/g, '').replaceAll('O', '0').replace(/[IL]/g, '1')
  if (s.length !== 56) return null
  const out: number[] = []
  let bits = 0, n = 0
  for (const c of s) { const v = B32.indexOf(c); if (v < 0) return null; n = (n << 5) | v; bits += 5; if (bits >= 8) { out.push((n >> (bits -= 8)) & 255); n &= (1 << bits) - 1 } }
  const seed = new Uint8Array(out.slice(0, 32))
  return (await check(seed)).every((x, i) => x === out[32 + i]) ? seed : null
}
