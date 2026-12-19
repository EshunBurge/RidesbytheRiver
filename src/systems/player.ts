import * as THREE from 'three'
import { useStore } from '../store'
import { bankZ, resolve, slots } from '../world/layout'

export const SPAWN = { x: -40, yaw: Math.PI / 2 }
export const player = {
  pos: new THREE.Vector3(SPAWN.x, 0, bankZ(SPAWN.x) - 12), vel: new THREE.Vector3(), facing: SPAWN.yaw,
  camYaw: SPAWN.yaw, camPitch: 0.14, camDist: 4.0, speed: 0, gait: 0, phase: 0, jog: false, backward: false,
}
export const keys: Record<string, boolean> = {}
export const touch = { x: 0, y: 0, active: false }
export const input = { lookX: 0, lookY: 0 }

export const MOVE = { walk: 2.0, jog: 4.5, sprint: 7.0, accel: 14, decel: 18, rot: 10, gravity: 18, stepHeight: 0.3, maxSlope: 45, baseSens: 0.002 }
let setup = false
const BLOCK = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'PageUp', 'PageDown', 'Home', 'End'])
export const inputMode = () => { const s = useStore.getState(); return s.settingsOpen || s.mapOpen || s.phase2 === 'select' ? 'menu' : s.photo ? 'photo' : s.panel ? 'inspect' : 'explore' }
export function setupInput(el: HTMLElement) {
  if (setup) return; setup = true
  const locked = () => document.pointerLockElement === el
  addEventListener('keydown', e => {
    const tag = (e.target as HTMLElement)?.tagName; if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
    const k = e.code; const s = useStore.getState()
    if (s.phase === 'play' && BLOCK.has(k)) e.preventDefault()
    if (e.ctrlKey || e.metaKey || e.altKey) return        // never swallow browser shortcuts
    keys[k] = true
    if (s.phase !== 'play') return
    const m = inputMode()
    if (k === 'Escape') { s.setMap(false); s.openPanel(null); s.setSettings(false); if (m === 'photo') s.setPhoto(false); return }
    if (k === 'KeyM') { s.setMap(!s.mapOpen); if (!s.mapOpen) document.exitPointerLock?.() ; return }
    if (m === 'menu') return
    if (k === 'KeyV') s.toggleView()
    if (k === 'KeyP') s.setPhoto(!s.photo)
    if (k === 'KeyH') s.setCfg({ showHud: !s.cfg.showHud })
    if (k === 'KeyE' && s.nearby && !s.photo) { s.openPanel(s.panel ? null : s.nearby); if (!s.panel) s.markInspected(s.nearby) }
    if (k === 'KeyF' && s.nearby && !s.photo) s.flash('Driving physics are not built yet; the car stays on display.')
  })
  addEventListener('keyup', e => { keys[e.code] = false })
  addEventListener('blur', () => { for (const k in keys) keys[k] = false })
  document.addEventListener('pointerlockchange', () => { if (!locked()) for (const k in keys) keys[k] = false })
  el.style.touchAction = 'none'; el.addEventListener('contextmenu', e => e.preventDefault())
  el.addEventListener('pointermove', (e: PointerEvent) => {
    if (e.pointerType === 'touch' || inputMode() !== 'explore' && inputMode() !== 'photo' && inputMode() !== 'inspect') return
    if (locked() || (e.buttons & 3)) { input.lookX += e.movementX; input.lookY += e.movementY }
  })
  el.addEventListener('pointerdown', () => { el.focus?.(); if (useStore.getState().phase === 'play' && inputMode() === 'explore') { try { (el as any).requestPointerLock?.()?.catch?.(() => {}) } catch {} } })
  el.addEventListener('wheel', (e: WheelEvent) => { e.preventDefault(); if (inputMode() === 'menu') return; player.camDist = THREE.MathUtils.clamp(player.camDist + e.deltaY * 0.003, 1.8, 7) }, { passive: false })
}
export function nearestSlot(): string | null {
  // one prompt at a time: nearest car within reach that is also (roughly) in front of the camera
  let best: string | null = null, bs = 1e9
  const fx = Math.sin(player.camYaw), fz = Math.cos(player.camYaw)
  for (const s of slots) { const dx = s.x - player.pos.x, dz = s.z - player.pos.z, d = Math.hypot(dx, dz); if (d > 5.6) continue
    const facing = d < 2.5 ? 1 : (dx * fx + dz * fz) / d; if (facing < 0.25) continue
    const score = d - facing * 1.5; if (score < bs) { bs = score; best = s.id } }
  return best
}
export function stepPlayer(dt: number, mode: 'walk' | 'frozen') {
  const cfg = useStore.getState().cfg, sens = MOVE.baseSens * cfg.sens, inv = cfg.invertY ? -1 : 1
  player.camYaw -= input.lookX * sens; player.camPitch = THREE.MathUtils.clamp(player.camPitch + input.lookY * sens * inv, -1.25, 1.2)
  input.lookX = input.lookY = 0
  if (mode === 'frozen') { player.vel.multiplyScalar(Math.exp(-MOVE.decel * dt)); player.speed = player.vel.length(); return }
  player.camYaw += ((keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0)) * 2.1 * dt
  player.camPitch = THREE.MathUtils.clamp(player.camPitch + ((keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0)) * 1.2 * dt * inv, -1.25, 1.2)
  let fx = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0) - touch.y
  let sx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + touch.x
  const len = Math.hypot(fx, sx); if (len > 1) { fx /= len; sx /= len }
  const fwd = new THREE.Vector3(Math.sin(player.camYaw), 0, Math.cos(player.camYaw)), right = new THREE.Vector3(-Math.cos(player.camYaw), 0, Math.sin(player.camYaw))
  const want = fwd.multiplyScalar(fx).add(right.multiplyScalar(sx))
  const first = useStore.getState().view === 'first'
  const sprint = !!(keys.ShiftLeft || keys.ShiftRight), slow = !!keys.KeyC || (touch.active && len < 0.5)
  player.jog = sprint
  const top = (sprint ? MOVE.sprint : slow ? MOVE.walk : MOVE.jog) * Math.min(1, len)
  const tv = want.lengthSq() > 0 ? want.normalize().multiplyScalar(top) : new THREE.Vector3()
  const k = tv.lengthSq() > 0 ? MOVE.accel : MOVE.decel; player.vel.lerp(tv, 1 - Math.exp(-k * dt))
  // sub-step so sprinting can never tunnel through a car or a tree
  const steps = Math.max(1, Math.ceil(player.vel.length() * dt / 0.25))
  for (let i = 0; i < steps; i++) { const [nx, nz] = resolve(player.pos.x + player.vel.x * dt / steps, player.pos.z + player.vel.z * dt / steps); player.pos.x = nx; player.pos.z = nz }
  player.speed = player.vel.length()
  player.backward = !first && fx < -0.1 && Math.abs(sx) < 0.3
  if (player.speed > 0.15) {
    const target = (first || player.backward) ? player.camYaw : Math.atan2(player.vel.x, player.vel.z)
    let d = target - player.facing; d = Math.atan2(Math.sin(d), Math.cos(d)); player.facing += d * (1 - Math.exp(-(first ? 14 : MOVE.rot) * dt))
  } else if (first) player.facing = player.camYaw
  const dirSign = player.backward ? -1 : 1
  player.phase += player.speed * dt * 1.15 * dirSign   // stride phase tied to distance covered: feet never slide
}
