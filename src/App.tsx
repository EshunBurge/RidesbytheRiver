import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { useEffect } from 'react'
import { Scene } from './world/Scene'
import { useStore, QUALITY } from './store'
import { DevVehicles } from './ui/DevVehicles'
import { UI } from './ui/UI'
import { audio } from './audio/engine'

export default function App() {
  if (location.hash.startsWith('#/dev/vehicles')) return <DevVehicles />
  const q = useStore(s => s.quality), dprC = useStore(s => s.cfg.dpr), sound = useStore(s => s.sound)
  useEffect(() => { audio.setEnabled(sound) }, [sound])
  // automatic graphics detection (manual override via settings)
  useEffect(() => {
    if (localStorage.getItem('rbr.q')) { useStore.getState().setQuality(localStorage.getItem('rbr.q') as any); return }
    const c = document.createElement('canvas'), gl = c.getContext('webgl2'); if (!gl) { useStore.getState().setQuality('low'); return }
    const ext = gl.getExtension('WEBGL_debug_renderer_info'), r = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''
    const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)
    if (mobile) useStore.getState().setQuality('mobile')
    else if (/SwiftShader|llvmpipe|Software|Microsoft Basic/i.test(r)) useStore.getState().setQuality('low')
    else if (/RTX|RX 6|RX 7|M[1-4] (Pro|Max|Ultra)|Apple M/i.test(r)) useStore.getState().setQuality('ultra')
    else if (/Intel|UHD|Iris|Mali|Adreno/i.test(r) && !/Arc/.test(r)) useStore.getState().setQuality('medium')
  }, [])
  return <>
    <Canvas shadows dpr={dprC || QUALITY[q].dpr} camera={{ fov: 55, near: 0.1, far: 6000, position: [-300, 95, 230] }}
      gl={{ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.9 }}
      style={{ position: 'fixed', inset: 0 }}>
      <Scene />
    </Canvas>
    <UI />
  </>
}
