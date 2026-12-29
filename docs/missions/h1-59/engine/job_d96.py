#!/usr/bin/env python3
"""D96: look-first smooth slime gel vest from reference reading; ortho renders on light background."""
import os, json, time, hashlib
import numpy as np, cv2, trimesh
from shapely.geometry import Polygon, Point, LineString, box as sbox
from shapely.affinity import rotate as srotate
from shapely.ops import unary_union

HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..','..'))
OUT=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d96-vest-looks'); os.makedirs(OUT,exist_ok=True)
REF=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d64/ref/front-crop.png')
W=405.0; TOP=500.0; THICK=16.0; R=203.0

def ell(cx,cy,w,h,ang=0.0):
    p=Polygon([(w/2*np.cos(a), h/2*np.sin(a)) for a in np.linspace(0,2*np.pi,48,endpoint=False)])
    if ang: p=srotate(p,ang,origin=(0,0))
    p=trimesh.transformations if False else p
    from shapely.affinity import translate
    return translate(p,cx,cy)

def build_pattern():
    # outer torso: shoulders top, deep scoop neck, waist, hem at y=180
    pts=[(-202.5,478)]
    for x in np.linspace(-150,150,61):
        pts.append((x,TOP-72*(1-(x/150.0)**2)**0.8))
    pts += [(202.5,478),(205,400),(198,300),(190,200),(188,175),(-188,175),(-190,200),(-198,300),(-205,400)]
    base=Polygon(pts).buffer(0)
    base=base.buffer(10).buffer(-10).buffer(0)
    # dripping hem capsules merged into bottom edge
    drips=[(-178,100,20),(-140,135,18),(-98,82,22),(-55,52,20),(-16,86,18),(24,108,19),(64,62,22),(106,94,20),(146,58,22),(180,122,18)]
    fingers=[]
    for x,tip,w in drips:
        fingers.append(LineString([(x,tip+w*0.7),(x,205)]).buffer(w*0.5,cap_style=1))
        fingers.append(Point(x,tip+w*0.65).buffer(w*0.58))
    outer=unary_union([base]+fingers).buffer(0).simplify(0.25)
    # armhole side notches
    holes=[ell(198,362,46,112,4), ell(-198,362,46,112,-4)]
    # shoulder bead loops
    for x in (-135,-110,110,135):
        holes.append(ell(x,455 if abs(x)>120 else 442,18,16,0))
    # oval gel openings, symmetric, thick strands between
    rows=[(400,[(58,30,38,6),(116,34,44,-8)]),
          (330,[(52,44,58,-8),(112,48,64,6),(160,24,46,4)]),
          (255,[(56,44,60,6),(114,46,62,-6),(164,22,44,2)]),
          (185,[(52,36,46,-5),(108,40,50,5),(154,28,40,-4)])]
    for y,items in rows:
        for x,w,h,a in items:
            holes.append(ell(x,y,w,h,a)); holes.append(ell(-x,y,w,h,-a))
    holes=[h for h in holes if outer.contains(h.representative_point()) or h.intersects(outer)]
    mask=outer
    for h in holes: mask=mask.difference(h)
    mask=mask.buffer(0)
    if mask.geom_type=='MultiPolygon': mask=max(mask.geoms,key=lambda g:g.area)
    return outer,mask,holes,drips

def build_mesh(mask):
    m=trimesh.creation.extrude_polygon(mask,height=THICK)
    m.apply_translation([0,0,-THICK/2])
    # bend around vertical Y: arc +-90deg, front at z=+R, center x mapped -1..1
    v=np.asarray(m.vertices,float).copy()
    th=(v[:,0]/(W/2))*(np.pi/2)
    xnew=R*np.sin(th); znew=R*np.cos(th)-R+v[:,2]
    v[:,0]=xnew; v[:,2]=znew
    m.vertices=v; m.fix_normals()
    return m

