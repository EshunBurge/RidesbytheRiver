"""Builds blender/environment/rhine_waterfront.blend from real data:
 - official NRW LoD2 CityGML buildings (Land NRW, dl-de/zero-2.0) pre-extracted to data-src/dus/lod2_aoi.json.gz
 - OpenStreetMap (ODbL) roads, paths, water, parks in data-src/dus/dus_local.json
Run:  python3 blender/scripts/import_geography.py [--radius 400]
"""
import sys, os, math, random, hashlib
sys.path.insert(0, os.path.dirname(__file__))
from dus_lib import *
import numpy as np
from shapely.geometry import Polygon, LineString, box, MultiPolygon
from shapely.ops import unary_union
from mathutils.geometry import tessellate_polygon
from mathutils import Vector
R = float(sys.argv[sys.argv.index('--radius') + 1]) if '--radius' in sys.argv else 450.0   # detailed AOI half-length along the promenade (x)
ZW = 650.0   # half-width across the river
reset(); sc = bpy.context.scene
data = load_local(); lod2 = load_lod2()
AOI = box(-R, -ZW, R, ZW)
# ---------------------------------------------------------------- materials
M = dict(
    pave=pbr('M_Promenade_Pavers', 'concrete_pavers', 1.5, rough_mul=1.0, normal=0.8),
    plaza=pbr('M_Plaza_Granite', 'granite_tile_02', 1.6, tint=(.8, .85, .85, 1)),
    cobble=pbr('M_Altstadt_Cobble', 'cobblestone_floor_04', 1.4),
    asphalt=pbr('M_Asphalt', 'asphalt_02', 3.0, rough_mul=0.95),
    grass=pbr('M_Grass', 'leafy_grass', 2.0, tint=(0.82, 0.9, 0.7, 1)),
    quay=pbr('M_Quay_Sandstone', 'large_sandstone_blocks', 2.5),
)
water = flat('M_Rhine', (0.035, 0.07, 0.065, 1), rough=0.12); b = water.node_tree.nodes['Principled BSDF']; b.inputs['Transmission Weight'].default_value = 0.0
FAC = {}   # kind -> list of materials (tints)
for kind, tx, tw, tints in [('beige', 'fac_classic_beige', 2.4, [(1.25, 1.2, 1.1, 1), (1.1, 1.05, .95, 1), (1.3, 1.2, .95, 1), (1.0, 1.1, 1.2, 1)]),
                            ('stone', 'fac_classic_stone', 2.4, [(1.5, 1.45, 1.35, 1), (1.25, 1.3, 1.35, 1)]),
                            ('brick', 'fac_brick', 2.4, [(1, 1, 1, 1), (.9, .85, .8, 1)]),
                            ('glass', 'fac_glass', 1.5, [(1, 1, 1, 1), (.9, 1.0, 1.05, 1)])]:
    FAC[kind] = [pbr(f'M_Facade_{kind}_{j}', tx, tw, tile_v=3.6, tint=t, normal=1.0) for j, t in enumerate(tints)]
ROOF = [pbr('M_Roof_Slate', 'roof_slates_02', 2.0, tint=(.8, .8, .82, 1)), pbr('M_Roof_Grey', 'grey_roof_tiles', 2.0, tint=(.75, .75, .75, 1))]
flatroof = flat('M_Roof_Flat', (.2, .2, .21, 1), rough=.85)
glassm = flat('M_Glass', (0.05, 0.08, 0.1, 1), rough=0.02)
# ---------------------------------------------------------------- ground zones from OSM polygons
def ring(p): return [(x, z) for x, z in p]
def poly_ok(pts):
    if len(pts) < 4: return None
    try:
        g = Polygon(pts).buffer(0)
        return g if not g.is_empty else None
    except Exception: return None
rivers = [poly_ok(r) for r in data['water']]; rivers = [g for g in rivers if g is not None]
wpoly = unary_union(rivers).intersection(AOI)
land = AOI.difference(wpoly)
W = dict(motorway=14, trunk=14, trunk_link=8, primary=10, primary_link=7, secondary=8, secondary_link=6, tertiary=7, tertiary_link=6, residential=5.5, unclassified=5.5, service=3.5, living_street=5.0, pedestrian=6.0, footway=3.0, path=2.5, cycleway=2.5, steps=2.2, track=3)
road_g, ped_g = [], []
for r in data['roads']:
    if r['b'] or r['tn']: continue
    c = r['c']; w = W.get(c)
    if not w or len(r['p']) < 2: continue
    g = LineString(r['p']).buffer(w / 2, cap_style=2)
    (road_g if c in ('motorway', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'residential', 'unclassified') else ped_g).append(g)
