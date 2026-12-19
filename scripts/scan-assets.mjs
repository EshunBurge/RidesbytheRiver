// Scans public/models/<vehicle-id>.glb and writes src/data/availableModels.json
import fs from 'node:fs'; import path from 'node:path'
const dir = path.resolve('public/models')
const ids = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.glb')).map(f => f.replace(/\.glb$/, '')) : []
fs.writeFileSync(path.resolve('src/data/availableModels.json'), JSON.stringify(ids, null, 2))
console.log(`[assets] ${ids.length} vehicle model(s) found`)
