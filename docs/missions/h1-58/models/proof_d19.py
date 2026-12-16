#!/usr/bin/env python3
"""D19 proof: disc distances behind opening planes and bead volumes by group."""
import json, os, numpy as np, trimesh
HERE=os.path.dirname(os.path.abspath(__file__))
ROOT=os.path.abspath(os.path.join(HERE,'..','..','..','..'))
BASE=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d18')
OUT=os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d19/proof')
os.makedirs(OUT,exist_ok=True)
shell=trimesh.load(os.path.join(BASE,'shell/vest-whole-grid-d18.stl'),force='mesh')
data=json.load(open(os.path.join(BASE,'shell/loops.json')))
loops=data['loops']
verts=shell.vertices
fc=shell.triangles_center
fn=shell.face_normals
# disc proof for each back opening loop
disc={}
for lp in loops:
    if lp.get('kind')!='back_opening': continue
    idx=np.array(lp['vertex_indices'],int)
    p=verts[idx]
    c=p.mean(axis=0)
    # plane normal via SVD, smallest singular vector
    u,s,vt=np.linalg.svd(p-c, full_matrices=False)
    n=vt[-1]
    # orient not needed; absolute distance
    ax=vt[0]; ay=vt[1]
    q=np.column_stack([(p-c)@ax,(p-c)@ay])
    a=max(abs(q[:,0]).max(),1e-6); b=max(abs(q[:,1]).max(),1e-6)
    rel=fc-c
    dist=np.abs(rel@n)
    qf=np.column_stack([rel@ax,rel@ay])
    inside=((qf[:,0]/a)**2+(qf[:,1]/b)**2)<=1.02
    parallel=np.abs(fn@n)>=np.cos(np.deg2rad(5.0))
    inside=inside & parallel
    near=inside & (dist<=5.0)
    far=inside & (dist>5.0)
    disc[lp['name']]={
      'loop_vertices':int(len(idx)),
      'plane_centre_xyz':[round(float(v),3) for v in c],
      'faces_inside_ellipse':int(inside.sum()),
      'faces_within_5mm_real_sheet':int(near.sum()),
      'faces_more_than_5mm_far_wall':int(far.sum()),
      'min_distance_mm':round(float(dist[inside].min()),3) if inside.any() else None,
      'max_distance_mm':round(float(dist[inside].max()),3) if inside.any() else None,
      'near_distances_mm':[round(float(v),3) for v in np.sort(dist[near])],
      'far_distance_examples_mm':[round(float(v),3) for v in dist[far][:5]],
      'all_candidate_distances_mm':[round(float(v),3) for v in np.sort(dist[inside])],
    }
# bead volumes by group
beads=trimesh.load(os.path.join(BASE,'beads/bead-set-d18.stl'),force='mesh')
parts=beads.split(only_watertight=False)
from scipy.spatial import cKDTree
bead_loops=[lp for lp in loops if lp.get('kind') in ('back_opening','front_bay','shoulder','outline')]
loop_trees=[cKDTree(verts[np.array(lp['vertex_indices'],int)]) for lp in bead_loops]
rows=[]
for p in parts:
    pv=p.vertices
    # match the tube whose vertices are closest to a loop's stored vertices
    best=None; bd=1e18
    for lp,tree in zip(bead_loops,loop_trees):
        d=float(np.mean(tree.query(pv)[0]))
        if d<bd: bd=d; best=lp
    rows.append({'name':best['name'],'kind':best['kind'],'volume_mm3':round(float(abs(p.volume)),3),'watertight':bool(p.is_watertight),'loop_match_mm':round(bd,4)})
groups={}
for r in rows:
    groups.setdefault(r['kind'],[]).append(r['volume_mm3'])
summary={}
flags=[]
for k,vals in groups.items():
    mn=float(min(vals)); mx=float(max(vals)); mean=float(np.mean(vals))
    summary[k]={'count':len(vals),'min':round(mn,3),'max':round(mx,3),'mean':round(mean,3)}
    if len(vals)>1:
        for v in vals:
            if abs(v-mean)/mean>0.20:
                flags.append({'kind':k,'volume_mm3':round(v,3),'mean':round(mean,3)})
out={'shell':os.path.join(BASE,'shell/vest-whole-grid-d18.stl'),
     'disc_proof':disc,
     'bead_volumes':{'total':len(rows),'groups':summary,'flagged_over_20pct_from_group_mean':flags,'note':'outline bead, expected large; one bead per outline loop','rows':rows}}
json.dump(out,open(os.path.join(OUT,'proof-d19.json'),'w'),indent=2)
print(json.dumps(out['bead_volumes']['groups'],indent=2))
print('flags',flags)
for k,v in disc.items():
    print(k,v['faces_inside_ellipse'],v['faces_within_5mm_real_sheet'],v['faces_more_than_5mm_far_wall'],v['min_distance_mm'],v['max_distance_mm'])
