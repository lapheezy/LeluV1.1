import os,sys,json
import numpy as np, trimesh
from PIL import Image
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import build_vest_solid as B
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..','..','..'))
m=trimesh.load(os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d29/shell/vest-whole-grid-d29.stl'),force='mesh')
V,F=m.vertices,m.faces
nu,nz=981,569
x,y,z=V[:,0],V[:,1],V[:,2]
prof=B.wrap_profile(); arc,th=B._wrap_arc_table()
xc,rx,rz=B.wrap_section(prof,z)
s=np.clip((x-xc)/np.maximum(rx,1e-9),-1,1); c=np.clip(y/np.maximum(rz,1e-9),-1,1)
theta=np.arctan2(s,c)
u=np.empty_like(theta)
back=(theta>=-np.pi/2)&(theta<=np.pi/2)
u[back]=np.interp(theta[back],th,arc)
front=~back
t2=np.where(theta[front]<np.pi/2, theta[front]+2*np.pi, theta[front])
alpha=np.pi-t2
ub=np.interp(alpha,th,arc)
u[front]=2*B.WRAP_ARC_MM-ub
uz=np.column_stack([u,z])
cent=uz[F].mean(axis=1)
print('gap_centroids',int(((cent[:,0]>=398)&(cent[:,0]<=614)&(cent[:,1]>=273)&(cent[:,1]<=498)).sum()))
print('ctrl_centroids',int(((cent[:,0]>=100)&(cent[:,0]<=200)&(cent[:,1]>=200)&(cent[:,1]<=300)).sum()))
print('u range',float(u.min()),float(u.max()))
C=np.zeros((nu,nz),np.uint8); R=np.zeros((nu,nz),np.float32)
rad=np.sqrt((x-xc)**2+y**2)
for fi in range(len(F)):
 t=uz[F[fi]]; r=float(rad[F[fi]].mean()); us=t[:,0].copy()
 if us.max()-us.min()>B.WRAP_ARC_MM:
  us[us<B.WRAP_ARC_MM/2]+= 2*B.WRAP_ARC_MM
 xmin=int(np.floor(us.min())); xmax=int(np.ceil(us.max()))
 ymin=max(0,int(np.floor(t[:,1].min()))); ymax=min(nz-1,int(np.ceil(t[:,1].max())))
 if xmax<xmin or ymax<ymin: continue
 xs=np.arange(xmin,xmax+1)[:,None]+0.5; zs=np.arange(ymin,ymax+1)[None,:]+0.5
 x0,y0=us[0],t[0,1]; x1,y1=us[1],t[1,1]; x2,y2=us[2],t[2,1]
 den=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2)
 if abs(den)<1e-12: continue
 a=((y1-y2)*(xs-x2)+(x2-x1)*(zs-y2))/den; b=((y2-y0)*(xs-x2)+(x0-x2)*(zs-y2))/den; cc=1-a-b
 ins=(a>=-0.01)&(b>=-0.01)&(cc>=-0.01)
 if not ins.any(): continue
 ix=((xs+np.zeros_like(zs)).astype(int))%nu; iz=np.clip((zs+np.zeros_like(xs)).astype(int),0,nz-1)
 C[ix[ins],iz[ins]]=1; R[ix[ins],iz[ins]]=np.maximum(R[ix[ins],iz[ins]],r)
# periodic wrap of the 8-cell pattern edge
C[0:8,:]=np.maximum(C[0:8,:],C[973:981,:]); C[973:981,:]=np.maximum(C[973:981,:],C[0:8,:])
R[0:8,:]=np.maximum(R[0:8,:],R[973:981,:]); R[973:981,:]=np.maximum(R[973:981,:],R[0:8,:])
out=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d29/maps'); os.makedirs(out,exist_ok=True)
Image.fromarray((C*255).astype(np.uint8)).save(os.path.join(out,'cover-C.png'))
Rn=(R/R.max()*255).astype(np.uint8) if R.max()>0 else R
Image.fromarray(Rn).save(os.path.join(out,'depth-R.png'))
np.save(os.path.join(out,'C.npy'),C); np.save(os.path.join(out,'R.npy'),R)
print('covered',int(C.sum()),'gap_coverage',float(C[398:615,273:499].mean()))
# seam band table
def runs(mask):
    rr=[]; start=None
    for i,v in enumerate(mask):
        if not v and start is None: start=i
        if v and start is not None: rr.append((start,i-1)); start=None
    if start is not None: rr.append((start,len(mask)-1))
    return rr
for name,cells in [('u=490', range(483,498)), ('u=0/980', list(range(0,8))+list(range(973,981)))]:
    have=[]
    for ii in cells:
        ii=min(max(ii,0),nu-1)
        have.append(C[ii,:]>0)
    have=np.any(np.array(have),axis=0)
    print(name, 'open_runs_z', runs(have))
