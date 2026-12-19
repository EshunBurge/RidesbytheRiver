// Vehicle normalisation + optimisation pipeline (glTF Transform). One vehicle per process:
//   node process.mjs <repoRoot> <vehicleId>
// Originals in vehicles-src/ are never modified. Outputs: public/models/vehicles/<maker>/<slug>.glb (+ .lod1/.lod2)
// and scripts/out/meta/<id>.json (bounds, wheels, glass/paint materials, warnings).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsClearcoat } from '@gltf-transform/extensions';
import { getBounds, flatten, dequantize, weld, simplify, normals, prune, dedup, quantize, meshopt, textureCompress, cloneDocument } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [,, root, id] = process.argv;
const man = JSON.parse(fs.readFileSync(`${root}/src/data/vehicleManifest.json`, 'utf8'));
const v = man.vehicles.find(x => x.id === id);
if (!v) throw new Error('unknown vehicle ' + id);
const nominal = JSON.parse(fs.readFileSync(`${root}/scripts/pipeline/nominal.json`, 'utf8')).lengths[id];
const fixes = fs.existsSync(`${root}/scripts/pipeline/fixes.json`) ? (JSON.parse(fs.readFileSync(`${root}/scripts/pipeline/fixes.json`, 'utf8'))[id] || {}) : {};
const src = `${root}/vehicles-src/${v.maker}/${v.sourceSlugFile || v.slug}.glb`;
const outBase = `${root}/public/models/vehicles/${v.maker}/${v.slug}`;
const warnings = [];

await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder, 'draco3d.decoder': await draco3d.createDecoderModule() });
const doc = await io.read(src);
const R = doc.getRoot();
const triCount = d => { let t = 0; for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(), a = p.getAttribute('POSITION'); t += i ? i.getCount() / 3 : (a ? a.getCount() / 3 : 0); } return t; };
const trisIn = triCount(doc);

await doc.transform(dequantize(), flatten());
let scene = R.getDefaultScene() || R.listScenes()[0];

// ---- junk removal (ground planes, studio backdrops/lights, shadow cards, SketchUp edge lines) ----
const JUNK = /(^|[^a-z])(ground|backdrop|back_?drop|studio_?lights?|stage|cyclorama|sky_?box|skydome|background|turntable|showroom)([^a-z]|$)/i;
const EDGE = /^edge_color/i;
const labelOf = n => (n.getName() || '') + ' ' + (n.getMesh()?.getName() || '') + ' ' + (n.getMesh()?.listPrimitives().map(p => p.getMaterial()?.getName() || '').join(' ') || '');
let edgePrims = 0;
for (const mesh of R.listMeshes()) for (const p of mesh.listPrimitives()) if (EDGE.test(p.getMaterial()?.getName() || '')) { mesh.removePrimitive(p); p.dispose(); edgePrims++; }
if (edgePrims) warnings.push(`removed ${edgePrims} SketchUp edge-line primitives`);
let all = getBounds(scene); const asz = all.max.map((m, i) => m - all.min[i]);
const removed = [];
for (const n of scene.listChildren()) {
  if (!n.getMesh()) continue;
  if (n.getMesh().listPrimitives().length === 0) { n.dispose(); continue; }
  const b = getBounds(n), s = b.max.map((m, i) => m - b.min[i]), horiz = Math.max(s[0], s[2]);
  const flatWide = s[1] < 0.1 * horiz && horiz > 0.8 * Math.max(asz[0], asz[2]) && scene.listChildren().length > 3;
  if (JUNK.test(labelOf(n)) || flatWide) { removed.push(labelOf(n).trim().slice(0, 50)); n.dispose(); }
}
// manual per-vehicle drops (fixes.json: {"drop": ["regex on node/mesh/material label", ...]})
for (const rx of (fixes.drop || [])) for (const n of scene.listChildren()) if (n.getMesh() && new RegExp(rx, 'i').test(labelOf(n))) { removed.push('manual ' + labelOf(n).trim().slice(0, 50)); n.dispose(); }
if (fixes.keepWithin) { // keep only nodes inside the anchor node's bounds (+25%)
  const an = scene.listChildren().find(n => n.getMesh() && new RegExp(fixes.keepWithin, 'i').test(labelOf(n)));
  if (an) { const ab = getBounds(an), pad = ab.max.map((m, i) => (m - ab.min[i]) * .25);
    for (const n of scene.listChildren()) { if (!n.getMesh() || n === an) continue; const nb = getBounds(n);
      if ([0, 1, 2].some(i => nb.min[i] < ab.min[i] - pad[i] || nb.max[i] > ab.max[i] + pad[i])) { removed.push('clipped ' + labelOf(n).trim().slice(0, 40)); n.dispose(); } } }
}
if (removed.length) warnings.push('removed junk nodes: ' + removed.join(', '));

