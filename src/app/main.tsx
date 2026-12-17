import '@fontsource/atkinson-hyperlegible-next/latin-400.css'
import '@fontsource/atkinson-hyperlegible-next/latin-ext-400.css'
import '@fontsource/atkinson-hyperlegible-next/latin-700.css'
import '@fontsource/atkinson-hyperlegible-next/latin-ext-700.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { dir, lang } from './i18n'
import { book } from './notebook'

document.documentElement.lang = lang; document.documentElement.dir = dir
void book.load()
if (import.meta.env.PROD) void navigator.serviceWorker?.register('./sw.js')
createRoot(document.getElementById('root')!).render(<App />)
