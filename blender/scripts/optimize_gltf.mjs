// Optimise exported environment glTFs: dedup + prune + Meshopt geometry + WebP textures (kept external and shared between chunks).
// usage: node optimize_gltf.mjs <in_dir> <out_dir> [maxTexture=1024]
import { NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRTextureTransform, KHRMaterialsClearcoat } from '@gltf-transform/extensions'
import { dedup, prune, meshopt, textureCompress, weld, flatten } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer'
import sharp from 'sharp'
import fs from 'fs'; import path from 'path'
const [,, inDir, outDir, maxTex = '1024'] = process.argv
await MeshoptEncoder.ready; await MeshoptDecoder.ready
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRTextureTransform, KHRMaterialsClearcoat]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder })
fs.mkdirSync(outDir, { recursive: true })
let before = 0, after = 0
for (const f of fs.readdirSync(inDir).filter(f => f.endsWith('.gltf'))) {
  const doc = await io.read(path.join(inDir, f))
  await doc.transform(dedup(), prune(), weld(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [+maxTex, +maxTex], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  await io.write(path.join(outDir, f), doc)
  console.log(f)
}
const size = d => fs.readdirSync(d).reduce((a, n) => a + fs.statSync(path.join(d, n)).size, 0)
console.log('in', (size(inDir) / 1e6).toFixed(1), 'MB  out', (size(outDir) / 1e6).toFixed(1), 'MB')
