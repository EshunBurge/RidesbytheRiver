import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useStore } from '../store'
import { bankZ, slotById, clearDistance, slots } from '../world/layout'
import { vehicle } from './physics'
import { nearestSlot, player, setupInput, SPAWN, stepPlayer, keys } from './player'
import { audio } from '../audio/engine'

let glRef: any = null
export const photoCfg = { fov: 40, exposure: 1, roll: 0, focus: 8, aperture: 0, height: 1.6, dof: false }
export const photoCam = { pos: new THREE.Vector3(), yaw: 0, pitch: 0 }
export const INTRO_LEN = 20
export const intro = { t: 0 }
export const inspect = { saved: null as null | { yaw: number; pitch: number; dist: number }, id: '' , select: 0, selDir: 0 }

const T = (p: typeof player, yaw = p.camYaw, pitch = p.camPitch, d = p.camDist, clip = true) => {
  const tgt = new THREE.Vector3(p.pos.x, p.pos.y + 1.55, p.pos.z)
  const cp = Math.cos(pitch), sp = Math.sin(pitch)
  let dd = d
  if (clip) { const wx = tgt.x - Math.sin(yaw) * cp * d, wz = tgt.z - Math.cos(yaw) * cp * d; dd = Math.max(0.9, Math.min(d, clearDistance(tgt.x, tgt.z, wx, wz) / Math.max(cp, 0.2))) }
  return { tgt, cam: new THREE.Vector3(tgt.x - Math.sin(yaw) * cp * dd, Math.max(0.3, tgt.y + sp * dd + 0.15), tgt.z - Math.cos(yaw) * cp * dd) }
}
export function Rig() {
  const { camera, gl, scene } = useThree(); glRef = gl; (window as any).__scene = scene
  const phase = useStore(s => s.phase)
  const curve = useMemo(() => {
    const e = T(player, SPAWN.yaw, 0.14, 3.4)
    const px = player.pos.x, pz = player.pos.z
    return { path: new THREE.CatmullRomCurve3([new THREE.Vector3(px - 330, 110, pz + 250), new THREE.Vector3(px - 200, 70, pz + 150), new THREE.Vector3(px - 110, 36, pz + 85), new THREE.Vector3(px - 70, 15, pz + 40), new THREE.Vector3(px - 40, 6, pz + 12), e.cam.clone()], false, 'catmullrom', 0.5), tgt: e.tgt, end: e.cam }
  }, [])
  const tick = useRef(0), since = useRef(0)
  const look = useRef(new THREE.Vector3()), cam = useRef<THREE.PerspectiveCamera>(camera as THREE.PerspectiveCamera)
  useEffect(() => { setupInput(gl.domElement) }, [gl])
  useEffect(() => { if (phase === 'play') since.current = 0 }, [phase])
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05), s = useStore.getState(); const c = cam.current
    if (s.phase === 'landing') {
      intro.t += dt; const u = THREE.MathUtils.smootherstep(Math.min(1, intro.t / INTRO_LEN), 0, 1)
      curve.path.getPoint(u, c.position)
      const ahead = curve.path.getPoint(Math.min(1, u + 0.07)), fin = THREE.MathUtils.smoothstep(u, 0.7, 1)
      const tgt = new THREE.Vector3().lerpVectors(ahead.setY(ahead.y * 0.4), curve.tgt, fin).lerp(new THREE.Vector3(player.pos.x + 20, 0, player.pos.z), (1 - fin) * 0.15)
      c.up.set(0, 1, 0); c.lookAt(tgt); look.current.copy(tgt)
      if (c.fov !== 52) { c.fov = 52; c.updateProjectionMatrix() }
      return
    }
    since.current += dt
    // character selection: slow portrait orbit in front of the avatar
    if (s.phase2 !== 'select') inspect.selDir = 0
    if (s.phase2 === 'select') {
      inspect.select += dt * 0.35; player.vel.set(0, 0, 0); player.speed = 0
      // choose the clearest side to frame the portrait from
      if (!inspect.selDir) { let best = 0, bd = -1; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, d = clearDistance(player.pos.x, player.pos.z, player.pos.x + Math.sin(a) * 4, player.pos.z + Math.cos(a) * 4, 0.6); if (d > bd + 0.01) { bd = d; best = a } } inspect.selDir = best + 1e-6 }
      const a = inspect.selDir, dist = Math.min(4.2, Math.max(3.0, clearDistance(player.pos.x, player.pos.z, player.pos.x + Math.sin(a) * 3.6, player.pos.z + Math.cos(a) * 3.6, 0.4)))
      c.position.set(player.pos.x + Math.sin(a) * dist, 1.15, player.pos.z + Math.cos(a) * dist)
      c.up.set(0, 1, 0); c.lookAt(player.pos.x, 0.95, player.pos.z); player.facing = a + Math.sin(inspect.select) * 0.45
      if (c.fov !== 38) { c.fov = 38; c.updateProjectionMatrix() }
      look.current.set(player.pos.x, 1.2, player.pos.z); return
    }
    // inspection: orbit the car, restore the previous camera afterwards
    if (s.panel && !s.photo) {
      if (!inspect.saved) { inspect.saved = { yaw: player.camYaw, pitch: player.camPitch, dist: player.camDist }; inspect.id = s.panel; const sl = slotById(s.panel); player.camYaw = sl.rot + Math.PI * 0.75; player.camPitch = 0.22; player.camDist = 6.2 }
      stepPlayer(dt, 'frozen')
      const sl = slotById(s.panel), ct = new THREE.Vector3(sl.x, 0.75, sl.z), cp = Math.cos(player.camPitch), sp = Math.sin(player.camPitch), dd = THREE.MathUtils.clamp(player.camDist, 3, 9) * 1.1
      const want = new THREE.Vector3(ct.x - Math.sin(player.camYaw) * cp * dd, Math.max(0.35, ct.y + sp * dd), ct.z - Math.cos(player.camYaw) * cp * dd)
      c.position.lerp(want, 1 - Math.exp(-6 * dt)); look.current.lerp(ct, 1 - Math.exp(-6 * dt)); c.up.set(0, 1, 0); c.lookAt(look.current)
      if (Math.abs(c.fov - 45) > 0.01) { c.fov = THREE.MathUtils.lerp(c.fov, 45, 0.2); c.updateProjectionMatrix() }
      return
    } else if (inspect.saved) { const sv = inspect.saved; player.camYaw = sv.yaw; player.camPitch = sv.pitch; player.camDist = sv.dist; inspect.saved = null; since.current = 0 }
    if (s.teleport) { player.pos.set(s.teleport.x, 0, s.teleport.z); player.facing = player.camYaw = s.teleport.yaw; player.vel.set(0, 0, 0); s.doTeleport(null) }
    const frozen = s.mapOpen || s.settingsOpen || !!s.collectionOpen
    if (s.photo) {
      stepPlayer(dt, 'frozen')
      if (photoCam.pos.lengthSq() === 0 || photoCam.yaw === 99) { photoCam.pos.copy(c.position); photoCam.yaw = player.camYaw; photoCam.pitch = player.camPitch }
      photoCam.yaw = player.camYaw; photoCam.pitch = player.camPitch
      const f = new THREE.Vector3(Math.sin(photoCam.yaw) * Math.cos(photoCam.pitch), -Math.sin(photoCam.pitch), Math.cos(photoCam.yaw) * Math.cos(photoCam.pitch))
      const r = new THREE.Vector3(-Math.cos(photoCam.yaw), 0, Math.sin(photoCam.yaw)), sp = (keys.ShiftLeft ? 9 : 3) * dt
      if (keys.KeyW) photoCam.pos.addScaledVector(f, sp); if (keys.KeyS) photoCam.pos.addScaledVector(f, -sp)
      if (keys.KeyD) photoCam.pos.addScaledVector(r, sp); if (keys.KeyA) photoCam.pos.addScaledVector(r, -sp)
      if (keys.KeyE) photoCam.pos.y += sp; if (keys.KeyQ) photoCam.pos.y -= sp
      photoCam.pos.y = Math.max(0.3, photoCam.pos.y)
      c.position.copy(photoCam.pos); c.up.set(0, 1, 0); c.lookAt(photoCam.pos.clone().add(f)); c.rotateZ(THREE.MathUtils.degToRad(photoCfg.roll))
      if (c.fov !== photoCfg.fov) { c.fov = photoCfg.fov; c.updateProjectionMatrix() }
      return
    }
    photoCam.pos.set(0, 0, 0)
    stepPlayer(dt, frozen ? 'frozen' : 'walk')
    const first = s.view === 'first', wantFov = first ? s.cfg.fovFirst : s.cfg.fov
    if (Math.abs(c.fov - wantFov) > 0.01) { c.fov = THREE.MathUtils.lerp(c.fov, wantFov, 0.2); c.updateProjectionMatrix() }
    const k = 1 - Math.exp(-(since.current < 2.6 ? 2.4 : 16) * dt)
    if (first) {
      const bob = (s.cfg.reduceMotion ? 0 : 1) * Math.sin(player.phase * 2) * 0.03 * Math.min(1, player.speed / 1.5)
      const tgt = new THREE.Vector3(player.pos.x + Math.sin(player.camYaw) * 0.1, 1.68 + bob, player.pos.z + Math.cos(player.camYaw) * 0.1)
      c.position.lerp(tgt, since.current < 2.6 ? k : 1)
      const f = new THREE.Vector3(Math.sin(player.camYaw) * Math.cos(player.camPitch), -Math.sin(player.camPitch), Math.cos(player.camYaw) * Math.cos(player.camPitch))
      c.up.set(0, 1, 0); c.lookAt(c.position.clone().add(f))
    } else {
      const { tgt, cam: want } = T(player)
      { const dist = c.position.distanceTo(tgt), wd = want.distanceTo(tgt); if (wd < dist - 0.05) c.position.copy(want); else c.position.lerp(want, k) }; look.current.lerp(tgt, since.current < 2.6 ? k : 1); c.up.set(0, 1, 0); c.lookAt(look.current)
    }
    tick.current += dt
    if (tick.current > 0.15) { tick.current = 0; s.setNearby(nearestSlot()); audio.update(player.pos.x, player.pos.z, bankZ(player.pos.x)) }
    audio.stepSound(player.phase, player.speed, player.pos.z > bankZ(player.pos.x) - 0.5)
  })
  return null
}
export function slotYaw(id: string) { return slotById(id).rot }
if (typeof window !== 'undefined') { (window as any).__dbg = { get gl() { return glRef }, intro, player, store: useStore, bankZ, get vehicle() { return vehicle } }; (window as any).__slots = slots }
