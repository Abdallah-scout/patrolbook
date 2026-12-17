import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'

const SITE = ['icon.svg', 'manifest.webmanifest', 'licences.txt']
/** Writes a service worker that keeps every built file on the device. A new build gets a new name and replaces it. */
const offline = (): Plugin => ({
  name: 'offline', apply: 'build',
  generateBundle(_, bundle) {
    const files = ['./', ...Object.keys(bundle).filter((f) => f !== 'index.html' && !f.endsWith('.woff')).map((f) => `./${f}`), ...SITE.map((f) => `./${f}`)]
    const name = 'patrolbook-' + createHash('sha256').update(JSON.stringify(files) + JSON.stringify(Object.values(bundle).map((b) => ('code' in b ? b.code : String(b.source))) + readFileSync('index.html', 'utf8') + SITE.map((f) => readFileSync(`public/${f}`, 'utf8')).join(''))).digest('hex').slice(0, 12)
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const NAME='${name}',FILES=${JSON.stringify(files)};
addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(FILES))));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('patrolbook-')&&n!==NAME).map(n=>caches.delete(n)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.open(NAME).then(c=>c.match(e.request,{ignoreVary:true}).then(r=>r||(e.request.mode==='navigate'?c.match('./'):undefined))).then(r=>r||fetch(e.request)))});
` })
  },
})
export default defineConfig({ base: './', plugins: [react(), offline()], test: { include: ['tests/**/*.test.ts'] } })
