#!/usr/bin/env python3
"""D97: organic strand-web gel vest + declared hardware, smooth translucent render."""
import os, json, time, hashlib
import numpy as np, cv2, trimesh, shapely
from shapely.geometry import Polygon, Point, LineString, box as sbox
from shapely.ops import unary_union

HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..','..'))
OUT=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d97-vest-web'); os.makedirs(OUT,exist_ok=True)
REF=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d64/ref/front-crop.png')
W=405.0; TOP=500.0; R=203.0; H_ROUND=7.2
BG=np.array([247,247,244],float)

def half_mirror(curves):
    out=[]
    for pts,r in curves:
        out.append((pts,r)); out.append(([(-x,y) for x,y in pts],r))
    return out

def web_mask():
    right=[
      ([(0,432),(40,443),(80,463),(122,481),(162,492),(195,486)],7.6),
      ([(196,360),(202,325),(198,280),(192,235),(188,190)],7.6),
      ([(0,182),(45,176),(90,168),(132,180),(166,196),(190,190)],7.6),
      ([(58,448),(50,405),(42,365),(50,320),(42,270),(50,220),(46,185)],6.4),
      ([(116,476),(110,435),(122,390),(112,345),(122,300),(112,250),(120,205),(114,172)],6.4),
      ([(166,486),(158,440),(170,395),(160,350),(168,305),(160,255),(166,205),(172,186)],6.1),
      ([(42,405),(82,416),(110,435)],5.8),
      ([(45,365),(85,378),(122,390)],5.8),
      ([(42,320),(88,330),(112,345)],5.8),
      ([(42,270),(88,280),(122,300)],5.8),
      ([(42,220),(88,230),(112,250)],5.8),
      ([(45,442),(84,455),(116,476)],5.6),
      ([(122,390),(154,402),(178,382),(196,360)],5.8),
      ([(160,350),(176,340),(194,326)],5.6),
      ([(160,305),(180,298),(199,286)],5.6),
      ([(160,255),(176,242),(191,236)],5.6),
      ([(166,205),(178,200),(188,190)],5.6),
      ([(0,405),(50,405)],5.8),
      ([(0,330),(42,320)],5.8),
      ([(0,270),(42,270)],5.8),
      ([(0,220),(50,220)],5.8),
    ]
    curves=[([(0,432),(0,380),(0,330),(0,270),(0,220),(0,182)],7.0)]+half_mirror(right)
    polys=[]
    for pts,r in curves:
        polys.append(LineString(pts).buffer(r,cap_style=1,join_style=1,quad_segs=8))
    # tapered teardrop drips hanging from hem (not straight capsules)
    drips=[(-184,80,20),(-150,132,19),(-114,68,22),(-78,112,18),(-42,60,20),(-8,102,18),(28,70,22),(64,124,19),(100,82,21),(136,56,19),(170,106,22),(188,72,18)]
    for x0,tip,w in drips:
        cs=[]
        wob=2.5*(1 if x0>=0 else -1)
        for t in np.linspace(0,1,9):
            y=192+(tip+9-192)*t
            xx=x0+wob*np.sin(np.pi*t)
            rr=(w*0.50)*(1-0.52*t)
            cs.append(Point(xx,y).buffer(rr,quad_segs=6))
        xt=x0
        cs.append(Point(xt,tip+8).buffer(w*0.47,quad_segs=8))
        cs.append(Point(xt,tip+2.5).buffer(w*0.24,quad_segs=8))
        polys.append(unary_union(cs))
    mask=unary_union(polys).buffer(1.2).buffer(-1.2).buffer(0)
    if mask.geom_type=='MultiPolygon': mask=max(mask.geoms,key=lambda g:g.area)
    minx,miny,maxx,maxy=mask.bounds
    # normalise width to 405, top to 500
    from shapely.affinity import scale, translate
    sx=W/(maxx-minx); mask=scale(mask,xfact=sx,yfact=1,origin=((minx+maxx)/2,0))
    minx,miny,maxx,maxy=mask.bounds
    mask=translate(mask,xoff=-(minx+maxx)/2,yoff=TOP-maxy)
    return mask,drips,sx

