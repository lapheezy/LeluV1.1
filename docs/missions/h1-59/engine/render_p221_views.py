#!/usr/bin/env python3
"""P219 shaded bail views (3/4 and top) from committed STL parts, plus front 4x pair and silhouette overlay."""
import os, glob, numpy as np, cv2, trimesh
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..','..'))
OUT=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8p221-pendant-fold-deeper')
REF=os.path.join(ROOT,'docs/missions/h1-58/reference/lelu-pendant-front.png')
scale=34.0/(3067.0-1336.4); y_tip=3067.0; px_c=942.0
LK=np.array([-0.42,0.52,0.74]); LK/=np.linalg.norm(LK)
LF=np.array([0.65,0.10,0.60]); LF/=np.linalg.norm(LF)
def load_group():
    names=['part-bail.stl','part-jumper-ring.stl']+sorted([os.path.basename(p) for p in glob.glob(os.path.join(OUT,'part-chain-*.stl'))])
    meshes=[]
    for n in names:
        p=os.path.join(OUT,n)
        if os.path.exists(p):
            m=trimesh.load(p,force='mesh'); meshes.append((n,np.asarray(m.vertices,float),np.asarray(m.faces,int)))
    fp=os.path.join(OUT,'part-frame.stl')
    if os.path.exists(fp):
        fm=trimesh.load(fp,force='mesh')
        try:
            ac=fm.slice_plane([0,29.6,0],[0,1,0],cap=True)
            meshes.append(('apex',np.asarray(ac.vertices,float),np.asarray(ac.faces,int)))
        except Exception as e:
            print('apex clip failed',e)
    return meshes
def render(meshes, az, el, ppm, canvas=620, pad=0.06):
    azr=np.radians(az); elr=np.radians(el)
    d=np.array([np.sin(azr)*np.cos(elr), np.sin(elr), np.cos(azr)*np.cos(elr)]) # toward camera
    up=np.array([0.0,1.0,0.0])
    right=np.cross(up,d); right/=np.linalg.norm(right)
    up2=np.cross(d,right)
    allv=np.vstack([v for _,v,_ in meshes]); P=np.column_stack([allv@right, allv@up2, allv@d])
    mn=P[:,:2].min(0); mx=P[:,:2].max(0); ctr=0.5*(mn+mx); span=max(mx-mn)
    sc=canvas*(1-2*pad)/span
    img=np.full((canvas,canvas,3),24,np.uint8)
    tris=[]
    for nm,v,f in meshes:
        Pv=np.column_stack([v@right, v@up2, v@d])
        for tri in Pv[f]:
            n=np.cross(tri[1]-tri[0],tri[2]-tri[0]); ln=np.linalg.norm(n)
            if ln<1e-12: continue
            n=n/ln
            if n@d<0: n=-n
            ndlk=max(0.0,float(n@LK)); ndlf=max(0.0,float(n@LF)); ndv=max(0.0,float(n@d))
            base=np.array([126,82,52],float)
            col=base*(0.58+0.06*ndv+0.60*ndlk)+np.array([232,190,144],float)*(0.20*ndlk**3+0.10*ndv**4)
            col=np.clip(col,0,255)
            pts=np.column_stack([(tri[:,0]-ctr[0])*sc+canvas/2, canvas/2-(tri[:,1]-ctr[1])*sc]).astype(np.int32)
            tris.append((float(tri[:,2].mean()),pts,col.astype(int)))
    tris.sort(key=lambda t:t[0])
    for _,pts,col in tris:
        cv2.fillPoly(img,[pts],tuple(int(c) for c in col[::-1]),lineType=cv2.LINE_AA)
    return img
