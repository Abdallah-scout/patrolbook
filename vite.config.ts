import { createHash } from 'node:crypto'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'

/** Writes a service worker that keeps every built file on the device. A new build gets a new name and replaces it. */
const offline = (): Plugin => ({
  name: 'offline', apply: 'build',
  generateBundle(_, bundle) {
    const files = ['./', ...Object.keys(bundle).filter((f) => f !== 'index.html' && !f.endsWith('.woff')).map((f) => `./${f}`), './icon.svg', './manifest.webmanifest']
    const name = 'patrolbook-' + createHash('sha256').update(JSON.stringify(files) + JSON.stringify(Object.values(bundle).map((b) => ('code' in b ? b.code : String(b.source))))).digest('hex').slice(0, 12)
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const NAME='${name}',FILES=${JSON.stringify(files)};
addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(FILES))));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('patrolbook-')&&n!==NAME).map(n=>caches.delete(n)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.open(NAME).then(c=>c.match(e.request.mode==='navigate'?'./':e.request,{ignoreVary:true})).then(r=>r||fetch(e.request)))});
` })
  },
})
export default defineConfig({ base: './', plugins: [react(), offline()], test: { include: ['tests/**/*.test.ts'] } })
