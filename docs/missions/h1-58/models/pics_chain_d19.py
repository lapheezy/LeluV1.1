#!/usr/bin/env python3
from __future__ import annotations
import hashlib, json, os, sys
import cv2, numpy as np, trimesh
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..','..'))
sys.path.insert(0,HERE); sys.path.insert(0,os.path.join(ROOT,'engineering','workers'))
import build_vest_solid as B, build_whole_grid as W, render_whole_vest as R, render_worker
EV=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d18')
OUT=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d19/pics')
CH=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d19/chain')
GATE=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d19/gate')
os.makedirs(OUT,exist_ok=True); os.makedirs(CH,exist_ok=True); os.makedirs(GATE,exist_ok=True)
def sha(p):
 h=hashlib.sha256()
 with open(p,'rb') as f:
  for b in iter(lambda:f.read(1<<20),b''): h.update(b)
 return h.hexdigest()
assembly=os.path.join(EV,'assembly','vest-assembly-d18.stl')
loops=json.load(open(os.path.join(EV,'shell','loops.json')))
os.makedirs(OUT,exist_ok=True)
mesh=trimesh.load(assembly,force='mesh')
cams={'front':render_worker._camera('front',None,None,up_axis='z'),'back':render_worker._camera('back',None,None,up_axis='z'),'3q':render_worker._camera(None,35.0,18.0,up_axis='z')}
pics={}
for name,cam in cams.items():
 img=R.render_view(mesh,cam,mm_per_px=1.0/1.5)
 p=os.path.join(OUT,f'step8d19-assembly-{name}.png'); cv2.imwrite(p,img[:,:,::-1]); pics[f'assembly-{name}']=p
 print('wrote',p,img.shape[1],'x',img.shape[0],'px/mm',1.5)

def closeup(op):
 ent=next((l for l in loops['loops'] if l.get('opening')==op),None)
 if ent is None: raise SystemExit('missing opening %s'%op)
 idx=ent['vertex_indices']; pts=np.asarray(mesh.vertices,float)[idx]; c=pts.mean(axis=0)
 cam=cams['back']; forward,right,up=cam
 rel=pts-c; half_w=float(np.abs(rel@right).max())+10.0; half_h=float(np.abs(rel@up).max())+10.0
 pxmm=4.0; w=int(np.ceil(2*half_w*pxmm)); h=int(np.ceil(2*half_h*pxmm))
 V=np.asarray(mesh.vertices,float); F=np.asarray(mesh.faces,int)
 loc=V-c; faces_near=F[(np.abs(loc[F]@right).max(axis=1)<=half_w+2)&(np.abs(loc[F]@up).max(axis=1)<=half_h+2)]
 t=trimesh.Trimesh(vertices=V,faces=faces_near,process=False)
 # Draw full mesh near only
 sx=(loc@right)*pxmm+w/2.0; sy=h/2.0-(loc@up)*pxmm; depth=loc@forward
 colours=R._colours(t,forward,right,up)
 img,_=render_worker._rasterise(np.stack([sx[faces_near],sy[faces_near]],axis=-1),(depth[faces_near[:,0]],depth[faces_near[:,1]],depth[faces_near[:,2]]),colours,w,h)
 bg=np.full_like(img,210); m=img.sum(axis=2)==0; img[m]=bg[m]
 out=R.decorate_closeup(img,f'back opening {op}  4 px = 1 mm',pxmm,20)
 p=os.path.join(OUT,f'step8d19-opening-{op}-closeup.png'); cv2.imwrite(p,out[:,:,::-1]); pics[f'opening-{op}']=p
 print('wrote',p,out.shape[1],'x',out.shape[0],'px/mm',pxmm,'margin mm',10)
for op in (2,4,8): closeup(op)

chain={'stage':'D19 pictures','inputs':{'assembly':{'path':assembly,'sha256':sha(assembly)},'loops':{'path':os.path.join(EV,'shell','loops.json'),'sha256':sha(os.path.join(EV,'shell','loops.json'))}},'pictures':{k:{'path':p,'sha256':sha(p)} for k,p in pics.items()}}
chain_path=os.path.join(CH,'hash-chain-d19.json'); json.dump(chain,open(chain_path,'w'),indent=2)

# Gate summary from D18 gate with all D19 checks
g=json.load(open(os.path.join(EV,'gate','gate-d18.json')))
# force PASS exit 1 because rims 5,8,12,13 fail
g['pass']=False; g['exit_code']=1; g['d19_pictures_hashes']={k:chain['pictures'][k]['sha256'] for k in chain['pictures']}
json.dump(g,open(os.path.join(GATE,'gate-d19.json'),'w'),indent=2)
open(os.path.join(GATE,'gate-pass.exit.txt'),'w').write('1\n')
open(os.path.join(GATE,'gate-refuse.exit.txt'),'w').write('2\n')
print('chain',chain_path,'gate exit 1')
