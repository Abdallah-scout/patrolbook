// How much sun falls on a panel that leans towards the south, and how large panel and battery must be for a camp.
// docs/SOLAR.md explains the formulas, the assumptions and how far the results are from PVGIS.
export interface Place { lat: number; /** kWh per m² and day on flat ground, by month */ flat: number[]; /** the part that comes from the whole sky, not straight from the sun */ diffuse: number[] }
const { sin, cos, tan, acos, PI } = Math, rad = PI / 180
/** The day whose sun path is closest to the average of its month (Klein 1977). */
const DAY = [17, 47, 75, 105, 135, 162, 198, 228, 258, 288, 318, 344]
const GROUND = 0.2 // share of the light that ordinary ground throws back

/** kWh per m² and day on a panel leaning `tilt` degrees to the south, after Liu and Jordan (1963). Northern half of the earth only. */
export function tilted(p: Place, month: number, tilt: number): number {
  const lat = p.lat * rad, b = tilt * rad, sun = 23.45 * rad * sin((2 * PI * (284 + DAY[month]!)) / 365)
  const set = acos(-tan(lat) * tan(sun)), onPanel = Math.min(set, acos(-tan(lat - b) * tan(sun)))
  const direct = (cos(lat - b) * cos(sun) * sin(onPanel) + onPanel * sin(lat - b) * sin(sun)) / (cos(lat) * cos(sun) * sin(set) + set * sin(lat) * sin(sun))
  const all = p.flat[month]!, sky = p.diffuse[month]!
  return all * ((1 - sky) * direct + (sky * (1 + cos(b))) / 2 + (GROUND * (1 - cos(b))) / 2)
}
export function bestTilt(p: Place, month: number): number {
  let best = 0
  for (let a = 5; a <= 75; a += 5) if (tilted(p, month, a) > tilted(p, month, best)) best = a
  return best
}

/** Of the panel's rated output, what reaches the lamps: heat, dust, cables, a simple charger, the battery's own loss. */
export const REACHES = 0.6
export interface Size { /** kWh/m² a day, the same number as hours of full sun */ sun: number; tilt: number; panel: number; battery: number; nights: number }
/** Chosen with scripts/check-sizing.mjs, not by a rule of thumb. */
const MARGIN = 1.25, nightsIn = (month: number) => (month >= 5 && month <= 8 ? 2 : 3)
export function size(p: Place, month: number, wh: number, opts: { tilt?: number; margin?: number; nights?: number } = {}): Size {
  const tilt = opts.tilt ?? bestTilt(p, month), sun = tilted(p, month, tilt), nights = opts.nights ?? nightsIn(month)
  return { sun, tilt, nights, panel: (wh / (sun * REACHES)) * (opts.margin ?? MARGIN), battery: wh * nights }
}
