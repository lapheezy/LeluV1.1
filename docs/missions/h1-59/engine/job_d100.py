#!/usr/bin/env python3
"""D100: gel vest from swept round tubes, closed collar loop, hardware bodies."""
import os, json, time, hashlib
import numpy as np, cv2, trimesh
from scipy.interpolate import splprep, splev
from shapely.geometry import Polygon, box as sbox
from shapely.affinity import translate as strans

HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..','..'))
OUT=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d100-vest-gel'); os.makedirs(OUT,exist_ok=True)
REF=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d64/ref/front-crop.png')
W=405.0; HALF=W/2; A=HALF; B=100.0; BG=np.array([247,247,244],float)

def extrude(poly,z0,z1):
    m=trimesh.creation.extrude_polygon(poly,height=z1-z0); m.apply_translation([0,0,z0]); return m

def smooth2d(pts,n=72):
    p=np.array(pts,float); k=min(3,len(p)-1)
    tck,u=splprep([p[:,0],p[:,1]],s=0,k=k)
    x,y=splev(np.linspace(0,1,n),tck)
    return np.column_stack([x,y])

def bend_pts(p2,side):
    th=(p2[:,0]/HALF)*(np.pi/2)
    X=A*np.sin(th); Y=p2[:,1]; Z=side*B*np.cos(th)
    return np.column_stack([X,Y,Z])

def sweep_tube(curve3d,r0,r1=None,sections=12):
    P=np.asarray(curve3d,float); N=len(P)
    if r1 is None: r1=r0
    radii=np.linspace(r0,r1,N) if np.isscalar(r0) else np.asarray(r0,float)
    T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]
    n=np.cross(T[0],[0,1,0])
    if np.linalg.norm(n)<1e-6: n=np.cross(T[0],[1,0,0])
    n/=np.linalg.norm(n); b=np.cross(T[0],n)
    ang=np.linspace(0,2*np.pi,sections,endpoint=False)
    verts=[]; rings=[]
    for i in range(N):
        ti=T[i]
        n=n-(n@ti)*ti
        if np.linalg.norm(n)<1e-6: n=np.cross(ti,[1,0,0])
        n/=np.linalg.norm(n); b=np.cross(ti,n)
        ring=P[i]+radii[i]*(np.cos(ang)[:,None]*n[None,:]+np.sin(ang)[:,None]*b[None,:])
        rings.append(ring)
    verts=[P[0]]+[p for r in rings for p in r]+[P[-1]]
    c0=0; c1=len(verts)-1
    def rid(i,k): return 1+i*sections+(k%sections)
    faces=[]
    for i in range(N-1):
        for k in range(sections):
            A1=rid(i,k); B1=rid(i,k+1); C1=rid(i+1,k+1); D1=rid(i+1,k)
            faces.append([A1,B1,C1]); faces.append([A1,C1,D1])
    for k in range(sections):
        faces.append([c0,rid(0,k+1),rid(0,k)])
        faces.append([c1,rid(N-1,k),rid(N-1,k+1)])
    m=trimesh.Trimesh(vertices=np.asarray(verts,float),faces=np.asarray(faces,int),process=True)
    if m.volume<0: m.invert()
    return m

def sphere(r,pos):
    m=trimesh.creation.icosphere(subdivisions=2,radius=r); m.apply_translation(pos); return m

