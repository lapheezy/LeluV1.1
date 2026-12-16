import json,os,sys
import cv2,numpy as np,trimesh
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..','..')); sys.path.insert(0,HERE); sys.path.insert(0,os.path.join(ROOT,'engineering','workers'))
import build_vest_solid as B, build_whole_grid as W, render_whole_vest as R, render_worker
mesh=trimesh.load(os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d34/shell-d34.stl'),force='mesh')
loops=json.load(open(os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d32/loops/loops-d25.json')))['loops']
profile=B.wrap_profile(); arc,th=B._wrap_arc_table()
out=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d34/pics'); os.makedirs(out,exist_ok=True)
for name in ('front','back'):
 cam=render_worker._camera(name,None,None,up_axis='z'); fwd,right,up=cam
 img=R.render_view(mesh,cam,mm_per_px=1.0/4.0)
 V=mesh.vertices; centre=V.mean(axis=0); local=V-centre
 px=local@right/(1.0/4.0); py=local@up/(1.0/4.0)
 sx=px+46.0-px.min(); sy=46.0+py.max()-py
 for it in loops:
  p=np.asarray(it['pts'],float); p[:,0]=np.clip(p[:,0],0,980)
  xyz=W.map_full(p,profile,arc,th); rel=xyz-centre
  qx=rel@right/(1.0/4.0)+46.0-px.min(); qy=46.0+py.max()-rel@up/(1.0/4.0)
  pts=np.stack([qx,qy],axis=1).astype(np.int32)
  cv2.polylines(img,[pts],True,(0,255,0),1,cv2.LINE_AA)
 cv2.putText(img,f'D34 shell {name}  4 px = 1 mm  43 loops',(14,28),cv2.FONT_HERSHEY_SIMPLEX,0.7,(255,255,255),2,cv2.LINE_AA)
 path=os.path.join(out,f'shell-d34-{name}.png'); cv2.imwrite(path,img); print(path,img.shape)
