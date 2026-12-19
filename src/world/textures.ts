import * as THREE from 'three'
import { rng } from './layout'
function canvas(w: number, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
function finish(c: HTMLCanvasElement, srgb: boolean, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry)
  t.anisotropy = 16; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t
}
/** Cobblestone set: colour, bump (displacement-like) and roughness, staggered setts with natural variation. */
export function cobbleSet() {
  const N = 2048, col = canvas(N), bmp = canvas(N), rgh = canvas(N)
  const a = col.getContext('2d')!, b = bmp.getContext('2d')!, r = rgh.getContext('2d')!
  a.fillStyle = '#3b352c'; a.fillRect(0, 0, N, N); b.fillStyle = '#000'; b.fillRect(0, 0, N, N); r.fillStyle = '#fff'; r.fillRect(0, 0, N, N)
  const R = rng(7), rows = 26, rh = N / rows
  for (let j = 0; j < rows; j++) {
    let x = -R() * 40; const y = j * rh
    while (x < N) {
      const w = 62 + R() * 40, h = rh - 5 + (R() - 0.5) * 4
      const base = 112 + R() * 58, warm = R() * 18, tint = R()
      const cr = base * 0.98 + warm * 1.3, cg = base * 0.9 + warm * 0.7 - (tint > 0.7 ? 6 : 0), cb = base * 0.78 - warm * 0.2
      for (const [ctx, mode] of [[a, 0], [b, 1], [r, 2]] as const) {
        ctx.save(); ctx.beginPath()
        const rad = 14, X = x + 2.5, Y = y + 2.5, W = w - 5, H = h - 1
        ctx.roundRect(X, Y, W, H, rad)
        if (mode === 0) { const g = ctx.createLinearGradient(X, Y, X + W * 0.4, Y + H); g.addColorStop(0, `rgb(${cr + 14},${cg + 12},${cb + 10})`); g.addColorStop(1, `rgb(${cr - 14},${cg - 14},${cb - 12})`); ctx.fillStyle = g }
        else if (mode === 1) { const g = ctx.createRadialGradient(X + W / 2, Y + H / 2, 4, X + W / 2, Y + H / 2, W * 0.62); const hgt = 150 + R() * 90; g.addColorStop(0, `rgb(${hgt},${hgt},${hgt})`); g.addColorStop(1, `rgb(${hgt * 0.5},${hgt * 0.5},${hgt * 0.5})`); ctx.fillStyle = g }
        else { const v = 150 + R() * 70; ctx.fillStyle = `rgb(${v},${v},${v})` }
        ctx.fill(); ctx.restore()
      }
      // speckle
      for (let s = 0; s < 14; s++) { a.fillStyle = `rgba(${R() > 0.5 ? 255 : 0},${R() > 0.5 ? 255 : 0},${R() > 0.5 ? 255 : 0},0.06)`; a.fillRect(x + R() * w, y + R() * h, 2 + R() * 3, 2 + R() * 3) }
      x += w
    }
  }
  // dirt in joints
  for (let i = 0; i < 9000; i++) { a.fillStyle = `rgba(30,28,22,${R() * 0.12})`; a.fillRect(R() * N, R() * N, 2 + R() * 6, 2 + R() * 6) }
  return { map: finish(col, true, 1, 1), bump: finish(bmp, false, 1, 1), rough: finish(rgh, false, 1, 1) }
}
export function noiseTex(base: [number, number, number], vary: number, rep: number, seed = 3, speck = 14000) {
  const N = 1024, c = canvas(N), x = c.getContext('2d')!, R = rng(seed)
  x.fillStyle = `rgb(${base})`; x.fillRect(0, 0, N, N)
  for (let i = 0; i < speck; i++) { const v = (R() - 0.5) * vary; x.fillStyle = `rgba(${base[0] + v},${base[1] + v},${base[2] + v},0.55)`; const s = 1 + R() * 5; x.fillRect(R() * N, R() * N, s, s) }
  return finish(c, true, rep, rep)
}
export function slabTex() {
  const N = 1024, c = canvas(N), x = c.getContext('2d')!, R = rng(5)
  x.fillStyle = '#9b9588'; x.fillRect(0, 0, N, N)
  const n = 4, s = N / n
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = 150 + R() * 22; x.fillStyle = `rgb(${v},${v - 4},${v - 12})`; x.fillRect(i * s + 3, j * s + 3, s - 6, s - 6) }
  for (let i = 0; i < 6000; i++) { x.fillStyle = `rgba(60,55,45,${R() * 0.1})`; x.fillRect(R() * N, R() * N, 3, 3) }
  return finish(c, true, 1, 1)
}
export function stoneWallTex() {
  const N = 1024, c = canvas(N), x = c.getContext('2d')!, R = rng(11)
  x.fillStyle = '#4e4840'; x.fillRect(0, 0, N, N)
  const rows = 12, rh = N / rows
  for (let j = 0; j < rows; j++) { let px = -R() * 60; while (px < N) { const w = 90 + R() * 110, v = 128 + R() * 50; x.fillStyle = `rgb(${v + 12},${v + 4},${v - 10})`; x.fillRect(px + 2, j * rh + 2, w - 4, rh - 4); px += w } }
  for (let i = 0; i < 7000; i++) { x.fillStyle = `rgba(40,36,28,${R() * 0.12})`; x.fillRect(R() * N, R() * N, 3, 3) }
  return finish(c, true, 6, 1)
}
/** One building bay (4 m wide) with ground floor arch + 3 floors. Colour + emissive (night windows). */
export function facade(style: number) {
  const W = 256, H = 1024, c = canvas(W, H), e = canvas(W, H), x = c.getContext('2d')!, y = e.getContext('2d')!, R = rng(40 + style)
  const walls = ['#d9cdb4', '#cbbfa6', '#d8c4a8', '#c8cbc0', '#dcd3c3'][style % 5]
  x.fillStyle = walls; x.fillRect(0, 0, W, H); y.fillStyle = '#000'; y.fillRect(0, 0, W, H)
  for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(80,70,50,${R() * 0.06})`; x.fillRect(R() * W, R() * H, 2 + R() * 4, 2 + R() * 4) }
  const shutter = ['#34493f', '#2b3c52', '#4b3a32', '#3d4a3c'][style % 4]
  // rusticated ground floor + dirt streaks
  for (let r = 0; r < 8; r++) { x.fillStyle = 'rgba(0,0,0,.10)'; x.fillRect(0, H - 300 + r * 37, W, 2) }
  for (let k = 0; k < 14; k++) { const gx = R() * W, gg = x.createLinearGradient(0, 0, 0, H); gg.addColorStop(0, 'rgba(60,45,30,0)'); gg.addColorStop(0.5, 'rgba(60,45,30,.05)'); gg.addColorStop(1, 'rgba(60,45,30,0)'); x.fillStyle = gg; x.fillRect(gx, 0, 3 + R() * 6, H) }
  // ground floor storefront
  x.fillStyle = '#2a2622'; x.beginPath(); x.moveTo(32, H); x.lineTo(32, H - 190); x.quadraticCurveTo(128, H - 270, 224, H - 190); x.lineTo(224, H); x.fill()
  const g = x.createLinearGradient(0, H - 250, 0, H); g.addColorStop(0, '#caa66a'); g.addColorStop(1, '#6b5532'); x.fillStyle = g
  x.beginPath(); x.moveTo(44, H); x.lineTo(44, H - 186); x.quadraticCurveTo(128, H - 254, 212, H - 186); x.lineTo(212, H); x.fill()
  y.fillStyle = '#ffcf8a'; y.beginPath(); y.moveTo(44, H); y.lineTo(44, H - 186); y.quadraticCurveTo(128, H - 254, 212, H - 186); y.lineTo(212, H); y.fill()
  x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(126, H - 240, 4, 240)
  // striped awning over the shop
  const aw = ['#8a2b2b', '#1f4a3a', '#2c3e5c', '#c9a14a'][style % 4]
  for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? '#efe7d4' : aw; x.fillRect(34 + k * 23, H - 268, 23, 42) }
  x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(34, H - 226, 184, 6)
  // cornice lines
  for (const yy of [H - 300, 560, 300]) { x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(0, yy, W, 6); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, yy + 6, W, 5) }
  // upper windows
  const floors = [H - 470, H - 650, H - 830]
  floors.forEach((fy, i) => {
    const wx = 70, ww = 116, wh = 128
    x.fillStyle = '#e6dfd0'; x.fillRect(wx - 10, fy - 14, ww + 20, wh + 24); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(wx - 2, fy - 2, ww + 4, 8)
    x.fillStyle = '#d6cdb8'; x.beginPath(); x.moveTo(wx - 12, fy - 14); x.lineTo(wx + ww / 2, fy - 34); x.lineTo(wx + ww + 12, fy - 14); x.closePath(); x.fill()
    const lit = R() > 0.45
    const gl = x.createLinearGradient(0, fy, 0, fy + wh); gl.addColorStop(0, '#6f8798'); gl.addColorStop(1, '#2a3b48'); x.fillStyle = gl; x.fillRect(wx, fy, ww, wh)
    if (lit) { y.fillStyle = `rgb(255,${190 + R() * 40 | 0},${110 + R() * 50 | 0})`; y.fillRect(wx, fy, ww, wh) }
    x.fillStyle = '#e9e5da'; x.fillRect(wx + ww / 2 - 2, fy, 4, wh); x.fillRect(wx, fy + wh * 0.42, ww, 4)
    x.fillStyle = shutter; x.fillRect(wx - 34, fy, 30, wh); x.fillRect(wx + ww + 4, fy, 30, wh)
    x.fillStyle = 'rgba(0,0,0,.3)'; for (let k = 0; k < 9; k++) { x.fillRect(wx - 34, fy + k * 14, 30, 2); x.fillRect(wx + ww + 4, fy + k * 14, 30, 2) }
    if (i < 2) { x.fillStyle = '#16181a'; x.fillRect(wx - 14, fy + wh + 10, ww + 28, 5); for (let k = 0; k < 11; k++) x.fillRect(wx - 12 + k * 13, fy + wh + 15, 3, 26); x.fillStyle = '#3f6b3a'; for (let k = 0; k < 7; k++) { x.beginPath(); x.arc(wx + 6 + k * 17, fy + wh + 8, 7, 0, 6.3); x.fill() } }
  })
  return { map: finish(c, true), emissive: finish(e, true) }
}
export function leafTex() { return noiseTex([46, 82, 38], 40, 1, 9, 6000) }
export function labelTex(lines: { t: string; size: number; font?: string; color?: string; spacing?: number }[], w = 512, h = 256, bg = '#142D25', border = '#C5AB7C') {
  const c = canvas(w, h), x = c.getContext('2d')!
  x.fillStyle = bg; x.fillRect(0, 0, w, h)
  x.strokeStyle = border; x.lineWidth = 2; x.strokeRect(12, 12, w - 24, h - 24)
  x.textAlign = 'center'; x.textBaseline = 'middle'
  const total = lines.reduce((s, l) => s + l.size * 1.5, 0); let yy = (h - total) / 2
  for (const l of lines) {
    yy += l.size * 0.75; x.fillStyle = l.color || '#F5F1E8'
    x.font = `${l.font || '500'} ${l.size}px ${l.font?.includes('serif') ? '' : ''}"Cormorant Garamond", Georgia, serif`
    ;(x as any).letterSpacing = (l.spacing ?? 0) + 'px'
    x.fillText(l.t, w / 2, yy); yy += l.size * 0.75
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}

/** Transparent foliage cluster card: many small leaves, darker underside, for alpha-tested instanced cards. */
export function leafCard() {
  const N = 512, c = canvas(N), x = c.getContext('2d')!, R = rng(17)
  x.clearRect(0, 0, N, N)
  for (let i = 0; i < 900; i++) {
    const a = R() * 6.283, r = Math.sqrt(R()) * N * 0.46, px = N / 2 + Math.cos(a) * r, py = N / 2 + Math.sin(a) * r * 0.82
    const light = 0.5 + (0.5 - py / N) * 0.9 + (R() - 0.5) * 0.35
    x.save(); x.translate(px, py); x.rotate(R() * 6.28)
    x.fillStyle = `hsl(${88 + R() * 28},${38 + R() * 22}%,${Math.max(10, Math.min(48, 14 + light * 26))}%)`
    x.beginPath(); x.ellipse(0, 0, 9 + R() * 9, 4 + R() * 4, 0, 0, 6.28); x.fill(); x.restore()
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.premultiplyAlpha = false; return t
}
export function cloudTex() {
  const N = 256, c = canvas(N), x = c.getContext('2d')!, R = rng(23)
  for (let i = 0; i < 38; i++) { const px = N * (0.2 + R() * 0.6), py = N * (0.4 + R() * 0.25), r = N * (0.09 + R() * 0.16)
    const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, N, N) }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
