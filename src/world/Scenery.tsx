import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Inst, mat } from './Inst'
import { bankAngle, bankZ, BACK_Z, boxes, circles, docks, farBankZ, PROM_W, ROAD_W, SIDEWALK_W, rng, slots, WATER_Y } from './layout'
import { facade, leafTex, leafCard } from './textures'
import { useStore, QUALITY } from '../store'
import { TIMES, WEATHER } from './atmosphere'

const nearSlot = (x: number, z: number, r: number) => slots.some(s => Math.hypot(s.x - x, s.z - z) < r)
const nearDock = (x: number, r: number) => docks.some(d => Math.abs(d.x - x) < r)

// ---------- deterministic layout (also registers collision once) ----------
interface Tree { x: number; z: number; s: number; r: number }
const trees: Tree[] = [], farTrees: Tree[] = [], lamps: { x: number; z: number }[] = [], benches: { x: number; z: number; rot: number }[] = []
interface Bld { x: number; z: number; w: number; d: number; h: number; rot: number; style: number }
const blds: Bld[] = [], back: Bld[] = [], farRow: Bld[] = []
const cafes: { x: number; z: number; rot: number }[] = []
;(() => {
  const R = rng(2024)
  for (let x = -262; x < 262; x += 21 + R() * 6) { const z = bankZ(x) - 4.4 - R() * 2.2; if (!nearSlot(x, z, 5.5) && !nearDock(x, 4)) trees.push({ x, z, s: 0.9 + R() * 0.45, r: 0.42 }) }
  for (let x = -270; x < 270; x += 15 + R() * 6) { const z = bankZ(x) - PROM_W + 1.8; trees.push({ x, z, s: 1 + R() * 0.4, r: 0.45 }) }
  for (let x = -270; x < 270; x += 13 + R() * 7) { const z = bankZ(x) - PROM_W - ROAD_W - 0.4; trees.push({ x, z, s: 0.85 + R() * 0.3, r: 0.4 }) }
  trees.forEach(t => circles.push({ x: t.x, z: t.z, r: t.r }))
  for (let x = -760; x < 760; x += 5 + R() * 9) { const o = R() > 0.4 ? 5 + R() * 9 : 36 + R() * 90; farTrees.push({ x, z: farBankZ(x) + o, s: 1.2 + R() * 1.1, r: 0 }) }
  for (let x = -760; x < 760; x += 9 + R() * 12) { const o = PROM_W + ROAD_W + SIDEWALK_W + 40 + R() * 160; farTrees.push({ x, z: bankZ(x) - o, s: 1.2 + R() * 1.4, r: 0 }) }
  for (let x = -252; x <= 252; x += 24) { const z = bankZ(x) - 1.7; if (!nearDock(x, 3)) { lamps.push({ x, z }); circles.push({ x, z, r: 0.3 }) } }
  for (let x = -246; x <= 246; x += 24) { const z = bankZ(x) - 2.6; if (!nearDock(x, 4) && !nearSlot(x, z, 4)) { benches.push({ x, z, rot: -bankAngle(x) }); boxes.push({ x, z, hw: 1, hd: 0.4, rot: -bankAngle(x) }) } }
  // buildings
  let x = -330; while (x < 330) { const w = [8, 12, 12, 16][Math.floor(R() * 4)], cx = x + w / 2, d = 14, h = 15.2 + (R() > 0.7 ? 1.5 : 0); const bz = bankZ(cx) + BACK_Z - d / 2 - 0.5
    const b = { x: cx, z: bz, w, d, h, rot: -bankAngle(cx), style: Math.floor(R() * 5) }; blds.push(b); boxes.push({ x: b.x, z: b.z, hw: w / 2, hd: d / 2, rot: b.rot }); x += w + 0.3 }
  x = -380; while (x < 380) { const w = 12 + R() * 6, cx = x + w / 2, d = 16, h = 20 + R() * 8; const bz = bankZ(cx) + BACK_Z - 40 - d / 2; back.push({ x: cx, z: bz, w: Math.round(w / 4) * 4, d, h, rot: -bankAngle(cx), style: Math.floor(R() * 5) }); x += w + 4 + R() * 8 }
  x = -700; while (x < 700) { const w = [8, 12, 16][Math.floor(R() * 3)], cx = x + w / 2, d = 14, h = 14 + R() * 8; farRow.push({ x: cx, z: farBankZ(cx) + 16 + d / 2, w, d, h, rot: -bankAngle(cx) + Math.PI, style: Math.floor(R() * 5) }); x += w + 1 + R() * 9 }
  for (const cx of [-205, -92, 18, 108, 196]) cafes.push({ x: cx, z: bankZ(cx) - PROM_W + 5.5, rot: -bankAngle(cx) })
  cafes.forEach(c => { for (let k = 0; k < 3; k++) circles.push({ x: c.x + (k - 1) * 4.2, z: c.z, r: 0.9 }) })
})()