def gel_mesh(mask):
    # smooth closed extrusion of the strand-web mask, then bent around torso arc
    m=trimesh.creation.extrude_polygon(mask,height=14.0)
    m.apply_translation([0,0,-7.0])
    v=np.asarray(m.vertices,float).copy()
    th=(v[:,0]/(W/2))*(np.pi/2)
    v[:,0]=R*np.sin(th); v[:,2]=R*np.cos(th)-R+v[:,2]
    m.vertices=v
    return m

def hardware():
    # sternum module: rounded dark bar at front centre
    mod=trimesh.creation.extrude_polygon(sbox(-16,228,16,322).buffer(8).buffer(-2).buffer(8),height=15)
    mod.apply_translation([0,0,6.5])
    # chest discs: rounded closed cylinders with lime centre face colour, seated on web
    discs=[]
    for sgn in (-1,1):
        c=trimesh.creation.cylinder(radius=21.5,height=13,sections=48)
        # colour vertices: front cap centre lime glow, rim dark charcoal
        vv=np.asarray(c.vertices); col=np.tile(np.array([34,39,37],float),(len(vv),1))
        rad=np.sqrt(vv[:,0]**2+vv[:,1]**2); front=vv[:,2]>4.0
        glow=(rad<12.5)&front
        col[glow]=np.array([165,250,35],float)
        c.visual.vertex_colors=np.column_stack([col,np.full(len(vv),255)]).astype(np.uint8)
        x_in=112.0*sgn; th=(x_in/(W/2))*(np.pi/2); rad_pos=R+8.5
        import trimesh.transformations as tf
        T=tf.rotation_matrix(th,[0,1,0])
        c.apply_transform(T)
        c.apply_translation([rad_pos*np.sin(th),364.0,rad_pos*np.cos(th)-R])
        discs.append(c)
    return mod,discs

def vertex_colors(mesh, rgb, alpha):
    n=len(mesh.vertices)
    if 'visual' in mesh.__dict__ and getattr(mesh.visual,'vertex_colors',None) is not None and len(mesh.visual.vertex_colors)==n:
        arr=np.asarray(mesh.visual.vertex_colors)[:,:3].astype(float)
        # trimesh stores vertex colors RGBA; our values were RGB so exchange to RGB
        base=mesh.visual.vertex_colors
    return None