def render(bodies,view='front',ppm=2.1):
    parts=[]
    for mesh,base,alpha,vcol in bodies:
        v=np.asarray(mesh.vertices,float).copy(); f=np.asarray(mesh.faces,int)
        vn=np.asarray(mesh.vertex_normals,float).copy()
        if view=='three_quarter':
            a=np.radians(34); c,s=np.cos(a),np.sin(a)
            x=v[:,0]*c+v[:,2]*s; z=-v[:,0]*s+v[:,2]*c; v[:,0]=x; v[:,2]=z
            nx=vn[:,0]*c+vn[:,2]*s; nz=-vn[:,0]*s+vn[:,2]*c; vn[:,0]=nx; vn[:,2]=nz
            L=np.array([-0.28,0.38,0.92]); V=np.array([0,0,1.0])
        elif view=='top':
            L=np.array([0.18,0.92,0.42]); V=np.array([0,1.0,0])
        else:
            L=np.array([-0.28,0.38,0.92]); V=np.array([0,0,1.0])
        L=L/np.linalg.norm(L); Hv=L+V; Hv/=np.linalg.norm(Hv)
        d=np.clip(np.abs(vn@L),0,1)
        sp=np.clip(np.abs(vn@Hv),0,1)**24
        rim=(1-np.clip(np.abs(vn@V),0,1))**2
        b=np.asarray(base,float)[None,:]
        cc=b*(0.42+0.64*d)[:,None]+np.array([255,250,225])[None,:]*(0.42*sp)[:,None]
        if vcol is None and alpha<1.0:
            cc=cc+np.array([115,95,25])[None,:]*(0.60*rim)[:,None]
        cc=np.clip(cc,0,255)
        tri=v[f]; ct=cc[f]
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
    # curves on right half (points, radius); mirror for left
    right=[
      ([(0,432),(42,441),(84,458),(124,478),(162,490),(194,485)],8.4),
      ([(194,360),(200,325),(196,282),(191,238),(188,190)],8.4),
      ([(0,182),(46,177),(90,165),(132,175),(165,195),(188,190)],8.4),
      ([(60,450),(49,412),(54,372),(45,332),(52,292),(43,252),(50,212),(46,185)],7.4),
      ([(116,478),(107,440),(120,402),(109,362),(122,322),(111,282),(120,242),(114,206),(112,174)],7.4),
      ([(162,487),(155,446),(166,407),(157,367),(164,327),(157,287),(162,247),(158,206),(172,188)],7.0),
      ([(0,405),(26,412),(49,412)],6.2),
      ([(0,315),(24,322),(45,332)],6.2),
      ([(0,230),(24,238),(43,252)],6.2),
      ([(49,412),(76,420),(96,430),(107,440)],6.2),
      ([(45,332),(72,340),(94,352),(109,362)],6.2),
      ([(43,252),(70,262),(94,274),(111,282)],6.2),
      ([(107,440),(128,436),(146,440),(155,446)],6.0),
      ([(109,362),(132,352),(150,356),(157,367)],6.0),
      ([(111,282),(134,272),(150,276),(157,287)],6.0),
      ([(114,206),(136,198),(150,202),(158,206)],6.0),
    ]
    curves=[]
    for pts,r in right:
        curves.append((smooth2d(pts,64),r))
    # spine
    curves.append((smooth2d([(0,432),(0,386),(0,340),(0,294),(0,248),(0,182)],64),7.0))
    for pts,r in right:
        if max(abs(p[0]) for p in pts)>1:
            curves.append((smooth2d([(-x,y) for x,y in pts],64),r))
    # junction spheres at key nodes (x,y,r), front/back and mirror
    nodes=[(0,432,8.2),(194,485,8.5),(194,360,8.5),(188,190,8.5),(0,182,8.4),(60,450,8.0),(116,478,8.0),(162,487,8.0),(54,372,7.5),(45,332,7.5),(52,292,7.5),(43,252,7.5),(50,212,7.5),(109,362,7.5),(122,322,7.5),(111,282,7.5),(120,242,7.5),(114,206,7.5),(157,367,7.2),(164,327,7.2),(157,287,7.2),(162,247,7.2),(158,206,7.2),(46,185,7.5),(112,174,7.5),(172,188,7.2)]
    # drips: smooth tapered tubes from hem, varied lengths
    drips=[(-182,86,6.8),(-150,136,6.2),(-116,68,7.0),(-80,114,6.0),(-44,58,6.6),(-10,102,6.1),(26,66,6.9),(62,126,6.2),(98,78,6.7),(134,52,5.9),(168,108,6.8),(190,72,6.0)]
    # build all gel meshes
    gel_parts=[]
    for ci,(pts,r) in enumerate(curves):
        for side in (1,-1):
            P3=bend_pts(pts,side)
            gel_parts.append(sweep_tube(P3,r,r if ci<6 else r*0.9,12))
    for x,y,r in nodes:
        for sgn in (1,-1):
            XX=x*sgn; th=(XX/HALF)*(np.pi/2)
            for side in (1,-1):
                pos=(A*np.sin(th),y,side*B*np.cos(th))
                gel_parts.append(sphere(r,pos))
    for x0,tip,w in drips:
        for side in (1,-1):
            ctrl=[]
            for t in np.linspace(0,1,20):
                y=192+(tip+4-192)*t
                xx=x0+3.0*np.sin(np.pi*t)*(1 if x0>=0 else -1)
                ctrl.append((xx,y))
            P3=bend_pts(smooth2d(ctrl,40),side)
            gel_parts.append(sweep_tube(P3,w,2.8,10))
            # rounded teardrop tip sphere at end
            gel_parts.append(sphere(3.3,bend_pts(np.array([[ctrl[-1][0],ctrl[-1][1]]]),side)[0]))
    # normalise width exactly to 405 on gel pre-union
    allv=np.vstack([m.vertices for m in gel_parts]); mx=np.abs(allv[:,0]).max(); sx=HALF/mx
    for m in gel_parts: m.apply_scale([sx,1,1])
    print('GEL parts',len(gel_parts),'scale_x',round(float(sx),4),flush=True)
    gel=trimesh.boolean.union(gel_parts,engine='manifold')
    print('GEL union faces',len(gel.faces),'wt',gel.is_watertight,'vol',gel.is_volume,flush=True)
    gx=np.abs(np.asarray(gel.vertices)[:,0]).max(); gel.apply_scale([HALF/gx,1,1])

    def bent_xy(x,y,off=0.0,side=1):
        th=(x/HALF)*(np.pi/2); n=np.array([np.sin(th),0,np.cos(th)])
        return np.array([A*np.sin(th),y,side*B*np.cos(th)])+n*off, th
    # hardware: materials
    DARK=np.array([34,39,39],float); LIME=np.array([150,255,35],float); COPPER=np.array([176,112,54],float)
    hw=[]
    # sternum module slim rounded bar
    barpoly=sbox(-10,236,10,316).buffer(5).buffer(-1.2).buffer(0)
    bar=extrude(barpoly,109.0,119.0); hw.append(('sternum_module',bar,DARK,1.0))
    # light bar thin glowing strip on module
    lb=trimesh.creation.box(extents=[3.6,38.0,2.2]); lb.apply_translation([0,268,119.6]); hw.append(('sternum_light_bar',lb,LIME,1.0))
    # leaf mark: simple leaf polygon on upper module
    leaf=Polygon([(0,296),(3.6,303),(4.6,311),(0,314),(-4.6,311),(-3.6,303)]).buffer(0.5).buffer(-0.2)
    lm=extrude(leaf,118.4,119.5); hw.append(('sternum_leaf_mark',lm,LIME,1.0))
    # chest discs with bright centre ring
    for sgn in (-1,1):
        p,th=bent_xy(112.0*sgn,366.0,9.0,1)
        nvec=np.array([np.sin(th),0,np.cos(th)])
        disc=trimesh.creation.cylinder(radius=21.5,height=11.0,sections=40)
        import trimesh.transformations as tf
        T=tf.rotation_matrix(th,[0,1,0]); disc.apply_transform(T); disc.apply_translation(p)
        hw.append((f'chest_disc_{"L" if sgn<0 else "R"}',disc,DARK,1.0))
        ring=trimesh.creation.torus(major_radius=11.5,minor_radius=2.2,major_sections=36,minor_sections=12)
        ring.apply_transform(T); ring.apply_translation(p+nvec*5.8)
        hw.append((f'chest_ring_{"L" if sgn<0 else "R"}',ring,LIME,1.0))
    # side waist buckles at hem sides, straddling side seam
    for sgn in (-1,1):
        bp=sbox(-9,171,9,193).buffer(3).buffer(-0.8).buffer(0)
        bk=extrude(bp,-8.0,8.0)
        bk.apply_translation([sgn*189.5,0,0]); hw.append((f'waist_buckle_{"L" if sgn<0 else "R"}',bk,DARK,1.0))
    # scale hardware x with same factor and re-centre
    for _,m,_,_ in hw:
        m.apply_scale([sx,1,1])
    hw=[(n,m,c,a) for n,m,c,a in hw]
    all_b=[('gel_web',gel,np.array([160,222,28],float),0.86)]+hw
    per=[]
    for name,m,base,alpha in all_b:
        ci=info(m); ci['name']=name; per.append(ci)
        print('BODY',name,'wt',ci['watertight'],'vol',ci['is_volume'],'bnd',ci['boundary_edges'],'nm',ci['nonmanifold_edges'],'zero',ci['zero_area_triangles'],'faces',ci['faces'],'vol',ci['volume_mm3'],flush=True)
    asm=trimesh.util.concatenate([b[1] for b in all_b])
    stl=os.path.join(OUT,'vest-gel-d100.stl'); asm.export(stl)
    rl=trimesh.load(stl,force='mesh',process=True); comps=rl.split(only_watertight=False)
    bmin=np.asarray(asm.bounds[0]); bmax=np.asarray(asm.bounds[1]); bbox=[round(float(x),2) for x in (bmax-bmin)]
    print('SAVED comps',len(comps),'all_wt',all(c.is_watertight for c in comps),'bbox',bbox,flush=True)
    rb=[(m,base,alpha,None) for _,m,base,alpha in all_b]
    imgs={}
    for name,view in [('front','front'),('three-quarter','three_quarter'),('top','top')]:
        img=render(rb,view=view,ppm=1.85)
        p=os.path.join(OUT,f'D100-vest-{name}.png'); cv2.imwrite(p,img[:,:,::-1]); imgs[name]=(p,img)
        nonbg=float((np.abs(img.astype(int)-BG.astype(int)).sum(2)>25).mean())
        print('PIC',name,img.shape,'nonbg',round(nonbg,3),'meanRGB',[round(float(x),1) for x in img.reshape(-1,3).mean(0)],flush=True)
    front=imgs['front'][1]; ref=cv2.cvtColor(cv2.imread(REF),cv2.COLOR_BGR2RGB)
    h=front.shape[0]; rw=int(round(ref.shape[1]*h/ref.shape[0])); refr=cv2.resize(ref,(rw,h),interpolation=cv2.INTER_AREA)
    canvas=np.full((h,front.shape[1]+rw+24,3),BG.astype(np.uint8)); canvas[:,:front.shape[1]]=front; canvas[:,front.shape[1]+24:]=refr
    p=os.path.join(OUT,'D100-vest-front-vs-reference.png'); cv2.imwrite(p,canvas[:,:,::-1]); imgs['front_vs_reference']=(p,canvas)
    rep={'job':'D100 gel vest swept round tubes with closed collar loop','clock_start':'2026-12-20T00:00:00Z',
         'geometry':{'type':'gel_web union of swept round tubes + declared hardware bodies','width_mm':bbox[0],'mask_width_target_mm':W,'bend_radius_mm':HALF,'depth_mm':bbox[2],'tube_count':len(gel_parts),'drip_count':len(drips),'hardware_bodies':len(hw)},
         'bodies':per,'saved_component_count':len(comps),'all_components_watertight':bool(all(c.is_watertight for c in comps)),
         'overall_bbox_mm':bbox,'stl':os.path.relpath(stl,ROOT),'stl_sha256':sha(stl),'stl_bytes':os.path.getsize(stl),
         'pictures':{k:os.path.relpath(v[0],ROOT) for k,v in imgs.items()},'seconds':round(time.time()-t0,2)}
    json.dump(rep,open(os.path.join(OUT,'job-d100-report.json'),'w'),indent=1)
    print('DONE',rep['seconds'],flush=True)
if __name__=='__main__': main()
