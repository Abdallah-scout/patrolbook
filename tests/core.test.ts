import { describe, expect, it } from 'vitest'
import { createKeys, newSecret, sign, type Keys } from '../src/core/crypto'
import { Group, exchange } from '../src/core/group'
import { opHash, signedText, type Op } from '../src/core/op'

const card = (name: string, k: Keys) => ({ name, sign: k.signPub, enc: k.encPub })
const value = (g: Group, f: string, id = 'sami') => g.state.entries.member.get(id)?.fields.get(f)

/** An owner, a second leader and an assistant who all know each other. Each has its own clock. */
async function camp() {
  const clock = { amal: 1000, badr: 1000, chadi: 1000 }
  const amal = await Group.create('Wolves', 'Amal', { now: () => clock.amal })
  const [kb, kc] = [await createKeys(), await createKeys()]
  await amal.letIn(card('Badr', kb), 'leader'); await amal.letIn(card('Chadi', kc), 'assistant')
  const badr = Group.join(amal.id, kb, () => clock.badr), chadi = Group.join(amal.id, kc, () => clock.chadi)
  await exchange(amal, badr); await exchange(amal, chadi)
  return { amal, badr, chadi, clock }
}
async function all(...gs: Group[]) { for (let i = 0; i < 2; i++) for (const a of gs) for (const b of gs) if (a !== b) await exchange(a, b) }

describe('merging', () => {
  it('lets the newest win when two leaders edit the same field offline, and remembers the other', async () => {
    const { amal, badr, clock } = await camp()
    await amal.set('member', 'sami', 'name', 'Sami'); await exchange(amal, badr)
    clock.amal = 2000; await amal.set('member', 'sami', 'patrol', 'Falcons')
    clock.badr = 3000; await badr.set('member', 'sami', 'patrol', 'Owls')
    await exchange(amal, badr)
    for (const g of [amal, badr]) expect(value(g, 'patrol')).toMatchObject({ value: 'Owls', undecided: false, others: [{ value: 'Falcons' }] })
  })
  it('a wrong clock cannot beat someone who saw the change', async () => {
    const { amal, badr, clock } = await camp()
    clock.badr = 4e12 // a phone set to the year 2096
    await badr.set('member', 'sami', 'patrol', 'Owls'); await exchange(amal, badr)
    await amal.set('member', 'sami', 'patrol', 'Falcons'); await exchange(amal, badr)
    expect(value(badr, 'patrol')).toMatchObject({ value: 'Falcons', others: [] })
  })
  it('keeps both allergy notes until someone who saw both decides', async () => {
    const { amal, badr, clock } = await camp()
    clock.amal = 2000; await amal.set('member', 'sami', 'allergies', 'peanuts')
    clock.badr = 9000; await badr.set('member', 'sami', 'allergies', 'none known')
    await exchange(amal, badr)
    for (const g of [amal, badr]) {
      const f = value(g, 'allergies')!
      expect(f.undecided).toBe(true)
      expect(new Set(await Promise.all([f, ...f.others].map((v) => g.read('sami', 'allergies', v.value))))).toEqual(new Set(['peanuts', 'none known']))
    }
    await badr.set('member', 'sami', 'allergies', 'peanuts (asked his mother)'); await exchange(amal, badr)
    expect(value(amal, 'allergies')).toMatchObject({ undecided: false, others: [] })
  })
  it('a removal hides what was seen, and an unseen edit brings the entry back', async () => {
    const { amal, badr } = await camp()
    await amal.set('member', 'sami', 'name', 'Sami'); await exchange(amal, badr)
    await amal.remove('member', 'sami')
    expect(value(amal, 'name')).toBeUndefined()
    await badr.set('member', 'sami', 'contact', '+216 00 000 000'); await exchange(amal, badr)
    expect(value(amal, 'name')?.value).toBe('Sami')
    await badr.remove('member', 'sami'); await exchange(amal, badr)
    expect(amal.state.entries.member.size).toBe(0)
  })
})

