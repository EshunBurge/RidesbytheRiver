// Real-world geography: OpenStreetMap (ODbL) extract of downtown Tampa, FL around Curtis Hixon Waterfront Park / the Hillsborough River,
// projected to local metres (north, east) from `origin`. Built by data-src/build_tampa.py (see docs/GEOGRAPHY.md).
import { bankZ } from '../world/layout'
export interface TampaData {
  origin: [number, number]
  water: number[][][]; park: { p: number[][]; n?: string }[]
  roads: { p: number[][]; c: string; n?: string; b: number }[]
  buildings: { p: number[][]; h: number | null; n?: string }[]
}
let data: TampaData | null = null, loading: Promise<TampaData | null> | null = null
export const BASE = (import.meta as any).env?.BASE_URL || './'
export function loadTampa(): Promise<TampaData | null> {
  if (data) return Promise.resolve(data)
  return loading ||= fetch(BASE + 'data/tampa.json').then(r => r.json()).then(d => { data = d; prepare(d); return d }).catch(() => null)
}
export const tampa = () => data
/** scene (x,z) -> map (north, east). The exhibition runs north-south along the west bank of the river; scene +z is east. */
export const toMap = (x: number, z: number): [number, number] => [x, z - bankZ(x)]
export const fromMap = (n: number, e: number): [number, number] => [n, e + bankZ(n)]

interface Bnd { x0: number; x1: number; y0: number; y1: number }
const bb = (pts: number[][]): Bnd => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of pts) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1] } return { x0, x1, y0, y1 } }
export const bounds = new WeakMap<object, Bnd>()
// ---- routing graph over roads / paths ----
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'service', 'living_street'])
const WALK = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'pedestrian', 'footway', 'service', 'living_street'])
interface G { nodes: number[][]; adj: Map<number, [number, number][]>; key: Map<string, number> }
const graphs: { drive: G; walk: G } = { drive: { nodes: [], adj: new Map(), key: new Map() }, walk: { nodes: [], adj: new Map(), key: new Map() } }
function prepare(d: TampaData) {
  for (const r of d.roads) bounds.set(r, bb(r.p))
  for (const b of d.buildings) bounds.set(b, bb(b.p))
  for (const w of d.water) bounds.set(w, bb(w))
  for (const p of d.park) bounds.set(p, bb(p.p))
  const add = (g: G, pts: number[][]) => {
    let prev = -1
    for (const p of pts) { const k = p[0] + ',' + p[1]; let id = g.key.get(k); if (id === undefined) { id = g.nodes.length; g.nodes.push(p); g.key.set(k, id) }
      if (prev >= 0 && prev !== id) { const w = Math.hypot(g.nodes[prev][0] - p[0], g.nodes[prev][1] - p[1]); (g.adj.get(prev) || g.adj.set(prev, []).get(prev)!).push([id, w]); (g.adj.get(id) || g.adj.set(id, []).get(id)!).push([prev, w]) }
      prev = id }
  }
  for (const r of d.roads) { if (DRIVE.has(r.c)) add(graphs.drive, r.p); if (WALK.has(r.c)) add(graphs.walk, r.p) }
}
function nearest(g: G, n: number, e: number) { let b = -1, bd = 1e18; g.nodes.forEach((p, i) => { if (!g.adj.has(i)) return; const d = (p[0] - n) ** 2 + (p[1] - e) ** 2; if (d < bd) { bd = d; b = i } }); return b }
export type Mode = 'walk' | 'drive'
/** Shortest path (Dijkstra) over the real street network; first/last legs join the exhibition to the nearest street node. */
export function route(mode: Mode, from: [number, number], to: [number, number]): { pts: number[][]; meters: number } | null {
  const g = graphs[mode === 'walk' ? 'walk' : 'drive']; if (!g.nodes.length) return null
  const s = nearest(g, from[0], from[1]), t = nearest(g, to[0], to[1]); if (s < 0 || t < 0) return null
  const dist = new Map<number, number>([[s, 0]]), prev = new Map<number, number>(), heap: [number, number][] = [[0, s]]
  const push = (x: [number, number]) => { heap.push(x); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break;[heap[p], heap[i]] = [heap[i], heap[p]]; i = p } }
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break;[heap[m], heap[i]] = [heap[i], heap[m]]; i = m } } return top }
  const done = new Set<number>()
  while (heap.length) { const [d, u] = pop(); if (done.has(u)) continue; done.add(u); if (u === t) break
    for (const [v, w] of g.adj.get(u) || []) { const nd = d + w; if (nd < (dist.get(v) ?? 1e18)) { dist.set(v, nd); prev.set(v, u); push([nd, v]) } } }
  if (!dist.has(t)) return null
  const path: number[][] = []; for (let c: number | undefined = t; c !== undefined; c = prev.get(c)) path.push(g.nodes[c]); path.reverse()
  const pts = [from, ...path, to]; let m = 0; for (let i = 1; i < pts.length; i++) m += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return { pts, meters: m }
}
