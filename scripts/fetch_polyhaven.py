"""Download CC0 Poly Haven PBR textures (diffuse, GL normal, roughness, AO) into public/textures/dus/<id>/. Usage: python3 fetch_polyhaven.py id:res ..."""
import json, os, sys, urllib.request
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'RidesByTheRiver/1.0'}), timeout=60).read()
root = os.path.join(os.path.dirname(__file__), '..', 'public', 'textures', 'dus')
meta = {}
for spec in sys.argv[1:]:
    aid, res = (spec.split(':') + ['1k'])[:2]; files = json.loads(get(f'https://api.polyhaven.com/files/{aid}'))
    out = os.path.join(root, aid); os.makedirs(out, exist_ok=True)
    for key, name in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('Rough', 'rough'), ('AO', 'ao')):
        try: url = files[key][res]['jpg']['url']
        except KeyError: continue
        p = os.path.join(out, name + '.jpg')
        if not os.path.exists(p): open(p, 'wb').write(get(url))
    meta[aid] = dict(res=res, license='CC0', source=f'https://polyhaven.com/a/{aid}')
    print(aid, os.listdir(out), flush=True)
json.dump(meta, open(os.path.join(root, 'sources.json'), 'w'), indent=1)