// ---------- Trees ----------
function leafMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: leafTex(), roughness: 0.78, color: '#ffffff' })
  const uni = { uTime: { value: 0 } }
  m.onBeforeCompile = s => {
    s.uniforms.uTime = uni.uTime
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
#ifdef USE_INSTANCING
 vec4 ip = instanceMatrix * vec4(position,1.0); float ph = ip.x*.21+ip.z*.17;
 transformed.x += (sin(uTime*1.4+ph)*.1 + sin(uTime*3.1+ph*2.)*.03);
 transformed.z += cos(uTime*1.1+ph*1.3)*.08;
 transformed.y += sin(uTime*2.2+ph)*.03;
#endif`)
  }
  ;(m as any).userData.uni = uni; return m
}
function cardMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: leafCard(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.7 })
  const uni = { uTime: { value: 0 } }
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = uni.uTime
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
#ifdef USE_INSTANCING
 vec4 ip = instanceMatrix * vec4(position,1.0); float ph = ip.x*.23+ip.z*.19;
 transformed.x += sin(uTime*1.7+ph+position.y*3.)*.07; transformed.y += cos(uTime*2.3+ph)*.05;
#endif`)
  }
  ;(m as any).userData.uni = uni; return m
}
export function Trees() {
  const q = useStore(s => s.quality)
  const mats = useMemo(() => ({ card: cardMaterial(), leaf: leafMaterial(), bark: new THREE.MeshStandardMaterial({ color: '#4a3b2c', roughness: 1 }) }), [])
  const geo = useMemo(() => {
    let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 3); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4); const p = g.getAttribute('position'); const R = rng(9)
    const v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = Math.sin(v.x * 5.1) * Math.cos(v.y * 4.3) * Math.sin(v.z * 5.7); v.multiplyScalar(1 + n * 0.18 + (R() - 0.5) * 0.04); p.setXYZ(i, v.x, v.y * 0.82, v.z) }
    g.computeVertexNormals(); const t = new THREE.CylinderGeometry(0.16, 0.3, 1, 8); t.translate(0, 0.5, 0); return { crown: g, trunk: t, card: new THREE.PlaneGeometry(1, 1) }
  }, [])
  const data = useMemo(() => {
    const k = QUALITY[q].trees, all = [...trees, ...farTrees.filter((_, i) => (i % 100) / 100 < k)]
    const R = rng(77), crown: THREE.Matrix4[] = [], col: THREE.Color[] = [], trunk: THREE.Matrix4[] = [], cards: THREE.Matrix4[] = [], ccol: THREE.Color[] = []
    all.forEach(t => {
      const ry = R() * 6.28; trunk.push(mat(t.x, 0, t.z, ry, t.s, 5.4 * t.s, t.s))
      const base = new THREE.Color().setHSL(0.26 + R() * 0.05, 0.38 + R() * 0.12, 0.2 + R() * 0.07)
      for (let i = 0; i < 46; i++) { const a = R() * 6.28, el = Math.acos(1 - R() * 1.4), rr = (2.6 + R() * 1.6) * t.s
        const cx = t.x + Math.cos(a) * Math.sin(el) * rr * 1.1, cy = (7.2 + Math.cos(el) * 2.6) * t.s, cz = t.z + Math.sin(a) * Math.sin(el) * rr * 1.1, sz = (2.4 + R() * 1.8) * t.s
        cards.push(mat(cx, cy, cz, R() * 6.28, sz, sz, sz, (R() - 0.5) * 1.6, (R() - 0.5) * 1.2)); ccol.push(base.clone().offsetHSL(0, 0.1, 0.2 + (R() - 0.3) * 0.12)) }
      for (let i = 0; i < 4; i++) { const a = R() * 6.28, rr = i === 0 ? 0 : 1.4 + R() * 1.1; const sz = (1.5 + R() * 0.8) * t.s
        crown.push(mat(t.x + Math.cos(a) * rr * t.s, (i === 0 ? 7.8 : 6.2 + R() * 2.4) * t.s, t.z + Math.sin(a) * rr * t.s, R() * 6, sz, sz * 0.9, sz)); col.push(base.clone().offsetHSL(0, 0, (R() - 0.5) * 0.05)) }
    })
    return { crown, col, trunk, cards, ccol }
  }, [q])
  useFrame(({ clock }) => { mats.leaf.userData.uni.uTime.value = clock.elapsedTime; mats.card.userData.uni.uTime.value = clock.elapsedTime })
  return <group>
    <Inst geometry={geo.trunk} material={mats.bark} matrices={data.trunk} />
    <Inst geometry={geo.crown} material={mats.leaf} matrices={data.crown} colors={data.col} />
    <Inst geometry={geo.card} material={mats.card} matrices={data.cards} colors={data.ccol} />
  </group>
}

