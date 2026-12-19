import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store'
import { TIMES, WEATHER } from './atmosphere'
import { cloudTex } from './textures'
import { rng, terrainH, corridorDist } from './layout'
import { noiseTex, leafCard } from './textures'
import { Inst, mat } from './Inst'

function Terrain() {
  const { geo, tex } = useMemo(() => {
    const N = 150, S = 3200, st = S / N, pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [], vert = new Map<number, number>()
    const c = new THREE.Color(), R = rng(5)
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = -S / 2 + i * st, z = -S / 2 + j * st - 200, d = corridorDist(x, z), h = d < 0 ? -9 : terrainH(x, z) - 0.6
      pos.push(x, h, z); uv.push(x / 40, z / 40)
      const f = 0.5 + 0.5 * Math.sin(x * 0.013) * Math.sin(z * 0.011 + 1), hh = Math.min(1, Math.max(0, (h) / 90))
      c.setHSL(0.24 + 0.05 * f - hh * 0.04, 0.34 - hh * 0.18, 0.2 + 0.1 * f + hh * 0.12 + (R() - 0.5) * 0.02); col.push(c.r, c.g, c.b)
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, c2 = a + N + 1, d2 = c2 + 1
      const hs = [a, b, c2, d2].map(k => pos[k * 3 + 1]); if (hs.some(h => h < -5)) continue   // leave the river corridor open
      idx.push(a, c2, b, b, c2, d2)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
    return { geo: g, tex: noiseTex([86, 108, 62], 46, 1, 71, 30000) }
  }, [])
  tex.repeat.set(1, 1)
  return <mesh geometry={geo} receiveShadow><meshStandardMaterial map={tex} vertexColors roughness={1} /></mesh>
}
function HillWoods() {
  const mats = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: leafCard(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 })
    return { card: m, bark: new THREE.MeshStandardMaterial({ color: '#3d3226', roughness: 1 }) }
  }, [])
  const geo = useMemo(() => ({ card: new THREE.PlaneGeometry(1, 1), cone: new THREE.IcosahedronGeometry(1, 1), trunk: new THREE.CylinderGeometry(0.2, 0.4, 1, 5) }), [])
  const d = useMemo(() => {
    const R = rng(404), cards: THREE.Matrix4[] = [], cc: THREE.Color[] = [], blobs: THREE.Matrix4[] = [], bc: THREE.Color[] = [], trunks: THREE.Matrix4[] = []
    for (let k = 0; k < 9000 && trunks.length < 1500; k++) {
      const x = (R() - 0.5) * 2600, z = (R() - 0.5) * 2600 - 200, dd = corridorDist(x, z); if (dd < 150) continue
      const forest = 0.5 + 0.5 * Math.sin(x * 0.009 + 0.7) * Math.sin(z * 0.008 + 2) + (R() - 0.5) * 0.35; if (forest < 0.42) continue
      const y = terrainH(x, z) - 0.6, s = 3.2 + R() * 3.2
      trunks.push(mat(x, y, z, 0, s * 0.35, s * 2.2, s * 0.35))
      const base = new THREE.Color().setHSL(0.25 + R() * 0.06, 0.38, 0.17 + R() * 0.07)
      blobs.push(mat(x, y + s * 3.4, z, R() * 6, s * 1.9, s * 1.5, s * 1.9)); bc.push(base.clone())
      for (let i = 0; i < 9; i++) { const a = R() * 6.28, rr = R() * s * 1.5; cards.push(mat(x + Math.cos(a) * rr, y + s * (2.6 + R() * 2.1), z + Math.sin(a) * rr, R() * 6, s * 2.4, s * 2.4, s * 2.4, (R() - 0.5) * 1.4, (R() - 0.5))); cc.push(base.clone().offsetHSL(0, 0.05, 0.12 * R())) }
    }
    return { cards, cc, blobs, bc, trunks }
  }, [])
  const blobMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 1, flatShading: false }), [])
  return <group>
    <Inst geometry={geo.trunk} material={mats.bark} matrices={d.trunks} cast={false} />
    <Inst geometry={geo.cone} material={blobMat} matrices={d.blobs} colors={d.bc} cast={false} />
    <Inst geometry={geo.card} material={mats.card} matrices={d.cards} colors={d.cc} cast={false} />
  </group>
}
/** Layered ridgelines on the horizon (colour follows the fog so they sit in the atmosphere) and a drifting cloud deck. */
export function Backdrop() {
  const rings = useMemo(() => [2100, 2500, 3000].map((r, k) => {
    const n = 360, pos: number[] = [], idx: number[] = [], R = rng(50 + k)
    const ph = [R() * 6, R() * 6, R() * 6]
    for (let i = 0; i <= n; i++) { const a = i / n * 6.2832, h = (60 + k * 40) * (0.55 + 0.45 * Math.sin(a * 3 + ph[0]) * Math.sin(a * 7 + ph[1]) + 0.25 * Math.sin(a * 17 + ph[2])) + 10
      pos.push(Math.cos(a) * r, -20, Math.sin(a) * r, Math.cos(a) * r, Math.max(8, h), Math.sin(a) * r) }
    for (let i = 0; i < n; i++) { const j = i * 2; idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
    return { g, mat: new THREE.MeshBasicMaterial({ color: '#6c7f72', fog: false, side: THREE.DoubleSide }), k }
  }), [])
  const tex = useMemo(() => cloudTex(), [])
  const clouds = useMemo(() => { const R = rng(88); return Array.from({ length: 46 }, () => ({ x: (R() - 0.5) * 3600, y: 320 + R() * 320, z: (R() - 0.5) * 3600, s: 380 + R() * 520, o: 0.5 + R() * 0.5 })) }, [])
  const grp = useRef<THREE.Group>(null!), mats = useRef<THREE.SpriteMaterial[]>([])
  useFrame(({ clock, scene }) => {
    const s = useStore.getState(), A = TIMES[s.time], W = WEATHER[s.weather], fog = (scene.fog as THREE.FogExp2)?.color
    rings.forEach(r => { r.mat.color.copy(fog ?? new THREE.Color('#888')).lerp(new THREE.Color('#2f4a3a'), 0.55 - r.k * 0.17).multiplyScalar(A.night > 0.5 ? 0.5 : 1) })
    const sun = new THREE.Color(A.sunColor).lerp(new THREE.Color('#ffffff'), 0.5), amb = new THREE.Color(A.skyHorizon).multiplyScalar(A.night > 0.5 ? 0.18 : 1)
    mats.current.forEach((m, i) => { m.color.copy(amb).lerp(sun, 0.35); m.opacity = Math.min(1, W.cloud * 1.1 + 0.06) * clouds[i].o * (A.night > 0.8 ? 0.4 : 1) })
    grp.current.position.x = (clock.elapsedTime * 3) % 3600 - 1800
  })
  return <group>
    <Terrain /><HillWoods />
    {rings.map((r, i) => <mesh key={i} geometry={r.g} material={r.mat} frustumCulled={false} renderOrder={-1} />)}
    <group ref={grp}>{clouds.map((c, i) => <sprite key={i} position={[c.x, c.y, c.z]} scale={[c.s, c.s * 0.42, 1]}>
      <spriteMaterial ref={(m: any) => { if (m) mats.current[i] = m }} map={tex} transparent depthWrite={false} fog={false} /></sprite>)}</group>
  </group>
}
