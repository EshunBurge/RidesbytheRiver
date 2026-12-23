import { Suspense, useEffect, useMemo, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import cells from '../data/dusCells.json'
import { player } from '../systems/player'
import { useStore, QUALITY } from '../store'
import { WATER_Y } from './layout'

const BASE = ((import.meta as any).env?.BASE_URL || './') + 'models/environment/dus/'
const CELL = 150

/** One glTF chunk exported from Blender (blender/environment/rhine_waterfront.blend). */
function Chunk({ file, shadows }: { file: string; shadows: boolean }) {
  const gltf = useGLTF(BASE + file, true, true)
  const root = useMemo(() => {
    const r = gltf.scene.clone(true)
    r.traverse((o: any) => {
      if (!o.isMesh) return
      o.castShadow = shadows; o.receiveShadow = true; o.matrixAutoUpdate = false; o.updateMatrix()
      const m = o.material as THREE.MeshStandardMaterial
      if (m) { m.envMapIntensity = 0.9; for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap'] as const) { const t = (m as any)[k]; if (t) t.anisotropy = 8 } }
    })
    return r
  }, [gltf, shadows])
  return <primitive object={root} />
}
/** Streams building chunks in by distance (they stay loaded once seen). */
export function DusWorld() {
  const q = useStore(s => s.quality), shadows = QUALITY[q].shadow >= 2048
  const [near, setNear] = useState<Record<string, boolean>>({})
  useFrame(() => {
    let ch = false; const n = { ...near }
    for (const [i, j] of cells as number[][]) {
      const k = `${i}_${j}`; if (n[k]) continue
      const cx = (i + 0.5) * CELL, cz = (j + 0.5) * CELL
      if (Math.hypot(cx - player.pos.x, cz - player.pos.z) < 520) { n[k] = true; ch = true }
    }
    if (ch) setNear(n)
  })
  return <>
    <Suspense fallback={null}><Chunk file="ground.gltf" shadows={false} /></Suspense>
    <Suspense fallback={null}><Chunk file="quay.gltf" shadows={false} /></Suspense>
    {Object.keys(near).map(k => <Suspense key={k} fallback={null}><Chunk file={`bld_${k}.gltf`} shadows={shadows} /></Suspense>)}
    <FarLand />
  </>
}
/** Low flat land beyond the modelled area so the horizon is never empty (fog and HDRI blend it). */
function FarLand() {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6c6f5e', roughness: 1 }), [])
  return <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, WATER_Y - 0.4, 0]} material={mat} receiveShadow><planeGeometry args={[9000, 9000]} /></mesh>
}
