import RAPIER from '@dimforge/rapier3d-compat'
import { boxes, circles, bankZ, wallZ, X_MIN, X_MAX } from '../world/layout'

/** Rapier kinematic character controller (spec: capsule r=0.32 h=1.78, autostep 0.25 m, max slope 42°, ground snapping, 60 Hz fixed step with render interpolation). */
export const CAPSULE = { radius: 0.32, height: 1.78 }
export const SPEEDS = { walk: 1.7, jog: 3.5, sprint: 6.2 }
export const FIXED_DT = 1 / 60
let world: RAPIER.World | null = null, ctrl: RAPIER.KinematicCharacterController | null = null, body: RAPIER.RigidBody | null = null, col: RAPIER.Collider | null = null
let ready = false, acc = 0, vy = 0
const boxCol = new Map<string, RAPIER.Collider>()
let freed: RAPIER.Collider | null = null
const prev = { x: 0, y: 0, z: 0 }, cur = { x: 0, y: 0, z: 0 }
export const grounded = { value: true }
export const physicsReady = () => ready
export const physicsStats = { colliders: 0, steps: 0 }

export async function initPhysics(x0: number, z0: number) {
  if (ready || world) return
  await RAPIER.init()
  const w = new RAPIER.World({ x: 0, y: -9.81, z: 0 }); world = w
  const fixed = () => w.createRigidBody(RAPIER.RigidBodyDesc.fixed())
  // ground
  w.createCollider(RAPIER.ColliderDesc.cuboid(700, 0.5, 400).setTranslation(0, -0.5, -60), fixed())
  let n = 1
  // river-side rail and inland building line, following the real bank / LoD2 footprints
  for (let x = X_MIN - 28; x < X_MAX + 28; x += 4) {
    const cx = x + 2
    w.createCollider(RAPIER.ColliderDesc.cuboid(2.2, 1.5, 1).setTranslation(cx, 1.5, bankZ(cx) - 0.35 + 1), fixed())
    w.createCollider(RAPIER.ColliderDesc.cuboid(2.2, 3, 1).setTranslation(cx, 3, wallZ(cx) + 1.5 - 1), fixed()); n += 2
  }
  for (const b of boxes) { const bc = w.createCollider(RAPIER.ColliderDesc.cuboid(b.hw, 0.9, b.hd).setTranslation(b.x, 0.9, b.z).setRotation({ x: 0, y: Math.sin(b.rot / 2), z: 0, w: Math.cos(b.rot / 2) }), fixed()); boxCol.set(b.x.toFixed(1) + ',' + b.z.toFixed(1), bc); n++ }
  for (const c of circles) { w.createCollider(RAPIER.ColliderDesc.cylinder(1.2, c.r).setTranslation(c.x, 1.2, c.z), fixed()); n++ }
  physicsStats.colliders = n
  // the character: a kinematic position-based body with a capsule
  const hh = (CAPSULE.height - 2 * CAPSULE.radius) / 2
  body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x0, hh + CAPSULE.radius + 0.02, z0))
  col = w.createCollider(RAPIER.ColliderDesc.capsule(hh, CAPSULE.radius), body)
  ctrl = w.createCharacterController(0.01); ctrl.setUp({ x: 0, y: 1, z: 0 }); ctrl.enableAutostep(0.25, 0.1, true); ctrl.setMaxSlopeClimbAngle(42 * Math.PI / 180); ctrl.setMinSlopeSlideAngle(45 * Math.PI / 180); ctrl.enableSnapToGround(0.3); ctrl.setApplyImpulsesToDynamicBodies(false)
  const t = body.translation(); prev.x = cur.x = t.x; prev.y = cur.y = t.y; prev.z = cur.z = t.z
  ready = true
}
const FOOT = () => CAPSULE.height / 2
/** Advance physics by real time `dt` using fixed 60 Hz steps; returns the interpolated foot position. desired = horizontal velocity (m/s). */
export function stepCharacter(dt: number, vx: number, vz: number, jump = false): { x: number; y: number; z: number } | null {
  if (!ready || !world || !ctrl || !body || !col) return null
  if (veh) { acc += Math.min(dt, 0.1) } else acc += Math.min(dt, 0.1)
  while (acc >= FIXED_DT) {
    acc -= FIXED_DT; prev.x = cur.x; prev.y = cur.y; prev.z = cur.z
    if (veh) { vehicleStep(veh, FIXED_DT); world.step(); const t = veh.body.translation(), r = veh.body.rotation(); Object.assign(vehicle, { x: t.x, y: t.y, z: t.z, qx: r.x, qy: r.y, qz: r.z, qw: r.w, speedKmh: veh.speed * 3.6, gear: veh.gear }); continue }
    vy = grounded.value ? (jump ? 4.2 : -1) : vy - 9.81 * FIXED_DT
    ctrl.computeColliderMovement(col, { x: vx * FIXED_DT, y: vy * FIXED_DT, z: vz * FIXED_DT })
    const m = ctrl.computedMovement(); grounded.value = ctrl.computedGrounded(); if (grounded.value && vy < 0) vy = 0
    const t = body.translation(); const nx = { x: t.x + m.x, y: t.y + m.y, z: t.z + m.z }; body.setNextKinematicTranslation(nx); world.step()
    cur.x = nx.x; cur.y = nx.y; cur.z = nx.z; physicsStats.steps++
  }
  const a = acc / FIXED_DT
  return { x: prev.x + (cur.x - prev.x) * a, y: prev.y + (cur.y - prev.y) * a - FOOT(), z: prev.z + (cur.z - prev.z) * a }
}
// ---------------- Rapier raycast vehicle ----------------
export interface DriveInput { throttle: number; steer: number; brake: number; handbrake: boolean }
interface Veh { body: RAPIER.RigidBody; col: RAPIER.Collider; ctl: RAPIER.DynamicRayCastVehicleController; input: DriveInput; gear: number; steerAngle: number; speed: number }
let veh: Veh | null = null
export const vehicle = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, speedKmh: 0, gear: 1, rpm: 0, active: false, wheelContact: [false, false, false, false] }
/** Gear ratios and engine model are a simple torque-curve approximation, not the real car's data. */
const GEARS = [-3.2, 0, 3.6, 2.3, 1.6, 1.15, 0.9], FINAL = 3.4, WHEEL_R = 0.34, MAX_SPEED = 11.1 // 40 km/h on the closed promenade lane
export function startVehicle(x: number, z: number, yaw: number) {
  if (!world || !ready) return false; stopVehicle()
  col && col.setEnabled(false)
  freed = boxCol.get(x.toFixed(1) + ',' + z.toFixed(1)) ?? null; freed?.setEnabled(false)   // the car's own display-bay collision box
  const body2 = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, 0.75, z).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }).setCanSleep(false).setLinearDamping(0.05).setAngularDamping(0.6).setCcdEnabled(true))
  const c2 = world.createCollider(RAPIER.ColliderDesc.cuboid(0.95, 0.38, 2.2).setMass(1450).setFriction(0.4).setRestitution(0.05), body2)
  const ctl = world.createVehicleController(body2)
  const pts: [number, number][] = [[0.82, 1.35], [-0.82, 1.35], [0.82, -1.3], [-0.82, -1.3]]
  pts.forEach(([wx, wz], i) => { ctl.addWheel({ x: wx, y: -0.12, z: wz }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, 0.34, WHEEL_R); ctl.setWheelSuspensionStiffness(i, 34); ctl.setWheelMaxSuspensionTravel(i, 0.25); ctl.setWheelSuspensionCompression(i, 2.6); ctl.setWheelSuspensionRelaxation(i, 3.2); ctl.setWheelFrictionSlip(i, i < 2 ? 3.2 : 3.6); ctl.setWheelSideFrictionStiffness(i, 1.2) })
  veh = { body: body2, col: c2, ctl, input: { throttle: 0, steer: 0, brake: 0, handbrake: false }, gear: 1, steerAngle: 0, speed: 0 }; vehicle.active = true; return true
}
export function setDriveInput(i: DriveInput) { if (veh) veh.input = i }
export function stopVehicle() { if (!veh || !world) return; world.removeVehicleController(veh.ctl); world.removeCollider(veh.col, false); world.removeRigidBody(veh.body); veh = null; vehicle.active = false; col && col.setEnabled(true); freed?.setEnabled(true); freed = null }
function vehicleStep(v: Veh, dt: number) {
  const vel = v.body.linvel(), r = v.body.rotation(), fx = 2 * (r.x * r.z + r.w * r.y), fz = 1 - 2 * (r.x * r.x + r.y * r.y), fwdSpeed = vel.x * fx + vel.z * fz, sp = Math.abs(fwdSpeed)
  v.speed = sp; const { throttle, steer, brake, handbrake } = v.input
  // gearbox: automatic, reverse when the driver asks for it while (almost) stopped
  const wantRev = throttle < -0.05, ratioIdx = wantRev ? 0 : sp < 2.4 ? 2 : sp < 4.6 ? 3 : sp < 6.8 ? 4 : sp < 9 ? 5 : 6, ratio = GEARS[ratioIdx]; v.gear = wantRev ? -1 : ratioIdx - 1
  const rpm = Math.max(900, Math.min(7500, Math.abs(sp / WHEEL_R * ratio * FINAL) * 60 / (2 * Math.PI))); vehicle.rpm = rpm
  const tq = 380 * Math.max(0.25, 1 - Math.pow((rpm - 4200) / 4200, 2)) * Math.abs(throttle)
  let force = tq * Math.abs(ratio) * FINAL / WHEEL_R * 0.62 // N at the wheels (rear-wheel drive)
  force = Math.min(force, 9000); const drag = 0.5 * 1.2 * 0.32 * 2.1 * sp * sp
  const forward = throttle > 0.05, reverse = wantRev && fwdSpeed < 0.5
  let eng = forward ? force : reverse ? -Math.min(force, 3500) : 0; if ((forward && fwdSpeed < 0 && sp > 0.5) || (wantRev && fwdSpeed > 0.5)) eng = 0
  if (sp > MAX_SPEED && forward) eng = 0
  const br = (forward && fwdSpeed < -0.5) || (wantRev && fwdSpeed > 0.5) ? 1 : brake; if (!forward && !wantRev && !br) eng = -Math.sign(fwdSpeed) * Math.min(600 + drag, 900) * 0 // engine braking handled by damping
  const maxSteer = 0.55 / (1 + sp * 0.12), target = -steer * maxSteer; v.steerAngle += (target - v.steerAngle) * Math.min(1, dt * 8)
  for (let i = 0; i < 4; i++) { v.ctl.setWheelSteering(i, i < 2 ? v.steerAngle : 0); v.ctl.setWheelEngineForce(i, i >= 2 ? eng / 2 : 0); v.ctl.setWheelBrake(i, (br * 38 + (handbrake && i >= 2 ? 40 : 0)) * (i < 2 ? 1.0 : 0.8)) }
  v.ctl.updateVehicle(dt)
  for (let i = 0; i < 4; i++) vehicle.wheelContact[i] = v.ctl.wheelIsInContact(i)
}
export function teleportCharacter(x: number, y: number, z: number) { if (!body) return; const p = { x, y: y + FOOT() + 0.02, z }; body.setTranslation(p, true); body.setNextKinematicTranslation(p); prev.x = cur.x = p.x; prev.y = cur.y = p.y; prev.z = cur.z = p.z; vy = 0 }
