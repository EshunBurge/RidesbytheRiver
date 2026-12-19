// Structural inspection of every vehicle GLB: bounds, orientation guess, wheels, glass, materials, textures.
// usage: node inspect.mjs <manifest.json> <publicDir> <out.json>   (run from a dir that has @gltf-transform installed)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import fs from 'node:fs';
const [,, manifestPath, pub, outPath] = process.argv;
const man = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder, 'draco3d.decoder': await draco3d.createDecoderModule() });
await MeshoptDecoder.ready;
const out = [];
for (const v of man.vehicles) {
  const p = `${pub}/${v.file}`;
  try {
    const doc = await io.read(p); const root = doc.getRoot();
    const scene = root.getDefaultScene() || root.listScenes()[0];
    const b = getBounds(scene); const size = b.max.map((m, i) => m - b.min[i]);
    let tris = 0, verts = 0, meshes = 0;
    for (const m of root.listMeshes()) { meshes++; for (const pr of m.listPrimitives()) {
      const idx = pr.getIndices(), pos = pr.getAttribute('POSITION');
      verts += pos ? pos.getCount() : 0; tris += idx ? idx.getCount() / 3 : (pos ? pos.getCount() / 3 : 0); } }
    const names = []; root.listNodes().forEach(n => names.push(n.getName()));
    const wheels = names.filter(n => /wheel|tire|tyre|rim|rueda|roue/i.test(n)).length;
    const mats = root.listMaterials();
    const glass = mats.filter(m => /glass|window|windshield|windscreen|lens|vidrio|cristal/i.test(m.getName()) || m.getAlphaMode() === 'BLEND' || m.getExtension('KHR_materials_transmission')).length;
    const tex = root.listTextures().map(t => ({ mime: t.getMimeType(), bytes: t.getImage()?.byteLength || 0, size: t.getSize() }));
    const noTex = mats.filter(m => !m.getBaseColorTexture()).length;
    out.push({ id: v.id, size: size.map(x => +x.toFixed(3)), min: b.min.map(x => +x.toFixed(3)), max: b.max.map(x => +x.toFixed(3)),
      tris, verts, meshes, nodes: names.length, materials: mats.length, glassMats: glass, untexturedMats: noTex,
      textures: tex.length, maxTex: tex.reduce((a, t) => Math.max(a, (t.size && t.size[0]) || 0), 0), texBytes: tex.reduce((a, t) => a + t.bytes, 0),
      wheelNodes: wheels, ext: root.listExtensionsUsed().map(e => e.extensionName), animations: root.listAnimations().length });
    console.log(v.id, out.at(-1).size.join('x'), `${(tris / 1000) | 0}k tris`, `w${wheels}`, `g${glass}`, `tex${tex.length}`);
  } catch (e) { out.push({ id: v.id, error: String(e) }); console.log(v.id, 'ERROR', e.message); }
}
fs.writeFileSync(outPath, JSON.stringify(out, null, 1));
