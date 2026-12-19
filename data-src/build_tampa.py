import json, math, sys
d = json.load(open('tampa_osm.json'))['elements']
LAT0, LON0 = 27.9430, -82.4612   # Curtis Hixon Waterfront Park, approximate
def proj(lat, lon, o=(LAT0, LON0)):
    return ((lat - o[0]) * 111320.0, (lon - o[1]) * 111320.0 * math.cos(math.radians(o[0])))   # (north, east)
# find nearest water vertex to refine the origin so the bank lies on it
best = None
for e in d:
    if e['type'] == 'way' and (e.get('tags', {}).get('natural') == 'water' or e.get('tags', {}).get('waterway') == 'riverbank') and 'geometry' in e:
        for p in e['geometry']:
            n, ea = proj(p['lat'], p['lon']); dd = math.hypot(n, ea)
            if best is None or dd < best[0]: best = (dd, p['lat'], p['lon'])
print('nearest water vertex', best)
LAT0, LON0 = best[1], best[2]
R = 1500
def clip(pts): return any(abs(p[0]) < R and abs(p[1]) < R for p in pts)
def rnd(pts): return [[round(a, 1), round(b, 1)] for a, b in pts]
out = dict(origin=[LAT0, LON0], water=[], park=[], roads=[], buildings=[], bridges=[])
def h_of(t):
    try:
        if 'height' in t: return float(str(t['height']).split()[0].replace('m', ''))
        if 'building:levels' in t: return float(t['building:levels']) * 3.4
    except: pass
    return None
for e in d:
    t = e.get('tags', {})
    if e['type'] == 'way' and 'geometry' in e:
        pts = [proj(p['lat'], p['lon'], (LAT0, LON0)) for p in e['geometry']]
        if not clip(pts): continue
        if 'building' in t: out['buildings'].append(dict(p=rnd(pts), h=h_of(t), n=t.get('name')))
        elif 'highway' in t:
            out['roads'].append(dict(p=rnd(pts), c=t['highway'], n=t.get('name'), b=1 if t.get('bridge') == 'yes' else 0))
        elif t.get('natural') == 'water' or t.get('waterway') in ('riverbank',): out['water'].append(rnd(pts))
        elif t.get('natural') == 'coastline': out['water'].append(rnd(pts))
        elif t.get('leisure') in ('park', 'garden', 'pitch'): out['park'].append(dict(p=rnd(pts), n=t.get('name')))
    elif e['type'] == 'relation' and t.get('natural') == 'water':
        for m in e.get('members', []):
            if m.get('geometry') and m.get('role') in ('outer', ''):
                pts = [proj(p['lat'], p['lon'], (LAT0, LON0)) for p in m['geometry']]
                if clip(pts): out['water'].append(rnd(pts))
print({k: len(v) for k, v in out.items() if isinstance(v, list)})
json.dump(out, open('../public/data/tampa.json', 'w'), separators=(',', ':'))
import os; print(os.path.getsize('../public/data/tampa.json'))