roads = unary_union(road_g).intersection(land)
peds = unary_union(ped_g).intersection(land).difference(roads)
parks = unary_union([g for g in (poly_ok(p['p']) for p in data['park']) if g is not None]).intersection(land).difference(roads).difference(peds)
# near-river promenade strip (the Rheinuferpromenade proper): land within 14 m of the waterline
prom = land.intersection(wpoly.buffer(14)).difference(roads).difference(parks)
rest = land.difference(roads).difference(peds).difference(parks).difference(prom)
def polys(g):
    if g.is_empty: return []
    return list(g.geoms) if hasattr(g, 'geoms') else [g]
def add_zone(name, geom, y, mat, uvs_m=True):
    verts, faces = [], []
    for pg in polys(geom):
        if pg.area < 0.5 or not isinstance(pg, Polygon): continue
        ext = list(pg.exterior.coords)[:-1]; holes = [list(h.coords)[:-1] for h in pg.interiors]
        loops = [[Vector((x, z, 0)) for x, z in ext]] + [[Vector((x, z, 0)) for x, z in h] for h in holes]
        tri = tessellate_polygon(loops); allpts = [p for l in loops for p in l]; base = len(verts)
        verts += [B(p.x, y, p.y) for p in allpts]
        for t in tri: faces.append((base + t[0], base + t[1], base + t[2]))
    if not verts: return None
    uvs = [(v[0], -v[1]) for v in verts]        # metres, planar
    ob = mesh_obj(name, verts, faces, [mat], None, uvs, coll=cg)
    return ob
cg = collection('Ground'); cw = collection('Water'); cb = collection('Buildings_LOD2'); cs = collection('Quay')
add_zone('Ground_Promenade', prom, GROUND_Y + 0.01, M['pave']); add_zone('Ground_Paths', peds, GROUND_Y + 0.015, M['plaza'])
add_zone('Ground_Roads', roads, GROUND_Y + 0.02, M['asphalt']); add_zone('Ground_Parks', parks, GROUND_Y + 0.005, M['grass']); add_zone('Ground_Altstadt', rest, GROUND_Y, M['cobble'])
add_zone('Rhine', wpoly, WATER_Y, water).parent = None
# quay wall: vertical sandstone face along the bank, from water to ground level
qv, qf, qu = [], [], []
for pg in polys(wpoly):
    if not isinstance(pg, Polygon): continue
    for rg in [pg.exterior] + list(pg.interiors):
        c = list(rg.coords)
        for a, b2 in zip(c[:-1], c[1:]):
            if max(abs(a[0]), abs(b2[0])) > R + 5 or abs(a[1]) > ZW - 5 and abs(b2[1]) > ZW - 5: continue
            L = math.hypot(b2[0] - a[0], b2[1] - a[1])
            if L < 0.2: continue
            i = len(qv); qv += [B(a[0], WATER_Y - 0.6, a[1]), B(b2[0], WATER_Y - 0.6, b2[1]), B(b2[0], GROUND_Y, b2[1]), B(a[0], GROUND_Y, a[1])]; qf.append((i, i + 1, i + 2, i + 3))
            qu += [(0, 0), (L, 0), (L, GROUND_Y - WATER_Y + 0.6), (0, GROUND_Y - WATER_Y + 0.6)]
if qv:
    me = bpy.data.meshes.new('QuayWall'); me.from_pydata(qv, [], qf); me.materials.append(M['quay']); uvl = me.uv_layers.new(name='UVMap')
    for pi, p in enumerate(me.polygons):
        for k, li in enumerate(p.loop_indices): uvl.data[li].uv = qu[pi * 4 + k]
    me.update(); o = bpy.data.objects.new('QuayWall', me); cs.objects.link(o)
