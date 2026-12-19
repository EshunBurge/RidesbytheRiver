#!/usr/bin/env python3
"""Organise the raw Rides_N.zip contents (extracted to _import/zN) into
public/models/vehicles/<maker>/<slug>.glb, preserve every credits file and write
src/data/vehicleManifest.json.  Originals in _import are never modified and no
destination file is overwritten (duplicates get a numeric suffix)."""
import json, os, re, shutil, sys, glob, hashlib
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMP = os.path.join(ROOT, '_import')
OUT = os.path.join(ROOT, 'public/models/vehicles')
MAKERS = [('porsche','Porsche'),('ferrari','Ferrari'),('mercedes','Mercedes-Benz'),('maserati','Maserati'),
 ('corvette','Chevrolet Corvette'),('lamborghini','Lamborghini'),('mclaren','McLaren'),('aston-martin','Aston Martin'),
 ('bugatti','Bugatti'),('bmw','BMW'),('audi','Audi'),('bentley','Bentley')]
RULES = [('mercedes',r'mercedes'),('porsche',r'porsche'),('ferrari',r'ferrari'),('maserati',r'maserati'),
 ('corvette',r'corvette'),('lamborghini',r'lamborghini'),('mclaren',r'mclaren'),('aston-martin',r'aston_martin'),
 ('bugatti',r'bugatti'),('bmw',r'bmw'),('audi',r'audi'),('bentley',r'bentley')]
def maker_of(fn):
    l = fn.lower()
    # SLR McLaren is a Mercedes; check mercedes first (rule order handles it)
    for m, rx in RULES:
        if re.search(rx, l): return m
    return None
def slug(fn):
    s = os.path.splitext(fn)[0].lower()
    s = re.sub(r'(free_|_free|_sdc|_fbx_\d+|_made_with_blender|_texture_reupload|_3d_model|_lowpoly|_obj)', '', s)
    s = re.sub(r'[^a-z0-9]+','-',s).strip('-')
    return s
def parse_credits(path):
    txt = open(path, encoding='utf-8', errors='replace').read()
    blocks = {}
    for b in re.split(r'\n\s*\n', txt):
        lines = [l for l in b.strip().splitlines() if l.strip()]
        if lines and lines[0].strip().lower().endswith('.glb'):
            blocks[lines[0].strip()] = '\n'.join(lines[1:])
    return txt, blocks
def lic(block):
    m = re.search(r'CC[ -]BY[-A-Z0-9. ]*|CC0|CC Attribution[^\n|]*|Free Standard|Editorial', block or '', re.I)
    return m.group(0).strip() if m else 'unknown'
manifest, seen = [], set()
os.makedirs(os.path.join(ROOT,'public/credits'), exist_ok=True)
for z in sorted(glob.glob(os.path.join(IMP,'z*'))):
    n = os.path.basename(z)[1:]
    cpath = os.path.join(z,'Credits.txt')
    full, blocks = parse_credits(cpath) if os.path.exists(cpath) else ('',{})
    dst = os.path.join(ROOT,f'public/credits/Rides_{n}_Credits.txt')
    if not os.path.exists(dst): shutil.copy2(cpath, dst)
    for fn in sorted(os.listdir(z)):
        if not fn.lower().endswith('.glb'): continue
        mk = maker_of(fn)
        if not mk: print('NO MAKER', fn, file=sys.stderr); continue
        sl = slug(fn); d = os.path.join(OUT, mk); os.makedirs(d, exist_ok=True)
        base, i = sl, 2
        while os.path.exists(os.path.join(d, sl + '.glb')) or (mk, sl) in seen:
            sl = f'{base}-{i}'; i += 1
        seen.add((mk, sl))
        src = os.path.join(z, fn)
        shutil.copy2(src, os.path.join(d, sl + '.glb'))
        blk = blocks.get(fn, '')
        manifest.append(dict(id=f'{mk}-{sl}', maker=mk, slug=sl, file=f'models/vehicles/{mk}/{sl}.glb',
          sourceFile=fn, sourceArchive=f'Rides_{n}.zip', bytes=os.path.getsize(src),
          license=lic(blk), credit=blk, status='raw'))
manifest.sort(key=lambda e:(e['maker'], e['slug']))
os.makedirs(os.path.join(ROOT,'src/data'), exist_ok=True)
json.dump(dict(makers=[dict(id=a,name=b) for a,b in MAKERS], vehicles=manifest),
          open(os.path.join(ROOT,'src/data/vehicleManifest.json'),'w'), indent=1)
print(len(manifest), 'vehicles')
for m,_ in MAKERS: print(m, sum(1 for e in manifest if e['maker']==m))
