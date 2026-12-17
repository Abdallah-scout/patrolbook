// The promise the whole app rests on: whoever has the same operations sees the same thing, however they travelled.
import * as fc from 'fast-check'
import { expect, it } from 'vitest'
import { createKeys, type Keys } from '../src/core/crypto'
import { Group } from '../src/core/group'
import { materialise } from '../src/core/state'
import { plain } from './plain'

const N = 4
const step = fc.oneof(
  { weight: 5, arbitrary: fc.record({ do: fc.constant('set' as const), who: fc.nat(N - 1), id: fc.constantFrom('sami', 'rim'), f: fc.constantFrom('name', 'patrol', 'allergies'), v: fc.constantFrom('a', 'b', 'c'), t: fc.nat(50) }) },
  { weight: 2, arbitrary: fc.record({ do: fc.constant('here' as const), who: fc.nat(N - 1), id: fc.constantFrom('sami', 'rim'), v: fc.boolean(), t: fc.nat(50) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant('remove' as const), who: fc.nat(N - 1), id: fc.constantFrom('sami', 'rim') }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant('role' as const), who: fc.integer({ min: 1, max: N - 1 }), to: fc.constantFrom('leader' as const, 'assistant' as const, null) }) },
  // A partial delivery: some operations get lost, some come twice, in any order.
  { weight: 5, arbitrary: fc.record({ do: fc.constant('send' as const), who: fc.nat(N - 1), to: fc.nat(N - 1), keep: fc.double({ min: 0.2, max: 1, noNaN: true }), seed: fc.nat() }) },
)
const random = (seed: number) => () => ((seed = (seed * 16807 + 11) % 2147483647) / 2147483647)
const shuffled = <T,>(xs: readonly T[], r: () => number) => xs.map((x) => [r(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x)

it('every device ends with the same state after any edits and any deliveries', async () => {
  const people: Keys[] = await Promise.all(Array.from({ length: N }, () => createKeys()))
  await fc.assert(fc.asyncProperty(fc.array(step, { minLength: 5, maxLength: 40 }), async (steps) => {
    let clock = 0
    const owner = await Group.create('Wolves', 'Amal', { keys: people[0], now: () => clock })
    for (const k of people.slice(1)) await owner.letIn({ name: 'x', sign: k.signPub, enc: k.encPub }, 'leader')
    const gs = [owner, ...people.slice(1).map((k) => Group.join(owner.id, k, () => clock))]
    for (const g of gs.slice(1)) await g.receive(owner.log)

    for (const s of steps) {
      const g = gs[s.who]!
      if (s.do === 'send') {
        const r = random(s.seed), ops = g.log.filter(() => r() < s.keep)
        await gs[s.to]!.receive(shuffled([...ops, ...ops.filter(() => r() < 0.3)], r))
      } else if (s.do === 'role') {
        if (s.to) await owner.letIn({ name: 'x', sign: people[s.who]!.signPub, enc: people[s.who]!.encPub }, s.to)
        else await owner.putOut(people[s.who]!.dev)
      } else {
        if (s.do !== 'remove') clock = s.t
        if (s.do === 'set') await g.set('member', s.id, s.f, s.v).catch(() => {})
        if (s.do === 'here') await g.set('session', 'monday', `here:${s.id}`, s.v)
        if (s.do === 'remove') await g.remove('member', s.id)
      }
    }
    // A last round over a chain of relays, shuffled: 0 to 1 to 2 to 3 and back.
    const r = random(steps.length)
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 2], [2, 1], [1, 0], [0, 1], [1, 2], [2, 3]] as const) await gs[b]!.receive(shuffled(gs[a]!.log, r))

    const want = plain(owner.state)
    for (const g of gs) { expect(g.log.length).toBe(owner.log.length); expect(plain(g.state)).toEqual(want); expect(g.forked.size).toBe(0) }
    // The state really is a function of the set: replaying one log in another valid order changes nothing.
    const fresh = Group.join(owner.id, people[0]!); await fresh.receive(shuffled(owner.log, r))
    expect(plain(materialise(fresh.log))).toEqual(want)
  }), { numRuns: 150 })
}, 300_000)

it('no write is lost without a trace: every value is shown, kept beside it, or was replaced by someone who saw it', async () => {
  const people = await Promise.all(Array.from({ length: 3 }, () => createKeys()))
  await fc.assert(fc.asyncProperty(fc.array(fc.record({ who: fc.nat(2), t: fc.nat(9), sync: fc.boolean() }), { minLength: 2, maxLength: 15 }), async (writes) => {
    let clock = 0
    const a = await Group.create('W', 'A', { keys: people[0], now: () => clock })
    for (const k of people.slice(1)) await a.letIn({ name: 'x', sign: k.signPub, enc: k.encPub }, 'leader')
    const gs = [a, ...people.slice(1).map((k) => Group.join(a.id, k, () => clock))]
    for (const g of gs) await g.receive(a.log)
    const replaced = new Set<string>(), everything: string[] = []
    for (const [i, w] of writes.entries()) {
      const g = gs[w.who]!, f = g.state.entries.member.get('sami')?.fields.get('allergies')
      for (const v of f ? [f, ...f.others] : []) replaced.add(v.op)
      clock = w.t
      const op = await g.set('member', 'sami', 'allergies', `note ${i}`); everything.push(`${op.dev}:${op.n}`)
      if (w.sync) await gs[(w.who + 1) % 3]!.receive(g.log)
    }
    for (let i = 0; i < 4; i++) await gs[(i + 1) % 3]!.receive(gs[i % 3]!.log)
    const f = gs[1]!.state.entries.member.get('sami')!.fields.get('allergies')!
    expect(new Set([f, ...f.others].map((v) => v.op))).toEqual(new Set(everything.filter((o) => !replaced.has(o))))
  }), { numRuns: 100 })
}, 300_000)