// ---- wrapper node: orientation / scale / placement ----
const wrap = doc.createNode('rbr_vehicle');
for (const n of [...scene.listChildren()]) { scene.removeChild(n); wrap.addChild(n); }
scene.addChild(wrap);
const qy = deg => { const h = deg * Math.PI / 360; return [0, Math.sin(h), 0, Math.cos(h)]; };
let b = getBounds(scene); let sz = b.max.map((m, i) => m - b.min[i]);
let yaw = sz[0] > sz[2] ? -90 : 0;            // put the long horizontal axis on +Z
if (fixes.yaw != null) yaw = fixes.yaw;       // manual override (degrees) wins
wrap.setRotation(qy(yaw));
const sceneBounds = () => getBounds(scene);

// vertex iterator in world space (post-wrap, unscaled)
function* verts() {
  for (const n of wrap.listChildren()) {
    const m = n.getMesh(); if (!m) continue; const w = n.getWorldMatrix();
    for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'); if (!a) continue; const c = a.getCount(), e = [0, 0, 0];
      for (let i = 0; i < c; i += (c > 300000 ? 4 : 1)) { a.getElement(i, e);
        yield [w[0] * e[0] + w[4] * e[1] + w[8] * e[2] + w[12], w[1] * e[0] + w[5] * e[1] + w[9] * e[2] + w[13], w[2] * e[0] + w[6] * e[1] + w[10] * e[2] + w[14]]; } }
  }
}
// ---- front / rear detection (so the car faces +Z) ----
let frontMethod = 'manual';
if (fixes.yaw == null) {
  b = sceneBounds(); const cz = (b.min[2] + b.max[2]) / 2;
  const FR = /head ?(light|lamp)|headlight|headlamp|grille|grill|bonnet|hood|front ?(bumper|splitter|lip)|fog ?(light|lamp)/i;
  const RR = /tail ?(light|lamp)|taillight|brake ?light|rear ?(light|lamp|bumper|diffuser|wing)|exhaust|muffler|diffuser|number ?plate|license/i;
  const fz = [], rz = [];
  for (const n of wrap.listChildren()) { const m = n.getMesh(); if (!m) continue;
    const label = (n.getName() || '') + ' ' + (m.getName() || '') + ' ' + m.listPrimitives().map(p => p.getMaterial()?.getName() || '').join(' ');
    const nb = getBounds(n); const c = (nb.min[2] + nb.max[2]) / 2;
    if (FR.test(label)) fz.push(c); else if (RR.test(label)) rz.push(c); }
  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  if (fz.length && rz.length) { frontMethod = 'names'; if (avg(fz) < avg(rz)) yaw += 180; }
  else if (fz.length) { frontMethod = 'names-front'; if (avg(fz) < cz) yaw += 180; }
  else if (rz.length) { frontMethod = 'names-rear'; if (avg(rz) > cz) yaw += 180; }
  else { // nose is lower than the tail on virtually every sports car
    frontMethod = 'height'; const L = b.max[2] - b.min[2]; const hi = [[], []];
    for (const p of verts()) { if (p[2] > b.max[2] - .22 * L) hi[1].push(p[1]); else if (p[2] < b.min[2] + .22 * L) hi[0].push(p[1]); }
    const q = a => { a.sort((x, y) => x - y); return a[Math.floor(a.length * .9)] ?? 0; };
    if (q(hi[1]) > q(hi[0])) yaw += 180; // +Z end is taller -> that is the tail, flip
  }
  wrap.setRotation(qy(((yaw % 360) + 360) % 360));
}
// ---- scale to nominal length, ground, centre ----
b = sceneBounds(); const len = b.max[2] - b.min[2];
const s = nominal / len; wrap.setScale([s, s, s]);
b = sceneBounds(); wrap.setTranslation([-(b.min[0] + b.max[0]) / 2, -b.min[1], -(b.min[2] + b.max[2]) / 2]);
b = sceneBounds(); sz = b.max.map((m, i) => m - b.min[i]);
if (sz[1] < 0.9 || sz[1] > 2.0) warnings.push(`height ${sz[1].toFixed(2)} m outside plausible range`);
if (sz[0] < 1.6 || sz[0] > 2.4) warnings.push(`width ${sz[0].toFixed(2)} m outside plausible range`);