// ---------- Lamps, benches, railings ----------
const lampHeads: THREE.MeshStandardMaterial[] = []
export function Furniture() {
  const g = useMemo(() => ({
    pole: new THREE.CylinderGeometry(0.06, 0.1, 1, 10), head: new THREE.SphereGeometry(0.28, 16, 12), cap: new THREE.ConeGeometry(0.36, 0.3, 12),
    post: new THREE.CylinderGeometry(0.045, 0.05, 1, 8), rail: new THREE.BoxGeometry(1, 0.045, 0.045), base: new THREE.CylinderGeometry(0.2, 0.26, 0.5, 10), box: new THREE.BoxGeometry(1, 1, 1),
  }), [])
  const m = useMemo(() => {
    const metal = new THREE.MeshStandardMaterial({ color: '#141414', metalness: 0.7, roughness: 0.38 })
    const glow = new THREE.MeshStandardMaterial({ color: '#fff4dc', emissive: '#ffb869', emissiveIntensity: 0.05 }); lampHeads.push(glow)
    const wood = new THREE.MeshStandardMaterial({ color: '#6a4a2e', roughness: 0.7 })
    return { metal, glow, wood }
  }, [])
  const d = useMemo(() => {
    const pole: THREE.Matrix4[] = [], head: THREE.Matrix4[] = [], cap: THREE.Matrix4[] = [], base: THREE.Matrix4[] = []
    lamps.forEach(l => { pole.push(mat(l.x, 2.2, l.z, 0, 1, 4.4, 1)); base.push(mat(l.x, 0.25, l.z)); head.push(mat(l.x, 4.6, l.z)); cap.push(mat(l.x, 4.95, l.z)) })
    const post: THREE.Matrix4[] = [], top: THREE.Matrix4[] = [], mid: THREE.Matrix4[] = []
    for (let x = -256; x < 256; x += 2) { if (docks.some(dk => x > dk.x - dk.w / 2 - 1.4 && x < dk.x + dk.w / 2 + 1.4)) continue
      const z = bankZ(x) + 0.05, z2 = bankZ(x + 2) + 0.05, a = Math.atan2(-(z2 - z), 2), L = Math.hypot(2, z2 - z)
      post.push(mat(x, 0.55, z, 0, 1, 1.1, 1)); top.push(mat(x + 1, 1.08, (z + z2) / 2, a, L, 1, 1)); mid.push(mat(x + 1, 0.62, (z + z2) / 2, a, L, 1, 1)) }
    const seat: THREE.Matrix4[] = [], back: THREE.Matrix4[] = [], leg: THREE.Matrix4[] = []
    benches.forEach(b => { const c = Math.cos(b.rot), s = Math.sin(b.rot)
      const off = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, tilt = 0) => mat(b.x + lx * c + lz * s, ly, b.z - lx * s + lz * c, b.rot, sx, sy, sz, tilt)
      seat.push(off(0, 0.46, 0, 2, 0.06, 0.5)); back.push(off(0, 0.78, -0.24, 2, 0.4, 0.05, -0.18)); leg.push(off(-0.85, 0.23, 0, 0.06, 0.46, 0.45), off(0.85, 0.23, 0, 0.06, 0.46, 0.45)) })
    return { pole, head, cap, base, post, top, mid, seat, back, leg }
  }, [])
  useFrame(() => { const A = TIMES[useStore.getState().time]; lampHeads.forEach(h => h.emissiveIntensity = 0.1 + Math.max(A.night, A.elev < 4 ? 0.55 : 0) * 5) })
  return <group>
    <Inst geometry={g.pole} material={m.metal} matrices={d.pole} /><Inst geometry={g.base} material={m.metal} matrices={d.base} />
    <Inst geometry={g.head} material={m.glow} matrices={d.head} cast={false} /><Inst geometry={g.cap} material={m.metal} matrices={d.cap} />
    <Inst geometry={g.post} material={m.metal} matrices={d.post} /><Inst geometry={g.rail} material={m.metal} matrices={d.top} /><Inst geometry={g.rail} material={m.metal} matrices={d.mid} />
    <Inst geometry={g.box} material={m.wood} matrices={d.seat} /><Inst geometry={g.box} material={m.wood} matrices={d.back} /><Inst geometry={g.box} material={m.metal} matrices={d.leg} />
  </group>
}
/** A few real point lights hop between the lamps nearest the camera, so night lighting is physically lit where it matters. */
export function LampLights() {
  const refs = useRef<THREE.PointLight[]>([])
  useFrame(({ camera }) => {
    const A = TIMES[useStore.getState().time], on = Math.max(A.night, A.elev < 4 ? 0.55 : 0)
    const near = lamps.map(l => ({ l, d: Math.hypot(l.x - camera.position.x, l.z - camera.position.z) })).sort((a, b) => a.d - b.d).slice(0, 5)
    refs.current.forEach((p, i) => { if (!p || !near[i]) return; p.position.set(near[i].l.x, 4.5, near[i].l.z); p.intensity = on * 90 })
  })
  return <>{[0, 1, 2, 3, 4].map(i => <pointLight key={i} ref={el => { if (el) refs.current[i] = el }} color="#ffb768" distance={30} decay={2} />)}</>
}

