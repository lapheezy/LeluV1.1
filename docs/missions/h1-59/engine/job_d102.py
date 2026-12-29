#!/usr/bin/env python3
"""D102: gel membrane vest authored from reference mask."""
import os, json, time, hashlib
import numpy as np, cv2, trimesh, shapely
from scipy.spatial import Delaunay
from shapely.geometry import Polygon, Point, box as sbox
from shapely.affinity import scale as sscale, translate as strans, rotate as srotate
from shapely.ops import unary_union
import trimesh.transformations as tf

HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..','..'))
OUT=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d102-vest-maskfit'); os.makedirs(OUT,exist_ok=True)
REF=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d64/ref/front-crop.png')
W=405.0; HALF=W/2; A=HALF; B=100.0; THICK=14.0; RR=7.0; BG=np.array([105,108,102],float)
MASKP='docs/missions/h1-58/reference/lelu-vest-mask-clean.png'

def extrude(poly,z0,z1):
    m=trimesh.creation.extrude_polygon(poly,height=z1-z0); m.apply_translation([0,0,z0]); return m

def ellipse(cx,cy,a,b,ang=0.0,n=40):
    p=Polygon([(a*np.cos(t),b*np.sin(t)) for t in np.linspace(0,2*np.pi,n,endpoint=False)])
    if ang: p=srotate(p,ang,origin=(0,0))
    return strans(p,cx,cy)

