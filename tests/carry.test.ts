import * as fc from 'fast-check'
import { expect, it } from 'vitest'
import { Frames, codeFromSeed, fromB45, pack, seedFromCode, toB45, toFrames, unpack } from '../src/core/carry'
import { createKeys, keysFromSeed } from '../src/core/crypto'
import { Group, exchange } from '../src/core/group'

const bytes = (n: number) => crypto.getRandomValues(new Uint8Array(n))

it('Base45 matches the examples of RFC 9285 and survives a round trip', () => {
  const t = (s: string) => toB45(new TextEncoder().encode(s))
  expect([t('AB'), t('Hello!!'), t('base-45')]).toEqual(['BB8', '%69 VD92EX0', 'UJCLQE7W581'])
  expect(fromB45('GGW')).toBeNull(); expect(fromB45('A')).toBeNull(); expect(fromB45('é00')).toBeNull()
  fc.assert(fc.property(fc.uint8Array({ maxLength: 200 }), (b) => { expect([...fromB45(toB45(b))!]).toEqual([...b]) }))
})
it('a file opens only with the right key and group, and not when it was changed', async () => {
  const g = await Group.create('Wolves', 'Amal'), key = g.keys
  await g.set('member', 'sami', 'name', 'Sami Ben Ali')
  const file = await pack(g.bundleFor(), g.readers()), hex = new TextDecoder('latin1').decode(file)
  expect(hex).not.toContain('Sami'); expect(hex).not.toContain(g.id)
  expect((await unpack(file, key, g.id))?.ops).toEqual(g.log)
  expect(await unpack(file, await createKeys(), g.id)).toBeNull(); expect(await unpack(file, key, 'other')).toBeNull()
  for (const i of [0, 5, 16, 40, 120, file.length - 1]) { const bad = file.slice(); bad[i]! ^= 1; expect(await unpack(bad, key, g.id)).toBeNull() }
  expect(await unpack(new Uint8Array(), key, g.id)).toBeNull()
  const crowd = new Uint8Array(17 + 65535 * 103 + 100); crowd.set(file.slice(0, 15)); crowd.set([255, 255], 15)
  const t = performance.now(); expect(await unpack(crowd, key, g.id)).toBeNull(); expect(performance.now() - t).toBeLessThan(200)
})
it('a removed device cannot open files made after its removal', async () => {
  const owner = await Group.create('Wolves', 'Amal'), [badr, dora] = [await createKeys(), await createKeys()]
  for (const [name, k] of [['Badr', badr], ['Dora', dora]] as const) await owner.letIn({ name, sign: k.signPub, enc: k.encPub }, 'assistant')
  const before = await pack(owner.bundleFor(), owner.readers()), one = await pack(owner.bundleFor(), owner.readers(dora.dev))
  expect(await unpack(before, badr, owner.id)).not.toBeNull(); expect(await unpack(one, dora, owner.id)).not.toBeNull(); expect(await unpack(one, badr, owner.id)).toBeNull()
  await owner.putOut(badr.dev); await owner.set('member', 'sami', 'name', 'Sami')
  const after = await pack(owner.bundleFor(), owner.readers())
  expect(await unpack(after, badr, owner.id)).toBeNull(); expect((await unpack(after, dora, owner.id))?.ops).toEqual(owner.log)
})
it('QR codes can be read in any order, twice, and mixed with codes of another file', async () => {
  const a = bytes(2000), b = bytes(900), f = new Frames(), fa = toFrames(a), fb = toFrames(b)
  expect(fa).toHaveLength(5)
  for (const x of [fa[3]!, 'https://example.com', fa[3]!, fa[0]!, fa[4]!, 'PB1/AAAAAA/9/2/00']) expect(f.add(x)).toBeNull()
  expect([f.got, f.total]).toEqual([3, 5])
  f.add(fa[1]!); expect(f.add(fa[2]!)).toEqual(a)
  f.add(fb[1]!); expect(f.add(fb[0]!)).toEqual(b)
  const slash = new Uint8Array(1000); slash.set([0, 0, 0, 255, 255, 0, 43 * 45 >> 8, 43 * 45 & 255]) // a label with "/" in it
  for (let k = 0; k < 400; k++) { const d = k ? bytes(1000) : slash, g = new Frames(); const [x, y, z] = toFrames(d); g.add(y!); g.add(x!); expect(g.add(z!)).toEqual(d) }
  expect(fa.every((x) => /^[0-9A-Z $%*+\-./:]+$/.test(x))).toBe(true) // stays in the dense QR mode
})
it('the recovery code brings the owner back, and a copying mistake is noticed', async () => {
  const seed = bytes(32), code = await codeFromSeed(seed)
  expect(code).toMatch(/^([0-9A-Z]{7}-){7}[0-9A-Z]{7}$/)
  expect(await seedFromCode(code.toLowerCase().replaceAll('-', ' '))).toEqual(seed)
  for (let i = 0; i < code.length; i++) if (code[i] !== '-') expect(await seedFromCode(code.slice(0, i) + (code[i] === '7' ? '8' : '7') + code.slice(i + 1))).toBeNull()

  const owner = await Group.create('Wolves', 'Amal', { keys: await keysFromSeed(seed) }), kb = await createKeys()
  await owner.letIn({ name: 'Badr', sign: kb.signPub, enc: kb.encPub }, 'leader'); await owner.set('member', 'sami', 'allergies', 'bees')
  const badr = Group.join(owner.id, kb); await exchange(owner, badr)
  // The owner's phone falls into a lake. A new phone, the code on paper and Badr's copy are enough.
  const again = Group.join(badr.id, await keysFromSeed((await seedFromCode(code))!)); await exchange(badr, again)
  expect(again.keys.dev).toBe(owner.keys.dev)
  expect(await again.read('sami', 'allergies', again.state.entries.member.get('sami')!.fields.get('allergies')!.value)).toBe('bees')
  await again.putOut(kb.dev); await exchange(again, badr); expect(badr.myRole).toBeNull(); expect(badr.forked.size).toBe(0)
})