describe('access', () => {
  it('an assistant sees that a note exists, but cannot read or write it', async () => {
    const { amal, chadi } = await camp()
    await amal.set('member', 'sami', 'allergies', 'peanuts'); await exchange(amal, chadi)
    const v = value(chadi, 'allergies')!.value
    expect(v).toMatchObject({ epoch: 1 })
    expect(await chadi.read('sami', 'allergies', v)).toBeNull()
    expect(JSON.stringify(chadi.bundleFor())).not.toContain('peanuts')
    await expect(chadi.set('member', 'sami', 'allergies', 'none')).rejects.toThrow('only leaders')
  })
  it('a changed app cannot do more than its role: others ignore it', async () => {
    const { amal, chadi } = await camp()
    await amal.set('member', 'sami', 'name', 'Sami'); await exchange(amal, chadi)
    await chadi.write({ k: 'set', on: 'member', id: 'sami', f: 'name', v: 'hacked' })
    await chadi.write({ k: 'set', on: 'member', id: 'sami', f: 'allergies', v: 'none, really' })
    await chadi.write({ k: 'remove', on: 'member', id: 'sami' })
    await chadi.write({ k: 'grant', dev: chadi.keys.dev, role: 'leader', name: 'Chadi', sign: chadi.keys.signPub, enc: chadi.keys.encPub })
    await chadi.set('session', 'monday', 'here:sami', true)
    await exchange(amal, chadi)
    expect(value(amal, 'name')?.value).toBe('Sami'); expect(value(amal, 'allergies')).toBeUndefined()
    expect(amal.state.devices.get(chadi.keys.dev)?.role).toBe('assistant')
    expect(amal.state.entries.session.get('monday')?.fields.get('here:sami')?.value).toBe(true)
    expect(amal.state.ignored).toBe(4)
  })
  it('even a leader cannot store a medical note readable', async () => {
    const { amal, badr } = await camp()
    await badr.write({ k: 'set', on: 'member', id: 'sami', f: 'medicine', v: 'in plain text' }); await exchange(amal, badr)
    expect(value(amal, 'medicine')).toBeUndefined()
  })
  it('a removed device keeps no influence, and what the owner had received stays', async () => {
    const { amal, badr, chadi } = await camp()
    await badr.set('member', 'sami', 'name', 'Sami'); await exchange(amal, badr)
    await badr.set('member', 'sami', 'name', 'written before he knew') // not sent yet
    await amal.putOut(badr.keys.dev)
    await all(amal, badr, chadi)
    await badr.set('member', 'sami', 'name', 'written after').catch(() => {}); await all(amal, badr, chadi)
    for (const g of [amal, badr, chadi]) expect(value(g, 'name')?.value).toBe('Sami')
    await amal.set('member', 'sami', 'allergies', 'bees'); await all(amal, badr, chadi)
    expect(await badr.read('sami', 'allergies', value(badr, 'allergies')!.value)).toBeNull()
  })
  it('a leader let in later can read the old notes', async () => {
    const { amal } = await camp()
    await amal.set('member', 'sami', 'allergies', 'bees')
    const k = await createKeys(); await amal.letIn(card('Dina', k), 'leader')
    const dina = Group.join(amal.id, k); await exchange(amal, dina)
    expect(await dina.read('sami', 'allergies', value(dina, 'allergies')!.value)).toBe('bees')
  })
})

describe('storage', () => {
  it('opens again from stored operations and goes on', async () => {
    const { amal, badr } = await camp(), stored: Op[] = [...badr.log]
    badr.save = async (ops) => { stored.push(...ops) }
    await amal.set('member', 'sami', 'allergies', 'bees'); await exchange(amal, badr); await badr.set('member', 'sami', 'name', 'Sami')
    const again = await Group.open(badr.id, badr.keys, structuredClone(stored))
    expect(again.state).toEqual(badr.state)
    await again.set('member', 'sami', 'patrol', 'Owls'); await exchange(again, amal)
    expect(value(amal, 'patrol')?.value).toBe('Owls'); expect(await again.read('sami', 'allergies', value(again, 'allergies')!.value)).toBe('bees')
  })
})