// ---- materials ----
const clearcoatExt = doc.createExtension(KHRMaterialsClearcoat);
const GLASS = /glass|window|windshield|windscreen|lens|vidrio|cristal|visor|canopy|glas\b/i;
const TIRE = /tire|tyre|rubber|pneu/i;
const PAINT = /paint|body|carpaint|car_?paint|exterior|lacquer|bodywork|shell/i;
const METAL = /chrome|mirror|metal|steel|alu|rim|brake|disc|exhaust|caliper|bolt|badge|logo/i;
const matInfo = { glass: [], paint: [], tire: [], fixedReflective: 0 };
for (const m of R.listMaterials()) {
  const nm = m.getName() || '';
  const hasTrans = !!m.getExtension('KHR_materials_transmission');
  if (GLASS.test(nm) && !/housing|frame|trim|rubber|seal|wiper/i.test(nm) || hasTrans) {
    if (hasTrans) m.setExtension('KHR_materials_transmission', null);
    const c = m.getBaseColorFactor(); m.setBaseColorFactor([c[0] * .15, c[1] * .17, c[2] * .18, Math.min(c[3], .3)]);
    m.setAlphaMode('BLEND'); m.setDoubleSided(true); m.setMetallicFactor(0); m.setRoughnessFactor(.04); matInfo.glass.push(nm); continue; }
  if (m.getAlphaMode() === 'BLEND' && m.getBaseColorFactor()[3] < .9 && !m.getBaseColorTexture()) { matInfo.glass.push(nm); m.setDoubleSided(true); continue; }
  if (TIRE.test(nm)) { m.setBaseColorFactor([.02, .02, .022, 1]); m.setMetallicFactor(0); m.setRoughnessFactor(Math.max(.82, m.getRoughnessFactor())); matInfo.tire.push(nm); continue; }
  const noMR = !m.getMetallicRoughnessTexture();
  if (PAINT.test(nm) && !METAL.test(nm)) {
    const cc = clearcoatExt.createClearcoat().setClearcoatFactor(1).setClearcoatRoughnessFactor(.04); m.setExtension('KHR_materials_clearcoat', cc);
    if (noMR) { m.setMetallicFactor(Math.min(m.getMetallicFactor(), .75)); m.setRoughnessFactor(Math.min(Math.max(m.getRoughnessFactor(), .3), .45)); }
    matInfo.paint.push(nm); continue; }
  if (noMR && m.getMetallicFactor() >= .98 && m.getRoughnessFactor() < .08 && !METAL.test(nm)) { m.setMetallicFactor(.85); m.setRoughnessFactor(.2); matInfo.fixedReflective++; }
  if (m.getRoughnessFactor() < .04 && noMR) m.setRoughnessFactor(.04);
}
// ---- normals ----
let missingNormals = 0; for (const mesh of R.listMeshes()) for (const p of mesh.listPrimitives()) if (!p.getAttribute('NORMAL')) missingNormals++;
if (missingNormals) { await doc.transform(normals({ overwrite: false })); warnings.push(`generated normals for ${missingNormals} primitives`); }

