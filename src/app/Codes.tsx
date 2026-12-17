// Showing and reading QR codes.
import jsQR from 'jsqr'
import { useEffect, useRef, useState } from 'react'
import { encode } from 'uqr'
import { t } from './i18n'

export function Code({ text, label }: { text: string; label: string }) {
  const { data, size } = encode(text, { ecc: 'L', border: 3 })
  let path = ''
  data.forEach((row, y) => row.forEach((on, x) => { if (on) path += `M${x} ${y}h1v1h-1z` }))
  return <svg className="code" role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges"><rect width={size} height={size} fill="#fff" /><path d={path} fill="#000" /></svg>
}

/** Shows the codes of one bundle in a loop, until the other person says stop. */
export function Loop({ frames }: { frames: string[] }) {
  const [i, setI] = useState(0)
  useEffect(() => { if (frames.length < 2) return; const id = setInterval(() => setI((n) => (n + 1) % frames.length), 350); return () => clearInterval(id) }, [frames])
  return <><Code text={frames[i % frames.length]!} label={t('Code for the other phone')} /><p className="center">{frames.length > 1 ? t('{0} codes in a loop. Keep the other phone pointed here until it says that it has everything.', frames.length) : t('Point the other phone at this code.')}</p></>
}

/** Calls `onText` for every code the camera sees. The picture never leaves this function. */
export function Camera({ onText }: { onText: (s: string) => Promise<unknown> }) {
  const video = useRef<HTMLVideoElement>(null), latest = useRef(onText), [problem, setProblem] = useState('')
  useEffect(() => { latest.current = onText })
  useEffect(() => {
    let live = true, stream: MediaStream | undefined, last = ''
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true })!
    const look = async () => {
      if (!live) return
      const v = video.current
      if (v && v.readyState >= 2 && v.videoWidth) {
        const k = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight))
        canvas.width = v.videoWidth * k; canvas.height = v.videoHeight * k
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height)
        const hit = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' })
        if (hit?.data && hit.data !== last) { last = hit.data; await latest.current(hit.data) }
      }
      setTimeout(() => void look(), 60)
    }
    const none = () => setProblem(t('The camera is not available. Allow it in the browser, or use a file or a pasted text.'))
    if (!navigator.mediaDevices) none()
    else navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } }).then((s) => {
      if (!live) { s.getTracks().forEach((x) => x.stop()); return }
      stream = s; video.current!.srcObject = s; void video.current!.play(); void look()
    }, none)
    return () => { live = false; stream?.getTracks().forEach((x) => x.stop()) }
  }, [])
  return problem ? <p className="alert">{problem}</p> : <video ref={video} className="camera" muted playsInline aria-label={t('Camera picture')} />
}
