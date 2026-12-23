import { resolve, wallZ, bankZ, X_MIN, X_MAX } from './layout'
/** Walkable-grid navigation for the crowd. A cell is walkable when the exhibition's own collision (`resolve`: river rail, building line,
 *  cars, trees, furniture) would not push a 0.35 m body out of it. Cells are evaluated lazily and cached; A* runs over 8-neighbours. */
export const CELL = 0.5, GX0 = X_MIN - 8, GZ0 = -140, NX = Math.ceil((X_MAX + 8 - GX0) / CELL), NZ = Math.ceil(200 / CELL)
const cache = new Int8Array(NX * NZ) // 0 unknown, 1 free, 2 blocked
const idx = (ix: number, iz: number) => ix * NZ + iz
export const cellOf = (x: number, z: number): [number, number] => [Math.floor((x - GX0) / CELL), Math.floor((z - GZ0) / CELL)]
export const centre = (ix: number, iz: number): [number, number] => [GX0 + (ix + 0.5) * CELL, GZ0 + (iz + 0.5) * CELL]
export function free(ix: number, iz: number) {
  if (ix < 0 || iz < 0 || ix >= NX || iz >= NZ) return false
  const k = idx(ix, iz); let v = cache[k]
  if (!v) { const [x, z] = centre(ix, iz), [rx, rz] = resolve(x, z, 0.4); v = cache[k] = Math.hypot(rx - x, rz - z) < 0.03 && z < bankZ(x) - 1.2 && z > wallZ(x) + 1.6 ? 1 : 2 }
  return v === 1
}
export function nearestFree(x: number, z: number): [number, number] | null {
  const [cx, cz] = cellOf(x, z)
  for (let r = 0; r < 14; r++) for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r && free(cx + dx, cz + dz)) return [cx + dx, cz + dz]
  return null
}
const N8: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]]
/** A* path in world coordinates (every 2nd cell kept, corner-cutting prevented). Returns null when unreachable within the expansion budget. */
export function findPath(sx: number, sz: number, gx: number, gz: number, budget = 30000): [number, number][] | null {
  const s = nearestFree(sx, sz), g = nearestFree(gx, gz); if (!s || !g) return null
  const key = (a: number, b: number) => idx(a, b), open: [number, number, number, number][] = [], gs = new Map<number, number>(), from = new Map<number, number>(), closed = new Set<number>()
  const h = (a: number, b: number) => { const dx = Math.abs(a - g[0]), dz = Math.abs(b - g[1]); return (dx + dz) + (1.414 - 2) * Math.min(dx, dz) }
  const push = (e: [number, number, number, number]) => { open.push(e); let i = open.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (open[p][0] <= open[i][0]) break;[open[p], open[i]] = [open[i], open[p]]; i = p } }
  const pop = () => { const t = open[0], l = open.pop()!; if (open.length) { open[0] = l; let i = 0; for (;;) { const a = 2 * i + 1, b = a + 1; let m = i; if (a < open.length && open[a][0] < open[m][0]) m = a; if (b < open.length && open[b][0] < open[m][0]) m = b; if (m === i) break;[open[m], open[i]] = [open[i], open[m]]; i = m } } return t }
  const k0 = key(s[0], s[1]); gs.set(k0, 0); push([h(s[0], s[1]), 0, s[0], s[1]]); let n = 0
  while (open.length && n++ < budget) {
    const [, gc, cx, cz] = pop(), ck = key(cx, cz); if (closed.has(ck)) continue; closed.add(ck)
    if (cx === g[0] && cz === g[1]) { const out: [number, number][] = []; let c: number | undefined = ck; while (c !== undefined) { out.push(centre(Math.floor(c / NZ), c % NZ)); c = from.get(c) } out.reverse(); return out.filter((_, i) => i % 3 === 0 || i === out.length - 1) }
    for (const [dx, dz, w] of N8) { const nx = cx + dx, nz = cz + dz; if (!free(nx, nz)) continue; if (dx && dz && (!free(cx + dx, cz) || !free(cx, cz + dz))) continue
      const nk = key(nx, nz), ng = gc + w; if (ng < (gs.get(nk) ?? 1e9)) { gs.set(nk, ng); from.set(nk, ck); push([ng + h(nx, nz), ng, nx, nz]) } }
  }
  return null
}
