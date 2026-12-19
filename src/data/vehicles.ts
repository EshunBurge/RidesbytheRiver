import fleet from './fleet.json'
// The exhibition fleet, generated from the processed GLB manifest (scripts/pipeline). Specs stay null until
// researched from cited sources: nothing in this file is a published specification.
export interface Specs {
  engine: string; displacement: string; power: string; torque: string; transmission: string; drivetrain: string
  topSpeed: string; zeroToSixty: string; curbWeight: string; msrp: string; production?: string
  history: string; engineering: string[]; figureType: 'manufacturer' | 'independent'; sources: { label: string; url: string }[]
}
export interface WheelInfo { pos: string; center: number[]; radius: number; width: number; nodes: string[] }
export interface Vehicle {
  id: string; maker: string; make: string; model: string; years: string; tint: string | null
  status: 'ready' | 'review' | 'failed'; qa: string; file: string | null; lods: string[] | null
  license: string; author: string | null; credit: string; size: number[] | null
  wheels: WheelInfo[]; collision: { center: number[]; halfExtents: number[] } | null; glass: string[]; paint: string[]
  specs: Specs | null
}
export interface Maker { id: string; name: string; vehicles: Vehicle[] }
export const ALL_VEHICLES: Vehicle[] = (fleet.vehicles as any[]).map(v => ({ ...v, specs: null }))
export const MAKERS: Maker[] = fleet.makers.map((m: any) => ({ id: m.id, name: m.name, vehicles: ALL_VEHICLES.filter(v => v.maker === m.id) }))
export const vehicleById = (id: string) => ALL_VEHICLES.find(v => v.id === id)!
export const displayName = (v: Vehicle) => `${v.make} ${v.model}`
