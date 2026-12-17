// English is the key. A text without a translation is shown in English; tests/i18n.test.ts lists what is missing.
import { ar } from './ar'
import { fr } from './fr'
export const LANGS = { en: 'English', fr: 'Français', ar: 'العربية' } as const
export type Lang = keyof typeof LANGS
const known = (l: string | null | undefined): l is Lang => !!l && Object.hasOwn(LANGS, l)
const saved = localStorage.getItem('patrolbook-lang'), device = navigator.language.split('-')[0]
export const lang: Lang = known(saved) ? saved : known(device) ? device : 'en'
export const dir = lang === 'ar' ? 'rtl' : 'ltr'
export function setLang(l: Lang) { localStorage.setItem('patrolbook-lang', l); location.reload() }
const TEXTS: Record<Lang, Record<string, string> | null> = { en: null, fr, ar }
/** A name written the other way round gets its own direction, or it would pull the marks around it to the wrong side. */
const own = (v: string | number) => (typeof v === 'string' && (dir === 'rtl' ? /[A-Za-zÀ-ɏ]/ : /[֐-ࣿ]/).test(v) ? `⁨${v}⁩` : String(v))
export function t(text: string, ...values: (string | number)[]) {
  let found = TEXTS[lang]?.[text] ?? text
  // In French these marks stay on the line of the word before them.
  if (lang === 'fr') found = found.replace(/ (?=[:?!;»])|(?<=«) /g, ' ')
  return found.replace(/\{(\d)\}/g, (_, i: string) => own(values[+i]!))
}
// British English writes 14:00 and American 2:00 PM: follow the device when it agrees with the language. In Arabic the
// month names are those of the device's country, else Tunisia's, and always the digits 0 to 9, like the rest of the app.
const place = (device === lang ? navigator.language : lang === 'ar' ? 'ar-TN' : lang) + (lang === 'ar' ? '-u-nu-latn' : '')
export const clock = (d: number | string) => new Date(d).toLocaleTimeString(place, { hour: '2-digit', minute: '2-digit', ...(lang === 'ar' && { hourCycle: 'h23' }) })
export const monthName = (m: number) => new Date(2025, m, 15).toLocaleDateString(place, { month: 'long' })
export const day = (d: number | string) => new Date(d).toLocaleDateString(place, { weekday: 'long', day: 'numeric', month: 'long' })
// Tunisia writes 1.050 for a thousand and fifty, too easy to read as one: no mark at all in Arabic.
export const whole = (x: number) => Math.round(x).toLocaleString(place, { useGrouping: lang !== 'ar' })
export const tenths = (x: number) => x.toLocaleString(place, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
