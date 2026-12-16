import json,math,os,sys
import numpy as np
from PIL import Image
from shapely.geometry import Polygon
from scipy.ndimage import label
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..','..','..'))
OUT=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d32'); os.makedirs(OUT,exist_ok=True)
NU,NZ=981,569; U=980.0
src=json.load(open(os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d30/mask-d30.json')))['openings']
rows=[]
for o in src:
 c=list(o['centre_uz']); r=list(o['radii_uz']); n=o['name']
 if n=='opening-5': r=[30.9,23.15]; c[0]=36.0
 rows.append({'name':n,'centre_uz':c,'radii_uz':r,'angle_rad':o['angle_rad']})
def pts(c,r,ang,n=360):
 return [((c[0]+r[0]*math.cos(t)*math.cos(ang)-r[1]*math.sin(t)*math.sin(ang))%U, c[1]+r[0]*math.cos(t)*math.sin(ang)+r[1]*math.sin(t)*math.cos(ang)) for t in [2*math.pi*k/n for k in range(n)]]
def poly(c,r,ang,shift=0.0):
 return Polygon([(x-c[0]+c[0]+shift,y) for x,y in pts(c,r,ang)])
def gap(a,b):
 pb=poly(b['centre_uz'],b['radii_uz'],b['angle_rad'])
 best=1e9
 for sh in (-U,0,U):
  p=poly(a['centre_uz'],a['radii_uz'],a['angle_rad'],sh)
  best=min(best,p.distance(pb))
 return best
# separate every front bay from every other opening: move the bay along centre line if gap<2
moves=[]
bays=[o for o in rows if o['name'].startswith('front-bay-')]
for _ in range(400):
 changed=False
 for b in bays:
  for a in rows:
   if a is b: continue
   g=gap(a,b)
   if g<2.0:
    dx=((b['centre_uz'][0]-a['centre_uz'][0]+U/2)%U)-U/2; dz=b['centre_uz'][1]-a['centre_uz'][1]
    L=math.hypot(dx,dz) or 1.0; d=2.0-g+0.08
    b['centre_uz'][0]=(b['centre_uz'][0]+dx/L*d)%U; b['centre_uz'][1]+=dz/L*d
    moves.append({'bay':b['name'],'away_from':a['name'],'distance_mm':round(d,2),'direction':[round(dx/L,3),round(dz/L,3)],'gap_before':round(g,2)})
    changed=True
 if not changed: break
# keep front-bay-16 2mm from z edges
for n in ('front-bay-16','front-bay-15'):
 o=next(x for x in rows if x['name']==n); r=max(o['radii_uz'])+2.0
 o['centre_uz'][1]=min(max(o['centre_uz'][1],r),568-r)
for m in moves:
 b=next(x for x in rows if x['name']==m['bay']); a=next(x for x in rows if x['name']==m['away_from']); m['new_gap']=round(gap(a,b),2)
# pair gaps all
pairs=[]
for i in range(len(rows)):
 for j in range(i+1,len(rows)):
  g=gap(rows[i],rows[j])
  if g<2.0: pairs.append({'a':rows[i]['name'],'b':rows[j]['name'],'gap_mm':round(g,2)})
# raster periodic
mask=np.ones((NU,NZ),np.uint8); xs=np.arange(NU); zs=np.arange(NZ)
for o in rows:
 c,r,ang=o['centre_uz'],o['radii_uz'],o['angle_rad']
 dx=((xs[:,None]-c[0]+U/2)%U)-U/2; dz=zs[None,:]-c[1]; ca,sa=math.cos(ang),math.sin(ang)
 xr=dx*ca+dz*sa; yr=-dx*sa+dz*ca; inside=(xr/r[0])**2+(yr/r[1])**2<=1; mask[inside]=0
Image.fromarray((mask*255).astype(np.uint8)).save(os.path.join(OUT,'mask-d32.png')); np.save(os.path.join(OUT,'mask-C.npy'),mask)
lab,nlab=label(mask==0,structure=np.ones((3,3),int))
sep=[]; seen={}
for o in rows:
 u=int(round(o['centre_uz'][0]))%NU; z=int(round(o['centre_uz'][1])); lid=int(lab[u,z]) if 0<=z<NZ else 0
 sep.append({'name':o['name'],'separate':bool(lid>0 and lid not in seen),'component_id':lid,'component_cells':int((lab==lid).sum()) if lid else 0})
 if lid: seen[lid]=o['name']
# area table for bays
bays_out=[{'name':o['name'],'centre_uz':[round(o['centre_uz'][0],2),round(o['centre_uz'][1],2)],'radii_uz':[round(x,2) for x in o['radii_uz']],'angle_rad':o['angle_rad'],'area':round(math.pi*o['radii_uz'][0]*o['radii_uz'][1],1)} for o in bays]
res={'openings':rows,'bays':bays_out,'moves':moves,'pairs_under_2mm':pairs,'separate':sep,'components':int(nlab),'covered_cells':int(mask.sum())}
json.dump(res,open(os.path.join(OUT,'mask-d32.json'),'w'),indent=2)
print('covered',int(mask.sum()),'components',int(nlab),'pairs_under_2mm',len(pairs),'moves',len(moves))
print('not_separate',[h['name'] for h in sep if not h['separate']])
print('moves_sample',moves[:10])
