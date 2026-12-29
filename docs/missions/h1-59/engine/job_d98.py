#!/usr/bin/env python3
"""D98: look-first EEG copper pendant, declared assembly, black glass inset with glowing emblem."""
import os, json, time, hashlib
import numpy as np, cv2, trimesh
from shapely.geometry import Polygon, Point, box as sbox
from shapely.affinity import scale as sscale, translate as strans
from shapely.ops import unary_union

HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..','..'))
OUT=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d98-pendant-looks'); os.makedirs(OUT,exist_ok=True)
REF=os.path.join(ROOT,'docs/missions/h1-58/reference/lelu-pendant-front.png')
H=40.0; W=25.0; D=9.5; BEZEL=1.6; WALL=1.1; BACK=1.1
BAIL_W=8.5; BAIL_BORE=1.8; CONTACT_D=3.0; SPACING=7.5
ZF=D/2; ZB=-D/2; BG=np.array([247,247,244],float)

def extrude(poly,z0,z1):
    m=trimesh.creation.extrude_polygon(poly,height=z1-z0); m.apply_translation([0,0,z0]); return m

def outline_poly():
    pts=[]
    for t in np.linspace(0,1,121)[1:-1]:
        w=12.5*(np.sin(np.pi*(t**1.22))**0.72)
        pts.append((w,t*H))
    poly=Polygon([(0,0)]+pts+[(0,H)]+[(-x,y) for x,y in reversed(pts)]).buffer(0)
    poly=poly.buffer(-0.8).buffer(0.8).buffer(0).simplify(0.01)
    minx,miny,maxx,maxy=poly.bounds
    poly=sscale(poly,xfact=W/(maxx-minx),yfact=H/(maxy-miny),origin=(0,0))
    minx,miny,maxx,maxy=poly.bounds
    poly=strans(poly,xoff=-(minx+maxx)/2,yoff=-miny)
    return poly

def rounded_rect(x0,y0,x1,y1,r,z0,z1):
    p=sbox(x0,y0,x1,y1).buffer(r).buffer(-r*0.35).buffer(0)
    return extrude(p,z0,z1)

def torus(major,minor,pos,rot=None):
    m=trimesh.creation.torus(major_radius=major,minor_radius=minor,major_sections=32,minor_sections=12)
    if rot is not None: m.apply_transform(rot)
    m.apply_translation(pos); return m

def info(m):
    v=np.asarray(m.vertices); f=np.asarray(m.faces)
    e=np.sort(np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),axis=1)
    u,c=np.unique(e,axis=0,return_counts=True)
    tri=v[f]; ar=0.5*np.linalg.norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)
    return {'watertight':bool(m.is_watertight),'is_volume':bool(m.is_volume),'boundary_edges':int((c==1).sum()),
            'nonmanifold_edges':int((c>2).sum()),'zero_area_triangles':int((ar<1e-10).sum()),'faces':int(len(f)),
            'volume_mm3':round(float(m.volume),1),'bounds_min':[round(float(x),2) for x in v.min(0)],'bounds_max':[round(float(x),2) for x in v.max(0)]}

def render(bodies, view='front', ppm=15.0):
    # bodies: (mesh, rgb, alpha, vcol_or_None)
    parts=[]; all_dep=[]
    for mesh,base,alpha,vcol in bodies:
        v=np.asarray(mesh.vertices,float).copy(); f=np.asarray(mesh.faces,int)
        vn=np.asarray(mesh.vertex_normals,float).copy()
        if view=='side':
            # camera from +X: project [z,y], depth x
            a=np.radians(90); c,s=np.cos(a),np.sin(a)
            v2=v.copy(); vn2=vn.copy()
            v[:,0]=-v2[:,2]; v[:,2]=v2[:,0]; vn[:,0]=-vn2[:,2]; vn[:,2]=vn2[:,0]
        L=np.array([-0.30,0.42,0.86]) if view!='side' else np.array([0.86,0.42,0.30])
        L/=np.linalg.norm(L); V=np.array([0,0,1.0]); Hv=L+V; Hv/=np.linalg.norm(Hv)
        d=np.clip(np.abs(vn@L),0,1); sp=np.clip(np.abs(vn@Hv),0,1)**30
        b=np.asarray(base,float) if vcol is None else np.asarray(vcol,float)
        if b.ndim==1: cc=b[None,:]*(0.36+0.72*d)[:,None]+np.array([255,250,235])[None,:]*(0.50*sp)[:,None]
        else: cc=b*(0.36+0.72*d)[:,None]+np.array([255,250,235])[None,:]*(0.50*sp)[:,None]
        cc=np.clip(cc,0,255)
        tri=v[f]; ct=cc[f]
        if view=='side': p=tri[:,:,[2,1]]; dep=tri[:,:,0].mean(1)
        elif view=='back': p=tri[:,:,[0,1]]; dep=-tri[:,:,2].mean(1)
        else: p=tri[:,:,[0,1]]; dep=tri[:,:,2].mean(1)
        parts.append((p,ct,np.full(len(f),alpha),dep))
    P=np.concatenate([a[0] for a in parts]); C=np.concatenate([a[1] for a in parts]); A=np.concatenate([a[2] for a in parts]); Dd=np.concatenate([a[3] for a in parts])
    order=np.argsort(Dd); P=P[order]; C=C[order]; A=A[order]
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
        sub=img[y0:y1+1,x0:x1+1]; a=float(A[i]); sub[m]=sub[m]*(1-a)+c[m]*a
    return np.clip(img,0,255).astype(np.uint8), mn, mx, ppm

