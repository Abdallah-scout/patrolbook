# The solar planner

The question of a camp: which panel and which battery keep phones and lamps running, without the mains?

## Sun
The app carries monthly averages (2014 to 2023) for the main town of Tunisia's 24 governorates: sun on flat ground and the
share of it that comes from the whole sky. They come from [PVGIS](https://re.jrc.ec.europa.eu/pvg_tools/en/), Photovoltaic
Geographic Information System of the European Commission Joint Research Centre; `scripts/fetch-sun.mjs` downloads them
again. 4 kB, so the planner works offline.

The sun on a leaning panel is calculated in the app ([`src/solar/sun.ts`](../src/solar/sun.ts)) with the formula of Liu and
Jordan: direct light changes with the angle, light from the sky and from the ground with the part of each the panel sees.
Only panels facing south, without shade.

**Check against PVGIS's own values for leaning panels**, 4 towns, 4 angles, 12 months: always 1 to 6 % lower, 3.5 % on
average. PVGIS uses a finer sky model that makes the region around the sun brighter. Too low is the safe side here.
`tests/solar.test.ts` holds this range.

## Size
    panel   = use per day / (sun x 0.6) x 1.25
    battery = use per day x 2 nights from June to September, x 3 in other months

0.6 is what reaches the lamps of 1 W of rated panel: heat, dust, cables, a simple charger, the battery's own loss. This
number is an assumption. For the battery to buy, lithium may be used to 90 % and lead to 50 %, also an assumption.

## Why not the usual rule
The usual rule is average sun and one night of battery. `scripts/check-sizing.mjs` plays camps against ten years of hourly
sun and air temperature from PVGIS, in Bizerte, Jendouba, Gafsa and Tataouine: arrive at noon with a full battery, use all
power between 18:00 and midnight, start on every day of those years.

| Camps with at least one dark evening | 3 days | 7 days | 14 days |
|---|---|---|---|
| Average sun, 1 night of battery | 48.3 % | 78.8 % | 94.9 % |
| 25 % more panel, 1 night | 22.9 % | 47.9 % | 69.7 % |
| 25 % more panel, 2 nights | 0.9 % | 5.1 % | 11.7 % |
| **The planner** (2 or 3 nights) | **0.0 %** | **0.5 %** | **2.2 %** |
| The planner, worst month and town | 0.0 % | 3.0 % | 9.7 % |

About 14,600 camps per length. They overlap, so they are not 14,600 independent tests.

## Limits
- This is a simulation with the assumptions above, not a measurement at a real camp.
- The simulation uses panel angles of 0, 30 or 60 degrees, the nearest to the planner's.
- Shade, a dirty panel, an old battery or heavy use at noon are not in it.
- Places in Tunisia only.
