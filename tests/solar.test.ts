import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { bestTilt, tilted, type Place } from '../src/solar/sun'
const json = <T,>(f: string) => JSON.parse(readFileSync(f, 'utf8')) as T
const places = json<Record<string, Place>>('src/solar/places.json'), pvgis = json<Record<string, Record<string, number[]>>>('tests/pvgis-tilted.json')

it('the sun on a leaning panel agrees with PVGIS', () => {
  const off: number[] = []
  for (const [name, byTilt] of Object.entries(pvgis)) for (const [tilt, months] of Object.entries(byTilt)) months.forEach((want, m) => { off.push(tilted(places[name]!, m, +tilt) / want - 1) })
  expect(off).toHaveLength(192); expect(Math.min(...off)).toBeGreaterThan(-0.07); expect(Math.max(...off)).toBeLessThan(0.01) // always a little low, never high
})
it('steep in winter, nearly flat in summer', () => {
  for (const p of Object.values(places)) { expect(bestTilt(p, 11)).toBeGreaterThanOrEqual(50); expect(bestTilt(p, 5)).toBeLessThanOrEqual(10); expect(tilted(p, 3, 0)).toBeCloseTo(p.flat[3]!, 10) }
})