// ---------- Buildings ----------
const winMats: THREE.MeshStandardMaterial[] = []
export function Buildings() {
  const items = useMemo(() => {
    const out: JSX.Element[] = []
    const texCache: Record<string, { map: THREE.Texture; emissive: THREE.Texture }> = {}
    const get = (style: number, w: number) => { const k = style + ':' + w; if (!texCache[k]) { const f = facade(style); f.map.repeat.set(w / 4, 1); f.emissive.repeat.set(w / 4, 1); texCache[k] = f } return texCache[k] }
    const walls = ['#cdbf9f', '#bfb394', '#c9b59a', '#b9bcb0', '#cfc6b3']
    const roofMat = new THREE.MeshStandardMaterial({ color: '#363a40', roughness: 0.75 })
    const roofG = new THREE.CylinderGeometry(1, 1, 1, 3, 1, false, Math.PI / 2)
    const mk = (b: Bld, i: number, tall: boolean) => {
      const f = get(b.style, b.w); const fm = new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.emissive, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.85 }); winMats.push(fm)
      const hFloors = b.h / 16
      return <group key={(tall ? 'b' : 'f') + i} position={[b.x, 0, b.z]} rotation={[0, b.rot, 0]}>
        <mesh position={[0, b.h / 2, 0]} castShadow receiveShadow><boxGeometry args={[b.w, b.h, b.d]} /><meshStandardMaterial color={walls[b.style]} roughness={0.9} /></mesh>
        <mesh position={[0, b.h / 2, b.d / 2 + 0.03]} receiveShadow scale={[1, hFloors, 1]}><planeGeometry args={[b.w, 16]} /><primitive object={fm} attach="material" /></mesh>
        <mesh geometry={roofG} material={roofMat} position={[0, b.h + b.d * 0.12, 0]} rotation={[0, 0, Math.PI / 2]} scale={[b.d * 0.5 * 1.1, b.w + 0.6, b.d * 0.5 * 0.5]} castShadow />
        {[-0.3, 0.25].map((u, k) => <mesh key={k} position={[b.w * u, b.h + b.d * 0.2, -1]} castShadow><boxGeometry args={[0.9, 2.6, 0.9]} /><meshStandardMaterial color="#7a6556" roughness={1} /></mesh>)}
      </group>
    }
    blds.forEach((b, i) => out.push(mk(b, i, false))); back.forEach((b, i) => out.push(mk(b, i, true))); farRow.forEach((b, i) => out.push(mk(b, 1000 + i, true)))
    return out
  }, [])
  useFrame(() => { const A = TIMES[useStore.getState().time], v = Math.max(A.night, A.elev < 5 ? 0.6 : 0) * 0.9; winMats.forEach(m => m.emissiveIntensity = v) })
  return <group>{items}</group>
}

