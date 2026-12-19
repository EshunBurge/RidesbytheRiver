import { TimeKey, WeatherKey } from '../store'
export interface Atmos {
  elev: number; azim: number; sunColor: string; sunI: number; hemiSky: string; hemiGround: string; hemiI: number
  fog: string; fogD: number; skyTop: string; skyHorizon: string; exposure: number; night: number; turb: number; rayleigh: number; deep: string; shallow: string
}
export const TIMES: Record<TimeKey, Atmos> = {
  morning: { elev: 12, azim: 100, sunColor: '#ffd9b0', sunI: 2.6, hemiSky: '#a9c1d8', hemiGround: '#6b5e4d', hemiI: 0.55, fog: '#d6d2c8', fogD: 0.0017, skyTop: '#5f8fc4', skyHorizon: '#f0d8bc', exposure: 0.85, night: 0, turb: 4, rayleigh: 1.6, deep: '#173238', shallow: '#3d6a66' },
  midday: { elev: 62, azim: 160, sunColor: '#fff6e6', sunI: 4.2, hemiSky: '#9cc3ee', hemiGround: '#7a705f', hemiI: 0.8, fog: '#c7d6e3', fogD: 0.0017, skyTop: '#3f7fd0', skyHorizon: '#bcd6ee', exposure: 0.78, night: 0, turb: 3, rayleigh: 1.1, deep: '#14343f', shallow: '#3f7a78' },
  golden: { elev: 7.5, azim: 252, sunColor: '#ffb867', sunI: 3.4, hemiSky: '#b7b9c9', hemiGround: '#7d5f43', hemiI: 0.6, fog: '#e8c79c', fogD: 0.0024, skyTop: '#6b88b8', skyHorizon: '#f6c58f', exposure: 0.88, night: 0, turb: 6, rayleigh: 2.1, deep: '#1a2f33', shallow: '#566b5e' },
  sunset: { elev: 1.2, azim: 262, sunColor: '#ff8a4a', sunI: 2.4, hemiSky: '#8e86a8', hemiGround: '#5c4638', hemiI: 0.5, fog: '#d79670', fogD: 0.003, skyTop: '#44588f', skyHorizon: '#f59a62', exposure: 0.9, night: 0.1, turb: 8, rayleigh: 2.8, deep: '#1a2534', shallow: '#5a4c4e' },
  blue: { elev: -4, azim: 266, sunColor: '#7d93c8', sunI: 0.35, hemiSky: '#4a5f90', hemiGround: '#2d2f3d', hemiI: 0.6, fog: '#5a6c95', fogD: 0.003, skyTop: '#1c2d5c', skyHorizon: '#7c86ac', exposure: 1.0, night: 0.65, turb: 4, rayleigh: 3, deep: '#0d1830', shallow: '#26385a' },
  night: { elev: -22, azim: 266, sunColor: '#5a70b0', sunI: 0.12, hemiSky: '#1a2547', hemiGround: '#14141c', hemiI: 0.35, fog: '#0b1224', fogD: 0.0017, skyTop: '#04081a', skyHorizon: '#10193a', exposure: 1.2, night: 1, turb: 2, rayleigh: 0.5, deep: '#050a16', shallow: '#101a30' },
}
export interface Wx { cloud: number; fogMul: number; sunMul: number; rain: number; wet: number; desat: number; fogTint: string }
export const WEATHER: Record<WeatherKey, Wx> = {
  clear: { cloud: 0.1, fogMul: 1, sunMul: 1, rain: 0, wet: 0, desat: 0, fogTint: '' },
  partly: { cloud: 0.5, fogMul: 1.1, sunMul: 0.8, rain: 0, wet: 0, desat: 0.05, fogTint: '' },
  overcast: { cloud: 1, fogMul: 1.6, sunMul: 0.28, rain: 0, wet: 0.1, desat: 0.2, fogTint: '#aeb5bb' },
  rain: { cloud: 1, fogMul: 2.2, sunMul: 0.16, rain: 1, wet: 1, desat: 0.3, fogTint: '#8f9aa3' },
  afterRain: { cloud: 0.7, fogMul: 1.3, sunMul: 0.7, rain: 0, wet: 0.85, desat: 0.08, fogTint: '' },
  fog: { cloud: 0.8, fogMul: 5.5, sunMul: 0.4, rain: 0, wet: 0.25, desat: 0.2, fogTint: '#d3d6d6' },
}
