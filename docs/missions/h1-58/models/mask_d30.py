import os,sys,json,math
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..','..','..'))
OUT=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d30'); os.makedirs(OUT,exist_ok=True)
nu,nz=981,569
mask=np.ones((nu,nz),np.uint8)
L=json.load(open(os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d21/shell/loops.json')))['loops']
rows=[]; holes=[]
for l in L:
    n=l.get('name',''); 
    if not (n.startswith('opening-') or n.startswith('front-bay-') or n.startswith('shoulder-')): continue
    c=l.get('centre_uz'); r=l.get('radii_uz'); ang=l.get('angle_rad')
    if not c or not r: print('no params',n); continue
    pts=[]
    N=256
    for k in range(N):
        t=2*math.pi*k/N; x=r[0]*math.cos(t); y=r[1]*math.sin(t)
        u=c[0]+x*math.cos(ang)-y*math.sin(ang); z=c[1]+x*math.sin(ang)+y*math.cos(ang)
        pts.append((u%980.0,z))
    # area/perimeter in u,z
    area=0.0; per=0.0
    for k in range(N):
        x1,z1=pts[k]; x2,z2=pts[(k+1)%N]
        area+=x1*z2-x2*z1; per+=math.hypot(x2-x1,z2-z1)
    rows.append({'name':n,'centre_uz':[round(c[0],2),round(c[1],2)],'radii_uz':[round(r[0],2),round(r[1],2)],'angle_rad':round(ang,3),'area':round(abs(area)/2,1),'perimeter':round(per,1),'points':N})
    # rasterize via PIL low-level? use point-in-polygon on bbox cells
    xs=np.arange(nu); zs=np.arange(nz)
    # ellipse implicit rotated coordinates
    dx=((xs[:,None]-c[0]+490.0)%980.0)-490.0; dz=zs[None,:]-c[1]
    ca,sa=math.cos(ang),math.sin(ang)
    xr=dx*ca+dz*sa; yr=-dx*sa+dz*ca
    inside=(xr/r[0])**2+(yr/r[1])**2<=1
    mask[inside]=0
Image.fromarray((mask*255).astype(np.uint8)).save(os.path.join(OUT,'mask-d30.png'))
np.save(os.path.join(OUT,'mask-C.npy'),mask)
# bands
def runs(col):
    out=[]; st=None
    for z,v in enumerate(col):
        if v==0 and st is None: st=z
        if v==1 and st is not None: out.append([st,z-1]); st=None
    if st is not None: out.append([st,len(col)-1])
    return out
b490={'open_z_runs':runs(mask[490,:]),'covered':int(mask[490,:].sum())}
b0={'open_z_runs':runs(mask[0,:]),'covered':int(mask[0,:].sum())}
b980={'open_z_runs':runs(mask[980,:]),'covered':int(mask[980,:].sum())}
chest={'covered':int(mask[490:601,300:501].sum()),'cells':int(111*201)}
json.dump({'openings':rows,'band_u490':b490,'band_u0':b0,'band_u980':b980,'chest':chest,'covered_cells':int(mask.sum())},open(os.path.join(OUT,'mask-d30.json'),'w'),indent=2)
print('openings',len(rows),'covered',int(mask.sum()),'u490open',b490['open_z_runs'],'u0open',b0['open_z_runs'],'u980open',b980['open_z_runs'],'chest',chest)
