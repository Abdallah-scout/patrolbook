// Keys, signatures and encryption. Only the browser's own Web Crypto is used, no library.

const te = new TextEncoder(), td = new TextDecoder()
const subtle = crypto.subtle
type Bytes = Uint8Array<ArrayBuffer>

export const toB64 = (b: ArrayBuffer | Bytes): string => {
  let s = ''
  for (const x of new Uint8Array(b)) s += String.fromCharCode(x)
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
export const fromB64 = (s: string): Bytes => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))

/** JSON with sorted keys, so that every device hashes and signs the same text. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v && typeof v === 'object') return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${canonical(x)}`).join(',')}}`
  return JSON.stringify(v)
}
export const hash = async (text: string) => toB64(await subtle.digest('SHA-256', te.encode(text)))

export interface Keys { sign: CryptoKeyPair; enc: CryptoKeyPair; signPub: string; encPub: string; dev: string }

/** A device is named after its signing key, so nobody can claim another device's name. */
export const deviceId = async (signPub: string) => (await hash(signPub)).slice(0, 22)

export async function createKeys(): Promise<Keys> {
  // Private keys are not extractable: code in the page can use them, but cannot read or send them.
  const sign = (await subtle.generateKey('Ed25519', false, ['sign', 'verify'])) as CryptoKeyPair
  const enc = (await subtle.generateKey('X25519', false, ['deriveBits'])) as CryptoKeyPair
  const signPub = toB64(await subtle.exportKey('raw', sign.publicKey)), encPub = toB64(await subtle.exportKey('raw', enc.publicKey))
  return { sign, enc, signPub, encPub, dev: await deviceId(signPub) }
}
// Headers that turn 32 raw bytes into the PKCS#8 form Web Crypto imports (RFC 8410).
const PKCS8 = { Ed25519: '302e020100300506032b657004220420', X25519: '302e020100300506032b656e04220420' }
/** The same seed always gives the same device. Only the group's owner uses this, for the written recovery code. */
export async function keysFromSeed(seed: Bytes): Promise<Keys> {
  const root = await subtle.importKey('raw', seed, 'HKDF', false, ['deriveBits'])
  const pair = async (alg: 'Ed25519' | 'X25519', use: KeyUsage[], pubUse: KeyUsage[]) => {
    const raw = new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: te.encode(`patrolbook ${alg}`) }, root, 256))
    const pkcs8 = new Uint8Array([...PKCS8[alg].match(/../g)!.map((h) => parseInt(h, 16)), ...raw])
    const { x } = await subtle.exportKey('jwk', await subtle.importKey('pkcs8', pkcs8, alg, true, use)) // the only way to get the public half
    const pub = x!.replace(/=+$/, '')
    return { pub, keys: { privateKey: await subtle.importKey('pkcs8', pkcs8, alg, false, use), publicKey: await subtle.importKey('raw', fromB64(pub), alg, true, pubUse) } }
  }
  const s = await pair('Ed25519', ['sign'], ['verify']), e = await pair('X25519', ['deriveBits'], [])
  return { sign: s.keys, enc: e.keys, signPub: s.pub, encPub: e.pub, dev: await deviceId(s.pub) }
}
export const sign = async (k: Keys, text: string) => toB64(await subtle.sign('Ed25519', k.sign.privateKey, te.encode(text)))

const publicKeys = new Map<string, Promise<CryptoKey>>()
export async function verify(signPub: string, sig: string, text: string): Promise<boolean> {
  try {
    let key = publicKeys.get(signPub)
    if (!key) publicKeys.set(signPub, (key = subtle.importKey('raw', fromB64(signPub), 'Ed25519', false, ['verify'])))
    return await subtle.verify('Ed25519', await key, fromB64(sig), te.encode(text))
  } catch { return false }
}

// ---- sealed text: AES-GCM with a key that only leaders have ----
export interface Sealed { iv: string; ct: string }
export const newSecret = () => toB64(crypto.getRandomValues(new Uint8Array(32)))
const aes = (secret: Bytes, use: 'encrypt' | 'decrypt') => subtle.importKey('raw', secret, 'AES-GCM', false, [use])

/** `where` ties the content to its place, so a note cannot be copied to another child unnoticed. */
export async function sealBytes(secret: string, data: Bytes, where: string): Promise<{ iv: Bytes; ct: Bytes }> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  return { iv, ct: new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(where) }, await aes(fromB64(secret), 'encrypt'), data)) }
}
/** Null when the key, the place or a single bit is wrong. */
export async function unsealBytes(secret: string, iv: Bytes, ct: Bytes, where: string): Promise<Bytes | null> {
  try {
    return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv, additionalData: te.encode(where) }, await aes(fromB64(secret), 'decrypt'), ct))
  } catch { return null }
}
export async function seal(secret: string, text: string, where: string): Promise<Sealed> {
  const s = await sealBytes(secret, te.encode(text), where)
  return { iv: toB64(s.iv), ct: toB64(s.ct) }
}
export async function unseal(secret: string, s: Sealed, where: string): Promise<string | null> {
  try { const b = await unsealBytes(secret, fromB64(s.iv), fromB64(s.ct), where); return b && td.decode(b) } catch { return null }
}

// ---- handing the leaders' secret to one device ----
export interface Wrapped extends Sealed { eph: string }
async function shared(mine: CryptoKey, theirs: string, eph: string, encPub: string): Promise<string> {
  const pub = await subtle.importKey('raw', fromB64(theirs), 'X25519', false, [])
  const raw = await subtle.importKey('raw', await subtle.deriveBits({ name: 'X25519', public: pub }, mine, 256), 'HKDF', false, ['deriveBits'])
  return toB64(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: te.encode(`patrolbook wrap ${eph} ${encPub}`) }, raw, 256))
}
export async function wrap(secret: string, encPub: string, where: string): Promise<Wrapped> {
  const pair = (await subtle.generateKey('X25519', false, ['deriveBits'])) as CryptoKeyPair
  const eph = toB64(await subtle.exportKey('raw', pair.publicKey))
  return { eph, ...(await seal(await shared(pair.privateKey, encPub, eph, encPub), secret, where)) }
}
export async function unwrap(k: Keys, w: Wrapped, where: string): Promise<string | null> {
  try { return await unseal(await shared(k.enc.privateKey, w.eph, w.eph, k.encPub), w, where) } catch { return null }
}
