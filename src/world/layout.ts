import { MAKERS, ALL_VEHICLES } from '../data/vehicles'
import world from '../data/dusWorld.json'
export const X_MIN = -430, X_MAX = 45
export const PROM_W = 30       // cobbled promenade width (m)
export const ROAD_W = 9
export const SIDEWALK_W = 6
export const RIVER_W = 62
export const WATER_Y = -1.7
/** Real Rhine bank (z of the waterline, river on +z) and nearest building line, sampled every 4 m from the OSM water polygon and the NRW LoD2 footprints. */
const interp = (a: number[], x: number) => { const f = (x - world.x0) / world.dx, i = Math.max(0, Math.min(a.length - 2, Math.floor(f))), t = Math.max(0, Math.min(1, f - i)); return a[i] * (1 - t) + a[i + 1] * t }
export const bankZ = (x: number) => interp(world.bank, x)
export const wallZ = (x: number) => interp(world.wall, x)
export const farBankZ = (x: number) => bankZ(x) + RIVER_W
export const bankAngle = (x: number) => Math.atan2(bankZ(x + 4) - bankZ(x - 4), 8)
export const BACK_Z = -40 // legacy (unused by the Düsseldorf world)

export interface Circle { x: number; z: number; r: number }
export interface Box { x: number; z: number; hw: number; hd: number; rot: number }
export const circles: Circle[] = []
export const boxes: Box[] = []
export const docks: { x: number; len: number; w: number }[] = []

export function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 } }

export interface Slot { id: string; x: number; z: number; rot: number; makerId: string; index: number; hyper: boolean }
export interface Zone { makerId: string; name: string; x: number; z: number; signX: number; signZ: number; rot: number }
export const slots: Slot[] = []
export const zones: Zone[] = []
const HYPER = /918|laferrari|project-one|p1$|valkyrie|revuelto|one-77|sf90|speedtail|chiron|divo|sian|centenario/
let cursor = X_MIN + 18
MAKERS.forEach((m, i) => {
  const r = rng(100 + i), cols = Math.ceil(m.vehicles.length / 2), width = cols * 10 + 4
  const cx = cursor + width / 2
  m.vehicles.forEach((veh, k) => {
    const col = k >> 1, row = k & 1
    const x = cursor + 7 + col * 10 + (row ? 3.2 : 0) + (r() - 0.5) * 1.4
    const z = bankZ(x) + (row ? -19 : -10.5) + (r() - 0.5) * 1.4
    const rot = -bankAngle(x) + (row ? 0.45 : -0.35) + (r() - 0.5) * 0.4
    slots.push({ id: veh.id, x, z, rot, makerId: m.id, index: k, hyper: HYPER.test(veh.id) })
    boxes.push({ x, z, hw: 2.45, hd: 1.25, rot })
  })
  const sx = cursor + 1.5
  zones.push({ makerId: m.id, name: m.name, x: cx, z: bankZ(cx) - 14, signX: sx, signZ: bankZ(sx) - 4.5, rot: -bankAngle(sx) })
  cursor += width + 8
})
export const X_END = cursor
export const slotById = (id: string) => slots.find(s => s.id === id)!
export const _all = ALL_VEHICLES.length

/** Resolve player circle position against obstacles and bounds. */
export function resolve(px: number, pz: number, r = 0.38): [number, number] {
  let x = Math.min(X_MAX + 20, Math.max(X_MIN - 20, px)), z = pz
  const bz = bankZ(x)
  // river-side limit, except on docks
  let maxZ = bz - 0.7
  for (const d of docks) if (Math.abs(x - d.x) < d.w / 2 - 0.3) maxZ = bz + d.len
  if (z > maxZ) z = maxZ
  // dock side rails: keep inside dock if beyond the bank line
  if (z > bz - 0.7) for (const d of docks) if (Math.abs(x - d.x) < d.w / 2 + 0.6) { x = Math.min(d.x + d.w / 2 - 0.3, Math.max(d.x - d.w / 2 + 0.3, x)) }
  const minZ = wallZ(x) + 1.2
  if (z < minZ) z = minZ
  for (const c of circles) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-4) { x = c.x + dx / d * m; z = c.z + dz / d * m } }
  for (const b of boxes) {
    const cs = Math.cos(b.rot), sn = Math.sin(b.rot)
    const lx = (x - b.x) * cs - (z - b.z) * sn, lz = (x - b.x) * sn + (z - b.z) * cs
    const cx = Math.max(-b.hw, Math.min(b.hw, lx)), cz = Math.max(-b.hd, Math.min(b.hd, lz))
    let dx = lx - cx, dz = lz - cz; const d = Math.hypot(dx, dz)
    if (d < r) {
      if (d < 1e-5) { dx = 0; dz = lz >= 0 ? 1 : -1 } else { dx /= d; dz /= d }
      const nx = cx + dx * r, nz = cz + dz * r
      x = b.x + nx * cs + nz * sn; z = b.z - nx * sn + nz * cs
    }
  }
  return [x, z]
}

/** Distance (m) from the built-up river corridor; negative inside it. */
export function corridorDist(x: number, z: number) {
  const inland = bankZ(x) - PROM_W - ROAD_W - SIDEWALK_W - z, far = z - farBankZ(x)
  return z < bankZ(x) ? inland : z > farBankZ(x) ? far : -1
}
/** Rolling hills rising away from the river. 0 inside the corridor, ~0 within 120 m of it. */
export function terrainH(x: number, z: number) {
  return 0
}
export function _terrainHOld(x: number, z: number) {
  const d = corridorDist(x, z); if (d < 0) return 0
  const n = 0.5 * Math.sin(x * 0.0053 + 1.3) * Math.cos(z * 0.0047) + 0.3 * Math.sin(x * 0.011 + z * 0.009 + 2) + 0.2 * Math.sin(x * 0.023 - z * 0.019) + 0.1 * Math.sin(x * 0.05 + z * 0.043)
  const t = Math.min(1, Math.max(0, (d - 130) / 420)); const k = t * t * (3 - 2 * t)
  return k * (38 + 70 * (0.5 + n)) 
}

/** Distance along (x0,z0)->(x1,z1) that is free of obstacles (cars, trees, kiosks); used to keep the third-person camera out of geometry. */
export function clearDistance(x0: number, z0: number, x1: number, z1: number, margin = 0.35): number {
  const L = Math.hypot(x1 - x0, z1 - z0); if (L < 1e-4) return 0
  const N = Math.ceil(L / 0.2)
  for (let i = 1; i <= N; i++) {
    const t = i / N, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t
    for (const c of circles) if (Math.hypot(x - c.x, z - c.z) < c.r + margin) return Math.max(0, (t - 1 / N) * L)
    for (const b of boxes) { const cs = Math.cos(b.rot), sn = Math.sin(b.rot), lx = (x - b.x) * cs - (z - b.z) * sn, lz = (x - b.x) * sn + (z - b.z) * cs
      if (Math.abs(lx) < b.hw + margin && Math.abs(lz) < b.hd + margin) return Math.max(0, (t - 1 / N) * L) }
  }
  return L
}