def build_mask():
    im=cv2.imread(os.path.join(ROOT,MASKP)); g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY); H,Wp=g.shape
    m=(g[:,Wp//2:]>128).astype(np.uint8)*255
    cnts,hier=cv2.findContours(m,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_SIMPLE)
    out=cnts[16][:,0,:].astype(float)
    keep=[60,56,52,55,48,44,35,31,32,50,25,23,24]
    holes=[]
    for i in keep:
        c=cnts[i][:,0,:].astype(float)
        p=Polygon(c)
        if p.area<5: continue
        hp=p.simplify(1.0).buffer(-0.8).buffer(0.8).buffer(0)
        if hp.geom_type=='Polygon' and hp.area>50: holes.append(hp)
    outer=Polygon(out).simplify(1.0).buffer(-1.0).buffer(1.0).buffer(0)
    if outer.geom_type=='MultiPolygon': outer=max(outer.geoms,key=lambda q:q.area)
    poly=outer
    for h in holes:
        if not h.is_empty: poly=poly.difference(h)
    poly=poly.buffer(0)
    if poly.geom_type=='MultiPolygon': poly=max(poly.geoms,key=lambda q:q.area)
    minx,miny,maxx,maxy=poly.bounds; sc=W/(maxx-minx); cxp=(minx+maxx)/2
    def f(x,y,z=None):
        return ((np.asarray(x)-cxp)*sc, 500.0-(maxy-np.asarray(y))*sc)
    mask=shapely.ops.transform(f,poly)
    mask=mask.buffer(0)
    if mask.geom_type=='MultiPolygon': mask=max(mask.geoms,key=lambda q:q.area)
    return mask,len(keep),len(holes)

def membrane_mesh(mask):
    b=mask.boundary; seg=shapely.segmentize(b,3.5)
    geoms=list(seg.geoms) if seg.geom_type=='MultiLineString' else [seg]
    bp=np.vstack([np.asarray(g.coords)[:,:2] for g in geoms])
    minx,miny,maxx,maxy=mask.bounds
    gx=np.arange(minx+2,maxx,4.0); gy=np.arange(miny+2,maxy,4.0)
    X,Y=np.meshgrid(gx,gy); G=np.column_stack([X.ravel(),Y.ravel()])
    G=G[shapely.contains_xy(mask.buffer(-1.6),G[:,0],G[:,1])]
    P=np.vstack([bp,G]); key=np.round(P/0.05).astype(int); _,idx=np.unique(key,axis=0,return_index=True); P=P[np.sort(idx)]
    tri=Delaunay(P).simplices; tri=tri[P[tri].mean(axis=1)[:,0].argsort()] if False else tri
    c=P[tri].mean(1); m1=(P[tri[:,0]]+P[tri[:,1]])/2; m2=(P[tri[:,1]]+P[tri[:,2]])/2; m3=(P[tri[:,2]]+P[tri[:,0]])/2
    chk=np.vstack([c,m1,m2,m3]); ok=shapely.contains_xy(mask.buffer(0.06),chk[:,0],chk[:,1])
    f=tri[ok.reshape(4,-1).all(0)]
    t2=P[f]; area=(t2[:,1,0]-t2[:,0,0])*(t2[:,2,1]-t2[:,0,1])-(t2[:,1,1]-t2[:,0,1])*(t2[:,2,0]-t2[:,0,0])
    f=f[area>0]
    # directed boundary edges of top surface
    de=set()
    for i,j,k in f:
        de.add((int(i),int(j))); de.add((int(j),int(k))); de.add((int(k),int(i)))
    bdir=np.array([(a,b) for a,b in de if (b,a) not in de],int)
    bv=np.unique(bdir.ravel())
    d=shapely.distance(b,shapely.points(P[:,0],P[:,1]))
    h=np.sqrt(np.maximum(0.0,RR**2-(RR-np.minimum(d,RR))**2))
    wave=1.0*(h/RR)*np.sin(P[:,0]/58.0)*np.sin(P[:,1]/72.0)
    h=np.maximum(h,0.45)
    n=len(P)
    top=np.column_stack([P[:,0],P[:,1],h+wave]); bot=np.column_stack([P[:,0],P[:,1],-h+wave])
    V=np.vstack([top,bot]); wall=[]
    for a,b2 in bdir:
        wall.append([a,b2+n,b2]); wall.append([a,a+n,b2+n])
    F=np.vstack([f,f[:,::-1]+n,np.asarray(wall,int)])
    m=trimesh.Trimesh(vertices=V,faces=F,process=True)
    return m

def bend_half(m,side):
    v=np.asarray(m.vertices,float).copy()
    th=(v[:,0]/HALF)*(np.pi/2); z=v[:,2]
    v[:,0]=(A+z)*np.sin(th); v[:,2]=side*(B+z)*np.cos(th)
    m.vertices=v
    if m.volume<0: m.invert()
    return m

def render(bodies,view='front',ppm=2.0):
    parts=[]
    for mesh,base,alpha in bodies:
        v=np.asarray(mesh.vertices,float).copy(); f=np.asarray(mesh.faces,int)
        vn=np.asarray(mesh.vertex_normals,float).copy()
        if view=='three_quarter':
            a=np.radians(34); c,s=np.cos(a),np.sin(a)
            x=v[:,0]*c+v[:,2]*s; z=-v[:,0]*s+v[:,2]*c; v[:,0]=x; v[:,2]=z
            nx=vn[:,0]*c+vn[:,2]*s; nz=-vn[:,0]*s+vn[:,2]*c; vn[:,0]=nx; vn[:,2]=nz
            L=np.array([-0.28,0.38,0.92]); Vv=np.array([0,0,1.0])
        elif view=='top':
            L=np.array([0.18,0.92,0.42]); Vv=np.array([0,1.0,0])
        else:
            L=np.array([-0.28,0.38,0.92]); Vv=np.array([0,0,1.0])
        L=L/np.linalg.norm(L); Hv=L+Vv; Hv/=np.linalg.norm(Hv)
        d=np.clip(np.abs(vn@L),0,1); sp=np.clip(np.abs(vn@Hv),0,1)**20
        rim=(1-np.clip(np.abs(vn@Vv),0,1))**2
        b=np.asarray(base,float)[None,:]
        if alpha<1.0:
            sp=np.clip(np.abs(vn@Hv),0,1)**30
            cc=b*(0.30+0.85*d)[:,None]+np.array([250,255,185])[None,:]*(1.25*sp)[:,None]+np.array([150,255,60])[None,:]*(0.95*rim)[:,None]
        else:
            cc=b*(0.42+0.64*d)[:,None]+np.array([255,250,228])[None,:]*(0.46*sp)[:,None]
        cc=np.clip(cc,0,255); tri=v[f]; ct=cc[f]
        if view=='top': p=tri[:,:,[0,2]]; dep=tri[:,:,1].mean(1)
        else: p=tri[:,:,[0,1]]; dep=tri[:,:,2].mean(1)
        parts.append((p,ct,np.full(len(f),alpha),dep))
    P=np.concatenate([a[0] for a in parts]); C=np.concatenate([a[1] for a in parts]); Al=np.concatenate([a[2] for a in parts]); Dd=np.concatenate([a[3] for a in parts])
    order=np.argsort(Dd); P=P[order]; C=C[order]; Al=Al[order]
    mn=P.reshape(-1,2).min(0); mx=P.reshape(-1,2).max(0)
    Wp=int(np.ceil((mx[0]-mn[0])*ppm))+44; Hp=int(np.ceil((mx[1]-mn[1])*ppm))+44
    px=(P[:,:,0]-mn[0])*ppm+22; py=(mx[1]-P[:,:,1])*ppm+22
    img=np.tile(BG,(Hp,Wp,1)).astype(float)
    for i in range(len(P)):
        x0=int(np.floor(px[i].min())); x1=int(np.ceil(px[i].max())); y0=int(np.floor(py[i].min())); y1=int(np.ceil(py[i].max()))
        if x1<x0 or y1<y0: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1))
        ax,ay=px[i,0],py[i,0]; bx,by=px[i,1],py[i,1]; cx,cy=px[i,2],py[i,2]
        den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
        if abs(den)<1e-9: continue
        w0=((by-cy)*(X-cx)+(cx-bx)*(Y-cy))/den; w1=((cy-ay)*(X-cx)+(ax-cx)*(Y-cy))/den; w2=1-w0-w1
        m=(w0>=-1e-4)&(w1>=-1e-4)&(w2>=-1e-4)
        if not m.any(): continue
        c=w0[:,:,None]*C[i,0]+w1[:,:,None]*C[i,1]+w2[:,:,None]*C[i,2]
        sub=img[y0:y1+1,x0:x1+1]; a=float(Al[i]); sub[m]=sub[m]*(1-a)+c[m]*a
    return np.clip(img,0,255).astype(np.uint8)

