"""Deterministic Blender to WebGL export for the Briarwick controls demo.

Run: blender -noaudio -b --factory-startup --python-exit-code 1 -P game/export.py
Optional flags after '--' include --samples N and --preview /tmp/test.png.
The demo consumes a flat triangle list, position xyz in metres (+Z up) and
sRGB color bytes. Lighting stays on the desktop, never in a phone render loop.
"""
import os, sys, json, math, tempfile, argparse, time
from pathlib import Path
import bpy, numpy as np
from mathutils import Vector, Matrix
if not bpy.app.background:
    raise RuntimeError('Run this exporter from a separate Blender background process.')
base=Path(__file__).resolve().parent
sys.path.insert(0,str(base.parent/'art'))
import street
from actors import actor

ap=argparse.ArgumentParser()
ap.add_argument('--samples',type=int,default=64)
ap.add_argument('--preview',type=Path)
ap.add_argument('--portrait',action='store_true')
ap.add_argument('--talk',action='store_true')
ap.add_argument('--out',type=Path,default=base)
opt=ap.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
opt.out.mkdir(exist_ok=True,parents=True)
t=time.monotonic()
def status(*msg):
    print(f'{time.monotonic()-t:.1f}s',*msg,flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.max_bounces=3
sc.cycles.diffuse_bounces=2
sc.cycles.glossy_bounces=1
sc.cycles.seed=724
sc.cycles.sample_clamp_indirect=4
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGB'
sc.world=bpy.data.worlds.new('Indigo dusk')
sc.world.color=(.13,.24,.56)
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Medium High Contrast'
sc.view_settings.exposure=-.36
def light(name,loc,aim,color,power,sz=3,kind='AREA'):
    data=bpy.data.lights.new(name,kind)
    data.energy=power
    if kind=='AREA':data.shape='DISK';data.size=sz
    if kind=='SUN':data.angle=.14
    data.color=color
    ob=bpy.data.objects.new(name,data)
    sc.collection.objects.link(ob)
    ob.location=loc
    ob.rotation_euler=(Vector(aim)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    return ob

street.build()
world=[o for o in sc.objects if o.type=='MESH']
labels=['ground','house-bakery', *['house-'+str(i) for i in range(1,8)], 'gate-north','props','ground-south']
assert len(world)==len(labels) and 'bakehouse' in world[1].name and 'twin gate' in world[9].name
for o,label in zip(world,labels):o.name=label
# Close the opposite street end with a matching pair of towers. Keep the main
# road, gameplay dimensions and original camera view intact.
south=Matrix.Translation((0,-2.7,0)) @ Matrix.Rotation(math.pi,4,'Z')
gate=world[9].copy()
gate.data=world[9].data.copy()
gate.name='gate-south'
gate.data.transform(south)
sc.collection.objects.link(gate)
world.append(gate)
for o in list(sc.objects):
    if o.type=='LIGHT':
        o.data.energy*=.65
        if o.location.y>8.4 and abs(o.location.x)<3.05:
            dupe=o.copy()
            dupe.location=south@o.location
            sc.collection.objects.link(dupe)

light('Moonlight',(-3.7,6,8),(0,1,0),(.25,.55,1),1.58,kind='SUN')
light('Indigo skylight',(-.7,-1.2,8),(0,1,0),(.19,.48,1),240,5)
light('Last light',(0,8,9),(0,0,0),(1,.64,.43),610,5)
light('Hero rim',(.9,-.4,3.2),(-.8,-1,1),(.56,.93,1),93,1.35)

def partition(obj):
    """Subdivide large street-facing walls for the bake, preserving hard edges.

    A single four-corner swatch cannot capture light from a lamp half way up a
    wall. The corners may even be buried beneath the framing. Add a sparse grid
    only to broad plaster and masonry quads. Rendering needs no extra draw calls.
    """
    m=obj.data
    v=[q.co.copy() for q in m.vertices]
    faces=[]
    ids=[]
    for f in m.polygons:
        k=f.material_index
        c=f.center
        facing=-(f.normal.x*c.x+f.normal.y*c.y)
        if len(f.vertices)!=4 or f.area<1.55 or abs(f.normal.z)>.08 or abs(c.x)>9 or abs(c.y)>15 or facing<.3:
            faces.append(tuple(f.vertices))
            ids.append(k)
            continue
        a,b,d,e=[v[k] for k in f.vertices]
        scale=.46 if obj.name.startswith('gate-') else .68
        nx,ny=[math.ceil(length/scale) for length in ((b-a).length,(a-e).length)]
        start=len(v)
        for j in range(ny+1):
            for i in range(nx+1):
                v.append(a.lerp(b,i/nx).lerp(e.lerp(d,i/nx),j/ny))
                if i<nx and j<ny:
                    h=start+(nx+1)*j+i
                    faces.append((h,h+1,h+nx+2,h+nx+1))
                    ids.append(k)
    m.clear_geometry()
    m.from_pydata(v,[],faces)
    m.polygons.foreach_set('material_index',ids)
    m.update()
for o in world:
    if o.name.startswith(('gate-','house-')):
        partition(o)

def bake(objects,n):
    sc.cycles.samples=n
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:
        o.select_set(True)
        bpy.context.view_layer.objects.active=o
        cols=o.data.color_attributes
        cols.active_color=cols.new('light','FLOAT_COLOR','CORNER')
    bpy.ops.object.bake(type='COMBINED',target='VERTEX_COLORS',pass_filter={'DIRECT','INDIRECT','COLOR','DIFFUSE','EMIT'})

status('Bake empty street')
bake(world,opt.samples)
status('Bake figures separately')
figures=[actor('hero',-.8,-1,2.55),actor('baker',1.8,1.8,-.58),actor('wolf',1,0,-1.08)]
light('Lantern',(1,-.2,2.35),(1.8,1.8,1.45),(1,.63,.35),63,1.7)
light('Arctic rim',(2.8,2.5,2.4),(1.8,1.8,1.48),(.47,.68,1),85,1.3)
light('Wolf rim',(2,1,3.15),(1,0,.6),(.96,.52,.26),105,1.3)
light('Traveller key',(-1.2,1.1,2.5),(-.8,-1,1),(1,.74,.57),63,2.1)
bake(figures,opt.samples)
status('Preparing sRGB colors')

def read(data,attr,n,dtype=np.float32):
    out=np.empty(len(data)*n,dtype)
    data.foreach_get(attr,out)
    return out.reshape((-1,n))

def srgb(values):
    # Use the concept art color transform exactly, including contrast and exposure.
    # A packed swatch sheet avoids per-vertex Python lookups or external libraries.
    w=1024
    h=(len(values)+w-1)//w
    rgba=np.ones((h*w,4),np.float32)
    rgba[:len(values),:3]=values[:,:3]
    img=bpy.data.images.new('Vertex colors',width=w,height=h,float_buffer=True,alpha=True)
    img.pixels.foreach_set(rgba.ravel())
    img.update()
    with tempfile.TemporaryDirectory() as d:
        path=str(Path(d)/'swatches.png')
        sc.render.dither_intensity=0
        img.save_render(path,scene=sc)
        baked=bpy.data.images.load(path,check_existing=False)
        baked.colorspace_settings.name='Non-Color'
        baked.pixels.foreach_get(rgba.ravel())
        bpy.data.images.remove(baked)
    bpy.data.images.remove(img)
    return (np.clip(rgba[:len(values)],0,1)*255+.5).astype(np.uint8)

def process(o):
    m=o.data
    cols=read(m.color_attributes['light'].data,'color',4)[:,:3]
    corners=read(m.loops,'vertex_index',1,np.int32).ravel()
    pos=read(m.vertices,'co',3)[corners]
    counts=read(m.polygons,'loop_total',1,np.int32).ravel()
    polys=np.repeat(np.arange(len(counts)),counts)
    starts=read(m.polygons,'loop_start',1,np.int32).ravel()
    ids=read(m.polygons,'material_index',1,np.int32).ravel()[polys]
    albedo=np.array([list(mat.diffuse_color)[:3] for mat in m.materials])[ids]
    # Stabilize small facets and avoid a fully black silhouette at deeply occluded seams.
    face=np.add.reduceat(cols,starts,axis=0)/counts[:,None]
    w=.73 if o in figures else .73 if o.name.startswith('ground') else .45
    rgb=cols*(1-w)+face[polys]*w
    # A diffuse bake at mesh corners misses the soft reflections on the stone
    # and tends to sample the dark seams of the beams. Approximate the low-
    # frequency reflected light from the same warm and cool practical lights.
    normal=read(m.polygons,'normal',3)[polys]
    if o in figures:
        # A gentle fill keeps the face readable as the player moves and the
        # camera rotates. The body, trimmings and clothing retain hard facets.
        key=np.maximum(0,normal@np.array([.15,-.91,.32]))
        focus=np.exp(-((pos[:,2]-1.475)/.28)**2) if o.name!='wolf' else 0
        lift=key*(.34+.68*focus)
        rgb*=.55 if o.name=='baker' else 1.05
        rgb+=(np.array([.253,.196,.232])+lift[:,None]*np.array([1.01,.78,.55]))*albedo
        rgb+=.003+.015*lift[:,None]
    else:
        x,y,z=pos.T
        lane=np.exp(-np.maximum(0,np.abs(x)-3)*.42)
        reflected=np.zeros_like(pos)
        for src in sc.objects:
            if src.type!='LIGHT' or src.data.type!='POINT':continue
            delta=np.array(src.location)-pos
            dist2=np.sum(delta*delta,axis=1)+.65
            ndl=np.maximum(0,np.sum(delta*normal,axis=1)/np.sqrt(dist2))
            energy=src.data.energy*(.34+.66*ndl)/(4*math.pi**2*dist2)
            reflected+=np.array(src.data.color)*energy[:,None]
        if o.name.startswith('ground'):
            center=np.exp(-.144*((x-.72)**2+(y+1.66)**2))
            dusk=np.array([.016,.071,.159])+np.array([.206,.393,.524])*center[:,None]
            warmth=np.array([1.06,1.37,1.29])
            lane_lights=reflected*warmth
            rgb=rgb*1.1+albedo*(dusk+.62*lane_lights)
            rgb+=(.0007+np.maximum(0,normal[:,2:3])**2*.023)*(dusk+lane_lights*1.42)
            pools=np.zeros_like(x)
            for src in sc.objects:
                if src.type!='LIGHT' or src.data.type!='POINT' or src.data.color[0]<.8:continue
                u,v,h=src.location
                pools+=np.exp(-.42*((x-u*.94)**2+.69*(y-v+.51)**2))*(src.data.energy/135)
            rgb+=albedo*pools[:,None]*np.array([.54,.16,.012])
            rgb*=np.clip((12-y[:,None])*.4,.28,1)
        else:
            dusk=np.array([.061,.072,.101])*(.42+.58*lane[:,None])
            rgb=rgb*.85+albedo*(dusk+np.minimum(reflected,2.5)*(.43,.538,.428))
            rgb+=(.008+.008*np.maximum(0,normal[:,2:3]))*(dusk+np.minimum(reflected,2.5))
            rgb+=np.array([.005,.007,.011])*(.5+.5*normal[:,2:3])
            if o.name.startswith('gate-'):
                rgb+=np.array([.23,.106,.012])*np.exp(-.55*(z[:,None]-2.3)**2)*albedo
    return pos,rgb,ids

arrays=[process(o) for o in world+figures]
colors=srgb(np.concatenate([a[1] for a in arrays]))
assert np.all(colors[:,3]==255)
meshes=[]
lights=[]
light_groups=[]
binary=bytearray()
def pack(name,records):
    if not records.size:return
    p=records['xyz'].reshape(-1,3)
    bounds=list(map(float,np.r_[p.min(axis=0),p.max(axis=0)]))
    meshes.append(dict(name=name,first=len(binary)//16,count=len(p),bounds=bounds))
    binary.extend(records.tobytes())
for o,(pos,rgb,ids) in zip(world+figures,arrays):
    m=o.data
    rend=colors[:len(pos)]
    colors=colors[len(pos):]
    if opt.preview:
        att=m.color_attributes.new('preview','FLOAT_COLOR','CORNER')
        att.data.foreach_set('color',(rend.astype(np.float32)/255).ravel())
    # Isolate true luminaire positions from the warmer displaced point lights.
    for k,mat in enumerate(m.materials):
        if mat.name=='Lane / ffcd6b':
            # Each six-sided lantern glass uses two hexagons and six quads.
            for coords in pos[ids==k].reshape((-1,36,3)):
                lights.append([round(float(f),4) for f in coords.mean(0)])
                light_groups.append(o.name)
    tris=read(m.loop_triangles,'loops',3,np.int32)
    records=np.empty(len(pos),dtype=[('xyz','<f4',(3,)),('rgba','u1',(4,))])
    records['xyz']=pos
    records['rgba']=rend
    if o.name!='props':
        pack(o.name,records[tris])
    else:
        # Split the fir backdrop into separate screen-space occluders. Preserve
        # the lanterns and other low props when a foreground grove is hidden.
        wood=np.array([a.name in ('Lane / 13242a','Lane / 243735','Lane / 1c312e','Lane / 263e37','Lane / 273936') for a in m.materials])
        # Group complete trees by trunk center, never by individual triangles.
        # A crown consists of five faceted cones. Each has a centered apex and
        # ten skirt vertices. Its stem has eight vertices on each of two rings.
        verts=read(m.vertices,'co',3)
        corners=read(m.loops,'vertex_index',1,np.int32).ravel()
        points=verts.copy()
        is_tree=np.zeros(len(verts),bool)
        pine_ids=np.unique(corners[wood[ids]]).reshape(-1,11)
        stem_ids=np.flatnonzero(verts[:,2]<-.2).reshape(-1,8)
        stems=np.c_[stem_ids,stem_ids+8]
        for vert_ids,xy in ((pine_ids,verts[pine_ids[:,0]]),(stems,verts[stems].mean(axis=1))):
            points[vert_ids]=xy[:,None]
            is_tree[vert_ids]=True
        first=corners[tris[:,0]]
        x,y,z=points[first].T
        fir=is_tree[first]
        assert (is_tree[corners[tris]]==fir[:,None]).all()
        pack('props',records[tris[~fir]])
        for side,side_mask in [('east',x>=0),('west',x<0)]:
            for suffix,mask in [('south',y<-.6),('center',(y>=-.6)&(y<7.7)),('north',y>=7.7)]:
                pack(f'trees-{side}-{suffix}',records[tris[fir&side_mask&mask]])
assert len(binary)<10_000_000 and len(binary)%48==0
meta=dict(meshes=meshes,lights=lights,lightGroups=light_groups)
for filename,data in [('scene.bin',binary),('scene.json',(json.dumps(meta,indent=2)+'\n').encode())]:
    f=opt.out/filename
    temp=f.with_suffix('.part')
    temp.write_bytes(data)
    temp.replace(f)
status(len(binary),'bytes',len(meshes),'meshes',len(lights),'lanterns')
if opt.preview:
    # Validate the encoded colors as unlit interpolated corner attributes.
    mat=bpy.data.materials.new('Preview')
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    attr=nodes.new('ShaderNodeVertexColor')
    attr.layer_name='preview'
    em=nodes.new('ShaderNodeEmission')
    mat.node_tree.links.new(attr.outputs[0],em.inputs[0])
    mat.node_tree.links.new(em.outputs[0],nodes.get('Material Output').inputs[0])
    for o in world+figures:
        o.data.materials.clear()
        o.data.materials.append(mat)
    figures[-1].hide_render=True
    gate.hide_render=True
    sc.cycles.samples=12
    sc.cycles.max_bounces=0
    sc.cycles.use_denoising=False
    sc.view_settings.view_transform='Raw'
    sc.view_settings.look='None'
    sc.view_settings.exposure=0
    sc.render.resolution_x=900
    sc.render.resolution_y=405
    if opt.portrait:
        sc.render.resolution_x,sc.render.resolution_y=405,900
    cam=bpy.data.cameras.new('Camera')
    cam.sensor_fit='HORIZONTAL'
    ob=bpy.data.objects.new('Camera',cam)
    sc.collection.objects.link(ob)
    sc.camera=ob
    ob.location=(-2.9,-15.5,12.6)
    v=Vector((0,.85,.76))-ob.location
    ob.rotation_euler=v.to_track_quat('-Z','Y').to_euler()
    cam.lens=cam.sensor_width*v.length/(7.9 if opt.portrait else 17.95)
    if opt.talk:
        ob.location=(.57,-1.29,1.68)
        v=Vector((1.8,1.8,1.53))-ob.location
        ob.rotation_euler=v.to_track_quat('-Z','Y').to_euler()
        cam.lens=cam.sensor_width*v.length/(1.24 if opt.portrait else 3.6)
        cam.shift_x=.0 if opt.portrait else .253
        cam.shift_y=-.233/.45 if opt.portrait else -.149*.45
    sc.render.filepath=str(opt.preview)
    bpy.ops.render.render(write_still=True)
status('Done')
os._exit(0)
