import { ALL_VEHICLES } from '../data/vehicles'
import { hasModel } from '../world/Bays'
/** Developer QA page: open /#/dev/vehicles. Lists every vehicle with its pipeline status, bounds, wheel detection and licence. */
export function DevVehicles() {
  const n = (s: string) => ALL_VEHICLES.filter(v => v.status === s).length
  return <div style={{ position: 'fixed', inset: 0, overflow: 'auto', background: '#102923', color: '#F7F4EC', padding: 24, userSelect: 'text', fontFamily: 'Manrope,sans-serif' }}>
    <h2 style={{ fontFamily: '"Bodoni Moda",serif', fontWeight: 400 }}>Vehicle QA · {ALL_VEHICLES.length} registered</h2>
    <p>ready {n('ready')} · review {n('review')} · failed {n('failed')} · rendered in exhibition: {ALL_VEHICLES.filter(v => hasModel(v.id)).length}</p>
    <table style={{ borderCollapse: 'collapse', fontSize: 12, width: '100%' }}>
      <thead><tr style={{ textAlign: 'left', color: '#C6AD7B' }}>{['Vehicle', 'Status', 'Size L×W×H m', 'Wheels', 'Glass', 'Paint', 'Licence', 'Credit', 'QA note'].map(h => <th key={h} style={{ padding: 6 }}>{h}</th>)}</tr></thead>
      <tbody>{ALL_VEHICLES.map(v => <tr key={v.id} style={{ borderTop: '1px solid rgba(247,244,236,.15)', background: v.status === 'ready' ? undefined : 'rgba(198,173,123,.12)' }}>
        <td style={{ padding: 6 }}>{v.make} {v.model}</td><td>{v.status}</td><td style={{ fontFamily: '"IBM Plex Mono",monospace' }}>{v.size ? [v.size[2], v.size[0], v.size[1]].map((x: number) => x.toFixed(2)).join(' × ') : '—'}</td>
        <td>{String((v as any).wheels ?? '—')}</td><td>{String((v as any).glass ?? '—')}</td><td>{String((v as any).paint ?? '—')}</td><td>{v.license}</td><td>{v.author}</td><td>{v.qa}</td></tr>)}</tbody></table></div>
}
