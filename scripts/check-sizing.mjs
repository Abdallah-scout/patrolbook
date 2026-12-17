// Plays thousands of camps against ten years of real hourly sun: how often do the lamps go out with the planner's sizes?
// node scripts/fetch-sun.mjs hourly DIR && node scripts/check-sizing.mjs DIR
import { readFileSync } from 'node:fs'
import { size, bestTilt } from '../src/solar/sun.ts'
const places = JSON.parse(readFileSync('src/solar/places.json', 'utf8')), dir = process.argv[2], WH = 100
const read = (p, a) => readFileSync(`${dir}/${p}-${a}.csv`, 'utf8').split(/\r?\n/).filter((l) => /^\d{8}:/.test(l)).map((l) => { const [t, g, , air] = l.split(','); return { month: +t.slice(4, 6) - 1, hour: (+t.slice(9, 11) + 1) % 24, g: +g, air: +air } })
/** Panel output per rated watt: hot panels give less (0.4 % per °C); 25 % is lost to dust, cables and a simple charger. */
const output = (h) => (h.g / 1000) * (1 - 0.004 * Math.max(-10, h.air + h.g / 32 - 25)) * 0.75
function camps(hours, month, days, sizeOf) {
  let dark = 0, all = 0
  for (let i = 0; i + days * 24 < hours.length; i++) {
    if (hours[i].hour !== 12 || hours[i].month !== month) continue // arrive at noon, battery full, all power used from 18:00 to midnight
    let left = sizeOf.battery, short = false
    for (let k = i; k < i + days * 24 && !short; k++) { const h = hours[k], use = h.hour >= 18 ? WH / 6 : 0; left = Math.min(sizeOf.battery, left + sizeOf.panel * output(h) * 0.9) - use; short = left < -1e-9 }
    all++; if (short) dark++
  }
  return [dark, all]
}
const near = (t) => [0, 30, 60].reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a)), pct = (x) => (100 * x).toFixed(1).padStart(5)
const PLACES = ['Bizerte', 'Jendouba', 'Gafsa', 'Tataouine'], data = {}; for (const p of PLACES) for (const a of [0, 30, 60]) data[`${p}-${a}`] = read(p, a)
for (const days of [3, 7, 14]) { console.log(`\nCamps of ${days} days: % with at least one dark evening (all months | worst month and place | June to September)`)
  for (const flat of [false, true]) {
    let dark = 0, all = 0, worst = [0]
    for (const p of PLACES) for (let m = 0; m < 12; m++) { const tilt = flat ? 0 : near(bestTilt(places[p], m)), [d, n] = camps(data[`${p}-${tilt}`], m, days, size(places[p], m, WH, { tilt })); dark += d; all += n; if (d / n > worst[0]) worst = [d / n, p, m + 1] }
    console.log(`the planner${flat ? ', panel flat' : ''}: ${dark} of ${all} = ${pct(dark / all)} %, worst ${pct(worst[0])} % (${worst[1]}, month ${worst[2]})`)
  }
  for (const margin of [1, 1.25, 1.5, 2]) console.log(`panel x${margin}  ` + [1, 1.5, 2, 3].map((nights) => {
    let dark = 0, all = 0, worst = 0, sd = 0, sa = 0
    for (const p of PLACES) for (let m = 0; m < 12; m++) {
      const tilt = near(bestTilt(places[p], m)), [d, n] = camps(data[`${p}-${tilt}`], m, days, size(places[p], m, WH, { tilt, margin, nights }))
      dark += d; all += n; worst = Math.max(worst, d / n); if (m >= 5 && m <= 8) { sd += d; sa += n }
    }
    return `${nights} nights: ${pct(dark / all)} |${pct(worst)} |${pct(sd / sa)}`
  }).join('   '))
}