// ---------- Cafés ----------
export function Cafes() {
  const g = useMemo(() => ({ cone: new THREE.ConeGeometry(1.9, 0.55, 10), pole: new THREE.CylinderGeometry(0.03, 0.03, 2.5, 6), table: new THREE.CylinderGeometry(0.45, 0.45, 0.04, 16), tleg: new THREE.CylinderGeometry(0.03, 0.03, 0.74, 6), chair: new THREE.BoxGeometry(0.42, 0.04, 0.42) }), [])
  const m = useMemo(() => ({ cream: new THREE.MeshStandardMaterial({ color: '#efe4cb', roughness: 0.9, side: THREE.DoubleSide }), dark: new THREE.MeshStandardMaterial({ color: '#1a1a1a', metalness: 0.6, roughness: 0.5 }), wood: new THREE.MeshStandardMaterial({ color: '#8b6a45', roughness: 0.6 }) }), [])
  const d = useMemo(() => {
    const cone: THREE.Matrix4[] = [], pole: THREE.Matrix4[] = [], table: THREE.Matrix4[] = [], leg: THREE.Matrix4[] = [], chair: THREE.Matrix4[] = []
    cafes.forEach(c => { const cs = Math.cos(c.rot), sn = Math.sin(c.rot)
      for (let k = -1; k <= 1; k++) { const lx = k * 4.2, x = c.x + lx * cs, z = c.z - lx * sn
        cone.push(mat(x, 2.6, z)); pole.push(mat(x, 1.25, z)); table.push(mat(x, 0.76, z)); leg.push(mat(x, 0.37, z))
        for (let q = 0; q < 3; q++) { const a = q * 2.1 + k; chair.push(mat(x + Math.cos(a) * 0.85, 0.45, z + Math.sin(a) * 0.85, -a)) } } })
    return { cone, pole, table, leg, chair }
  }, [])
  return <group><Inst geometry={g.cone} material={m.cream} matrices={d.cone} /><Inst geometry={g.pole} material={m.dark} matrices={d.pole} /><Inst geometry={g.table} material={m.wood} matrices={d.table} /><Inst geometry={g.tleg} material={m.dark} matrices={d.leg} /><Inst geometry={g.chair} material={m.wood} matrices={d.chair} /></group>
}

