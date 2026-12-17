import jsQR from 'jsqr'
import { expect, it } from 'vitest'
import { encode } from 'uqr'
import { Frames, toFrames } from '../src/core/carry'

it('our codes come back through a real QR reader, also small and grainy', () => {
  const data = crypto.getRandomValues(new Uint8Array(4600)), frames = toFrames(data), all = new Frames()
  let out: Uint8Array | null = null
  for (const [k, f] of frames.entries()) {
    const { data: m, size } = encode(f, { ecc: 'L', border: 3 }), px = 4, w = size * px, img = new Uint8ClampedArray(w * w * 4)
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const v = (m[Math.floor(y / px)]![Math.floor(x / px)] ? 40 : 215) + Math.sin(x * 12.9 + y * 78.2 + k) * 30
      img.set([v, v, v, 255], (y * w + x) * 4)
    }
    const hit = jsQR(img, w, w, { inversionAttempts: 'dontInvert' })
    expect(hit?.data).toBe(f)
    out = all.add(hit!.data)
  }
  expect(out).toEqual(data)
  expect(frames.length).toBeLessThan(12)
})
