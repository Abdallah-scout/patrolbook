import { readFileSync, readdirSync } from 'node:fs'
import { expect, it } from 'vitest'
import { fr } from '../src/app/fr'

it('every text has a French version with the same blanks', () => {
  const code = readdirSync('src/app').filter((f) => /\.tsx?$/.test(f) && f !== 'fr.ts').map((f) => readFileSync(`src/app/${f}`, 'utf8')).join('\n')
  // t('...'), t(a ? 'x' : 'y', ...) and the labels that are passed on by name
  const keys = new Set([...code.matchAll(/\bt\((?:[^'()]*\? )?'((?:[^'\\]|\\.)*)'(?: : '((?:[^'\\]|\\.)*)')?/g)].flatMap((m) => [m[1], m[2]]).filter((k) => k !== undefined).map((k) => k.replaceAll("\\'", "'")))
  for (const k of ['Headcount', 'Children', 'Programme', 'Exchange', 'Allergies', 'Medicine', 'Emergency contact', 'leader', 'assistant', 'Phone', 'Lamp', 'Speaker', 'Laptop']) keys.add(k)
  const blanks = (s: string) => [...s.matchAll(/\{\d\}/g)].map((m) => m[0]).sort().join()
  expect(keys.size).toBeGreaterThan(100)
  expect([...keys].filter((k) => !fr[k])).toEqual([])
  expect(Object.keys(fr).filter((k) => !keys.has(k))).toEqual([])
  expect(Object.entries(fr).filter(([k, v]) => blanks(k) !== blanks(v))).toEqual([])
})
