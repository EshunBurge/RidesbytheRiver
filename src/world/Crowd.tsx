import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { GLTFLoader, SkeletonUtils } from 'three-stdlib'
import * as THREE from 'three'
import personUrl from '../assets/person.glb'
import { buildRig } from '../systems/Avatar'
import { player } from '../systems/player'
import { useStore } from '../store'
import { slots, resolve, bankZ, wallZ } from './layout'
import { vehicle } from '../systems/physics'
import { findPath, free, nearestFree, centre } from './crowdNav'

type Kind = 'stroller' | 'couple' | 'photographer' | 'enthusiast' | 'runner' | 'employee' | 'cafe'
const KINDS: Kind[] = ['stroller', 'stroller', 'couple', 'couple', 'photographer', 'enthusiast', 'runner', 'employee', 'cafe', 'stroller']
const PALETTE = ['#6b7a8f', '#8a5a4a', '#4f6b57', '#b0a58a', '#3c3f4d', '#a35f6e', '#c8b27a', '#5b4a63', '#2f4a5c', '#7d8a62', '#b8bcc2', '#7a3b34']
const SKIN = ['#ffffff', '#f3dccb', '#d8b79b', '#b98d6b', '#8a5f45']
const load = (url: string) => new Promise<any>((res, rej) => { fetch(url).then(r => r.arrayBuffer()).then(b => new GLTFLoader().parse(b, '', res, rej)).catch(rej) })
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

