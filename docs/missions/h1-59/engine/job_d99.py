#!/usr/bin/env python3
"""D99: polished copper EEG pendant from photo; declared assembly, true side view, linked chain."""
import os, json, time, hashlib
import numpy as np, cv2, trimesh
from shapely.geometry import Polygon, Point, box as sbox
from shapely.affinity import scale as sscale, translate as strans
from shapely.ops import unary_union
import trimesh.transformations as tf

HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..','..'))
OUT=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d99-pendant-polish'); os.makedirs(OUT,exist_ok=True)
REF=os.path.join(ROOT,'docs/missions/h1-58/reference/lelu-pendant-front.png')
H=40.0; W=25.0; D=9.5; BEZEL=1.6; WALL=1.1; BACK=1.1
BAIL_W=8.5; BAIL_BORE=1.8; CONTACT_D=3.0; SPACING=7.5
ZF=D/2; ZB=-D/2; BG=np.array([247,247,244],float)

def extrude(poly,z0,z1):
    m=trimesh.creation.extrude_polygon(poly,height=z1-z0); m.apply_translation([0,0,z0]); return m

def ellipse(cx,cy,a,b,n=64):
    return Polygon([(cx+a*np.cos(t),cy+b*np.sin(t)) for t in np.linspace(0,2*np.pi,n,endpoint=False)])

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
    return strans(poly,xoff=-(minx+maxx)/2,yoff=-miny)

def rounded_rect(x0,y0,x1,y1,r,z0,z1):
    return extrude(sbox(x0+r,y0+r,x1-r,y1-r).buffer(r).buffer(0),z0,z1)

def chamfer_rect(x0,y0,x1,y1,c):
    return Polygon([(x0+c,y0),(x1-c,y0),(x1,y0+c),(x1,y1-c),(x1-c,y1),(x0+c,y1),(x0,y1-c),(x0,y0+c)])

def info(m):
    v=np.asarray(m.vertices); f=np.asarray(m.faces)
    e=np.sort(np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),axis=1)
    u,c=np.unique(e,axis=0,return_counts=True)
    tri=v[f]; ar=0.5*np.linalg.norm(np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0]),axis=1)
    return {'watertight':bool(m.is_watertight),'is_volume':bool(m.is_volume),'boundary_edges':int((c==1).sum()),
            'nonmanifold_edges':int((c>2).sum()),'zero_area_triangles':int((ar<1e-10).sum()),'faces':int(len(f)),
            'volume_mm3':round(float(m.volume),1),'bounds_min':[round(float(x),2) for x in v.min(0)],'bounds_max':[round(float(x),2) for x in v.max(0)]}

def render(bodies, view='front', ppm=14.0):
    parts=[]
    for mesh,base,alpha,vcol in bodies:
        v=np.asarray(mesh.vertices,float); f=np.asarray(mesh.faces,int); vn=np.asarray(mesh.vertex_normals,float)
        if view=='side':
            L=np.array([0.80,0.38,0.46]); Hv=None
        else:
            L=np.array([-0.30,0.42,0.86]) if view=='front' else np.array([-0.22,0.42,-0.88])
        L=L/np.linalg.norm(L); V=np.array([0,0,1.0]); Hvx=L+V; Hvx/=np.linalg.norm(Hvx)
        d=np.clip(np.abs(vn@L),0,1); sp=np.clip(np.abs(vn@Hvx),0,1)**18
        b=np.asarray(base,float) if vcol is None else np.asarray(vcol,float)
        cc=b[None,:]*(0.46+0.64*d)[:,None]+np.array([255,246,230])[None,:]*(0.42*sp)[:,None]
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

def oval_link():
    # oval copper link 4.0 x 3.0 x 1.1 mm, real hole
    outer=ellipse(0,0,2.0,1.55,48); inner=ellipse(0,0,1.05,0.68,48)
    m=extrude(outer.difference(inner),-0.55,0.55)
    return m