def info(m):
    v=np.asarray(m.vertices); f=np.asarray(m.faces)
    e=np.sort(np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),axis=1)
    u,c=np.unique(e,axis=0,return_counts=True)
    tri=v[f]; ar=0.5*np.linalg.norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)
    return {'watertight':bool(m.is_watertight),'is_volume':bool(m.is_volume),'boundary_edges':int((c==1).sum()),
            'nonmanifold_edges':int((c>2).sum()),'zero_area_triangles':int((ar<1e-10).sum()),'faces':int(len(f)),
            'volume_mm3':round(float(m.volume),1),'bounds_min':[round(float(x),2) for x in v.min(0)],'bounds_max':[round(float(x),2) for x in v.max(0)]}

def sha(p):
    h=hashlib.sha256(); h.update(open(p,'rb').read()); return h.hexdigest()

def main():
    t0=time.time()
    mask,nholes,drips=build_mask()
    print('MASK holes',len(mask.interiors),'target',nholes,'area',round(mask.area,1),flush=True)
    flat=membrane_mesh(mask)
    print('FLAT wt',flat.is_watertight,'vol',flat.is_volume,'faces',len(flat.faces),flush=True)
    front=bend_half(flat.copy(),1); back=bend_half(flat.copy(),-1)
    # shoulder bands bridge front and back over the top; sides/armholes stay open
    bridges=[]
    for sgn in (-1,1):
        bx=trimesh.creation.icosphere(subdivisions=3,radius=1.0)
        bx.apply_scale([36.0,22.0,96.0]); bx.apply_translation([sgn*156.0,482.0,0.0]); bridges.append(bx)
    gel=trimesh.boolean.union([front,back]+bridges,engine='manifold')
    # normalise width exactly 405 on gel
    vx=np.asarray(gel.vertices)[:,0]; mn,mx=vx.min(),vx.max(); cx=(mn+mx)/2
    gel.apply_transform(trimesh.transformations.scale_matrix(W/(mx-mn),[1,0,0])) if False else None
    v=np.asarray(gel.vertices).copy(); v[:,0]=(v[:,0]-cx)*W/(mx-mn); gel.vertices=v
    print('GEL faces',len(gel.faces),'wt',gel.is_watertight,'vol',gel.is_volume,flush=True)
    # hardware declared bodies
    DARK=np.array([34,39,39],float); LIME=np.array([150,255,35],float); COPPER=np.array([176,112,54],float)
    hw=[]
    barpoly=sbox(-10,172,10,262).buffer(5).buffer(-1.2).buffer(0)
    bar=extrude(barpoly,104.0,113.0); hw.append(('sternum_module',bar,DARK,1.0))
    lb=trimesh.creation.box(extents=[3.6,38.0,2.2]); lb.apply_translation([0,212,113.6]); hw.append(('sternum_light_bar',lb,LIME,1.0))
    leaf=Polygon([(0,238),(3.6,245),(4.6,253),(0,256),(-4.6,253),(-3.6,245)]).buffer(0.5).buffer(-0.2)
    lm=extrude(leaf,112.4,113.5); hw.append(('sternum_leaf_mark',lm,LIME,1.0))
    def surf(x,y,off=0.0):
        th=(x/HALF)*(np.pi/2); nvec=np.array([np.sin(th),0,np.cos(th)])
        return np.array([A*np.sin(th),y,B*np.cos(th)])+nvec*off, th, nvec
    for sgn in (-1,1):
        p,th,nvec=surf(125.0*sgn,365.0,RR+3.5)
        disc=trimesh.creation.cylinder(radius=21.5,height=11.0,sections=40)
        T=tf.rotation_matrix(th,[0,1,0]); disc.apply_transform(T); disc.apply_translation(p)
        hw.append((f'chest_disc_{"L" if sgn<0 else "R"}',disc,DARK,1.0))
        ring=trimesh.creation.torus(major_radius=11.5,minor_radius=2.2,major_sections=36,minor_sections=12)
        ring.apply_transform(T); ring.apply_translation(p+nvec*5.8)
        hw.append((f'chest_ring_{"L" if sgn<0 else "R"}',ring,LIME,1.0))
    for sgn in (-1,1):
        bp=sbox(-9,105,9,145).buffer(3).buffer(-0.8).buffer(0)
        bk=extrude(bp,-8.0,8.0); bk.apply_translation([sgn*188.0,0,0]); hw.append((f'waist_buckle_{"L" if sgn<0 else "R"}',bk,DARK,1.0))
    all_b=[('gel_web',gel,np.array([74,176,24],float),0.90)]+hw
    per=[]
    for name,m,base,alpha in all_b:
        ci=info(m); ci['name']=name; per.append(ci)
        print('BODY',name,'wt',ci['watertight'],'vol',ci['is_volume'],'bnd',ci['boundary_edges'],'nm',ci['nonmanifold_edges'],'zero',ci['zero_area_triangles'],'faces',ci['faces'],'vol',ci['volume_mm3'],flush=True)
    asm=trimesh.util.concatenate([b[1] for b in all_b])
    stl=os.path.join(OUT,'vest-membrane-d102.stl'); asm.export(stl)
    rl=trimesh.load(stl,force='mesh',process=True); comps=rl.split(only_watertight=False)
    bmin=np.asarray(asm.bounds[0]); bmax=np.asarray(asm.bounds[1]); bbox=[round(float(x),2) for x in (bmax-bmin)]
    print('SAVED comps',len(comps),'all_wt',all(c.is_watertight for c in comps),'bbox',bbox,flush=True)
    rb=[(m,base,alpha) for _,m,base,alpha in all_b]
    imgs={}
    for name,view in [('front','front'),('three-quarter','three_quarter'),('top','top')]:
        img=render(rb,view=view,ppm=2.0)
        p=os.path.join(OUT,f'D102-vest-{name}.png'); cv2.imwrite(p,img[:,:,::-1]); imgs[name]=(p,img)
        nonbg=float((np.abs(img.astype(int)-BG.astype(int)).sum(2)>25).mean())
        print('PIC',name,img.shape,'nonbg',round(nonbg,3),'meanRGB',[round(float(x),1) for x in img.reshape(-1,3).mean(0)],flush=True)
    front_img=imgs['front'][1]; ref=cv2.cvtColor(cv2.imread(REF),cv2.COLOR_BGR2RGB)
    h=front_img.shape[0]; rw=int(round(ref.shape[1]*h/ref.shape[0])); refr=cv2.resize(ref,(rw,h),interpolation=cv2.INTER_AREA)
    canvas=np.full((h,front_img.shape[1]+rw+24,3),BG.astype(np.uint8)); canvas[:,:front_img.shape[1]]=front_img; canvas[:,front_img.shape[1]+24:]=refr
    p=os.path.join(OUT,'D102-vest-front-vs-reference.png'); cv2.imwrite(p,canvas[:,:,::-1]); imgs['front_vs_reference']=(p,canvas)
    rep={'job':'D102 mask-fit gel membrane vest','clock_start':'2026-12-20T00:15:57Z',
         'geometry':{'type':'mask-fit thick gel membrane with rounded hole edges + shoulder bands + declared hardware','width_mm':bbox[0],'thickness_mm':THICK,'fillet_radius_mm':RR,'bend_radius_mm':A,'holes':len(mask.interiors),'hardware_bodies':len(hw)},
         'bodies':per,'saved_component_count':len(comps),'all_components_watertight':bool(all(c.is_watertight for c in comps)),
         'overall_bbox_mm':bbox,'stl':os.path.relpath(stl,ROOT),'stl_sha256':sha(stl),'stl_bytes':os.path.getsize(stl),
         'pictures':{k:os.path.relpath(v[0],ROOT) for k,v in imgs.items()},'seconds':round(time.time()-t0,2)}
    json.dump(rep,open(os.path.join(OUT,'job-d102-report.json'),'w'),indent=1)
    print('DONE',rep['seconds'],flush=True)
if __name__=='__main__': main()