interface Npc { id: number; kind: Kind; pos: THREE.Vector3; yaw: number; speed: number; path: [number, number][]; pi: number; wait: number; face: number | null; buddy: Npc | null; root: THREE.Object3D; mixer: THREE.AnimationMixer; acts: Record<string, THREE.AnimationAction>; run: boolean; gait: number; by: number; shadow: boolean }
function spawnNear(ahead = true): [number, number] | null {
  for (let t = 0; t < 30; t++) { const x = player.pos.x + (ahead ? rnd(-40, 130) : rnd(-90, 90)) * (Math.random() < 0.5 ? 1 : -1), bz = bankZ(x), z = rnd(wallZ(x) + 2, bz - 1.5), c = nearestFree(x, z); if (c) { const p = centre(c[0], c[1]); return p } }
  return null
}
function pickGoal(n: Npc): [number, number] | null {
  const px = n.pos.x, pz = n.pos.z
  if (n.kind === 'photographer' || n.kind === 'enthusiast') { const near = slots.filter(s => Math.abs(s.x - px) < 120); if (near.length) { const s = near[Math.floor(Math.random() * near.length)]; const side = s.z > bankZ(s.x) - 15 ? -1 : 1; n.face = Math.atan2(s.x - (s.x), 1); const gx = s.x + rnd(-2, 2), gz = s.z + side * (n.kind === 'photographer' ? 5.2 : 3.6); n.face = Math.atan2(s.x - gx, s.z - gz); return [gx, gz] } }
  if (n.kind === 'runner') { const x = px + (Math.random() < 0.5 ? -1 : 1) * rnd(120, 250); return [x, bankZ(x) - rnd(1.8, 4)] }
  if (n.kind === 'cafe') { const x = px + rnd(-120, 120); return [x, wallZ(x) + rnd(3, 9)] }
  const x = px + rnd(-90, 90); return [x, rnd(wallZ(x) + 3, bankZ(x) - 2)]
}
export function Crowd() {
  const q = useStore(s => s.quality), count = ({ mobile: 6, low: 8, medium: 14, high: 20, ultra: 26, cinematic: 32 } as Record<string, number>)[q] ?? 20
  const [d, setD] = useState<any>(null)
  useEffect(() => { let dead = false; Promise.all([load(((import.meta as any).env?.BASE_URL || './') + 'models/characters/michelle.glb'), load(personUrl)]).then(([m, p]) => { if (!dead) setD({ m, p }) }).catch(e => console.warn('crowd disabled', e)); return () => { dead = true } }, [])
  if (!d) return null
  return <Suspense fallback={null}><CrowdInner d={d} count={count} /></Suspense>
}
function CrowdInner({ d, count }: { d: { m: any; p: any }; count: number }) {
  const group = useRef<THREE.Group>(null!)
  const npcs = useMemo(() => {
    const out: Npc[] = []
    for (let i = 0; i < count; i++) {
      const female = i % 2 === 0, tint = new THREE.Color(PALETTE[(i * 5 + 3) % PALETTE.length]), skin = new THREE.Color(SKIN[(i * 3) % SKIN.length])
      let root: THREE.Object3D, mixer: THREE.AnimationMixer, acts: Record<string, THREE.AnimationAction>
      if (female) { const u = { value: tint }; const b = { current: null as any }; ({ root, mixer, acts } = buildRig(d.m, d.p, u, b)) }
      else { root = SkeletonUtils.clone(d.p.scene); root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(root), k = 1.82 / (box.max.y - box.min.y); root.scale.multiplyScalar(k); root.position.y -= box.min.y * k
        root.traverse((o: any) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.material = o.material.clone(); o.material.color = tint.clone().lerp(new THREE.Color('#ffffff'), 0.35); o.material.roughness = 0.8 } })
        mixer = new THREE.AnimationMixer(root); acts = {}; for (const n of ['Idle', 'Walk', 'Run']) { const a = mixer.clipAction(d.p.animations.find((c: any) => c.name.toLowerCase() === n.toLowerCase())); a.play(); a.setEffectiveWeight(n === 'Idle' ? 1 : 0); acts[n] = a } }
      void skin
      const h = 0.93 + ((i * 37) % 15) / 100; root.scale.multiplyScalar(h)
      const n: Npc = { id: i, kind: KINDS[i % KINDS.length], pos: new THREE.Vector3(1e5, 0, 0), yaw: rnd(0, 6.28), speed: 0, path: [], pi: 0, wait: rnd(0, 4), face: null, buddy: null, root, mixer, acts, run: false, gait: rnd(0.92, 1.1), by: root.position.y * h, shadow: true }
      mixer.update(rnd(0, 1)); out.push(n)
    }
    // couples follow their predecessor
    out.forEach((n, i) => { if (n.kind === 'couple' && i > 0) n.buddy = out[i - 1] })
    return out
  }, [d, count])
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), px = player.pos.x, pz = player.pos.z
    for (const n of npcs) {
      const far = Math.hypot(n.pos.x - px, n.pos.z - pz) > 170
      if (far || n.pos.x > 1e4) { const p = spawnNear(); if (!p) continue; n.pos.set(p[0], 0, p[1]); n.path = []; n.wait = rnd(0, 2) }
      n.root.parent !== group.current && group.current.add(n.root)
      const wantRun = n.kind === 'runner', vmax = wantRun ? 3.3 : n.kind === 'employee' ? 1.5 : 1.25 * n.gait
      if (n.wait > 0) { n.wait -= dt; n.speed *= 0.8; if (n.face !== null && n.wait > 0) { let df = n.face - n.yaw; df = Math.atan2(Math.sin(df), Math.cos(df)); n.yaw += df * Math.min(1, dt * 3) } }
      else if (n.buddy && n.buddy.pos.x < 1e4) { // couple: walk beside the partner
        const b = n.buddy, side = new THREE.Vector3(Math.cos(b.yaw), 0, -Math.sin(b.yaw)).multiplyScalar(0.85), tx = b.pos.x + side.x, tz = b.pos.z + side.z, dx = tx - n.pos.x, dz = tz - n.pos.z, dd = Math.hypot(dx, dz)
        if (dd > 25) { n.pos.set(tx, 0, tz) } else { n.speed = Math.min(vmax * 1.4, dd * 1.5); if (dd > 0.05) { const ty = Math.atan2(dx, dz); let df = ty - n.yaw; df = Math.atan2(Math.sin(df), Math.cos(df)); n.yaw += df * Math.min(1, dt * 6) } }
      } else {
        if (!n.path.length || n.pi >= n.path.length) { // choose and plan a new goal
          const g = pickGoal(n); const p = g && findPath(n.pos.x, n.pos.z, g[0], g[1]); if (p && p.length > 1) { n.path = p; n.pi = 1 } else { n.wait = rnd(1, 3); n.path = [] ; continue } }
        const [tx, tz] = n.path[n.pi], dx = tx - n.pos.x, dz = tz - n.pos.z, dd = Math.hypot(dx, dz)
        if (dd < 0.6) { n.pi++; if (n.pi >= n.path.length) { n.path = []; n.wait = n.kind === 'photographer' ? rnd(6, 14) : n.kind === 'enthusiast' ? rnd(10, 22) : n.kind === 'cafe' ? rnd(15, 35) : rnd(1, 4); if (n.kind === 'stroller' || n.kind === 'runner' || n.kind === 'couple' || n.kind === 'employee') n.face = null } }
        else { const ty = Math.atan2(dx, dz); let df = ty - n.yaw; df = Math.atan2(Math.sin(df), Math.cos(df)); n.yaw += df * Math.min(1, dt * 5); n.speed += (vmax * (Math.abs(df) > 1.2 ? 0.3 : 1) - n.speed) * Math.min(1, dt * 3) }
      }
      // separation from the player and other pedestrians
      let sx = 0, sz = 0
      const sep = (ox: number, oz: number, r: number) => { const ax = n.pos.x - ox, az = n.pos.z - oz, dd = Math.hypot(ax, az); if (dd < r && dd > 1e-3) { sx += ax / dd * (r - dd); sz += az / dd * (r - dd) } }
      sep(px, pz, 1.0); if (vehicle.active) sep(vehicle.x, vehicle.z, 5.5); for (const o of npcs) if (o !== n && o.pos.x < 1e4 && !(n.buddy === o || o.buddy === n)) sep(o.pos.x, o.pos.z, 0.8)
      // a pedestrian that blocks the way slows down instead of pushing through
      const fx = Math.sin(n.yaw), fz = Math.cos(n.yaw)
      if (n.speed > 0.1) for (const o of npcs) { if (o === n || o.pos.x > 1e4) continue; const ax = o.pos.x - n.pos.x, az = o.pos.z - n.pos.z, ahead = ax * fx + az * fz; if (ahead > 0 && ahead < 1.6 && Math.abs(ax * fz - az * fx) < 0.7) n.speed *= 0.9 }
      const nx = n.pos.x + (fx * n.speed + sx * 2) * dt, nz = n.pos.z + (fz * n.speed + sz * 2) * dt
      const [rx, rz] = resolve(nx, nz, 0.36); n.pos.x = rx; n.pos.z = rz
      const sp = n.speed, wk = THREE.MathUtils.clamp(sp / 0.8, 0, 1), run = THREE.MathUtils.clamp((sp - 2.4) / 0.9, 0, 1)
      n.acts.Idle.setEffectiveWeight(1 - wk); n.acts.Walk.setEffectiveWeight(wk * (1 - run)); n.acts.Run.setEffectiveWeight(wk * run)
      n.acts.Walk.setEffectiveTimeScale(Math.max(0.4, sp / 1.45)); n.acts.Run.setEffectiveTimeScale(Math.max(0.6, sp / 4.2))
      const dist = Math.hypot(n.pos.x - px, n.pos.z - pz); if (dist < 55) n.mixer.update(dt)
      n.root.visible = dist < 100; n.root.position.set(n.pos.x, n.by, n.pos.z); n.root.rotation.y = n.yaw
      const sh = dist < 35; if (sh !== n.shadow) { n.shadow = sh; n.root.traverse((o: any) => { if (o.isMesh) o.castShadow = sh }) }
    }
  })
  ;(window as any).__npcs = npcs
  return <group ref={group} />
}
