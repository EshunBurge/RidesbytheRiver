import { useEffect, useMemo, useRef, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { useStore, CFG_DEFAULT, QUALITY, type Cfg, type Quality, type TimeKey, type WeatherKey } from '../store'
import { ALL_VEHICLES, MAKERS, vehicleById, displayName } from '../data/vehicles'
import { CHARACTERS, OUTFITS } from '../data/characters'
import { hasModel } from '../world/Bays'
import { slotById, bankZ } from '../world/layout'
import { drawMap, Minimap } from './MapView'
import { DriveHud } from '../world/Drive'
import { loadTampa, toMap, route as findRoute, type Mode } from '../data/geo'
import { INTRO_LEN, intro, photoCfg } from '../systems/Rig'
import { player, touch, input } from '../systems/player'
import { audio } from '../audio/engine'
import { I } from './icons'

const Icon = ({ i, label, on, onClick }: { i: keyof typeof I; label: string; on?: boolean; onClick: () => void }) =>
  <button className={'ib' + (on ? ' on' : '')} aria-label={label} title={label} onClick={onClick}>{I[i]}</button>

function Landing() {
  const phase = useStore(s => s.phase), ready = useStore(s => s.loadReady), enter = useStore(s => s.enter)
  const p = useProgress(), [gate, setGate] = useState(0), [show, setShow] = useState(false)
  useEffect(() => { const id = setInterval(() => { setGate((window as any).__rbr?.progress ?? 0); setShow(intro.t > 4.5) }, 120); return () => clearInterval(id) }, [])
  const prog = Math.min(1, Math.max(p.progress / 100 || 0, 0) * 0.4 + gate * 0.6), done = ready && !p.active
  if (phase !== 'landing') return null
  return <>
    <div className="landing" style={{ opacity: show ? 1 : 0 }}>
      <div className="lbl">Düsseldorf, Germany</div>
      <h1>Rides by the River</h1><p>The Rhine Collection</p>
      <button className="enter" disabled={!done} onClick={() => { audio.start(); useStore.getState().setSound(true); enter() }}>[ Enter exhibition ]</button>
    </div>
    <div className="loadbar lbl" style={{ opacity: done ? 0 : 1 }}>Preparing the waterfront · {Math.round(prog * 100)}%<i><b style={{ width: prog * 100 + '%' }} /></i></div>
    <div className="lbl" style={{ position: 'fixed', left: 28, bottom: 24, zIndex: 6, opacity: 0.6 }}>{intro.t < INTRO_LEN ? 'Aerial approach' : ''}</div>
  </>
}
function CharacterSelect() {
  const s = useStore(), ch = s.character, def = CHARACTERS.find(c => c.id === ch.id) || CHARACTERS[0]
  if (s.phase !== 'play' || s.phase2 !== 'select') return null
  const idx = CHARACTERS.indexOf(def), step = (d: number) => { const n = CHARACTERS[(idx + d + CHARACTERS.length) % CHARACTERS.length]; s.setCharacter({ id: n.id, shirt: '', name: ch.name === def.name || !ch.name ? n.name : ch.name }) }
  return <div className="select">
    <div className="sel-l"><div className="lbl gold">Choose your visitor</div>
      {CHARACTERS.map(c => <button key={c.id} className={'who' + (c.id === def.id ? ' on' : '')} onClick={() => s.setCharacter({ id: c.id, shirt: '', name: ch.name === def.name || !ch.name ? c.name : ch.name })}><b>{c.name}</b><span>{c.tag}</span></button>)}</div>
    <div className="sel-r">
      <div className="lbl gold">Display name</div><input value={ch.name} maxLength={18} onChange={e => s.setCharacter({ name: e.target.value })} />
      <div className="lbl gold" style={{ marginTop: 22 }}>Clothing colour</div>
      <div className="swatches">{OUTFITS.map(c => <button key={c} aria-label={'Colour ' + c} className={(ch.shirt || def.outfit) === c ? 'on' : ''} style={{ background: c }} onClick={() => s.setCharacter({ shirt: c })} />)}</div>
      <p className="note">Hairstyles and accessories are not offered: the shared character model has none. See docs/CHARACTERS.md.</p>
      <div className="row2"><button className="btn" onClick={() => step(-1)}>Previous</button><button className="btn" onClick={() => step(1)}>Next</button></div>
      <button className="btn solid" onClick={() => s.finishSelect()}>Begin</button>
    </div>
  </div>
}
function Row({ k, v }: { k: string; v: string }) { return <div className="row"><span>{k}</span><span className="mono">{v}</span></div> }
function Panel() {
  const id = useStore(s => s.panel), s = useStore(), v = id ? vehicleById(id) : null, [src, setSrc] = useState(false)
  return <div className={'panel' + (id ? ' open' : '')}>{v && <>
    <div className="lbl gold">{v.make}</div><h2>{v.model}</h2><div className="lbl dim">{v.years || 'Year not stated by source'}</div><hr />
    <Row k="Model credit" v={v.author || '—'} /><Row k="Licence" v={v.license} />
    {v.specs ? <>
      <Row k="Engine" v={v.specs.engine} /><Row k="Power" v={v.specs.power} /><Row k="Torque" v={v.specs.torque} /><Row k="Top speed" v={v.specs.topSpeed} /><Row k="0–60 mph" v={v.specs.zeroToSixty} />
      <p className="note">{v.specs.history}</p><button className="btn" onClick={() => setSrc(!src)}>{src ? 'Hide' : 'Show'} sources</button>
      {src && v.specs.sources.map(x => <a key={x.url} className="note" style={{ display: 'block' }} href={x.url} target="_blank">{x.label}</a>)}
    </> : <p className="note">Specifications are not published here yet. Figures are only entered with a cited source, so none are shown rather than guessed.</p>}
    <p className="note dim">Drag to orbit · scroll to zoom · E or Esc to return</p>
    <button className="btn" onClick={() => s.toggleFav(v.id)}>{s.favorites.includes(v.id) ? 'Remove from favourites' : 'Add to favourites'}</button>
    <button className="btn" onClick={() => { s.setRoute(v.id); s.openPanel(null) }}>Guide me here</button>
    <button className="btn solid" onClick={() => s.openPanel(null)}>Return to exhibition</button>
  </>}</div>
}
function Collection() {
  const s = useStore(); if (!s.collectionOpen) return null
  return <div className="drawer"><div className="dh"><div className="lbl gold">Collection · {s.inspected.length}/{ALL_VEHICLES.length} inspected</div><button className="ib" onClick={() => s.setCollection(false)} aria-label="Close">{I.close}</button></div>
    <div className="dl">{MAKERS.map(m => <div key={m.id}><div className="grp">{m.name}</div>{m.vehicles.map(v => <button key={v.id} className="vi" onClick={() => { const sl = slotById(v.id); s.doTeleport({ x: sl.x, z: Math.min(bankZ(sl.x) - 2, sl.z + 5.5), yaw: Math.PI }); s.setCollection(false) }}>
      <span>{v.model}</span><span className="mono dim">{hasModel(v.id) ? '' : 'unavailable'} {s.favorites.includes(v.id) ? '★' : ''}{s.inspected.includes(v.id) ? ' ✓' : ''}</span></button>)}</div>)}</div></div>
}
function MapModal() {
  const s = useStore(), ref = useRef<HTMLCanvasElement>(null), st = useRef({ cn: 0, ce: 0, scale: 0.9, drag: null as null | { x: number; y: number }, moved: 0 })
  const [q, setQ] = useState(''), [sel, setSel] = useState<string | null>(null), [mk, setMk] = useState<string | null>(null), [info, setInfo] = useState('')
  const [, tick] = useState(0)
  useEffect(() => { if (!s.mapOpen) return; document.exitPointerLock?.(); loadTampa().then(() => tick(n => n + 1)); const [n, e] = toMap(player.pos.x, player.pos.z); st.current.cn = n; st.current.ce = e }, [s.mapOpen])
  useEffect(() => { if (!s.mapOpen) return; const c = ref.current!, ctx = c.getContext('2d')!; let raf = 0
    const draw = () => { raf = requestAnimationFrame(draw); const r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1); const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr); if (c.width !== W) { c.width = W; c.height = H }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawMap(ctx, r.width, r.height, { cn: st.current.cn, ce: st.current.ce, scale: st.current.scale, labels: true, sel, filter: mk, favs: s.favorites, route: s.routePts }) }
    raf = requestAnimationFrame(draw); return () => cancelAnimationFrame(raf) }, [s.mapOpen, sel, mk, s.favorites, s.routePts])
  if (!s.mapOpen) return null
  const list = ALL_VEHICLES.filter(v => (!mk || v.maker === mk) && displayName(v).toLowerCase().includes(q.toLowerCase()))
  const go = (mode: Mode) => { if (!sel) return; const sl = slotById(sel), from = toMap(player.pos.x, player.pos.z), to = toMap(sl.x, sl.z); const r = findRoute(mode, from, to)
    if (!r) { setInfo('No route found on the street network.'); s.setRoutePts(null); return }
    s.setRoutePts(r.pts); s.setRoute(sel); const sp = mode === 'walk' ? 1.4 : 11; setInfo(`${mode === 'walk' ? 'Walking' : 'Driving'}: ${(r.meters / 1000).toFixed(2)} km · about ${Math.max(1, Math.round(r.meters / sp / 60))} min`) }
  const onWheel = (e: React.WheelEvent) => { st.current.scale = Math.min(6, Math.max(0.12, st.current.scale * Math.exp(-e.deltaY * 0.0012))) }
  const pick = (e: React.PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(), sc = st.current.scale, ce = st.current.ce + (e.clientX - r.left - r.width / 2) / sc, cn = st.current.cn - (e.clientY - r.top - r.height / 2) / sc
    let best: string | null = null, bd = 14 / sc; for (const v of list) { const sl = slotById(v.id), [n, ee] = toMap(sl.x, sl.z), d = Math.hypot(n - cn, ee - ce); if (d < bd) { bd = d; best = v.id } } if (best) setSel(best) }
  const sv = sel ? vehicleById(sel) : null
  return <div className="map">
    <canvas ref={ref} onWheel={onWheel} style={{ cursor: 'grab' }}
      onPointerDown={e => { st.current.drag = { x: e.clientX, y: e.clientY }; st.current.moved = 0; e.currentTarget.setPointerCapture(e.pointerId) }}
      onPointerMove={e => { const d = st.current.drag; if (!d) return; st.current.moved += Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y); st.current.ce -= (e.clientX - d.x) / st.current.scale; st.current.cn += (e.clientY - d.y) / st.current.scale; d.x = e.clientX; d.y = e.clientY }}
      onPointerUp={e => { st.current.drag = null; if (st.current.moved < 5) pick(e) }} />
    <div className="mside">
      <div className="mh"><div><div className="lbl gold">Map</div><h3>Rheinuferpromenade · Düsseldorf</h3></div><button className="ib" onClick={() => s.setMap(false)} aria-label="Close map">{I.close}</button></div>
      <div className="search">{I.search}<input placeholder={`Search ${ALL_VEHICLES.length} vehicles`} value={q} onChange={e => setQ(e.target.value)} /></div>
      <div className="chips2"><button className={!mk ? 'on' : ''} onClick={() => setMk(null)}>All</button>{MAKERS.map(m => <button key={m.id} className={mk === m.id ? 'on' : ''} onClick={() => setMk(mk === m.id ? null : m.id)}>{m.name}</button>)}</div>
      <div className="mlist">{list.map(v => <button key={v.id} className={'vi' + (sel === v.id ? ' sel' : '')} onClick={() => { setSel(v.id); const sl = slotById(v.id), [n, e] = toMap(sl.x, sl.z); st.current.cn = n; st.current.ce = e; st.current.scale = Math.max(st.current.scale, 1.6) }}><span>{displayName(v)}</span><span>{s.favorites.includes(v.id) ? '★' : ''}</span></button>)}</div>
      {sv && <div className="msel"><div className="mt">{displayName(sv)}</div>
        <div className="row2"><button className="btn" onClick={() => go('walk')}>{I.walk} Walk</button><button className="btn" onClick={() => go('drive')}>{I.car} Drive</button></div>
        <div className="row2"><button className="btn" onClick={() => { const sl = slotById(sv.id); s.doTeleport({ x: sl.x, z: Math.min(bankZ(sl.x) - 2, sl.z + 5.5), yaw: Math.PI }); s.setRoutePts(null); s.setMap(false) }}>Fast travel</button>
          <button className="btn" onClick={() => s.toggleFav(sv.id)}>{s.favorites.includes(sv.id) ? 'Unfavourite' : 'Favourite'}</button></div>
        {info && <div className="note">{info}</div>}</div>}
      <div className="lbl dim" style={{ fontSize: 8.5 }}>Map data © OpenStreetMap contributors (ODbL). Buildings: Land NRW LoD2 (dl-de/zero-2.0). Exhibition sited on the Rheinuferpromenade, Düsseldorf; the 3D foreground is an interpretation, not a survey.</div>
    </div></div>
}
function Row2({ label, children }: { label: string; children: React.ReactNode }) { return <div className="srow"><label>{label}</label><div>{children}</div></div> }
function Settings() {
  const s = useStore(), [tab, setTab] = useState('Graphics'), [d, setD] = useState<Cfg>(s.cfg), [q, setQ] = useState<Quality>(s.quality)
  const [keyB, setKeyB] = useState(false)
  useEffect(() => { if (s.settingsOpen) { setD(s.cfg); setQ(s.quality); document.exitPointerLock?.() } }, [s.settingsOpen])
  if (!s.settingsOpen) return null
  const u = (p: Partial<Cfg>) => setD(x => ({ ...x, ...p }))
  const sl = (k: keyof Cfg, min: number, max: number, step: number, fmt = (v: number) => String(v)) => <span className="sl"><input type="range" min={min} max={max} step={step} value={d[k] as number} onChange={e => u({ [k]: +e.target.value } as any)} /><em>{fmt(d[k] as number)}</em></span>
  const tg = (k: keyof Cfg) => <button className={'tg' + (d[k] ? ' on' : '')} role="switch" aria-checked={!!d[k]} onClick={() => u({ [k]: !d[k] } as any)}><i /></button>
  const T: [TimeKey, string][] = [['morning', 'Early morning'], ['midday', 'Midday'], ['golden', 'Golden hour'], ['sunset', 'Sunset'], ['blue', 'Blue hour'], ['night', 'Night']]
  const W: [WeatherKey, string][] = [['clear', 'Clear'], ['partly', 'Partly cloudy'], ['overcast', 'Overcast'], ['rain', 'Light rain'], ['afterRain', 'After rain'], ['fog', 'Morning fog']]
  const apply = () => { s.setCfg(d); s.setQuality(q); s.setSettings(false) }
  const KEYS: [string, string][] = [['Move', 'W A S D'], ['Walk slowly', 'C (hold)'], ['Sprint', 'Shift'], ['Look', 'Mouse · Arrow keys'], ['Zoom', 'Scroll'], ['First / third person', 'V'], ['Inspect / return', 'E'], ['Map', 'M'], ['Photography', 'P'], ['Hide interface', 'H'], ['Release mouse', 'Esc']]
  return <div className="settings"><div className="snav"><div className="lbl gold" style={{ marginBottom: 18 }}>Settings</div>
    {['Graphics', 'Controls', 'Audio', 'Environment', 'Accessibility'].map(t => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
    <div className="sbody"><h2>{tab}</h2>
      {tab === 'Graphics' && <>
        <Row2 label="Quality preset"><div className="chips2">{(Object.keys(QUALITY) as Quality[]).map(k => <button key={k} className={q === k ? 'on' : ''} onClick={() => setQ(k)}>{k}</button>)}</div></Row2>
        <Row2 label="Resolution scale">{sl('dpr', 0, 2, 0.25, v => v === 0 ? 'Preset' : v + '×')}</Row2>
        <Row2 label="Shadow resolution"><select value={String(d.shadows)} onChange={e => u({ shadows: (e.target.value === 'auto' ? 'auto' : +e.target.value) as any })}><option value="auto">Preset</option><option value="1024">1024</option><option value="2048">2048</option><option value="4096">4096</option></select></Row2>
        <Row2 label="Ambient occlusion">{tg('ao')}</Row2><Row2 label="Bloom">{tg('bloom')}</Row2><Row2 label="Film grain">{tg('grain')}</Row2><Row2 label="Vignette">{tg('vignette')}</Row2>
        <Row2 label="Show frame rate">{tg('showFps')}</Row2></>}
      {tab === 'Controls' && <>
        <Row2 label="Mouse sensitivity">{sl('sens', 0.3, 3, 0.05, v => v.toFixed(2) + '×')}</Row2><Row2 label="Invert vertical look">{tg('invertY')}</Row2>
        <Row2 label="Field of view (third person)">{sl('fov', 45, 95, 1, v => v + '°')}</Row2><Row2 label="Field of view (first person)">{sl('fovFirst', 55, 105, 1, v => v + '°')}</Row2>
        <Row2 label="Key bindings"><button className="btn sm" onClick={() => setKeyB(!keyB)}>{keyB ? 'Hide' : 'Show'}</button></Row2>
        {keyB && <div className="keys">{KEYS.map(([a, b]) => <div key={a}><span>{a}</span><kbd>{b}</kbd></div>)}</div>}</>}
      {tab === 'Audio' && <><Row2 label="Master volume">{sl('master', 0, 1, 0.05, v => Math.round(v * 100) + '%')}</Row2><Row2 label="Ambience">{sl('ambience', 0, 1, 0.05, v => Math.round(v * 100) + '%')}</Row2><Row2 label="Footsteps and effects">{sl('effects', 0, 1, 0.05, v => Math.round(v * 100) + '%')}</Row2>
        <p className="note">Audio is synthesised in the browser (no recordings are bundled). Engine sound needs drivable cars and is not implemented.</p></>}
      {tab === 'Environment' && <><Row2 label="Time of day"><div className="chips2">{T.map(([k, n]) => <button key={k} className={s.time === k ? 'on' : ''} onClick={() => s.setTime(k)}>{n}</button>)}</div></Row2>
        <Row2 label="Weather"><div className="chips2">{W.map(([k, n]) => <button key={k} className={s.weather === k ? 'on' : ''} onClick={() => s.setWeather(k)}>{n}</button>)}</div></Row2></>}
      {tab === 'Accessibility' && <><Row2 label="Reduce motion (no camera bob)">{tg('reduceMotion')}</Row2><Row2 label="Interface size">{sl('uiScale', 0.8, 1.5, 0.05, v => Math.round(v * 100) + '%')}</Row2>
        <Row2 label="High-contrast interface">{tg('highContrast')}</Row2><Row2 label="Show interface (H)">{tg('showHud')}</Row2><Row2 label="Minimap: north always up">{tg('minimapNorth')}</Row2>
        <Row2 label="Sprint">{<span className="dim">Hold Shift</span>}</Row2></>}
      <div className="sfoot"><button className="btn" onClick={() => { setD({ ...CFG_DEFAULT }); setQ(isMobileDefault()) }}>Restore defaults</button><span style={{ flex: 1 }} /><button className="btn" onClick={() => s.setSettings(false)}>Cancel</button><button className="btn solid" onClick={apply}>Apply</button></div>
    </div></div>
}
const isMobileDefault = (): Quality => (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 'mobile' : 'high')
function PhotoUI() {
  const s = useStore(), [, f] = useState(0), set = (k: keyof typeof photoCfg, v: number | boolean) => { (photoCfg as any)[k] = v; f(x => x + 1) }
  if (!s.photo) return null
  const T: TimeKey[] = ['morning', 'midday', 'golden', 'sunset', 'blue', 'night']
  const snap = () => { const c = document.querySelector('canvas')!; const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; const x = o.getContext('2d')!; x.drawImage(c, 0, 0)
    x.font = `${Math.round(o.width / 90)}px "Bodoni Moda", serif`; x.fillStyle = 'rgba(250,250,248,.8)'; x.textAlign = 'right'; x.fillText('RIDES BY THE RIVER', o.width - 24, o.height - 24)
    const a = document.createElement('a'); a.download = `rides-by-the-river-${Date.now()}.png`; a.href = o.toDataURL('image/png'); a.click() }
  const sl = (label: string, k: keyof typeof photoCfg, min: number, max: number, step: number, unit = '') => <><label><span>{label}</span><span>{(photoCfg as any)[k]}{unit}</span></label><input type="range" min={min} max={max} step={step} value={(photoCfg as any)[k]} onChange={e => set(k, +e.target.value)} /></>
  return <div className="photo"><div className="lbl gold">Photography</div>
    <p className="note">WASD move · Q/E height · Shift fast · drag to look</p>
    {sl('Field of view', 'fov', 14, 90, 1, '°')}{sl('Exposure', 'exposure', 0.3, 2.2, 0.05)}{sl('Roll', 'roll', -30, 30, 1, '°')}
    <label><span>Depth of field</span><input type="checkbox" checked={photoCfg.dof} onChange={e => set('dof', e.target.checked)} /></label>
    {sl('Aperture', 'aperture', 0, 8, 0.2)}{sl('Focus distance', 'focus', 1, 60, 0.5, ' m')}
    <div className="chips2">{T.map(t => <button key={t} className={s.time === t ? 'on' : ''} onClick={() => s.setTime(t)}>{t}</button>)}</div>
    <button className="btn solid" onClick={snap}>Capture PNG</button><button className="btn" onClick={() => s.setPhoto(false)}>Exit (P)</button></div>
}
function Joystick() {
  const [on] = useState('ontouchstart' in window), knob = useRef<HTMLElement>(null), base = useRef<HTMLDivElement>(null)
  if (!on) return null
  const mv = (e: React.TouchEvent) => { const r = base.current!.getBoundingClientRect(), t = e.touches[0]; let x = (t.clientX - r.left - 55) / 45, y = (t.clientY - r.top - 55) / 45; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l } touch.x = x; touch.y = y; touch.active = true; knob.current!.style.transform = `translate(${x * 30}px,${y * 30}px)` }
  const end = () => { touch.x = touch.y = 0; touch.active = false; knob.current!.style.transform = '' }
  let last: { x: number; y: number } | null = null
  return <><div className="joy" ref={base} onTouchStart={mv} onTouchMove={mv} onTouchEnd={end}><i ref={knob as any} /></div>
    <div className="touchlook" onTouchStart={e => { last = { x: e.touches[0].clientX, y: e.touches[0].clientY } }} onTouchMove={e => { const t = e.touches[0]; if (last) { input.lookX += (t.clientX - last.x) * 1.6; input.lookY += (t.clientY - last.y) * 1.6 } last = { x: t.clientX, y: t.clientY } }} /></>
}
function Fps() {
  const on = useStore(s => s.cfg.showFps), [f, setF] = useState(0)
  useEffect(() => { if (!on) return; let n = 0, t0 = performance.now(), raf = 0; const loop = () => { raf = requestAnimationFrame(loop); n++; const t = performance.now(); if (t - t0 > 1000) { setF(Math.round(n * 1000 / (t - t0))); n = 0; t0 = t } }; raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf) }, [on])
  return on ? <div className="fps mono">{f} fps</div> : null
}
function HUD() {
  const s = useStore(), v = s.nearby ? vehicleById(s.nearby) : null
  if (s.phase !== 'play' || s.photo || s.phase2) return null
  const model = v ? hasModel(v.id) : false, hud = s.cfg.showHud
  return <div className="hud">
    {hud && <>
      <div className="mark">Rides by the River<small>Rheinuferpromenade · Düsseldorf</small></div>
      <div className="tr"><Icon i="map" label="Map (M)" onClick={() => s.setMap(true)} /><Icon i="collection" label="Collection" onClick={() => s.setCollection(!s.collectionOpen)} /><Icon i="camera" label="Photography (P)" onClick={() => s.setPhoto(true)} />
        <Icon i={s.sound ? 'sound' : 'mute'} label="Sound" on={s.sound} onClick={s.toggleSound} /><Icon i="settings" label="Settings" onClick={() => s.setSettings(true)} /></div>
      <Minimap />
      {s.view === 'third' && !s.panel && <div className="vhint mono">{s.view === 'third' ? 'THIRD PERSON' : ''}</div>}</>}
    {v && !s.panel && !s.driving && <div className="prompt"><span><kbd>E</kbd>{model ? 'Inspect' : 'Details'}</span>{model && <span className="dimk"><kbd>F</kbd>Drive</span>}<small>{displayName(v)}</small></div>}
    {s.notice && <div className="toast">{s.notice}</div>}
    <Fps />
  </div>
}
export function UI() {
  const cfg = useStore(s => s.cfg)
  useEffect(() => { document.documentElement.style.setProperty('--ui', String(cfg.uiScale)); document.documentElement.classList.toggle('hc', cfg.highContrast) }, [cfg.uiScale, cfg.highContrast])
  useEffect(() => { audio.setVolumes(cfg.master, cfg.ambience, cfg.effects) }, [cfg.master, cfg.ambience, cfg.effects])
  return <><Landing /><CharacterSelect /><HUD /><Panel /><Collection /><MapModal /><Settings /><PhotoUI /><Joystick /><DriveHud /></>
}
