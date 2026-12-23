import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { MAKERS, ALL_VEHICLES, type Vehicle } from '../data/vehicles'
import { slots, zones } from './layout'
import { labelTex } from './textures'
import { useStore } from '../store'

export const hasModel = (id: string) => { const v = ALL_VEHICLES.find(x => x.id === id); return !!v && v.status === 'ready' && !!v.lods }
const BASE = (import.meta as any).env?.BASE_URL || './'
const url = (p: string) => BASE + p

const SKIP = /glass|window|windshield|lens|light|lamp|plate|chrome|badge|logo|tire|tyre|rubber|rim|brake|caliper|disc|carbon|interior|seat|trim|grille|grill|mirror|exhaust/i
/** Clone the loaded scene, give every mesh shadows, tint plain-white bodies to the exhibit colour. */
function prepare(src: THREE.Object3D, v: Vehicle, shadow: boolean) {
  const s = src.clone(true)
  const tint = v.tint ? new THREE.Color(v.tint) : null
  const cache = new Map<THREE.Material, THREE.Material>()
  s.traverse((o: any) => {
    if (!o.isMesh) return
    o.castShadow = shadow; o.receiveShadow = true; o.frustumCulled = true
    const m = o.material as THREE.MeshStandardMaterial
    if (m && tint && !m.map && !SKIP.test(m.name || '') && m.color && m.color.r > 0.8 && m.color.g > 0.8 && m.color.b > 0.8 && m.opacity > 0.9) {
      let c = cache.get(m) as THREE.MeshStandardMaterial | undefined
      if (!c) { c = m.clone(); c.color = tint.clone(); (c as any).roughness = Math.min(c.roughness, 0.38); (c as any).metalness = Math.max(c.metalness, 0.35); cache.set(m, c) }
      o.material = c
    }
    if (m && 'envMapIntensity' in m) (m as any).envMapIntensity = 1.15
  })
  return s
}
export function Car({ v, lod, shadow = lod <= 0 }: { v: Vehicle; lod: number; shadow?: boolean }) {
  const g = useGLTF(url(v.lods![Math.min(lod, v.lods!.length - 1)])) as any
  const scene = useMemo(() => prepare(g.scene, v, shadow), [g, v, shadow])
  return <primitive object={scene} />
}
/** Streams a vehicle: LOD by distance (0–15 full, 15–60 high, 60–150 low, >150 culled). */
function Streamed({ v, flip }: { v: Vehicle; flip: boolean }) {
  const ref = useRef<THREE.Group>(null!)
  const { camera } = useThree()
  const [lod, setLod] = useState(-1)
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const q = useStore(s => s.quality)
  useEffect(() => { /* force re-evaluation when quality changes */ setLod(-1) }, [q])
  useFrame(({ clock }) => {
    if (Math.floor(clock.elapsedTime * 2) === (ref.current as any)._t) return; (ref.current as any)._t = Math.floor(clock.elapsedTime * 2)
    ref.current.getWorldPosition(tmp); const d = tmp.distanceTo(camera.position)
    const cap = q === 'mobile' || q === 'low' ? 1 : 0
    const want = d > 105 ? -1 : d > 45 ? 2 : d > 15 ? Math.max(1, cap) : cap
    setLod(l => (l === want ? l : want))
  })
  const driven = useStore(s => s.driving === v.id)
  return <group ref={ref} rotation={[0, flip ? -Math.PI / 2 : Math.PI / 2, 0]} visible={!driven}>
    {lod >= 0 && <Suspense fallback={null}><Car v={v} lod={lod} /></Suspense>}
  </group>
}
function Placard({ v }: { v: Vehicle }) {
  const note = v.status === 'failed' ? 'MODEL UNAVAILABLE' : 'MODEL UNDER REVIEW'
  const tex = useMemo(() => labelTex([{ t: `${v.make} ${v.model}`, size: 40, font: '500' }, { t: note, size: 20, spacing: 5, color: '#C6AD7B' }, { t: v.years || ' ', size: 17, spacing: 2, color: '#d8d2c2' }], 512, 256), [v, note])
  return <group>
    <mesh position={[0, 1.15, 2.9]} rotation={[-0.25, 0, 0]} castShadow><boxGeometry args={[2.2, 1.1, 0.05]} /><meshStandardMaterial map={tex} roughness={0.6} /></mesh>
    <mesh position={[0, 0.55, 2.85]}><cylinderGeometry args={[0.035, 0.035, 1.1, 6]} /><meshStandardMaterial color="#C6AD7B" metalness={0.8} roughness={0.35} /></mesh>
    <lineSegments position={[0, 0.02, 0]}><edgesGeometry args={[new THREE.BoxGeometry(4.6, 0.001, 1.95)]} /><lineBasicMaterial color="#C6AD7B" transparent opacity={0.8} /></lineSegments>
  </group>
}
function Plaque({ v }: { v: Vehicle }) {
  const tex = useMemo(() => labelTex([{ t: v.model.toUpperCase(), size: 34, spacing: 4 }, { t: `${v.make}${v.years ? ' · ' + v.years : ''}`, size: 20, spacing: 3, color: '#C6AD7B' }], 512, 128), [v])
  return <mesh position={[0, 0.34, 1.85]} rotation={[-0.9, 0, 0]}><planeGeometry args={[1.1, 0.28]} /><meshStandardMaterial map={tex} roughness={0.5} /></mesh>
}
export function Bays() {
  const plinthMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1b1d1c', roughness: 0.4, metalness: 0.15 }), [])
  const ring = useMemo(() => new THREE.MeshStandardMaterial({ color: '#C6AD7B', metalness: 0.85, roughness: 0.3 }), [])
  return <group>
    {slots.map(s => { const v = ALL_VEHICLES.find(x => x.id === s.id)!, ok = hasModel(v.id)
      return <group key={s.id} position={[s.x, 0, s.z]} rotation={[0, s.rot, 0]}>
        <mesh position={[0, s.hyper ? 0.15 : 0.07, 0]} receiveShadow castShadow material={plinthMat}><boxGeometry args={[s.hyper ? 6.4 : 5.6, s.hyper ? 0.3 : 0.14, s.hyper ? 3.6 : 3.1]} /></mesh>
        <mesh position={[0, s.hyper ? 0.31 : 0.15, 0]} material={ring}><boxGeometry args={[s.hyper ? 6.5 : 5.7, 0.012, s.hyper ? 3.7 : 3.2]} /></mesh>
        <group position={[0, s.hyper ? 0.3 : 0.14, 0]}>
          {ok ? <><Streamed v={v} flip={!!(s.index & 1)} /><Plaque v={v} /></> : <Placard v={v} />}
        </group>
      </group>
    })}
    {zones.map(z => { const m = MAKERS.find(x => x.id === z.makerId)!
      const tex = labelTex([{ t: m.name.toUpperCase(), size: 42, spacing: 8 }, { t: `${m.vehicles.length} vehicle${m.vehicles.length > 1 ? 's' : ''}`, size: 20, spacing: 3, color: '#C6AD7B' }], 512, 256)
      return <group key={z.makerId} position={[z.signX, 0, z.signZ]} rotation={[0, z.rot, 0]}>
        <mesh position={[0, 1.35, 0]} castShadow><boxGeometry args={[1.9, 2.7, 0.22]} /><meshStandardMaterial color="#102923" roughness={0.5} /></mesh>
        <mesh position={[0, 1.55, 0.115]}><planeGeometry args={[1.7, 0.85]} /><meshStandardMaterial map={tex} roughness={0.5} /></mesh>
        <mesh position={[0, 2.74, 0]}><boxGeometry args={[2, 0.05, 0.28]} /><meshStandardMaterial color="#C6AD7B" metalness={0.8} roughness={0.3} /></mesh>
      </group> })}
  </group>
}
