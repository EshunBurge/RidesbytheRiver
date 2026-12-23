import json, math
from dus_common import *
d = json.load(open('osm.json'))['elements']
# 1. find the waterline nearest the Burgplatz promenade to anchor the origin
LAT, LON = 51.2255, 6.7700
Et, Nt = utm32(LAT, LON)
best = None
for e in d:
    t = e.get('tags', {})
    if e['type']=='way' and 'geometry' in e and (t.get('natural')=='water' or t.get('waterway')=='riverbank'):
        for p in e['geometry']:
            E,N = utm32(p['lat'],p['lon']); dd=math.hypot(E-Et,N-Nt)
            if best is None or dd<best[0]: best=(dd,E,N,p['lat'],p['lon'])
print('nearest way-water vertex', best)
# relations (Rhine riverbank) too
for e in d:
    t=e.get('tags',{})
    if e['type']=='relation' and (t.get('natural')=='water' or t.get('waterway')=='riverbank'):
        for m in e.get('members',[]):
            for p in m.get('geometry') or []:
                E,N=utm32(p['lat'],p['lon']); dd=math.hypot(E-Et,N-Nt)
                if best is None or dd<best[0]: best=(dd,E,N,p['lat'],p['lon'])
print('nearest any-water vertex', best)
E0, N0 = best[1], best[2]
BX, BZ = 1300, 1000
def L(p): E,N=utm32(p['lat'],p['lon']); return to_local(E,N,E0,N0)
def inside(pts): return any(abs(x)<BX and abs(z)<BZ for x,z in pts)
r1=lambda pts:[[round(x,1),round(z,1)] for x,z in pts]
out=dict(origin=dict(lat=best[3],lon=best[4],utm32=[E0,N0]),frame='x=-(N-N0) south, z=-(E-E0) west; river on +z',water=[],park=[],roads=[],buildings=[],trees=[],lamps=[],benches=[],bins=[],racks=[],cafes=[])
def h_of(t):
    try:
        if 'height' in t: return float(str(t['height']).split()[0].replace('m',''))
        if 'building:levels' in t: return float(t['building:levels'])*3.2
    except: pass
    return None
rings=[]
for e in d:
    t=e.get('tags',{})
    if e['type']=='way' and 'geometry' in e:
        pts=[L(p) for p in e['geometry']]
        if not inside(pts): continue
        if 'building' in t: out['buildings'].append(dict(p=r1(pts),h=h_of(t),n=t.get('name')))
        elif 'highway' in t: out['roads'].append(dict(p=r1(pts),c=t['highway'],n=t.get('name'),b=1 if t.get('bridge') in('yes','viaduct') else 0,tn=1 if t.get('tunnel') in('yes','building_passage') else 0,surf=t.get('surface')))
        elif t.get('natural')=='water' or t.get('waterway')=='riverbank': out['water'].append(r1(pts))
        elif t.get('leisure') in ('park','garden','pitch') or t.get('landuse') in ('grass','recreation_ground'): out['park'].append(dict(p=r1(pts),n=t.get('name')))
    elif e['type']=='relation' and (t.get('natural')=='water' or t.get('waterway')=='riverbank'):
        for m in e.get('members',[]):
            if m.get('geometry') and m.get('role') in ('outer',''):
                pts=[L(p) for p in m['geometry']]; rings.append(pts)
    elif e['type']=='node':
        x,z=L(e); 
        if abs(x)>BX or abs(z)>BZ: continue
        a=t.get('amenity'); pt=[round(x,2),round(z,2)]
        if t.get('natural')=='tree': out['trees'].append(dict(p=pt,sp=t.get('genus') or t.get('species'),h=t.get('height')))
        elif t.get('highway')=='street_lamp': out['lamps'].append(pt)
        elif a=='bench': out['benches'].append(pt)
        elif a=='waste_basket': out['bins'].append(pt)
        elif a=='bicycle_parking': out['racks'].append(pt)
        elif a in('cafe','restaurant','bar','biergarten'): out['cafes'].append(dict(p=pt,n=t.get('name'),a=a))
# stitch relation outer segments into rings
segs=[list(map(tuple,s)) for s in rings if len(s)>1]; done=[]
while segs:
    cur=segs.pop(); changed=True
    while changed and cur[0]!=cur[-1]:
        changed=False
        for i,s in enumerate(segs):
            if s[0]==cur[-1]: cur+=s[1:]; segs.pop(i); changed=True; break
            if s[-1]==cur[-1]: cur+=s[::-1][1:]; segs.pop(i); changed=True; break
            if s[-1]==cur[0]: cur=s[:-1]+cur; segs.pop(i); changed=True; break
            if s[0]==cur[0]: cur=s[::-1][:-1]+cur; segs.pop(i); changed=True; break
    done.append(cur)
out['water_open']=[r1(s) for s in done if s[0]!=s[-1]]   # open polylines (banks running out of the AOI)
out['water']+= [r1(s) for s in done if s[0]==s[-1]]
print({k:len(v) for k,v in out.items() if isinstance(v,list)})
json.dump(out,open('dus_local.json','w'),separators=(',',':'))
import os; print(os.path.getsize('dus_local.json'))