// ---------- Docks, boats, bridge ----------
function hull(L: number, W: number, H: number) {
  const s = new THREE.Shape(); s.moveTo(-L / 2, -W / 2 * 0.9); s.lineTo(L * 0.2, -W / 2); s.quadraticCurveTo(L / 2 + 1, 0, L * 0.2, W / 2); s.lineTo(-L / 2, W / 2 * 0.9); s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.1, bevelSegments: 3, curveSegments: 20 }); g.rotateX(-Math.PI / 2); return g
}
function Yacht({ L = 14, ...p }: { L?: number } & JSX.IntrinsicElements['group']) {
  const g = useMemo(() => hull(L, L * 0.3, 1.1), [L])
  return <group {...p}>
    <mesh geometry={g} position={[0, -0.9, 0]} castShadow><meshStandardMaterial color="#f2f0ea" roughness={0.25} metalness={0.1} /></mesh>
    <mesh position={[-L * 0.05, 1.05, 0]} castShadow><boxGeometry args={[L * 0.45, 0.9, L * 0.2]} /><meshStandardMaterial color="#f7f6f1" roughness={0.3} /></mesh>
    <mesh position={[-L * 0.05, 1.05, 0]}><boxGeometry args={[L * 0.46, 0.35, L * 0.205]} /><meshStandardMaterial color="#10161c" roughness={0.1} metalness={0.6} /></mesh>
    <mesh position={[-L * 0.12, 1.9, 0]} castShadow><boxGeometry args={[L * 0.22, 0.55, L * 0.15]} /><meshStandardMaterial color="#f7f6f1" roughness={0.3} /></mesh>
    <mesh position={[0, -0.82, 0]}><boxGeometry args={[L * 0.98, 0.06, L * 0.27]} /><meshStandardMaterial color="#142D25" /></mesh>
  </group>
}
export function Docks() {
  const boat = useRef<THREE.Group>(null!)
  useFrame(({ clock }) => { const t = clock.elapsedTime * 0.04, x = ((t * 100) % 800) - 400, z = bankZ(x) + 34; boat.current.position.set(x, WATER_Y + 0.5 + Math.sin(clock.elapsedTime * 1.2) * 0.04, z); boat.current.rotation.set(0, -bankAngle(x) + Math.PI, Math.sin(clock.elapsedTime * 0.8) * 0.015) })
  return <group>
    {docks.map((d, i) => { const z0 = bankZ(d.x), n = Math.floor(d.len / 0.3)
      return <group key={i}>
        <mesh position={[d.x, -0.12, z0 + d.len / 2 - 0.4]} castShadow receiveShadow><boxGeometry args={[d.w, 0.16, d.len]} /><meshStandardMaterial color="#6e5a44" roughness={0.9} /></mesh>
        {Array.from({ length: Math.floor(d.len / 2.5) }).map((_, k) => [-1, 1].map(sd => <mesh key={k + '_' + sd} position={[d.x + sd * (d.w / 2 - 0.1), -2, z0 + 1 + k * 2.5]} castShadow><cylinderGeometry args={[0.13, 0.13, 3.6, 8]} /><meshStandardMaterial color="#3d3126" roughness={1} /></mesh>))}
        {Array.from({ length: n }).map((_, k) => <mesh key={k} position={[d.x, -0.03, z0 + k * 0.3 + 0.2]}><boxGeometry args={[d.w - 0.05, 0.015, 0.012]} /><meshBasicMaterial color="#2a2118" /></mesh>)}
      </group> })}
    <Yacht position={[docks[1].x + 6.5, WATER_Y + 0.65, bankZ(docks[1].x) + 18]} rotation={[0, Math.PI / 2, 0]} L={18} />
    <Yacht position={[docks[0].x - 5, WATER_Y + 0.65, bankZ(docks[0].x) + 14]} rotation={[0, Math.PI / 2 + 0.05, 0]} L={13} />
    <Yacht position={[docks[2].x + 5, WATER_Y + 0.65, bankZ(docks[2].x) + 16]} rotation={[0, Math.PI / 2 - 0.04, 0]} L={15} />
    <Yacht position={[docks[1].x - 4.6, WATER_Y + 0.55, bankZ(docks[1].x) + 10]} rotation={[0, Math.PI / 2, 0]} L={7} />
    <group ref={boat}><Yacht L={11} /></group>
  </group>
}
export function Bridge() {
  const cx = 335, z0 = bankZ(cx) - 2, z1 = farBankZ(cx) + 2, L = z1 - z0
  const g = useMemo(() => {
    const s = new THREE.Shape(); s.moveTo(0, -8); s.lineTo(L, -8); s.lineTo(L, 1.8); s.lineTo(0, 1.8); s.closePath()
    const n = 5, span = (L - 8) / n, r = Math.min(span * 0.42, 3.8)
    for (let i = 0; i < n; i++) { const c = 4 + span * (i + 0.5), h = new THREE.Path(); h.moveTo(c - r, -8); h.lineTo(c - r, -3); h.absarc(c, -3, r, Math.PI, 0, true); h.lineTo(c + r, -8); h.closePath(); s.holes.push(h) }
    return new THREE.ExtrudeGeometry(s, { depth: 9, bevelEnabled: false, curveSegments: 24 })
  }, [L])
  return <mesh geometry={g} position={[cx + 4.5, 0, z0]} rotation={[0, -Math.PI / 2, 0]} castShadow receiveShadow>
    <meshStandardMaterial color="#9a9384" roughness={0.95} side={THREE.DoubleSide} />
  </mesh>
}