# ---------------------------------------------------------------- LoD2 buildings (real geometry), chunked by 150 m cells and material
DY = GROUND_Y - 4.6   # LoD2 raw heights are relative to a 30 m a.s.l. datum; the promenade sits at +4.6 there
CH = 150.0; chunks = {}; nb = 0
def hsh(s, n): return int(hashlib.md5(s.encode()).hexdigest()[:8], 16) % n
for bd in lod2:
    surfs = bd['s']; xs = [r[i] for k, r in surfs for i in range(0, len(r), 3)]; zs = [r[i] for k, r in surfs for i in range(2, len(r), 3)]
    cx, cz = sum(xs) / len(xs), sum(zs) / len(zs)
    if abs(cx) > R or abs(cz) > ZW: continue
    nb += 1; hgt = max(xs and [r[i + 1] for k, r in surfs for i in range(0, len(r), 3)]) - min([r[i + 1] for k, r in surfs if k == 'G' for i in range(0, len(r), 3)] or [GROUND_Y])
    big_flat = any(k == 'R' for k, r in surfs) and sum(1 for k, r in surfs if k == 'R') <= 2
    h2 = hsh(bd['id'], 100)
    kind = 'glass' if (hgt > 26 or (big_flat and hgt > 14 and h2 < 55)) else ('brick' if h2 < 28 else ('stone' if h2 < 45 else 'beige'))
    fi = (kind, hsh(bd['id'] + 'v', len(FAC[kind]))); ri = hsh(bd['id'] + 'r', 3)
    key = (int(cx // CH), int(cz // CH), fi, ri)
    ch = chunks.setdefault(key, dict(v=[], f=[], m=[], u=[]))
    base_y = min([r[i] for k, r in surfs if k == 'G' for i in range(1, len(r), 3)] or [GROUND_Y])
    for k, r in surfs:
        if k in ('G', 'C'): continue
        pts = [Vector((r[i], r[i + 1], r[i + 2])) for i in range(0, len(r), 3)]
        if len(pts) < 3: continue
        # newell normal (scene frame, y up)
        n = Vector((0, 0, 0))
        for a, b2 in zip(pts, pts[1:] + pts[:1]): n += Vector(((a.y - b2.y) * (a.z + b2.z), (a.z - b2.z) * (a.x + b2.x), (a.x - b2.x) * (a.y + b2.y)))
        if n.length < 1e-6: continue
        n.normalize()
        # CityGML rings are counter-clockwise seen from outside in ETRS (x=E,y=N,z=up). Our local frame is a proper rotation, so orientation is preserved.
        if k == 'W':
            t = Vector((-n.z, 0, n.x)); t = t.normalized() if t.length > 1e-6 else Vector((1, 0, 0)); o0 = pts[0]
            uv = [((p - o0).dot(t), p.y - base_y) for p in pts]
        else:
            ax = Vector((1, 0, 0)) if abs(n.x) < 0.9 else Vector((0, 0, 1)); t = (ax - n * ax.dot(n)).normalized(); bt = n.cross(t)
            uv = [(p.dot(t), p.dot(bt)) for p in pts]
        flat_roof = k == 'R' and n.y > 0.97
        mi = 0 if k == 'W' else (1 if not flat_roof else 2)
        base = len(ch['v']); ch['v'] += [B(p.x, p.y + DY, p.z) for p in pts]; ch['u'] += uv
        if len(pts) == 3: tris = [(0, 1, 2)]
        else:
            # tessellate in the polygon's own plane
            ax = Vector((1, 0, 0)) if abs(n.x) < 0.9 else Vector((0, 0, 1)); t = (ax - n * ax.dot(n)).normalized(); bt = n.cross(t)
            loop = [Vector((p.dot(t), p.dot(bt), 0)) for p in pts]; tris = tessellate_polygon([loop])
        for tr in tris:
            a, b2, c = tr; ch['f'].append((base + a, base + b2, base + c)); ch['m'].append(mi)
    # skirt: ground ring dropped 2.5 m to hide terrain mismatch
    for k, r in surfs:
        if k != 'G': continue
        pts = [(r[i], r[i + 1], r[i + 2]) for i in range(0, len(r), 3)]
        for a, b2 in zip(pts, pts[1:] + pts[:1]):
            L = math.hypot(b2[0] - a[0], b2[2] - a[2])
            if L < 0.05: continue
            i = len(ch['v']); yb = GROUND_Y - 2.5; ch['v'] += [B(a[0], a[1] + DY, a[2]), B(b2[0], b2[1] + DY, b2[2]), B(b2[0], yb, b2[2]), B(a[0], yb, a[2])]
            ch['u'] += [(0, a[1] + DY), (L, b2[1] + DY), (L, yb), (0, yb)]; ch['f'] += [(i, i + 2, i + 1), (i, i + 3, i + 2)]; ch['m'] += [0, 0]
print('buildings placed', nb, 'chunks', len(chunks))
for (ci, cj, fi, ri), ch in chunks.items():
    if not ch['f']: continue
    mats = [FAC[fi[0]][fi[1]], ROOF[ri if ri < 2 else 0], flatroof]
    mesh_obj(f'Bld_{ci}_{cj}_{fi[0]}{fi[1]}_r{ri}', ch['v'], ch['f'], mats, ch['m'], ch['u'], coll=cb)
# ---------------------------------------------------------------- lighting: Düsseldorf Bridge HDRI (Poly Haven, CC0, Greg Zaal) + sun
w = bpy.data.worlds.new('World'); sc.world = w; w.use_nodes = True; nt = w.node_tree; nt.nodes.clear()
env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(os.path.join(ROOT, 'public', 'hdri', 'dusseldorf_bridge_2k.hdr')); bg = nt.nodes.new('ShaderNodeBackground'); out = nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(env.outputs[0], bg.inputs[0]); nt.links.new(bg.outputs[0], out.inputs[0])
sun = bpy.data.lights.new('Sun', 'SUN'); sun.energy = 3.2; sun.angle = math.radians(1.2); so = bpy.data.objects.new('Sun', sun); sc.collection.objects.link(so); so.rotation_euler = (math.radians(55), 0, math.radians(110))
os.makedirs(os.path.join(ROOT, 'blender', 'environment'), exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'blender', 'environment', 'rhine_waterfront.blend'))
print('saved')
