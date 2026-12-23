import { create } from 'zustand'
export type TimeKey = 'morning' | 'midday' | 'golden' | 'sunset' | 'blue' | 'night'
export type WeatherKey = 'clear' | 'partly' | 'overcast' | 'rain' | 'afterRain' | 'fog'
export type Phase = 'landing' | 'play'
export type Quality = 'cinematic' | 'ultra' | 'high' | 'medium' | 'low' | 'mobile'
const load = (k: string): string[] => { try { return JSON.parse(localStorage.getItem(k) || '[]') } catch { return [] } }
const save = (k: string, v: string[]) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }
const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)
export interface Cfg {
  sens: number; invertY: boolean; fov: number; camDist: number; fovFirst: number; sprintToggle: boolean
  master: number; ambience: number; effects: number
  dpr: number; shadows: 'auto' | 1024 | 2048 | 4096; ao: boolean; bloom: boolean; grain: boolean; vignette: boolean
  reduceMotion: boolean; uiScale: number; highContrast: boolean; showHud: boolean; minimapNorth: boolean; showFps: boolean
}
export const CFG_DEFAULT: Cfg = { sens: 1, invertY: false, fov: 65, camDist: 4, fovFirst: 75, sprintToggle: false, master: 0.8, ambience: 0.7, effects: 0.8,
  dpr: 0, shadows: 'auto', ao: true, bloom: true, grain: true, vignette: true, reduceMotion: false, uiScale: 1, highContrast: false, showHud: true, minimapNorth: false, showFps: false }
const loadCfg = (): Cfg => { try { return { ...CFG_DEFAULT, ...JSON.parse(localStorage.getItem('rbr.cfg') || '{}') } } catch { return { ...CFG_DEFAULT } } }
const loadStr = (k: string, d: string) => { try { return localStorage.getItem(k) || d } catch { return d } }
interface S {
  cfg: Cfg; setCfg: (c: Partial<Cfg>, persist?: boolean) => void; resetCfg: () => void
  character: { id: string; shirt: string; hair: string; acc: string; name: string }; setCharacter: (c: Partial<S['character']>) => void
  phase2: 'select' | null; finishSelect: () => void

  phase: Phase; enter: () => void
  time: TimeKey; weather: WeatherKey; setTime: (t: TimeKey) => void; setWeather: (w: WeatherKey) => void
  quality: Quality; setQuality: (q: Quality) => void
  sound: boolean; toggleSound: () => void; setSound: (b: boolean) => void
  view: 'third' | 'first'; toggleView: () => void
  photo: boolean; setPhoto: (b: boolean) => void
  mapOpen: boolean; setMap: (b: boolean) => void
  settingsOpen: boolean; setSettings: (b: boolean) => void
  nearby: string | null; setNearby: (id: string | null) => void
  driving: string | null; setDriving: (id: string | null) => void
  panel: string | null; openPanel: (id: string | null) => void
  teleport: { x: number; z: number; yaw: number } | null; doTeleport: (t: S['teleport']) => void
  route: string | null; setRoute: (id: string | null) => void
  routePts: number[][] | null; setRoutePts: (p: number[][] | null) => void
  collectionOpen: boolean; setCollection: (b: boolean) => void
  favorites: string[]; inspected: string[]; toggleFav: (id: string) => void; markInspected: (id: string) => void
  notice: string | null; flash: (m: string) => void
  loadReady: boolean; setReady: () => void
}
export const useStore = create<S>((set, get) => ({
  cfg: loadCfg(), setCfg: (c, persist = true) => set(s => { const n = { ...s.cfg, ...c }; if (persist) { try { localStorage.setItem('rbr.cfg', JSON.stringify(n)) } catch {} } return { cfg: n } }),
  resetCfg: () => { try { localStorage.removeItem('rbr.cfg') } catch {}; set({ cfg: { ...CFG_DEFAULT } }) },
  character: (() => { try { return { id: 'adrian', shirt: '', hair: '', acc: 'none', name: '', ...JSON.parse(localStorage.getItem('rbr.char') || '{}') } } catch { return { id: 'adrian', shirt: '', hair: '', acc: 'none', name: '' } } })(),
  setCharacter: c => set(s => { const n = { ...s.character, ...c }; try { localStorage.setItem('rbr.char', JSON.stringify(n)) } catch {}; return { character: n } }),
  phase2: null,
  phase: 'landing', enter: () => set({ phase: 'play', phase2: 'select' }), finishSelect: () => set({ phase2: null }),
  time: 'golden', weather: 'clear', setTime: time => set({ time }), setWeather: weather => set({ weather }),
  quality: (loadStr('rbr.q', isMobile ? 'mobile' : 'medium') as Quality), setQuality: quality => { try { localStorage.setItem('rbr.q', quality) } catch {}; set({ quality }) },
  sound: false, toggleSound: () => set(s => ({ sound: !s.sound })), setSound: sound => set({ sound }),
  view: 'third', toggleView: () => set(s => ({ view: s.view === 'third' ? 'first' : 'third' })),
  photo: false, setPhoto: photo => set({ photo }),
  mapOpen: false, setMap: mapOpen => set({ mapOpen }),
  settingsOpen: false, setSettings: settingsOpen => set({ settingsOpen }),
  driving: null, setDriving: driving => set({ driving }),
  nearby: null, setNearby: nearby => { if (get().nearby !== nearby) set({ nearby }) },
  panel: null, openPanel: panel => set({ panel }),
  teleport: null, doTeleport: teleport => set({ teleport }),
  route: null, setRoute: route => set({ route }),
  routePts: null, setRoutePts: routePts => set({ routePts }),
  collectionOpen: false, setCollection: collectionOpen => set({ collectionOpen }),
  favorites: load('rbr.fav'), inspected: load('rbr.insp'),
  toggleFav: id => set(s => { const f = s.favorites.includes(id) ? s.favorites.filter(x => x !== id) : [...s.favorites, id]; save('rbr.fav', f); return { favorites: f } }),
  markInspected: id => set(s => { if (s.inspected.includes(id)) return {}; const i = [...s.inspected, id]; save('rbr.insp', i); return { inspected: i } }),
  notice: null, flash: m => { set({ notice: m }); setTimeout(() => { if (get().notice === m) set({ notice: null }) }, 3600) },
  loadReady: false, setReady: () => set({ loadReady: true }),
}))
export const QUALITY = {
  cinematic: { dpr: 2, shadow: 4096, post: true, bloom: true, grain: true, msaa: 8, trees: 1, ao: true },
  ultra:     { dpr: 1.75, shadow: 4096, post: true, bloom: true, grain: true, msaa: 8, trees: 1, ao: true },
  high:      { dpr: 1.5, shadow: 2048, post: true, bloom: true, grain: true, msaa: 4, trees: 1, ao: true },
  medium:    { dpr: 1.25, shadow: 2048, post: true, bloom: true, grain: false, msaa: 2, trees: 0.7, ao: false },
  low:       { dpr: 1, shadow: 1024, post: false, bloom: false, grain: false, msaa: 0, trees: 0.45, ao: false },
  mobile:    { dpr: 1, shadow: 1024, post: false, bloom: false, grain: false, msaa: 0, trees: 0.35, ao: false },
} as const