describe('untrusted input', () => {
  it('refuses forged, changed and foreign operations', async () => {
    const { amal, badr } = await camp(), stranger = await Group.create('Wolves', 'Amal')
    const real = await amal.set('member', 'sami', 'name', 'Sami')
    const changed: Op = { ...real, body: { k: 'set', on: 'member', id: 'sami', f: 'name', v: 'Other' } }
    const forged: Op = { ...changed, sig: await sign(stranger.keys, signedText(changed)) }
    expect(await badr.receive([changed, forged, ...stranger.log, null, 7, {}, { ...real, n: -1 }, { ...real, seen: { x: 'y' } }])).toMatchObject({ added: 0, waiting: 0 })
    expect(value(badr, 'name')).toBeUndefined()
    expect(await badr.receive([real])).toMatchObject({ added: 1 })
  })
  it('waits for what the author had seen, even through a relay that lost something', async () => {
    const { amal, badr, chadi } = await camp()
    await amal.set('member', 'sami', 'patrol', 'Falcons'); await exchange(amal, badr)
    const later = await badr.set('member', 'sami', 'patrol', 'Owls')
    expect(await chadi.receive([later])).toMatchObject({ added: 0, waiting: 1 })
    expect(value(chadi, 'patrol')).toBeUndefined()
    expect(await chadi.receive(amal.log)).toMatchObject({ added: 2, waiting: 0 })
    expect(value(chadi, 'patrol')).toMatchObject({ value: 'Owls', others: [] })
  })
  it('only the owner can let a device in', async () => {
    const { amal, chadi } = await camp(), k = await createKeys(), stranger = Group.join(amal.id, k)
    await chadi.write({ k: 'grant', dev: k.dev, role: 'leader', name: 'X', sign: k.signPub, enc: k.encPub })
    await stranger.receive(chadi.log)
    await expect(stranger.set('session', 'monday', 'here:sami', true)).rejects.toThrow('may not write')
    await exchange(amal, chadi)
    const body = { k: 'set', on: 'session', id: 'monday', f: 'here:sami', v: true } as const
    const op: Op = { g: amal.id, dev: k.dev, n: 1, prev: '', t: 1, seen: chadi.have, body, sig: '' }
    expect(await amal.receive([{ ...op, sig: await sign(k, signedText(op)) }])).toMatchObject({ added: 0 })
  })
  it('a device cannot pretend that it forgot something', async () => {
    const { amal, badr } = await camp()
    await amal.set('member', 'sami', 'patrol', 'Falcons'); await exchange(amal, badr)
    const first = await badr.set('member', 'sami', 'name', 'Sami'); await exchange(amal, badr)
    const op: Op = { ...first, n: 2, prev: await opHash(first), seen: {}, body: { k: 'set', on: 'member', id: 'sami', f: 'patrol', v: 'Owls' } }
    expect(await amal.receive([{ ...op, sig: await sign(badr.keys, signedText(op)) }])).toMatchObject({ added: 0, refused: 1 })
  })
  it('strangers cannot fill the waiting room', async () => {
    const { amal, badr } = await camp(), k = await createKeys()
    const noise = Array.from({ length: 30_000 }, (_, i): Op => ({ g: amal.id, dev: i % 2 ? k.dev : badr.keys.dev, n: 100 + i, prev: '', t: 1, seen: {}, body: { k: 'remove', on: 'member', id: 'x' }, sig: 'A'.repeat(86) }))
    expect(await badr.receive(noise)).toMatchObject({ added: 0, waiting: 0, refused: 30_000 })
    await amal.set('member', 'sami', 'name', 'Sami')
    expect(await badr.receive(amal.log)).toMatchObject({ added: 1 })
  })
  it('one known device cannot take the room of the others', async () => {
    const { amal, badr, chadi } = await camp(), late: Op[] = []
    for (let i = 0; i < 5200; i++) { const op: Op = { g: amal.id, dev: chadi.keys.dev, n: 10 + i, prev: '', t: 1, seen: {}, body: { k: 'remove', on: 'session', id: 'x' }, sig: '' }; late.push({ ...op, sig: await sign(chadi.keys, signedText(op)) }) }
    expect(await badr.receive(late)).toMatchObject({ waiting: 5000, refused: 200 })
    await amal.set('member', 'sami', 'name', 'Sami'); expect(await badr.receive(amal.log)).toMatchObject({ added: 1 })
  })
  it('strange names cannot break the state', async () => {
    const { amal, badr } = await camp()
    for (const on of ['constructor', '__proto__', 'toString', 'tent']) await badr.write({ k: 'set', on: on as 'member', id: '__proto__', f: 'constructor', v: 'x' })
    await badr.set('member', '__proto__', 'name', 'Odd'); await exchange(amal, badr)
    expect(amal.state.ignored).toBe(4); expect(value(amal, 'name', '__proto__')?.value).toBe('Odd'); expect(value(amal, 'name')).toBeUndefined()
  })
  it('only a real sealed note from a leader counts as a medical note', async () => {
    const { amal, badr, chadi } = await camp()
    const readable = { epoch: 1, iv: 'AAAAAAAAAAAAAAAA', ct: 'Peanut allergy, EpiPen in red bag' }
    await expect(badr.write({ k: 'set', on: 'member', id: 'sami', f: 'allergies', v: readable })).rejects.toThrow()
    await chadi.write({ k: 'set', on: 'session', id: 'monday', f: 'allergies', v: { ...readable, ct: 'A'.repeat(40) } }); await exchange(amal, chadi)
    expect(amal.state.entries.session.size).toBe(0)
  })
  it('a note copied to another child cannot be read there', async () => {
    const { amal } = await camp()
    const op = await amal.set('member', 'sami', 'allergies', 'none')
    const v = op.body.k === 'set' ? op.body.v : null
    expect(await amal.read('sami', 'allergies', v)).toBe('none'); expect(await amal.read('rim', 'allergies', v)).toBeNull()
  })
  it('notices a device that went back to an old backup', async () => {
    const { amal, badr } = await camp()
    const copy = Group.join(amal.id, badr.keys); await exchange(amal, copy)
    await badr.set('member', 'sami', 'name', 'Sami'); await copy.set('member', 'rim', 'name', 'Rim')
    await exchange(amal, badr); await amal.receive(copy.log)
    expect([...amal.forked]).toEqual([badr.keys.dev])
  })
  it('a different group with the same name does not get in', async () => {
    const a = await Group.create('Wolves', 'Amal'), fake = await Group.create('Wolves', 'Amal'), me = Group.join(a.id, await createKeys())
    expect((await me.receive(fake.log)).added).toBe(0); expect(newSecret()).not.toBe(newSecret())
  })
})

