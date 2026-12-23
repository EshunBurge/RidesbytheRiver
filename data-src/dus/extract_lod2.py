import json, sys, glob
from lxml import etree
sys.path.insert(0,'.')
from dus_common import to_local
o=json.load(open('dus_local.json'))['origin']; E0,N0=o['utm32']; Z0=30.0
BX,BZ=1250,950
NS={'b':'http://www.opengis.net/citygml/building/1.0','g':'http://www.opengis.net/gml'}
out=[]; seen=set(); n_all=0
def surf_ring(poly):
    pl=poly.find('g:exterior/g:LinearRing/g:posList',NS)
    if pl is None: return None
    v=[float(t) for t in pl.text.split()]
    pts=[]
    for i in range(0,len(v)-2,3):
        x,z=to_local(v[i],v[i+1],E0,N0); pts+= [round(x,2),round(v[i+2]-Z0,2),round(z,2)]   # x, y(up), z
    return pts[:-3] if pts[:3]==pts[-3:] else pts
for f in sorted(glob.glob('LoD2_32_*_NW.gml')):
    for ev,el in etree.iterparse(f,tag='{%s}Building'%NS['b'],huge_tree=True):
        n_all+=1; gid=el.get('{http://www.opengis.net/gml}id')
        if gid in seen: el.clear(); continue
        surfs=[]
        for kind,tag in (('W','WallSurface'),('R','RoofSurface'),('G','GroundSurface'),('C','ClosureSurface')):
            for s in el.iter('{%s}%s'%(NS['b'],tag)):
                for poly in s.iter('{%s}Polygon'%NS['g']):
                    r=surf_ring(poly)
                    if r and len(r)>=9: surfs.append([kind,r])
        if surfs:
            xs=[r[i] for k,r in surfs for i in range(0,len(r),3)]; zs=[r[i] for k,r in surfs for i in range(2,len(r),3)]
            cx=sum(xs)/len(xs); cz=sum(zs)/len(zs)
            if abs(cx)<BX and abs(cz)<BZ:
                seen.add(gid); mh=el.find('b:measuredHeight',NS)
                out.append(dict(id=gid,h=float(mh.text) if mh is not None else None,s=surfs))
        el.clear()
    print(f, len(out), flush=True)
json.dump(out,open('lod2_aoi.json','w'),separators=(',',':'))
import os; print(len(out),'buildings', os.path.getsize('lod2_aoi.json')//1024,'KB of',n_all)
