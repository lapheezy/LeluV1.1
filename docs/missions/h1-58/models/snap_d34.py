import json,os,sys
import numpy as np,trimesh
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.abspath(os.path.join(HERE,'..','..','..','..')); sys.path.insert(0,HERE)
import build_vest_solid as B, build_whole_grid as W
mesh=trimesh.load(os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d34/shell-d34.stl'),force='mesh')
loops=json.load(open(os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d32/loops/loops-d25.json')))['loops']
profile=B.wrap_profile(); arc,th=B._wrap_arc_table()
rows=[]; allp=[]; owner=[]
for it in loops:
 p=np.asarray(it['pts'],float); p[:,0]=np.clip(p[:,0],0,980)
 xyz=W.map_full(p,profile,arc,th); allp.append(xyz); owner += [it['name']]*len(p)
flat=np.vstack(allp); cp,dist,_=trimesh.proximity.closest_point(mesh,flat)
k=0
for it in loops:
 n=len(it['pts']); d=dist[k:k+n]; k+=n
 rows.append({'name':it['name'],'points':n,'perimeter':it['sper'],'area':it['area'],'max_snap_mm':float(d.max()),'mean_snap_mm':float(d.mean())})
print('loops',len(rows),'max',max(r['max_snap_mm'] for r in rows))
for r in rows: print(f"{r['name']:22s} max={r['max_snap_mm']:.3f} mean={r['mean_snap_mm']:.3f}")
o=[r for r in rows if r['name']=='outline'][0]
# five worst outline points
idx=[i for i,n in enumerate(owner) if n=='outline']; dd=dist[idx]; order=np.argsort(dd)[-5:][::-1]
print('outline worst')
for j in order:
 i=idx[j]; print(float(dd[j]), float(flat[i,0]), float(flat[i,1]), float(flat[i,2]))
json.dump({'loops':rows,'max_snap_mm':max(r['max_snap_mm'] for r in rows),'outline_worst':[{'dist':float(dd[j]),'xyz':flat[idx[j]].tolist()} for j in order]},open(os.path.join(ROOT,'docs/missions/h1-59/evidence/step8d34/snap-d34.json'),'w'),indent=2)
