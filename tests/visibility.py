import json,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree as BV
scene=json.load(open('draft/visibility.json'))
meshes={}
raw=np.fromfile('draft/visibility.bin',dtype='<f4').reshape(-1,4)
for mesh in scene['sets']:
 name=mesh['name']
 if name in ['hero','wolf','baker','ground','ground-south']:continue
 g=raw[mesh['first']:mesh['first']+mesh['count'],:3]
 meshes[name]=BV.FromPolygons(g.tolist(),np.arange(len(g)).reshape(-1,3).tolist(),all_triangles=True)
errors={}
n=0
for eye,target,pitch,i,hidden in scene['rays']:
 for x,y in [target,(1.8,1.8)]:
  for h in (.27,.87,1.48,1.73):
   n+=1
   o=Vector((x,y,h));v=Vector(eye)-o
   for name,m in meshes.items():
    if name in hidden: continue
    pos,_,_,dist=m.ray_cast(o,v.normalized(),v.length)
    if not pos:continue
    errors.setdefault(name,[]).append((x,y,pitch,i,h))
print('Checked',n,'camera-to-actor rays',flush=True)
for k,rows in errors.items():print(k,len(rows),rows[:20],flush=True)
assert not errors, "An obstruction remains on a camera-to-character line"