def render(mesh, view='front', ppm=3.0, bg=248):
    v=np.asarray(mesh.vertices,float).copy(); f=np.asarray(mesh.faces,int)
    if view=='three_quarter':
        a=np.radians(34); c,s=np.cos(a),np.sin(a)
        x=v[:,0]*c+v[:,2]*s; z=-v[:,0]*s+v[:,2]*c; v[:,0]=x; v[:,2]=z
    tri=v[f]
    fn=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]); ln=np.linalg.norm(fn,axis=1); ln[ln==0]=1; fn=fn/ln[:,None]
    if view=='top':
        p=tri[:,:,[0,2]]; depth=tri[:,:,1].mean(1); light=np.array([0.25,1.0,0.45]); order=np.argsort(depth)
    else:
        p=tri[:,:,[0,1]]; depth=tri[:,:,2].mean(1); light=np.array([0.25,0.35,1.0]); order=np.argsort(depth)
    light=light/np.linalg.norm(light)
    diff=np.clip(np.abs(fn@light),0,1)
    spec=np.clip(np.abs(fn@(light+np.array([0,0.2,0.0]))),0,1)**18
    base=np.array([30,225,170],float) # BGR lime-yellow-green
    shade=0.42+0.68*diff
    cols=np.clip(base[None,:]*shade[:,None]+np.array([55,70,90])[None,:]*spec[:,None],0,255).astype(np.uint8)
    p=p[order]; cols=cols[order]
    mn=p.reshape(-1,2).min(0); mx=p.reshape(-1,2).max(0)
    ss=2; ppm*=ss
    Wp=int(round((mx[0]-mn[0])*ppm))+48*ss; Hp=int(round((mx[1]-mn[1])*ppm))+48*ss
    px=(p[:,:,0]-mn[0])*ppm+24*ss; py=(mx[1]-p[:,:,1])*ppm+24*ss
    img=np.full((Hp,Wp,3),bg,np.uint8)
    for i in range(len(p)):
        poly=np.array([[px[i,0],py[i,0]],[px[i,1],py[i,1]],[px[i,2],py[i,2]]],np.int32)
        cv2.fillConvexPoly(img,poly,tuple(int(c) for c in cols[i]),lineType=cv2.LINE_AA)
    img=cv2.resize(img,(Wp//ss,Hp//ss),interpolation=cv2.INTER_AREA)
    return img

def sha(p):
    h=hashlib.sha256(); h.update(open(p,'rb').read()); return h.hexdigest()

def main():
    t0=time.time()
    outer,mask,holes,drips=build_pattern()
    mesh=build_mesh(mask)
    v=np.asarray(mesh.vertices); f=np.asarray(mesh.faces)
    e=np.sort(np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),axis=1)
    u,c=np.unique(e,axis=0,return_counts=True)
    tri=v[f]; area=0.5*np.linalg.norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)
    chk={'watertight':bool(mesh.is_watertight),'is_volume':bool(mesh.is_volume),'components':int(len(mesh.split(only_watertight=False))),
         'boundary_edges':int((c==1).sum()),'nonmanifold_edges':int((c>2).sum()),'zero_area_triangles':int((area<1e-10).sum()),
         'faces':int(len(f)),'volume_mm3':round(float(mesh.volume),1)}
    print('MESH',chk,flush=True)
    stl=os.path.join(OUT,'vest-gel-d96.stl'); mesh.export(stl)
    rmesh=trimesh.load(stl,force='mesh',process=True)
    print('RELOAD',rmesh.is_watertight,rmesh.is_volume,len(rmesh.split(only_watertight=False)),flush=True)
    imgs={}
    for name,view in [('front','front'),('three-quarter','three_quarter'),('top','top')]:
        img=render(mesh,view=view,ppm=3.0)
        p=os.path.join(OUT,f'D96-vest-{name}.png'); cv2.imwrite(p,img); imgs[name]=(p,img)
        nonbg=float((np.abs(img.astype(int)-248).sum(2)>25).mean())
        print('PIC',name,img.shape,'nonbg',round(nonbg,3),'mean',[round(float(x),1) for x in img.reshape(-1,3).mean(0)],flush=True)
    front=imgs['front'][1]
    ref=cv2.imread(REF)
    if ref is None:
        ref=cv2.imread(os.path.join(ROOT,'docs/missions/h1-58/reference/vest-reference-pack/refpack-02-front-elevation-standalone.jpg'))
    h=front.shape[0]; rw=int(round(ref.shape[1]*h/ref.shape[0])); refr=cv2.resize(ref,(rw,h),interpolation=cv2.INTER_AREA)
    canvas=np.full((h,front.shape[1]+rw+24,3),248,np.uint8)
    canvas[:,:front.shape[1]]=front; canvas[:,front.shape[1]+24:]=refr
    p=os.path.join(OUT,'D96-vest-front-vs-reference.png'); cv2.imwrite(p,canvas); imgs['front_vs_reference']=(p,canvas)
    rep={'job':'D96 look-first slime gel vest','values':{'width_mm':W,'top_mm':TOP,'thickness_mm':THICK,'drip_count':len(drips)},
         'meaning':{'front':'lime translucent gel vest, deep scoop neck, full shoulders, oval openings in columns, dripping hem; armholes at upper sides',
                    'three_quarter':'wraps torso arc 180 deg, smooth rounded gel shell, open back/sides' if False else 'wrapped 180 deg torso arc, thick smooth gel edges and holes visible',
                    'top':'arc shell with inner/outer walls, shoulder and neckline curves, open back'},
         'mesh_checks':chk,'stl':os.path.relpath(stl,ROOT),'stl_sha256':sha(stl),'stl_bytes':os.path.getsize(stl),
         'pictures':{k:os.path.relpath(v[0],ROOT) for k,v in imgs.items()},'seconds':round(time.time()-t0,2)}
    json.dump(rep,open(os.path.join(OUT,'job-d96-report.json'),'w'),indent=1)
    print('DONE',rep['seconds'],flush=True)
if __name__=='__main__': main()