def render(bodies, view='front', ppm=2.2):
    # build triangles: bodies = (mesh, base_rgb, alpha, per_vertex_rgb_or_None)
    tris=[]; cols=[]; alphas=[]; depths=[]
    for mesh,base,alpha,vcol in bodies:
        v=np.asarray(mesh.vertices,float).copy(); f=np.asarray(mesh.faces,int)
        vn=np.asarray(mesh.vertex_normals,float).copy()
        if view=='three_quarter':
            a=np.radians(34); c,s=np.cos(a),np.sin(a)
            x=v[:,0]*c+v[:,2]*s; z=-v[:,0]*s+v[:,2]*c; v[:,0]=x; v[:,2]=z
            nx=vn[:,0]*c+vn[:,2]*s; nz=-vn[:,0]*s+vn[:,2]*c; vn[:,0]=nx; vn[:,2]=nz
            L=np.array([-0.28,0.38,0.92])
        elif view=='top':
            L=np.array([0.18,0.92,0.42])
        else:
            L=np.array([-0.28,0.38,0.92])
        L=L/np.linalg.norm(L)
        V=(np.array([0,0,1.0]) if view!='top' else np.array([0,1.0,0]))
        Hv=(L+V); Hv/=np.linalg.norm(Hv)
        d=np.clip(np.abs(vn@L),0,1)
        sp=np.clip(np.abs(vn@Hv),0,1)**26
        b=np.asarray(base,float) if vcol is None else np.asarray(vcol,float)
        if b.ndim==1:
            cc=b[None,:]*(0.40+0.66*d)[:,None]+np.array([255,255,235])[None,:]*(0.48*sp)[:,None]
        else:
            cc=b*(0.40+0.66*d)[:,None]+np.array([255,255,235])[None,:]*(0.48*sp)[:,None]
        cc=np.clip(cc,0,255)
        tri=v[f]; ct=cc[f]
        if view=='top':
            p=tri[:,:,[0,2]]; dep=tri[:,:,1].mean(1)
        else:
            p=tri[:,:,[0,1]]; dep=tri[:,:,2].mean(1)
        tris.append(p); cols.append(ct); depths.append(dep); alphas.append(np.full(len(f),alpha))
    p=np.concatenate(tris); cols=np.concatenate(cols); depth=np.concatenate(depths); alpha=np.concatenate(alphas)
    order=np.argsort(depth); p=p[order]; cols=cols[order]; alpha=alpha[order]
    mn=p.reshape(-1,2).min(0); mx=p.reshape(-1,2).max(0)
    Wp=int(np.ceil((mx[0]-mn[0])*ppm))+44; Hp=int(np.ceil((mx[1]-mn[1])*ppm))+44
    px=(p[:,:,0]-mn[0])*ppm+22; py=(mx[1]-p[:,:,1])*ppm+22
    img=np.tile(BG,(Hp,Wp,1)).astype(float)
    for i in range(len(p)):
        x0=int(np.floor(px[i].min())); x1=int(np.ceil(px[i].max())); y0=int(np.floor(py[i].min())); y1=int(np.ceil(py[i].max()))
        if x1<x0+1 or y1<y0+1: continue
        xs=np.arange(x0,x1+1); ys=np.arange(y0,y1+1)
        X,Y=np.meshgrid(xs,ys)
        ax,ay=px[i,0],py[i,0]; bx,by=px[i,1],py[i,1]; cx,cy=px[i,2],py[i,2]
        den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
        if abs(den)<1e-9: continue
        w0=((by-cy)*(X-cx)+(cx-bx)*(Y-cy))/den
        w1=((cy-ay)*(X-cx)+(ax-cx)*(Y-cy))/den
        w2=1-w0-w1
        mask=(w0>=-1e-4)&(w1>=-1e-4)&(w2>=-1e-4)
        if not mask.any(): continue
        c=w0[:,:,None]*cols[i,0][None,None,:]+w1[:,:,None]*cols[i,1][None,None,:]+w2[:,:,None]*cols[i,2][None,None,:]
        a=float(alpha[i])
        sub=img[y0:y1+1,x0:x1+1,::1]
        sub[mask]=sub[mask]*(1-a)+c[mask]*a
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
    for name,fn in [('web',web_mask),('mesh',None)]: pass
    mask,drips,sx=web_mask()
    gel=gel_mesh(mask)
    mod,discs=hardware()
    # vertex colours for hardware
    def vcol_disc(m):
        vv=np.asarray(m.vertices); col=np.tile(np.array([34,39,37],float),(len(vv),1))
        # glow on front cap vertices: distance to disc axis (local radial normal) approx by brightness of normals and radial distance from disc centre
        return col
    disc_cols=[]
    for d in discs:
        vv=np.asarray(d.vertices); col=np.tile(np.array([34,39,37],float),(len(vv),1))
        # use original visual colours transformed (trimesh stores them in visual)
        try:
            vc=np.asarray(d.visual.vertex_colors)[:,:3].astype(float)
            if len(vc)==len(vv):
                # we wrote RGB into RGBA; trimesh may store RGBA as given -> rgb is first three = our RGB
                col=vc
        except Exception: pass
        disc_cols.append(col)
    mod_col=np.tile(np.array([32,37,35],float),(len(mod.vertices),1))
    bodies=[('gel_web',gel,np.array([160,222,28],float),0.86,None),
            ('sternum_module',mod,np.array([32,37,35],float),1.0,mod_col),
            ('chest_disc_left',discs[0],np.array([34,39,37],float),1.0,disc_cols[0]),
            ('chest_disc_right',discs[1],np.array([34,39,37],float),1.0,disc_cols[1])]
    per=[]
    for name,m,base,alpha,vc in bodies:
        ci=info(m); ci['name']=name; per.append(ci)
        print('BODY',name,'wt',ci['watertight'],'vol',ci['is_volume'],'bnd',ci['boundary_edges'],'nm',ci['nonmanifold_edges'],'zero',ci['zero_area_triangles'],'faces',ci['faces'],'vol',ci['volume_mm3'],flush=True)
    asm=trimesh.util.concatenate([b[1] for b in bodies])
    stl=os.path.join(OUT,'vest-web-d97.stl'); asm.export(stl)
    reload=trimesh.load(stl,force='mesh',process=True)
    comps=reload.split(only_watertight=False)
    bmin=np.asarray(asm.bounds[0]); bmax=np.asarray(asm.bounds[1]); bbox=[round(float(x),2) for x in (bmax-bmin)]
    print('SAVED components',len(comps),'all_wt',all(c.is_watertight for c in comps),'bbox',bbox,'mask_holes',len(mask.interiors),flush=True)
    rb=[(m,base,alpha,vc) for _,m,base,alpha,vc in bodies]
    imgs={}
    for name,view in [('front','front'),('three-quarter','three_quarter'),('top','top')]:
        img=render(rb,view=view,ppm=2.2)
        p=os.path.join(OUT,f'D97-vest-{name}.png'); cv2.imwrite(p,img[:,:,::-1]); imgs[name]=(p,img)
        nonbg=float((np.abs(img.astype(int)-BG.astype(int)).sum(2)>25).mean())
        print('PIC',name,img.shape,'nonbg',round(nonbg,3),'meanRGB',[round(float(x),1) for x in img.reshape(-1,3).mean(0)],flush=True)
    front=imgs['front'][1]; ref=cv2.cvtColor(cv2.imread(REF),cv2.COLOR_BGR2RGB)
    h=front.shape[0]; rw=int(round(ref.shape[1]*h/ref.shape[0])); refr=cv2.resize(ref,(rw,h),interpolation=cv2.INTER_AREA)
    canvas=np.full((h,front.shape[1]+rw+24,3),BG.astype(np.uint8))
    canvas[:,:front.shape[1]]=front; canvas[:,front.shape[1]+24:]=refr
    p=os.path.join(OUT,'D97-vest-front-vs-reference.png'); cv2.imwrite(p,canvas[:,:,::-1]); imgs['front_vs_reference']=(p,canvas)
    rep={'job':'D97 organic strand-web slime vest with declared hardware','clock_start':'2026-12-19T23:15:00Z',
         'geometry':{'type':'declared assembly: gel web + sternum module + 2 chest discs','width_mm':W,'top_mm':TOP,'gel_round_radius_mm':H_ROUND,'shell_arc_deg':180,'drip_count':len(drips),'mask_holes':len(mask.interiors)},
         'bodies':per,'saved_component_count':len(comps),'all_components_watertight':bool(all(c.is_watertight for c in comps)),
         'overall_bbox_mm':bbox,'stl':os.path.relpath(stl,ROOT),'stl_sha256':sha(stl),'stl_bytes':os.path.getsize(stl),
         'pictures':{k:os.path.relpath(v[0],ROOT) for k,v in imgs.items()},'seconds':round(time.time()-t0,2)}
    json.dump(rep,open(os.path.join(OUT,'job-d97-report.json'),'w'),indent=1)
    print('DONE',rep['seconds'],flush=True)
if __name__=='__main__': main()
