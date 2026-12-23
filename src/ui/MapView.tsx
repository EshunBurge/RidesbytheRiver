import { useEffect, useRef } from 'react'
import { slots } from '../world/layout'
import { player } from '../systems/player'
import { useStore } from '../store'
import { tampa, toMap, bounds, loadTampa } from '../data/geo'

// Map palette: ivory land, blue-grey water, soft green parks, white roads, dark-green markers, champagne selection.
const C = { land: '#F7F4EC', water: '#B9C7C9', park: '#CFDCC2', road: '#FFFFFF', roadEdge: '#E1DCCF', bld: '#E8E2D4', bldEdge: '#D6CFBF', marker: '#18483B', sel: '#C6AD7B', ink: '#102923' }
export interface MapOpts { cn: number; ce: number; scale: number; rotate?: number; labels?: boolean; sel?: string | null; filter?: string | null; favs?: string[]; route?: number[][] | null; detail?: number }
const rw: Record<string, number> = { motorway: 9, trunk: 8, primary: 7, secondary: 6, tertiary: 5, residential: 3.6, unclassified: 3.6, service: 2, living_street: 3, pedestrian: 3, footway: 1.2 }
/** Draw the real Düsseldorf map. Screen: x = east, y = -north (north up) unless `rotate` (heading-up). */
export function drawMap(ctx: CanvasRenderingContext2D, w: number, h: number, o: MapOpts) {
  const d = tampa(); const rot = o.rotate ?? 0, cs = Math.cos(rot), sn = Math.sin(rot), s = o.scale
  const P = (n: number, e: number): [number, number] => { const dx = e - o.ce, dy = -(n - o.cn); return [w / 2 + (dx * cs - dy * sn) * s, h / 2 + (dx * sn + dy * cs) * s] }
  ctx.fillStyle = C.land; ctx.fillRect(0, 0, w, h)
  const half = Math.hypot(w, h) / 2 / s, vis = { x0: o.cn - half, x1: o.cn + half, y0: o.ce - half, y1: o.ce + half }
  const inView = (b: { x0: number; x1: number; y0: number; y1: number } | undefined) => !b || !(b.x1 < vis.x0 || b.x0 > vis.x1 || b.y1 < vis.y0 || b.y0 > vis.y1)
  if (d) {
    const poly = (pts: number[][]) => { ctx.beginPath(); pts.forEach((p, i) => { const [a, b] = P(p[0], p[1]); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b) }); ctx.closePath() }
    ctx.fillStyle = C.water; for (const wt of d.water) if (inView(bounds.get(wt))) { poly(wt); ctx.fill() }
    ctx.fillStyle = C.park; for (const p of d.park) if (inView(bounds.get(p))) { poly(p.p); ctx.fill() }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    const order = ['footway', 'pedestrian', 'service', 'living_street', 'residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk', 'motorway']
    for (const pass of [0, 1]) for (const c of order) { const wd = (rw[c] || 3) * s * (c === 'footway' ? 1 : 1); if (wd < 0.5 && pass === 0) continue
      ctx.strokeStyle = pass === 0 ? C.roadEdge : C.road; ctx.lineWidth = Math.max(pass === 0 ? wd + 1.2 : wd, 0.6); if (c === 'footway') ctx.setLineDash([2, 2]); else ctx.setLineDash([])
      ctx.beginPath(); for (const r of d.roads) { if (r.c !== c || !inView(bounds.get(r))) continue; r.p.forEach((p, i) => { const [a, b] = P(p[0], p[1]); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b) }) } ctx.stroke() }
    ctx.setLineDash([])
    if (s > 0.35) { ctx.fillStyle = C.bld; ctx.strokeStyle = C.bldEdge; ctx.lineWidth = 0.6; for (const b of d.buildings) if (inView(bounds.get(b))) { poly(b.p); ctx.fill(); ctx.stroke() } }
    if (o.labels) { ctx.fillStyle = C.ink; ctx.font = '500 10px Manrope, sans-serif'; ctx.textAlign = 'center'; const seen = new Set<string>()
      for (const r of d.roads) { if (!r.n || seen.has(r.n) || !/primary|secondary|tertiary/.test(r.c) || !inView(bounds.get(r))) continue; seen.add(r.n); const m = r.p[r.p.length >> 1], [a, b] = P(m[0], m[1]); ctx.globalAlpha = 0.7; ctx.fillText(r.n.toUpperCase(), a, b); ctx.globalAlpha = 1 }
      for (const p of d.park) { if (!p.n || !inView(bounds.get(p)) || seen.has(p.n)) continue; const bd = bounds.get(p)!; if ((bd.x1 - bd.x0) * s < 30) continue; seen.add(p.n); const [a, b] = P((bd.x0 + bd.x1) / 2, (bd.y0 + bd.y1) / 2); ctx.font = 'italic 12px "Bodoni Moda", serif'; ctx.fillStyle = '#4c6b52'; ctx.fillText(p.n, a, b) } }
  }
  if (o.route && o.route.length > 1) { ctx.strokeStyle = C.sel; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.beginPath(); o.route.forEach((p, i) => { const [a, b] = P(p[0], p[1]); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b) }); ctx.stroke(); ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.stroke() }
  for (const sl of slots) { if (o.filter && sl.makerId !== o.filter) continue; const [n, e] = toMap(sl.x, sl.z), [a, b] = P(n, e); if (a < -10 || b < -10 || a > w + 10 || b > h + 10) continue
    const sel = sl.id === o.sel, fav = o.favs?.includes(sl.id); const r = Math.max(2.2, Math.min(sel ? 8 : 5, s * 2.2))
    ctx.fillStyle = sel ? C.sel : C.marker; ctx.strokeStyle = sel ? C.ink : C.land; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(a, b, r, 0, 7); ctx.fill(); ctx.stroke()
    if (fav) { ctx.strokeStyle = C.sel; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(a, b, r + 3, 0, 7); ctx.stroke() } }
  const [pn, pe] = toMap(player.pos.x, player.pos.z), [px, py] = P(pn, pe); ctx.save(); ctx.translate(px, py)
  // heading: camera yaw 0 faces +z (east) => screen angle
  ctx.rotate(Math.PI / 2 - player.camYaw + rot)
  ctx.fillStyle = C.ink; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore()
}
export function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null), north = useStore(s => s.cfg.minimapNorth), route = useStore(s => s.routePts)
  useEffect(() => { loadTampa(); const c = ref.current!, ctx = c.getContext('2d')!; const dpr = Math.min(2, devicePixelRatio || 1), S = 160; c.width = S * dpr; c.height = S * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    let raf = 0, last = 0
    const tick = (t: number) => { raf = requestAnimationFrame(tick); if (t - last < 100) return; last = t
      ctx.save(); ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2, 0, 7); ctx.clip()
      const [pn, pe] = toMap(player.pos.x, player.pos.z)
      drawMap(ctx, S, S, { cn: pn, ce: pe, scale: 0.55, rotate: north ? 0 : player.camYaw - Math.PI / 2, route })
      ctx.restore() }
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf) }, [north, route])
  return <div className="mini"><canvas ref={ref} style={{ width: 160, height: 160 }} /><svg className="compass" viewBox="0 0 160 160"><circle cx="80" cy="80" r="79" fill="none" stroke="#C6AD7B" strokeWidth="1" /><text x="80" y="14" textAnchor="middle" fill="#102923" fontSize="10" fontFamily="Manrope" fontWeight="600">N</text></svg></div>
}
