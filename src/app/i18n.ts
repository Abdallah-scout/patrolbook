// English is the key. A text without a translation is shown in English; tests/i18n.test.ts lists what is missing.
import { fr } from './fr'
const saved = localStorage.getItem('lang')
export const lang: 'en' | 'fr' = saved === 'en' || saved === 'fr' ? saved : navigator.language.startsWith('fr') ? 'fr' : 'en'
export function setLang(l: 'en' | 'fr') { localStorage.setItem('lang', l); location.reload() }
export function t(text: string, ...values: (string | number)[]) {
  return ((lang === 'fr' && fr[text]) || text).replace(/\{(\d)\}/g, (_, i: string) => String(values[+i]))
}
export const clock = (d: number | string) => new Date(d).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })
export const day = (d: number | string) => new Date(d).toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' })