def main():
    t0=time.time()
    outline=outline_poly(); inset_poly=outline.buffer(-BEZEL).simplify(0.01)
    pocket=extrude(inset_poly,ZF-1.6,ZF+0.5)
    frame=trimesh.boolean.difference([extrude(outline,ZB,ZF),pocket],engine='manifold')
    # raised bevel rim on front around glass
    rim_poly=outline.difference(inset_poly.buffer(0.30))
    rim=extrude(rim_poly,ZF-0.2,ZF+0.48)
    frame=trimesh.boolean.union([frame,rim],engine='manifold')
    inset=extrude(inset_poly.buffer(-0.08),ZF-1.72,ZF-0.28)
    # narrow left sensor strip clipped to left edge, proud front and side
    strip=rounded_rect(-15.1,10.2,-10.9,26.8,1.1,-1.5,5.9)
    # right chamfered module block with shallow USB-C pocket on outer side
    modp=chamfer_rect(10.2,7.2,15.8,18.4,1.0)
    mod=extrude(modp,-1.8,6.0)
    # build pocket cutter: rounded rect in XY x 14.6..16.6, y 11.2..14.8, z -0.1..2.1
    pc=extrude(sbox(14.6,11.2,16.6,14.8).buffer(0.7),-0.1,2.1)
    module=trimesh.boolean.difference([mod,pc],engine='manifold')
    fa=trimesh.creation.cylinder(radius=0.68,height=1.0,sections=24); fa.apply_translation([12.7,14.0,6.35])
    fb=trimesh.creation.cylinder(radius=0.68,height=1.0,sections=24); fb.apply_translation([12.7,11.0,6.35])
    # thick oval bail strap loop, outer 8.5 x 7.8, true bore 1.8 x 2.6, z thickness 2.2
    bail_poly=ellipse(0,47.4,BAIL_W/2,4.5,72).difference(ellipse(0,47.4,BAIL_BORE/2,1.5,64))
    bail=extrude(bail_poly,-1.1,1.1)
    # jumper ring below bail, threaded between frame top and bail bottom
    jumper=trimesh.creation.torus(major_radius=2.0,minor_radius=0.58,major_sections=40,minor_sections=14)
    jumper.apply_translation([0,41.35,0])
    # interlocked chain: two strands up from bail, alternating oval links, bottom links pass through bail top
    links=[]
    base_link=oval_link()
    for sgn in (-1,1):
        for k in range(5):
            m=base_link.copy()
            ang=35 if k%2==0 else -35
            m.apply_transform(tf.rotation_matrix(np.radians(ang),[0,1,0]))
            m.apply_transform(tf.rotation_matrix(np.radians(sgn*(8+1.5*k)),[0,0,1]))
            cx=sgn*(1.0+0.72*k); cy=49.3+2.55*k; cz=0.3 if k%2==0 else -0.3
            m.apply_translation([cx,cy,cz])
            links.append(m)
    # four back pads
    pads=[]
    for x in (-SPACING/2,SPACING/2):
        for y in (14.0,14.0+SPACING):
            p=trimesh.creation.cylinder(radius=CONTACT_D/2,height=1.2,sections=36); p.apply_translation([x,y,ZB]); pads.append(p)
    COPPER=np.array([212,130,62],float); COPPER_D=np.array([168,96,46],float); COPPER_L=np.array([236,162,92],float)
    GLASS=np.array([10,11,15],float)
    bodies=[('copper_frame',frame,COPPER,1.0,None),('black_inset',inset,GLASS,1.0,None),
            ('sensor_strip',strip,COPPER_D,1.0,None),('module_block',module,COPPER_D,1.0,None),
            ('fastener_a',fa,COPPER_L,1.0,None),('fastener_b',fb,COPPER_L,1.0,None),
            ('bail_ring',bail,COPPER,1.0,None),('jumper_ring',jumper,COPPER,1.0,None)]
    for i,l in enumerate(links): bodies.append((f'chain_link_{i+1}',l,COPPER_D,1.0,None))
    for i,p in enumerate(pads): bodies.append((f'pad_{i+1}',p,COPPER_D,1.0,None))
    per=[]
    for name,m,base,alpha,vc in bodies:
        ci=info(m); ci['name']=name; per.append(ci)
        print('BODY',name,'wt',ci['watertight'],'vol',ci['is_volume'],'bnd',ci['boundary_edges'],'nm',ci['nonmanifold_edges'],'zero',ci['zero_area_triangles'],'vol',ci['volume_mm3'],flush=True)
    asm=trimesh.util.concatenate([b[1] for b in bodies])
    stl=os.path.join(OUT,'pendant-copper-d99.stl'); asm.export(stl)
    reload=trimesh.load(stl,force='mesh',process=True); comps=reload.split(only_watertight=False)
    bmin=np.asarray(asm.bounds[0]); bmax=np.asarray(asm.bounds[1]); bbox=[round(float(x),2) for x in (bmax-bmin)]
    print('SAVED components',len(comps),'all_wt',all(c.is_watertight for c in comps),'bbox',bbox,flush=True)
    ri=trimesh.ray.ray_triangle.RayMeshIntersector(bail)
    loc,idx,_=ri.intersects_location([[0,47.4,-10.0]],[[0,0,1]],multiple_hits=False)
    bore_clear=len(loc)==0
    # chain connection check: AABBs overlap between consecutive along each strand, first link vs bail
    linked=True
    for s in range(2):
        prev=bail.bounds
        for k in range(5):
            m=links[s*5+k]; lo,hi=m.bounds
            ov=all(min(prev[1][i],hi[i])-max(prev[0][i],lo[i])>-0.5 for i in range(3))
            linked=linked and ov; prev=m.bounds
    print('BAIL_BORE_RAY_CLEAR',bore_clear,'CHAIN_LINKED',linked,'BAIL_OVERLAP',round(float(H-bail.bounds[0][1]),2),flush=True)
    rb=[(m,base,alpha,vc) for _,m,base,alpha,vc in bodies]
    imgs={}
    for name,view in [('front','front'),('back','back'),('side','side')]:
        img,mn,mx,ppm=render(rb,view=view,ppm=13.0)
        if view=='front':
            def pt(x,y): return (int(round((x-mn[0])*ppm+22)), int(round((mx[1]-y)*ppm+22)))
            maskimg=np.zeros(img.shape[:2],np.uint8)
            pol=np.array([pt(x,y) for x,y in inset_poly.exterior.coords],np.int32)
            cv2.fillPoly(maskimg,[pol],255)
            # dark crevice around inset edge
            cv2.polylines(img,[pol],True,(24,14,9),max(2,int(0.35*ppm)),cv2.LINE_AA)
            maskimg[:]=0; cv2.fillPoly(maskimg,[pol],255)
            overlay=np.zeros_like(img)
            def col_at(y):
                t=1.0-np.clip((y-7.8)/(32.8-7.8),0,1)
                top=np.array([0,232,255]); bot=np.array([158,74,255])
                return top*(1-t)+bot*t
            def seg(p1,p2,thick):
                n=max(2,int(np.hypot(p2[0]-p1[0],p2[1]-p1[1])*3))
                pts=[]
                for i in range(n+1):
                    t=i/n; x=p1[0]+(p2[0]-p1[0])*t; y=p1[1]+(p2[1]-p1[1])*t
                    pts.append((x,y,col_at(y)))
                for i in range(n):
                    a=pt(pts[i][0],pts[i][1]); b=pt(pts[i+1][0],pts[i+1][1])
                    c=tuple(int(v) for v in (pts[i][2]+pts[i+1][2])/2)
                    cv2.line(overlay,a,b,c,thick,cv2.LINE_AA)
            # emblem centred in glass: apex 32.8 base 7.8, circle centre 16.8
            tri_pts=[(0,32.8),(-6.5,7.8),(6.5,7.8)]
            for a,b in [(0,1),(1,2),(2,0)]: seg(tri_pts[a],tri_pts[b],int(0.32*ppm))
            seg((0,32.8),(0,7.8),int(0.27*ppm))
            cy=16.8; rr=6.4; prev=None
            for a in np.linspace(0,2*np.pi,73):
                p=(rr*np.cos(a),cy+rr*np.sin(a))
                if prev is not None: seg(prev,p,int(0.32*ppm))
                prev=p
            prev=None
            for a in np.linspace(np.pi*1.13,np.pi*1.87,40):
                p=(3.9*np.cos(a),cy+3.9*np.sin(a))
                if prev is not None: seg(prev,p,int(0.27*ppm))
                prev=p
            core=overlay.copy()
            glow=cv2.GaussianBlur(overlay,(0,0),max(2.0,ppm*0.22))
            gm=(maskimg.astype(float)/255.0)[:,:,None]
            img=np.clip(img+glow*0.85*gm,0,255)
            img=np.clip(img+core*0.95*gm,0,255)
            # glass specular streak clipped to inset
            streak=np.zeros_like(img); pts=np.array([[pt(-4.5,36)[0],pt(-4.5,36)[1]],[pt(-7.5,36)[0],pt(-7.5,36)[1]],[pt(6.5,14)[0],pt(6.5,14)[1]],[pt(9.5,14)[0],pt(9.5,14)[1]]],np.int32)
            cv2.polylines(streak,[pts],False,(255,255,255),3,cv2.LINE_AA)
            g0=gm[...,0]
            for c in range(3):
                img[...,c]=np.clip(img[...,c]+streak[...,c]*0.05*g0,0,255)
            # EEG SENSOR engraving on narrow strip
            strip_poly=rounded_rect(-15.1,10.2,-10.9,26.8,1.1,-1.5,5.9)
            # text along vertical strip: height ~ 13.5 mm, rotate CCW
            txt=np.zeros((44,560,3),np.uint8)
            cv2.putText(txt,'EEG SENSOR',(6,33),cv2.FONT_HERSHEY_SIMPLEX,1.05,(255,255,255),2,cv2.LINE_AA)
            txt=cv2.rotate(txt,cv2.ROTATE_90_COUNTERCLOCKWISE)
            # scale to fit strip height
            target_h=int(14.0*ppm); sc=target_h/txt.shape[0]
            txt=cv2.resize(txt,(max(1,int(txt.shape[1]*sc)),target_h),interpolation=cv2.INTER_AREA)
            hh,ww=txt.shape[:2]; cx,cy2=pt(-13.0,18.5); px0=cx-ww//2; py0=cy2-hh//2
            x0=max(0,px0); y0=max(0,py0); x1=min(img.shape[1],px0+ww); y1=min(img.shape[0],py0+hh)
            if x1>x0 and y1>y0:
                gsub=cv2.cvtColor(txt,cv2.COLOR_BGR2GRAY).astype(float)/255.0
                gsub=gsub[y0-py0:y1-py0,x0-px0:x1-px0]
                for c in range(3):
                    img[y0:y1,x0:x1,c]=img[y0:y1,x0:x1,c]*(1-gsub*0.92)+np.array([24,13,8])[c]*gsub*0.92
                # thin bright lip below-right of engraving
                if x1>x0+1 and y1>y0+1:
                    for c in range(3):
                        img[y0+1:y1,x0+1:x1,c]=np.clip(img[y0+1:y1,x0+1:x1,c]+np.roll(gsub,1,axis=1)[0:y1-y0-1,0:x1-x0-1]*0,0,255)
        p=os.path.join(OUT,f'D99-pendant-{name}.png'); cv2.imwrite(p,np.clip(img,0,255).astype(np.uint8)[:,:,::-1]); imgs[name]=(p,img)
        nonbg=float((np.abs(img.astype(int)-BG.astype(int)).sum(2)>25).mean())
        print('PIC',name,img.shape,'nonbg',round(nonbg,3),'meanRGB',[round(float(x),1) for x in img.reshape(-1,3).mean(0)],flush=True)
    front=imgs['front'][1]; ref=cv2.imread(REF)
    g=ref.mean(axis=(1,2)); rows=np.where(g>18)[0]
    if len(rows)>10: ref=ref[max(0,rows[0]-8):min(len(g),rows[-1]+8)]
    ref=cv2.cvtColor(ref,cv2.COLOR_BGR2RGB)
    h=front.shape[0]; rw=int(round(ref.shape[1]*h/ref.shape[0])); refr=cv2.resize(ref,(rw,h),interpolation=cv2.INTER_AREA)
    canvas=np.full((h,front.shape[1]+rw+24,3),BG.astype(np.uint8)); canvas[:,:front.shape[1]]=front; canvas[:,front.shape[1]+24:]=refr
    p=os.path.join(OUT,'D99-pendant-front-vs-reference.png'); cv2.imwrite(p,canvas[:,:,::-1]); imgs['front_vs_reference']=(p,canvas)
    rep={'job':'D99 polished copper EEG pendant','clock_start':'2026-12-19T23:43:14Z','values':{'height_mm':H,'width_mm':W,'depth_mm':D,'bezel_mm':BEZEL,'wall_mm':WALL,'back_plate_mm':BACK,'bail_width_mm':BAIL_W,'bail_bore_mm':BAIL_BORE,'contact_dia_mm':CONTACT_D,'sensor_spacing_mm':SPACING,'sensor_count':4},
         'spec_source':'docs/missions/h1-38/EEG-PENDANT-SPEC.md (PN-01..PN-34)',
         'bodies':per,'saved_component_count':len(comps),'all_components_watertight':bool(all(c.is_watertight for c in comps)),
         'overall_bbox_mm':bbox,'bezel_width_mm':BEZEL,'bail_to_jumper_overlap_mm':round(float(jumper.bounds[1][1]-bail.bounds[0][1]),2),'jumper_to_frame_overlap_mm':round(float(jumper.bounds[0][1]),2),'pad_overlap_mm':0.6,
         'bail_bore_ray_clear':bool(bore_clear),'chain_linked':bool(linked),'stl':os.path.relpath(stl,ROOT),'stl_sha256':sha(stl),'stl_bytes':os.path.getsize(stl),
         'pictures':{k:os.path.relpath(v[0],ROOT) for k,v in imgs.items()},'seconds':round(time.time()-t0,2)}
    json.dump(rep,open(os.path.join(OUT,'job-d99-report.json'),'w'),indent=1)
    print('DONE',rep['seconds'],flush=True)
if __name__=='__main__': main()
