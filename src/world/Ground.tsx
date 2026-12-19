import { useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { bankZ, farBankZ, PROM_W, ROAD_W, SIDEWALK_W, WATER_Y } from './layout'
import { pbr } from './pbr'
import { useStore } from '../store'
import { WEATHER } from './atmosphere'

/** Strip between two z-functions of x, UVs in world metres / scale. */
function ribbon(x0: number, x1: number, n: number, za: (x: number) => number, zb: (x: number) => number, y: number, scale: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; const a = za(x), b = zb(x); pos.push(x, y, a, x, y, b); uv.push(x / scale, a / scale, x / scale, b / scale) }
  for (let i = 0; i < n; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals()
  // ensure up-facing
  const nrm = g.getAttribute('normal'); if (nrm.getY(0) < 0) { g.setIndex(idx.map((_, i, a) => (i % 3 === 0 ? a[i] : i % 3 === 1 ? a[i + 1] : a[i - 1]))); g.computeVertexNormals() }
  return g
}
function wall(x0: number, x1: number, n: number, z: (x: number) => number, y0: number, y1: number, flip: boolean) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []
  for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, zz = z(x); pos.push(x, y0, zz, x, y1, zz); uv.push(x / 3, 0, x / 3, (y1 - y0) / 3) }
  for (let i = 0; i < n; i++) { const k = i * 2; if (flip) idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); else idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g
}
export function Ground() {
  const X0 = -760, X1 = 760, N = 760
  const mats = useMemo(() => ({ prom: pbr('sidewalk', { tint: '#ece3d3', normalScale: 1.1, envMapIntensity: 0.4 }), road: pbr('asphalt', { normalScale: 1.0, envMapIntensity: 0.3 }), walk: pbr('paver', { tint: '#b9aea3', macro: 0.3 }), grass: pbr('grass', { tint: '#b9c98f', macro: 0.35, envMapIntensity: 0.2 }), wall: pbr('wall', { tint: '#cfc7b8', side: THREE.DoubleSide }) }), [])
  const geo = useMemo(() => ({
    prom: ribbon(X0, X1, N, x => bankZ(x) - PROM_W, x => bankZ(x), 0, 2.6),
    road: ribbon(X0, X1, N, x => bankZ(x) - PROM_W - ROAD_W, x => bankZ(x) - PROM_W, -0.02, 4),
    walk: ribbon(X0, X1, N, x => bankZ(x) - PROM_W - ROAD_W - SIDEWALK_W, x => bankZ(x) - PROM_W - ROAD_W, 0.04, 2.6),
    inland: ribbon(X0, X1, N, x => bankZ(x) - 190, x => bankZ(x) - PROM_W - ROAD_W - SIDEWALK_W, -0.05, 6),
    far: ribbon(X0, X1, N, x => farBankZ(x), x => farBankZ(x) + 190, 0.2, 6),
    wallNear: wall(X0, X1, N, x => bankZ(x), WATER_Y - 0.6, 0, false),
    wallFar: wall(X0, X1, N, x => farBankZ(x), WATER_Y - 0.6, 0.2, true),
  }), [])
  useFrame(() => {
    const W = WEATHER[useStore.getState().weather]
    const m = mats.prom
    m.roughness += ((1 - W.wet * 0.62) - m.roughness) * 0.03
    const k = 1 - W.wet * 0.38; m.color.setScalar(m.color.r + (k - m.color.r) * 0.03)
    m.envMapIntensity += ((0.35 + W.wet * 1.1) - m.envMapIntensity) * 0.03
  })
  return (
    <group>
      <mesh geometry={geo.prom} receiveShadow material={mats.prom} />
      <mesh geometry={geo.road} receiveShadow><primitive object={mats.road} attach="material" /></mesh>
      <mesh geometry={geo.walk} receiveShadow><primitive object={mats.walk} attach="material" /></mesh>
      <mesh geometry={geo.inland} receiveShadow><primitive object={mats.grass} attach="material" /></mesh>
      <mesh geometry={geo.far} receiveShadow><primitive object={mats.grass} attach="material" /></mesh>
      <mesh geometry={geo.wallNear} castShadow receiveShadow><primitive object={mats.wall} attach="material" /></mesh>
      <mesh geometry={geo.wallFar} receiveShadow><primitive object={mats.wall} attach="material" /></mesh>
      {/* river bed */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -9, 130]}><planeGeometry args={[1600, 600]} /><meshBasicMaterial color="#05100f" /></mesh>
      {/* coping stone along the embankment edge */}
      <Coping />
    </group>
  )
}
function Coping() {
  const g = useMemo(() => { const pos: number[] = [], idx: number[] = []; const n = 500
    for (let i = 0; i <= n; i++) { const x = -250 + i; const z = bankZ(x); pos.push(x, 0.0, z - 0.45, x, 0.22, z - 0.45, x, 0.22, z + 0.15, x, 0.0, z + 0.15) }
    for (let i = 0; i < n; i++) { const k = i * 4; idx.push(k + 1, k + 5, k + 2, k + 2, k + 5, k + 6, k + 3, k + 2, k + 7, k + 2, k + 6, k + 7, k, k + 4, k + 1, k + 1, k + 4, k + 5) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g }, [])
  return <mesh geometry={g} castShadow receiveShadow><meshStandardMaterial color="#a39d90" roughness={0.8} side={THREE.DoubleSide} /></mesh>
}
