import { Suspense, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { trees, lamps, benches, bins, racks, cafeSets, planters } from './Scenery'
import { bankZ, bankAngle } from './layout'
import { player } from '../systems/player'
import { useStore, QUALITY } from '../store'

const BASE = ((import.meta as any).env?.BASE_URL || './') + 'models/props/'
interface Pt { x: number; z: number; rot?: number; s?: number; y?: number }
const _o = new THREE.Object3D()

/** Renders every mesh of a glTF (exported from Blender, see blender/scripts/build_props.py / build_trees.py) as instanced meshes,
 *  showing only instances within `range` metres of the player (refreshed 4x/second). */
function Instanced({ file, pts, range, min = 0, shadow = false, sway = 0 }: { file: string; pts: Pt[]; range: number; min?: number; shadow?: boolean; sway?: number }) {
  const gltf = useGLTF(BASE + file, true, true)
  const refs = useRef<THREE.InstancedMesh[]>([])
  const parts = useMemo(() => {
    const out: { geo: THREE.BufferGeometry; mat: THREE.Material; local: THREE.Matrix4 }[] = []
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o: any) => { if (o.isMesh) {
      let m = o.material as THREE.MeshStandardMaterial
      if (sway && m.alphaTest > 0) { m = m.clone(); const u = { uTime: { value: 0 }, uSway: { value: sway } }; m.userData.uni = u
        m.onBeforeCompile = sh => { sh.uniforms.uTime = u.uTime; sh.uniforms.uSway = u.uSway
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uSway;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec4 iw = instanceMatrix * vec4(transformed,1.0); float ph = iw.x*0.35+iw.z*0.3; transformed.x += sin(uTime*1.6+ph)*uSway*0.06*max(0.0,transformed.y*0.1); transformed.z += cos(uTime*1.3+ph*1.3)*uSway*0.05*max(0.0,transformed.y*0.1); }') } }
      m.envMapIntensity = 0.8
      out.push({ geo: o.geometry, mat: m, local: o.matrixWorld.clone() }) } })
    return out
  }, [gltf, sway])
  const last = useRef(-1)
  useFrame(({ clock }) => {
    parts.forEach(p => { const u = p.mat.userData.uni; if (u) u.uTime.value = clock.elapsedTime })
    const t = Math.floor(clock.elapsedTime * 4); if (t === last.current) return; last.current = t
    const px = player.pos.x, pz = player.pos.z, r2 = range * range, m2 = min * min, M = new THREE.Matrix4()
    refs.current.forEach((im, k) => { if (!im) return; let n = 0
      for (const p of pts) { const dx = p.x - px, dz = p.z - pz; const dd = dx * dx + dz * dz; if (dd > r2 || dd < m2) continue; if (n >= pts.length) break
        _o.position.set(p.x, p.y ?? 0, p.z); _o.rotation.set(0, p.rot ?? 0, 0); _o.scale.setScalar(p.s ?? 1); _o.updateMatrix()
        M.multiplyMatrices(_o.matrix, parts[k].local); im.setMatrixAt(n++, M) }
      im.count = n; im.instanceMatrix.needsUpdate = true; ;(window as any).__pc = { ...((window as any).__pc || {}), [file]: n } })
  })
  return <>{parts.map((p, i) => <instancedMesh key={i} ref={el => { if (el) refs.current[i] = el }} args={[p.geo, p.mat, Math.max(1, pts.length)]} castShadow={shadow} receiveShadow frustumCulled={false} />)}</>
}
const S = (f: string, pts: Pt[], range: number, extra: { shadow?: boolean; sway?: number; min?: number } = {}) => <Suspense key={f + (extra.min ?? 0)} fallback={null}><Instanced file={f} pts={pts} range={range} {...extra} /></Suspense>

export function Props() {
  const q = useStore(s => s.quality), k = QUALITY[q].trees
  const d = useMemo(() => {
    const treeV: Pt[][] = [[], [], [], []]; trees.forEach((t, i) => { if ((i % 100) / 100 < Math.max(k, 0.5)) treeV[(i * 7 + (i >> 2)) % 4].push({ x: t.x, z: t.z, rot: (i * 2.399) % 6.28, s: t.s * (0.85 + ((i * 13) % 10) / 25) }) })
    const rails: Pt[] = []; for (let x = -440; x < 48; x += 2) { const z = bankZ(x) + 0.12, z2 = bankZ(x + 2) + 0.12; rails.push({ x, z, rot: Math.atan2(-(z2 - z), 2) }) }
    const hoops: Pt[] = racks.map(r => ({ x: r.x, z: r.z, rot: r.rot }))
    return { treeV, rails, lamp: lamps.map(l => ({ x: l.x, z: l.z, rot: -bankAngle(l.x) + (l.z > bankZ(l.x) - 20 ? Math.PI : 0) })), bench: benches.map(b => ({ x: b.x, z: b.z, rot: b.rot })), bin: bins.map(b => ({ x: b.x, z: b.z, rot: (b.x * 7) % 6.28 })), hoops, cafe: cafeSets, planter: planters }
  }, [k])
  ;(window as any).__props = d
  return <>
    {['tree_a', 'tree_b', 'tree_c', 'tree_d'].map((f, i) => S(f + '.glb', d.treeV[i], 55, { sway: 1 }))}
    {['tree_a', 'tree_b', 'tree_c', 'tree_d'].map((f, i) => S(f + '_lod.glb', d.treeV[i], 190, { sway: 1, min: 55 }))}
    {S('lamp.glb', d.lamp, 110)}{S('bench.glb', d.bench, 80)}{S('bin.glb', d.bin, 60)}{S('bike_rack.glb', d.hoops, 60)}
    {S('cafe_set.glb', d.cafe, 70)}{S('planter.glb', d.planter, 70)}{S('railing.glb', d.rails, 90)}
  </>
}
