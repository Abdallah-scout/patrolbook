// English is the key. A text without a translation is shown in English; tests/i18n.test.ts lists what is missing.
import { fr } from './fr'
const saved = localStorage.getItem('patrolbook-lang')
export const lang: 'en' | 'fr' = saved === 'en' || saved === 'fr' ? saved : navigator.language.startsWith('fr') ? 'fr' : 'en'
export function setLang(l: 'en' | 'fr') { localStorage.setItem('patrolbook-lang', l); location.reload() }
export function t(text: string, ...values: (string | number)[]) {
  // In French these marks stay on the line of the word before them.
  const found = lang === 'fr' ? fr[text]?.replace(/ (?=[:?!;»])|(?<=«) /g, '\u00a0') : undefined
  return (found ?? text).replace(/\{(\d)\}/g, (_, i: string) => String(values[+i]))
}
// British English writes 14:00 and American 2:00 PM: follow the device when it agrees with the language.
const place = navigator.language.startsWith(lang) ? navigator.language : lang
export const clock = (d: number | string) => new Date(d).toLocaleTimeString(place, { hour: '2-digit', minute: '2-digit' })
export const monthName = (m: number) => new Date(2025, m, 15).toLocaleDateString(place, { month: 'long' })
export const day = (d: number | string) => new Date(d).toLocaleDateString(place, { weekday: 'long', day: 'numeric', month: 'long' })
