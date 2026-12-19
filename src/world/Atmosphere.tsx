import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Environment, Sky } from '@react-three/drei'
import * as THREE from 'three'
import { useStore, QUALITY } from '../store'
import { TIMES, WEATHER } from './atmosphere'
import { player } from '../systems/player'

export function Atmosphere() {
  const time = useStore(s => s.time), weather = useStore(s => s.weather), q = useStore(s => s.quality)
  const sun = useRef<THREE.DirectionalLight>(null!), hemi = useRef<THREE.HemisphereLight>(null!)
  const { scene, gl } = useThree()
  const A = TIMES[time], W = WEATHER[weather]
  const target = useMemo(() => new THREE.Object3D(), [])
  useEffect(() => { sun.current.target = target }, [target])
  const dir = useMemo(() => { const e = THREE.MathUtils.degToRad(A.elev), a = THREE.MathUtils.degToRad(A.azim); return new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).normalize() }, [A])
  useEffect(() => { scene.fog = new THREE.FogExp2(A.fog, A.fogD * W.fogMul); return () => { scene.fog = null } }, [])
  useFrame(() => {
    const f = scene.fog as THREE.FogExp2; const tc = new THREE.Color(A.fog); if (W.fogTint) tc.lerp(new THREE.Color(W.fogTint), 0.6)
    f.color.lerp(tc, 0.05); f.density += (A.fogD * W.fogMul - f.density) * 0.05
    scene.background = f.color
    gl.toneMappingExposure += (A.exposure * (weather === 'overcast' || weather === 'rain' ? 1.15 : 1) - gl.toneMappingExposure) * 0.04
    const l = sun.current; l.color.set(A.sunColor); l.intensity += (A.sunI * W.sunMul * (A.elev < 0 ? 0.3 : 1) - l.intensity) * 0.05
    // shadow camera follows the player (single high-res frustum)
    l.position.set(player.pos.x + dir.x * 90, Math.max(20, player.pos.y + dir.y * 90 + 10), player.pos.z + dir.z * 90)
    l.target.position.set(player.pos.x, 0, player.pos.z); l.target.updateMatrixWorld()
    hemi.current.color.set(A.hemiSky); hemi.current.groundColor.set(A.hemiGround); hemi.current.intensity = A.hemiI * (0.8 + W.cloud * 0.4)
    scene.environmentIntensity = (0.35 + 0.65 * Math.max(0.15, A.sunI / 4)) * (1 - W.cloud * 0.2)
  })
  const cfgS = useStore(s => s.cfg.shadows), sz = cfgS === 'auto' ? QUALITY[q].shadow : cfgS
  return <>
    <hemisphereLight ref={hemi} />
    <directionalLight ref={sun} castShadow={A.elev > -1 || true} shadow-mapSize={[sz, sz]} shadow-bias={-0.0002} shadow-normalBias={0.04}>
      <orthographicCamera attach="shadow-camera" args={[-55, 55, 55, -55, 1, 260]} />
    </directionalLight>
    <primitive object={target} />
    <Sky distance={4500} sunPosition={dir.toArray()} turbidity={A.turb + W.cloud * 6} rayleigh={A.rayleigh * (1 - W.cloud * 0.5) + 0.1} mieCoefficient={0.004 + W.cloud * 0.02} mieDirectionalG={0.85} />
    <Environment key={time + weather} resolution={256} frames={1}>
      <Sky distance={4500} sunPosition={dir.toArray()} turbidity={A.turb + W.cloud * 6} rayleigh={A.rayleigh * (1 - W.cloud * 0.5) + 0.1} mieCoefficient={0.004 + W.cloud * 0.02} mieDirectionalG={0.85} />
    </Environment>
    <Rain />
  </>
}
function Rain() {
  const ref = useRef<THREE.LineSegments>(null!), N = 3500
  const { geo, mat } = useMemo(() => {
    const p = new Float32Array(N * 6); for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 60, y = Math.random() * 30, z = (Math.random() - 0.5) * 60; p.set([x, y, z, x, y - 0.7, z], i * 6) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); return { geo: g, mat: new THREE.LineBasicMaterial({ color: '#c9d4dc', transparent: true, opacity: 0.35, depthWrite: false }) }
  }, [])
  useFrame(({ camera }, dt) => {
    const r = WEATHER[useStore.getState().weather].rain; ref.current.visible = r > 0; if (!r) return
    ref.current.position.set(camera.position.x, 0, camera.position.z)
    const a = geo.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < N; i++) { let y = a.getY(i * 2) - 28 * dt; if (y < -1) y += 31; a.setY(i * 2, y); a.setY(i * 2 + 1, y - 0.7) }
    a.needsUpdate = true
  })
  return <lineSegments ref={ref} geometry={geo} material={mat} frustumCulled={false} />
}