// ---- wheels (geometry-based) on the normalised model ----
const wheels = {};
const full = sceneBounds(); const W = full.max[0] - full.min[0], L = full.max[2] - full.min[2];
for (const n of wrap.listChildren()) { if (!n.getMesh()) continue; const nb = getBounds(n); const sy = nb.max[1] - nb.min[1];
  if (nb.min[1] > .15 || nb.max[1] > .95 || sy < .1) continue;
  const cx = (nb.min[0] + nb.max[0]) / 2, cz = (nb.min[2] + nb.max[2]) / 2;
  if (Math.abs(cx) < .3 * W / 2 || Math.abs(cz) < .15 * L / 2) continue;
  const k = (cx > 0 ? 'R' : 'L') + (cz > 0 ? 'F' : 'B'); const w = wheels[k] ||= { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9], nodes: [] };
  for (let i = 0; i < 3; i++) { w.min[i] = Math.min(w.min[i], nb.min[i]); w.max[i] = Math.max(w.max[i], nb.max[i]); } w.nodes.push(n.getName()); }
const wheelList = Object.entries(wheels).map(([k, w]) => ({ pos: k, center: [0, 1, 2].map(i => +((w.min[i] + w.max[i]) / 2).toFixed(3)), radius: +((w.max[1] - w.min[1]) / 2).toFixed(3), width: +(w.max[0] - w.min[0]).toFixed(3), nodes: w.nodes }))
  .filter(w => w.radius > .25 && w.radius < .48 && w.width > .1 && w.width < .5);
if (wheelList.length !== 4) warnings.push(`found ${wheelList.length}/4 wheel clusters`);

const meta = { id, maker: v.maker, slug: v.slug, nominalLength: nominal, yawDeg: ((yaw % 360) + 360) % 360, frontMethod, scale: +s.toFixed(5),
  size: sz.map(x => +x.toFixed(3)), bounds: { min: b.min.map(x => +x.toFixed(3)), max: b.max.map(x => +x.toFixed(3)) },
  collision: { center: [+((b.min[0] + b.max[0]) / 2).toFixed(3), +(sz[1] / 2).toFixed(3), +((b.min[2] + b.max[2]) / 2).toFixed(3)], halfExtents: [+(sz[0] / 2).toFixed(3), +(sz[1] / 2).toFixed(3), +(sz[2] / 2).toFixed(3)] },
  wheels: wheelList, glassMaterials: matInfo.glass, paintMaterials: matInfo.paint, tireMaterials: matInfo.tire, reflectiveFixed: matInfo.fixedReflective,
  trisSource: Math.round(trisIn), warnings };

// ---- LODs + compression ----
await doc.transform(prune(), dedup());
const LODS = [{ suffix: '', tris: 380000, tex: 2048 }, { suffix: '.lod1', tris: 70000, tex: 1024 }, { suffix: '.lod2', tris: 14000, tex: 512 }];
meta.lods = [];
for (const L of LODS.slice().reverse()) {          // cheapest first so the big doc is only mutated last
  const d = L.suffix === '' ? doc : await cloneDocument(doc);
  const t0 = triCount(d);
  const ops = [weld()];
  if (t0 > L.tris) ops.push(simplify({ simplifier: MeshoptSimplifier, ratio: L.tris / t0, error: 0.02, lockBorder: true }));
  ops.push(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [L.tex, L.tex], quality: L.tex > 1024 ? 86 : 78 }), prune(), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await d.transform(...ops);
  const out = `${outBase}${L.suffix}.glb`; await io.write(out, d);
  meta.lods.push({ file: path.relative(`${root}/public`, out), tris: Math.round(triCount(d)), bytes: fs.statSync(out).size });
}
meta.lods.reverse();
fs.mkdirSync(`${root}/scripts/out/meta`, { recursive: true });
fs.writeFileSync(`${root}/scripts/out/meta/${id}.json`, JSON.stringify(meta, null, 1));
console.log(id, 'OK', sz.map(x => x.toFixed(2)).join('x'), `yaw${meta.yawDeg}/${frontMethod}`, `wheels${wheelList.length}`, `lod0 ${meta.lods[0].tris}t ${(meta.lods[0].bytes / 1e6).toFixed(1)}MB`, warnings.length ? 'WARN: ' + warnings.join('; ') : '');