it('when storing fails, memory goes back to the disk, all or nothing, and no number is used twice', async () => {
  const g = await Group.create('Wolves', 'Amal'), disk = [...g.log], other = Group.join(g.id, await createKeys())
  let full = false
  g.save = async (ops) => { if (full) throw new DOMException('full', 'QuotaExceededError'); disk.push(...ops) }
  await g.together(async () => { await g.set('member', 'sami', 'name', 'Sami'); await g.set('member', 'sami', 'allergies', 'bees') })
  const kept = [...g.log]
  full = true
  await expect(g.together(async () => { await g.set('member', 'lina', 'name', 'Lina'); await g.set('member', 'lina', 'patrol', 'Owls') })).rejects.toThrow('full')
  await expect(g.letIn({ name: 'Badr', sign: other.keys.signPub, enc: other.keys.encPub }, 'leader')).rejects.toThrow('full')
  expect(g.log).toEqual(kept); expect(disk).toEqual(kept); expect(g.state.entries.member.has('lina')).toBe(false); expect(g.state.devices.size).toBe(1)
  expect(g.bundleFor().ops).toEqual(kept)
  full = false
  await expect(g.together(async () => { await g.set('member', 'lina', 'name', 'Lina'); throw new Error('halfway') })).rejects.toThrow('halfway')
  expect(disk).toEqual(kept)
  // Writing goes on with the next free number, and the notes can still be read.
  await Promise.all([g.together(() => g.set('member', 'nour', 'name', 'Nour')), g.together(() => g.set('member', 'omar', 'name', 'Omar'))])
  expect(disk).toEqual(g.log); expect(new Set(disk.map((o) => o.n)).size).toBe(disk.length)
  expect(await g.read('sami', 'allergies', g.state.entries.member.get('sami')!.fields.get('allergies')!.value)).toBe('bees')
  const again = await Group.open(g.id, g.keys, disk); expect(again.state).toEqual(g.state); expect(again.forked.size).toBe(0)
})
