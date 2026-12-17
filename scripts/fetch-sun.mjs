// Downloads the sun data from PVGIS (European Commission, Joint Research Centre).
// node scripts/fetch-sun.mjs            writes src/solar/places.json and tests/pvgis-tilted.json
// node scripts/fetch-sun.mjs hourly DIR writes the ten-year hourly files that scripts/check-sizing.mjs reads
import { existsSync, writeFileSync } from 'node:fs'
const API = 'https://re.jrc.ec.europa.eu/api/v5_3/', FROM = 2014, TO = 2023
// The main town of each governorate, rounded to about a kilometre.
const PLACES = { Ariana: [36.86, 10.19], Béja: [36.73, 9.18], 'Ben Arous': [36.75, 10.22], Bizerte: [37.27, 9.87], Gabès: [33.88, 10.1], Gafsa: [34.43, 8.78], Jendouba: [36.5, 8.78], Kairouan: [35.68, 10.1], Kasserine: [35.17, 8.83], Kebili: [33.7, 8.97], 'Le Kef': [36.17, 8.7], Mahdia: [35.5, 11.06], Manouba: [36.81, 10.1], Médenine: [33.35, 10.5], Monastir: [35.77, 10.82], Nabeul: [36.45, 10.73], Sfax: [34.74, 10.76], 'Sidi Bouzid': [35.04, 9.48], Siliana: [36.08, 9.37], Sousse: [35.83, 10.63], Tataouine: [32.93, 10.45], Tozeur: [33.92, 8.13], Tunis: [36.8, 10.18], Zaghouan: [36.4, 10.14] }
export const CHECKED = ['Bizerte', 'Jendouba', 'Gafsa', 'Tataouine']
async function get(path) {
  for (let i = 0; ; i++) try { const r = await fetch(API + path); if (!r.ok) throw Error(`${r.status} ${await r.text()}`); return await r.text() } catch (e) { if (i > 5) throw e; await new Promise((ok) => setTimeout(ok, 2000 * (i + 1))) }
}
const DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
async function months([lat, lon], angle) {
  const all = JSON.parse(await get(`MRcalc?lat=${lat}&lon=${lon}&horirrad=1&d2g=1&selectrad=1&angle=${angle}&startyear=${FROM}&endyear=${TO}&outputformat=json`)).outputs.monthly
  const mean = (f, m) => { const v = all.filter((r) => r.month === m + 1).map(f); return v.reduce((a, b) => a + b, 0) / v.length }
  const round = (x, n) => +x.toFixed(n)
  return { flat: DAYS.map((d, m) => round(mean((r) => r['H(h)_m'], m) / d, 2)), diffuse: DAYS.map((d, m) => round(mean((r) => r.Kd * r['H(h)_m'], m) / mean((r) => r['H(h)_m'], m), 2)), tilted: DAYS.map((d, m) => round(mean((r) => r['H(i)_m'], m) / d, 2)) }
}
if (process.argv[2] === 'hourly') {
  for (const p of CHECKED) for (const angle of [0, 30, 60]) {
    const file = `${process.argv[3]}/${p}-${angle}.csv`; if (existsSync(file)) continue
    const [lat, lon] = PLACES[p]; writeFileSync(file, await get(`seriescalc?lat=${lat}&lon=${lon}&angle=${angle}&aspect=0&startyear=${FROM}&endyear=${TO}&outputformat=csv`)); console.log(file)
  }
} else {
  const out = {}, tilted = {}
  for (const [name, at] of Object.entries(PLACES)) { const { flat, diffuse } = await months(at, 30); out[name] = { lat: at[0], flat, diffuse }; console.log(name) }
  for (const p of CHECKED) for (const angle of [15, 30, 45, 60]) (tilted[p] ??= {})[angle] = (await months(PLACES[p], angle)).tilted
  const lines = (o) => '{\n' + Object.entries(o).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n}\n'
  writeFileSync('src/solar/places.json', lines(out)); writeFileSync('tests/pvgis-tilted.json', lines(tilted))
}