def main():
    meshes=load_group()
    i3=render(meshes,32.0,22.0,40.0); cv2.imwrite(os.path.join(OUT,'P221-bail-3q.png'),i3)
    it=render(meshes,0.0,90.0,40.0); cv2.imwrite(os.path.join(OUT,'P221-bail-top.png'),it)
    # front 4x pair: bail crop mm x -2.6..2.6, y 27.0..39.0
    ref=cv2.imread(REF)
    xmm0,xmm1,ymm0,ymm1=-2.7,2.7,27.6,39.0; ppm=40.0
    px0=int(round(px_c+ (xmm0)/scale)); px1=int(round(px_c+(xmm1)/scale))
    py0=int(round(y_tip-ymm1/scale)); py1=int(round(y_tip-ymm0/scale))
    pc=ref[py0:py1,px0:px1]
    W=int(round((xmm1-xmm0)*ppm)); H=int(round((ymm1-ymm0)*ppm))
    pc=cv2.resize(pc,(W,H),interpolation=cv2.INTER_CUBIC)
    # render mesh bail-only front orthographic shaded into W,H
    v=np.vstack([m[1] for m in meshes]); # only bail silhouette colour flat? use shaded all copper group front
    img=np.full((H,W,3),28,np.uint8); tris=[]
    # include copper body frame so apex shows inside ring in front view
    _fpath=os.path.join(OUT,'part-frame.stl')
    _allf=list(meshes)
    if os.path.exists(_fpath):
        _fm=trimesh.load(_fpath,force='mesh'); _allf.append(('part-frame.stl',np.asarray(_fm.vertices,float),np.asarray(_fm.faces,int)))
    # use shaded group front
    for nm,vv,ff in _allf:
        for tri in vv[ff]:
            n=np.cross(tri[1]-tri[0],tri[2]-tri[0]); ln=np.linalg.norm(n)
            if ln<1e-12: continue
            n=n/ln
            if n[2]<0: n=-n
            ndlk=max(0.0,float(n@LK)); ndlf=max(0.0,float(n@LF)); ndv=max(0.0,float(n[2]))
            base=np.array([126,82,52],float)
            col=np.clip(base*(0.58+0.06*ndv+0.60*ndlk)+np.array([232,190,144],float)*(0.20*ndlk**3+0.10*ndv**4),0,255)
            xs=(tri[:,0]-xmm0)*ppm; ys=(ymm1-tri[:,1])*ppm
            pts=np.column_stack([xs,ys]).astype(np.int32)
            tris.append((float(tri[:,2].mean()),pts,col.astype(int)))
    tris.sort(key=lambda t:t[0])
    for _,pts,col in tris:
        cv2.fillPoly(img,[pts],tuple(int(c) for c in col[::-1]),lineType=cv2.LINE_AA)
    gap=np.full((H,10,3),255,np.uint8)
    combo=np.hstack([pc,gap,img])
    combo=cv2.resize(combo,(combo.shape[1]*4,combo.shape[0]*4),interpolation=cv2.INTER_NEAREST)
    cv2.imwrite(os.path.join(OUT,'P221-bail-front-4x.png'),combo)
    # silhouette overlay: bail-only flat on white at photo scale laid 50% over photo crop
    bms=[m for m in meshes if m[0] in ('part-bail.stl','part-jumper-ring.stl')]
    px0=int(round(px_c+xmm0/scale)); px1=int(round(px_c+xmm1/scale)); py0=int(round(y_tip-ymm1/scale)); py1=int(round(y_tip-ymm0/scale))
    ph=ref[py0:py1,px0:px1].copy(); sil=np.zeros(ph.shape[:2],np.uint8)
    for _,vv,ff in bms:
        for tri in vv[ff]:
            xs=(tri[:,0]-xmm0)/scale; ys=(ymm1-tri[:,1])/scale
            pts=np.column_stack([xs,ys]).astype(np.int32); cv2.fillPoly(sil,[pts],255)
    ov=ph.copy(); ov[sil>0]=(0.5*ov[sil>0]+0.5*np.array([255,255,255])).astype(np.uint8)
    ov=cv2.resize(ov,(ov.shape[1]*2,ov.shape[0]*2),interpolation=cv2.INTER_NEAREST)
    cv2.imwrite(os.path.join(OUT,'P221-overlay-silhouette.png'),ov)
    print('rendered',os.listdir(OUT)[:5])
if __name__=='__main__': main()
