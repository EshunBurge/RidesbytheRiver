import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, N8AO, Bloom, ToneMapping, Vignette, Noise, HueSaturation, BrightnessContrast, DepthOfField } from '@react-three/postprocessing'
import { ToneMappingMode, BlendFunction, Effect } from 'postprocessing'
import { Uniform } from 'three'
import * as THREE from 'three'
import { useStore, QUALITY } from '../store'
import { TIMES, WEATHER } from './atmosphere'
import { Atmosphere } from './Atmosphere'
import { Water } from './Water'
import { DusWorld } from './Dus'
import { LampLights } from './Scenery'
import { Props } from './Props'
import { Crowd } from './Crowd'
import { DriveCar } from './Drive'
import { Bays } from './Bays'
import { Avatar } from '../systems/Avatar'
import { Rig, photoCfg } from '../systems/Rig'
import { slotById } from './layout'
import { player } from '../systems/player'

class ExposureImpl extends Effect {
  constructor() { super('Exposure', 'uniform float exposure; void mainImage(const in vec4 i, const in vec2 uv, out vec4 o){ o = vec4(i.rgb*exposure, i.a); }', { uniforms: new Map([['exposure', new Uniform(1)]]) }) }
}
function RouteLine() {
  const route = useStore(s => s.route)
  const line = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 60), 3)); const l = new THREE.Line(g, new THREE.LineDashedMaterial({ color: '#C5AB7C', dashSize: 0.6, gapSize: 0.45, transparent: true, opacity: 0.9, depthTest: false })); l.renderOrder = 10; l.frustumCulled = false; return l }, [])
  useFrame(() => {
    line.visible = !!route; if (!route) return
    const s = slotById(route), a = line.geometry.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < 60; i++) { const t = i / 59; a.setXYZ(i, player.pos.x + (s.x - player.pos.x) * t, 0.06, player.pos.z + (s.z - player.pos.z) * t) }
    a.needsUpdate = true; line.computeLineDistances()
    if (Math.hypot(s.x - player.pos.x, s.z - player.pos.z) < 5) useStore.getState().setRoute(null)
  })
  return <primitive object={line} />
}
function LoadGate() {
  const n = useRef(0); const { gl } = useThree()
  useFrame(() => { n.current++; (window as any).__rbr = { frames: n.current, progress: Math.min(1, n.current / 24) }; if (n.current === 24) useStore.getState().setReady() })
  useEffect(() => { gl.setClearColor('#0b1224') }, [gl])
  return null
}
function Post() {
  const q = useStore(s => s.quality), photo = useStore(s => s.photo), cfg0 = QUALITY[q], uc = useStore(s => s.cfg), cfg = { ...cfg0, ao: cfg0.ao && uc.ao, bloom: cfg0.bloom && uc.bloom, grain: cfg0.grain && uc.grain }
  const exp = useMemo(() => new ExposureImpl(), [])
  const time = useStore(s => s.time), weather = useStore(s => s.weather)
  useFrame(({ gl }) => { exp.uniforms.get('exposure')!.value = gl.toneMappingExposure * (photo ? photoCfg.exposure : 1) })
  if (!cfg.post) return null
  const W = WEATHER[weather], A = TIMES[time]
  return <EffectComposer multisampling={cfg.msaa} enableNormalPass={false}>
    {cfg.ao ? <N8AO aoRadius={2.2} intensity={2.4} distanceFalloff={1.2} quality={q === 'cinematic' ? 'high' : 'medium'} halfRes={q === 'high'} /> : <></>}
    <primitive object={exp} />
    {cfg.bloom ? <Bloom intensity={0.28 + A.night * 0.5} luminanceThreshold={1.0} luminanceSmoothing={0.3} mipmapBlur radius={0.7} /> : <></>}
    <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    <HueSaturation saturation={-W.desat} hue={0} />
    <BrightnessContrast brightness={0} contrast={0.06} />
    {uc.vignette ? <Vignette eskil={false} offset={0.28} darkness={0.55} /> : <></>}
    {cfg.grain ? <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.35} /> : <></>}
    {photo && photoCfg.dof ? <DepthOfField focusDistance={photoCfg.focus / 200} focalLength={0.05} bokehScale={photoCfg.aperture} height={600} /> : <></>}
  </EffectComposer>
}
export function Scene() {
  const q = useStore(s => s.quality)
  return <>
    <LoadGate />
    <Atmosphere />
    <Water /><DusWorld /><Props /><LampLights /><Crowd /><DriveCar /><PerfGovernor /><Bays />
    <Avatar /><RouteLine />
    <Rig />
    <Post key={q} />
  </>
}

/** Adaptive quality: if the frame rate stays low, drop one quality tier (never raises it again by itself). */
const ORDER = ['cinematic', 'ultra', 'high', 'medium', 'low', 'mobile'] as const
export function PerfGovernor() {
  const acc = useRef({ t: 0, n: 0, bad: 0, warm: 3 })
  useFrame((_, dt) => {
    const a = acc.current; a.t += dt; a.n++
    if (a.t < 2) return
    const fps = a.n / a.t; a.t = 0; a.n = 0
    if (a.warm > 0) { a.warm--; return }
    a.bad = fps < 38 ? a.bad + 1 : 0
    if (a.bad >= 2) { a.bad = 0; a.warm = 2; const st = useStore.getState(), i = ORDER.indexOf(st.quality as any); if (i >= 0 && i < ORDER.length - 1) { st.setQuality(ORDER[i + 1] as any); st.flash(`Quality lowered to ${ORDER[i + 1]} to keep the frame rate up`) } }
  })
  return null
}
