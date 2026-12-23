import { Suspense, useEffect, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { vehicle } from '../systems/physics'
import { useStore } from '../store'
import { ALL_VEHICLES } from '../data/vehicles'
import { Car } from './Bays'

/** The driven car: same optimised model as the bay, placed by the Rapier raycast-vehicle chassis. */
export function DriveCar() {
  const id = useStore(s => s.driving), g = useRef<THREE.Group>(null!)
  const v = ALL_VEHICLES.find(x => x.id === id)
  useFrame(() => { if (!g.current || !vehicle.active) return; g.current.position.set(vehicle.x, vehicle.y, vehicle.z); g.current.quaternion.set(vehicle.qx, vehicle.qy, vehicle.qz, vehicle.qw) })
  if (!v || !v.lods) return null
  return <group ref={g}><group position={[0, -0.72, 0]}><Suspense fallback={null}><Car v={v} lod={0} /></Suspense></group></group>
}
export function DriveHud() {
  const id = useStore(s => s.driving), [, tick] = useState(0)
  useEffect(() => { if (!id) return; const t = setInterval(() => tick(n => n + 1), 100); return () => clearInterval(t) }, [id])
  if (!id) return null
  const v = ALL_VEHICLES.find(x => x.id === id), g = vehicle.gear < 0 ? 'R' : vehicle.gear === 0 ? 'N' : String(vehicle.gear)
  return <div style={{ position: 'fixed', left: '50%', bottom: 28, transform: 'translateX(-50%)', zIndex: 8, background: 'rgba(16,44,36,.82)', border: '1px solid #C7AA76', color: '#F6F3EB', padding: '12px 26px', textAlign: 'center', fontFamily: 'Manrope, sans-serif', letterSpacing: '.12em' }}>
    <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 34 }}>{Math.round(vehicle.speedKmh)}<small style={{ fontSize: 12, marginLeft: 6 }}>KM/H</small></div>
    <div style={{ fontSize: 11, opacity: .8 }}>GEAR {g} · {Math.round(vehicle.rpm / 10) * 10} RPM · {v ? `${v.make} ${v.model}`.toUpperCase() : ''}</div>
    <div style={{ height: 3, background: 'rgba(246,243,235,.2)', marginTop: 6 }}><div style={{ height: 3, width: Math.min(100, vehicle.rpm / 75) + '%', background: '#C7AA76' }} /></div>
    <div style={{ fontSize: 10, opacity: .6, marginTop: 6 }}>W/S THROTTLE·BRAKE · A/D STEER · SPACE HANDBRAKE · F EXIT</div>
  </div>
}