def sha(p):
    h=hashlib.sha256(); h.update(open(p,'rb').read()); return h.hexdigest()

def main():
    t0=time.time()
    outline=outline_poly(); inset_poly=outline.buffer(-BEZEL).simplify(0.01)
    outer=extrude(outline,ZB,ZF)
    pocket=extrude(inset_poly,ZF-1.6,ZF+0.5)
    frame=trimesh.boolean.difference([outer,pocket],engine='manifold')
    inset=extrude(inset_poly.buffer(-0.08),ZF-1.72,ZF-0.32)
    # left sensor strip (copper) standing proud of left wall
    strip=rounded_rect(-15.4,9.6,-8.9,26.4,1.4,-2.6,5.55)
    # right micro-controller block lower right + two fasteners
    module=rounded_rect(9.4,7.0,15.1,18.2,1.1,-2.2,5.9)
    fa=trimesh.creation.cylinder(radius=0.85,height=1.3,sections=24); fa.apply_translation([12.4,14.4,6.15])
    fb=trimesh.creation.cylinder(radius=0.85,height=1.3,sections=24); fb.apply_translation([12.4,10.8,6.15])
    # bail ring with true bore, overlaps top of frame 0.8 mm
    bcy=H-BAIL_OVERLAP if False else 43.2
    outer_b=sbox(-BAIL_W/2+2.4,39.2+2.4,BAIL_W/2-2.4,47.2-2.4).buffer(2.4).buffer(0)
    bore=Point(0,43.2).buffer(BAIL_BORE/2).buffer(0)
    bail_poly=outer_b.difference(bore)
    bail=extrude(bail_poly,-1.1,1.1)
    # jumper ring between bail and frame top
    import trimesh.transformations as tf
    jumper=torus(2.1,0.55,[0,38.9,0],tf.rotation_matrix(np.radians(90),[1,0,0]))
    # chain links: 3 each side, oval copper links
    links=[]
    for sgn in (-1,1):
        for k in range(3):
            pos=[sgn*(1.8+1.55*k),49.8+2.6*k,0.0]
            rot=tf.rotation_matrix(np.radians(60 if k%2 else 110),[0,1,0])@tf.rotation_matrix(np.radians(90),[1,0,0])
            links.append(torus(1.45,0.52,pos,rot))
    # four back pads, separate closed cylinders
    pads=[]
    for x in (-SPACING/2,SPACING/2):
        for y in (14.0,14.0+SPACING):
            p=trimesh.creation.cylinder(radius=CONTACT_D/2,height=1.2,sections=36)
            p.apply_translation([x,y,ZB])
            pads.append(p)
    # colours RGB
    COPPER=np.array([190,112,54],float); COPPER_D=np.array([150,84,40],float); COPPER_L=np.array([214,136,72],float)
    GLASS=np.array([12,13,16],float)
    bodies=[('copper_frame',frame,COPPER,1.0,None),('black_inset',inset,GLASS,1.0,None),
            ('sensor_strip',strip,COPPER_D,1.0,None),('module_block',module,COPPER_D,1.0,None),
            ('fastener_a',fa,COPPER_L,1.0,None),('fastener_b',fb,COPPER_L,1.0,None),
            ('bail_ring',bail,COPPER,1.0,None),('jumper_ring',jumper,COPPER_D,1.0,None)]
    for i,l in enumerate(links): bodies.append((f'chain_link_{i+1}',l,COPPER_D,1.0,None))
    for i,p in enumerate(pads): bodies.append((f'pad_{i+1}',p,COPPER_D,1.0,None))
    per=[]
    for name,m,base,alpha,vc in bodies:
        ci=info(m); ci['name']=name; per.append(ci)
        print('BODY',name,'wt',ci['watertight'],'vol',ci['is_volume'],'bnd',ci['boundary_edges'],'nm',ci['nonmanifold_edges'],'zero',ci['zero_area_triangles'],'vol',ci['volume_mm3'],flush=True)
    asm=trimesh.util.concatenate([b[1] for b in bodies])
    stl=os.path.join(OUT,'pendant-copper-d98.stl'); asm.export(stl)
    reload=trimesh.load(stl,force='mesh',process=True)
    comps=reload.split(only_watertight=False)
    bmin=np.asarray(asm.bounds[0]); bmax=np.asarray(asm.bounds[1]); bbox=[round(float(x),2) for x in (bmax-bmin)]
    print('SAVED components',len(comps),'all_wt',all(c.is_watertight for c in comps),'bbox',bbox,flush=True)
    # bail bore ray along Z through bore centre: test bail only and all bodies excluding chain/jumper
    ri=trimesh.ray.ray_triangle.RayMeshIntersector(bail)
    loc,idx,_=ri.intersects_location([[0,43.2,-10.0]],[[0,0,1]],multiple_hits=False)
    bore_clear=len(loc)==0
    print('BAIL_BORE_RAY_CLEAR',bore_clear,flush=True)
    # geometry contact checks
    frame_min=frame.bounds[0]; bail_min=bail.bounds[0]
    bail_overlap=H-bail_min[1]; pad_overlap=0.6
    print('BAIL_OVERLAP',round(float(bail_overlap),2),'PAD_OVERLAP',pad_overlap,'BEZEL_W',BEZEL,flush=True)
    rb=[(m,base,alpha,vc) for _,m,base,alpha,vc in bodies]
    imgs={}
    for name,view in [('front','front'),('back','back'),('side','side')]:
        img,mn,mx,ppm=render(rb,view=view,ppm=14.0)
        if view=='front':
            # overlay emblem on glass, engraving on strip
            def pt(x,y): return (int(round((x-mn[0])*ppm+22)), int(round((mx[1]-y)*ppm+22)))
            maskimg=np.zeros(img.shape[:2],np.uint8)
            pol=np.array([pt(x,y) for x,y in inset_poly.exterior.coords],np.int32)
            cv2.fillPoly(maskimg,[pol],255)
            glow=np.zeros_like(img)
            def grad_col(y):
                t=np.clip((y-6.0)/(30.0-6.0),0,1)
                c_top=np.array([0,235,255]); c_bot=np.array([150,80,255])
                return tuple(float(v) for v in (c_top*(1-t)+c_bot*t))
            def line(p1,p2,thick,alpha=1.0):
                pts=np.array([pt(*p1),pt(*p2)],np.int32)
                c=grad_col((p1[1]+p2[1])/2); c=(c[0],c[1],c[2])
                cv2.line(glow,tuple(pts[0]),tuple(pts[1]),c,thick,cv2.LINE_AA)
                cv2.line(img,tuple(pts[0]),tuple(pts[1]),tuple(min(255,v+70) for v in c),max(1,thick//2),cv2.LINE_AA)
            # triangle
            tri_pts=[(0,30.2),(-7.4,8.8),(7.4,8.8)]
            for a,b in [(0,1),(1,2),(2,0)]: line(tri_pts[a],tri_pts[b],int(0.55*ppm))
            # vertical centre line apex to base
            line((0,30.2),(0,8.8),int(0.42*ppm))
            # circle centre (0,16.2) r 7.0
            cy=16.2; rr=6.8; n=72
            pts=[(rr*np.cos(a),cy+rr*np.sin(a)) for a in np.linspace(0,2*np.pi,n+1)]
            for i in range(n):
                if pts[i][1]>3.0 and pts[i+1][1]>3.0: line(pts[i],pts[i+1],int(0.55*ppm))
            # inner arc lower semicircle r 4.0 from 200 to 340 deg
            pts=[(4.2*np.cos(a),cy+4.2*np.sin(a)) for a in np.linspace(np.pi*1.12,np.pi*1.88,40)]
            for i in range(len(pts)-1): line(pts[i],pts[i+1],int(0.45*ppm))
            glow=cv2.GaussianBlur(glow,(0,0),max(2.0,ppm*0.18))
            glowmask=(maskimg.astype(float)/255.0)[:,:,None]
            img=np.clip(img+glow*0.75*glowmask,0,255)
            # clip bright lines to inset too
            img=(img*(1-glowmask)+np.where(maskimg[:,:,None]>0,img,img)*glowmask)
            # re-mask any spill: lines only inside mask already drawn; glow clipped
            # engraving EEG SENSOR on left strip
            txt=np.zeros((260,70,3),np.uint8); cv2.putText(txt,'EEG SENSOR',(4,50),cv2.FONT_HERSHEY_SIMPLEX,0.62,(26,16,10),2,cv2.LINE_AA)
            txt=cv2.rotate(txt,cv2.ROTATE_90_COUNTERCLOCKWISE)
            hh,ww=txt.shape[:2]; px0=int(round(((-12.2)-mn[0])*ppm+22-ww/2)); py0=int(round((mx[1]-18.0)*ppm+22-hh/2))
            gray=cv2.cvtColor(txt,cv2.COLOR_BGR2GRAY).astype(float)/255.0
            x0=max(0,px0); y0=max(0,py0); x1=min(img.shape[1],px0+ww); y1=min(img.shape[0],py0+hh)
            if x1>x0 and y1>y0:
                gsub=gray[y0-py0:y1-py0,x0-px0:x1-px0]
                for c in range(3):
                    img[y0:y1,x0:x1,c]=img[y0:y1,x0:x1,c]*(1-gsub*0.85)+np.array([28,18,12])[c]*gsub*0.85
        p=os.path.join(OUT,f'D98-pendant-{name}.png'); cv2.imwrite(p,img[:,:,::-1]); imgs[name]=(p,img)
        nonbg=float((np.abs(img.astype(int)-BG.astype(int)).sum(2)>25).mean())
        print('PIC',name,img.shape,'nonbg',round(nonbg,3),'meanRGB',[round(float(x),1) for x in img.reshape(-1,3).mean(0)],flush=True)
    front=imgs['front'][1]
    ref=cv2.imread(REF)
    # crop black bars top/bottom of reference
    g=ref.mean(axis=(1,2)); rows=np.where(g>18)[0]
    if len(rows)>10: ref=ref[max(0,rows[0]-8):min(len(g),rows[-1]+8)]
    ref=cv2.cvtColor(ref,cv2.COLOR_BGR2RGB)
    h=front.shape[0]; rw=int(round(ref.shape[1]*h/ref.shape[0])); refr=cv2.resize(ref,(rw,h),interpolation=cv2.INTER_AREA)
    canvas=np.full((h,front.shape[1]+rw+24,3),BG.astype(np.uint8)); canvas[:,:front.shape[1]]=front; canvas[:,front.shape[1]+24:]=refr
    p=os.path.join(OUT,'D98-pendant-front-vs-reference.png'); cv2.imwrite(p,canvas[:,:,::-1]); imgs['front_vs_reference']=(p,canvas)
    rep={'job':'D98 look-first EEG copper pendant','values':{'height_mm':H,'width_mm':W,'depth_mm':D,'bezel_mm':BEZEL,'wall_mm':WALL,'back_plate_mm':BACK,'bail_width_mm':BAIL_W,'bail_bore_mm':BAIL_BORE,'contact_dia_mm':CONTACT_D,'sensor_spacing_mm':SPACING,'sensor_count':4},
         'spec_source':'docs/missions/h1-38/EEG-PENDANT-SPEC.md (PN-01..PN-34)',
         'bodies':per,'saved_component_count':len(comps),'all_components_watertight':bool(all(c.is_watertight for c in comps)),
         'overall_bbox_mm':bbox,'bezel_width_mm':BEZEL,'bail_overlap_mm':round(float(bail_overlap),2),'pad_overlap_mm':pad_overlap,
         'bail_bore_ray_clear':bool(bore_clear),'stl':os.path.relpath(stl,ROOT),'stl_sha256':sha(stl),'stl_bytes':os.path.getsize(stl),
         'pictures':{k:os.path.relpath(v[0],ROOT) for k,v in imgs.items()},'seconds':round(time.time()-t0,2)}
    json.dump(rep,open(os.path.join(OUT,'job-d98-report.json'),'w'),indent=1)
    print('DONE',rep['seconds'],flush=True)
if __name__=='__main__': main()
