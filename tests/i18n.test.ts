import { readFileSync, readdirSync } from 'node:fs'
import { expect, it } from 'vitest'
import { ar } from '../src/app/ar'
import { phones } from '../src/app/data'
import { fr } from '../src/app/fr'

it.each([['French', fr], ['Arabic', ar]])('every text has a %s version with the same blanks', (_, texts) => {
  const code = readdirSync('src/app').filter((f) => /\.tsx?$/.test(f) && !['fr.ts', 'ar.ts'].includes(f)).map((f) => readFileSync(`src/app/${f}`, 'utf8')).join('\n')
  // t('...'), t(a ? 'x' : 'y', ...) and the labels that are passed on by name
  const keys = new Set([...code.matchAll(/\bt\((?:[^'()]*\? )?'((?:[^'\\]|\\.)*)'(?: : '((?:[^'\\]|\\.)*)')?/g)].flatMap((m) => [m[1], m[2]]).filter((k) => k !== undefined).map((k) => k.replaceAll("\\'", "'")))
  for (const k of ['Headcount', 'Children', 'Programme', 'Exchange', 'Allergies', 'Medicine', 'Emergency contact', 'leader', 'assistant', 'Phone', 'Lamp', 'Speaker', 'Laptop']) keys.add(k)
  const blanks = (s: string) => [...s.matchAll(/\{\d\}/g)].map((m) => m[0]).sort().join()
  expect(keys.size).toBeGreaterThan(100)
  expect([...keys].filter((k) => !texts[k])).toEqual([])
  expect(Object.keys(texts).filter((k) => !keys.has(k))).toEqual([])
  expect(Object.entries(texts).filter(([k, v]) => blanks(k) !== blanks(v))).toEqual([])
})
it('finds phone numbers in a note, and nothing else', () => {
  expect(phones('Mother, +216 22 333 444 or 98-765-432')).toEqual(['+216 22 333 444', '98-765-432'])
  expect(phones('الأم، ٢٢ ٣٣٣ ٤٤٤')).toEqual(['22 333 444'])
  expect(phones('2 pills at 8:00 and 20:00, since 2024, room 1234567')).toEqual([])
})
