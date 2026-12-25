"""Photograph the same little town from exploration, dialogue and tactical cameras.
Blender -noaudio -b --factory-startup --python-exit-code 1 -P art/photograph.py -- [--draft] [--only walk talk board]
"""
from pathlib import Path
import argparse, sys, math, os, json
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
if not bpy.app.background:
    raise RuntimeError('Use art/render.sh in a separate background process to protect open Blender work.')
root=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(root/'art'))
from actors import actor
import street
ap=argparse.ArgumentParser()
ap.add_argument('--draft', action='store_true')
ap.add_argument('--save', action='store_true')
ap.add_argument('--only',nargs='+',default=['walk','talk','board','medals'])
args=ap.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
out=root/('draft' if args.draft else 'views')
out.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine='CYCLES'
s.cycles.samples=3 if args.draft else 10
s.cycles.use_denoising=True
s.cycles.max_bounces=3
s.cycles.diffuse_bounces=2
s.cycles.glossy_bounces=1
s.cycles.seed=724
s.cycles.sample_clamp_indirect=4
s.render.resolution_percentage=100
s.render.image_settings.file_format='PNG'
s.render.image_settings.color_mode='RGB'
s.world=bpy.data.worlds.new('Indigo dusk')
s.world.color=(.13,.24,.56)
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
s.view_settings.exposure=.12
s.render.film_transparent=False
def light(name,loc,aim,color,power,sz=3,kind='AREA'):
    data=bpy.data.lights.new(name,kind)
    data.energy=power
    if kind=='AREA': data.shape='DISK';data.size=sz
    if kind=='SUN':data.angle=.14
    data.color=color
    ob=bpy.data.objects.new(name,data)
    s.collection.objects.link(ob)
    ob.location=loc
    ob.rotation_euler=(Vector(aim)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    return ob
def cam(name,pos,look,width,eyes=None,ortho=False,dof=None):
    cd=bpy.data.cameras.new(name)
    c=bpy.data.objects.new(name,cd)
    s.collection.objects.link(c)
    s.camera=c
    c.location=pos
    d=Vector(look)-c.location
    c.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
    cd.sensor_fit='HORIZONTAL'
    if ortho:
        cd.type='ORTHO'
        cd.ortho_scale=width
    else:
        cd.lens=cd.sensor_width*d.length/width
    if dof:
        cd.dof.use_dof=True
        cd.dof.focus_distance=d.length-.19
        cd.dof.aperture_fstop=dof
    bpy.context.view_layer.update()
    if eyes:
        cd.shift_x=.5-eyes[0]
        cd.shift_y=(eyes[1]-.5)*s.render.resolution_y/s.render.resolution_x
    return c
def shot(fn,coords={}):
    bpy.context.view_layer.update()
    meta={}
    for name,loc in coords.items():
        v=world_to_camera_view(s,s.camera,Vector(loc))
        meta[name]=[round(v.x,6),round(1-v.y,6)]
    if meta: (out/(fn+'.json')).write_text(json.dumps(meta))
    print(fn,meta,flush=True)
    s.render.filepath=str(out/(fn+'.png'))
    bpy.ops.render.render(write_still=True)
def props(c):
    c.hide_render=True
    c.hide_set(True)
def dims(port):
    a,b=(396,880) if args.draft else (1080,2400)
    s.render.resolution_x,s.render.resolution_y=(a,b) if port else (b,a)
if 'medals' in args.only:
    s.render.resolution_x=s.render.resolution_y=360
    s.render.film_transparent=True
    s.render.image_settings.color_mode='RGBA'
    lights=[light('amber softbox',(-2,-2,3),(0,0,1),(1,.67,.38),175,2.3),
            light('icy softbox',(1.1,-2.2,2.1),(0,0,1),(.35,.66,1),63),
            light('sunset rim',(0,2.1,2.7),(0,0,1),(1,.5,.13),230,2)]
    for a,z,w in [('hero',1.446,1.03),('baker',1.458,1.05),('wolf',.86,1.48)]:
        ob=actor(a,0,0,.3 if a=='hero' else -.44)
        c=cam('Badge',(0,-5,z+.28),(0,0,z),w,ortho=True)
        shot(a)
        bpy.data.objects.remove(ob,do_unlink=True)
        bpy.data.objects.remove(c,do_unlink=True)
    s.render.film_transparent=False
    s.render.image_settings.color_mode='RGB'
    for o in lights:bpy.data.objects.remove(o,do_unlink=True)
if set(args.only)&{'walk','talk','board'}:
    street.build()
    for o in bpy.data.objects:
        if o.type=='LIGHT':o.data.energy*=.65
    s.view_settings.exposure=-.36
    print('Built street',len(bpy.data.objects),'objects',flush=True)
    light('Moonlight',(-3.7,6,8),(0,1,0),(.25,.55,1),1.58,kind='SUN')
    light('Indigo skylight',(-.7,-1.2,8),(0,1,0),(.19,.48,1),240,5)
    light('Last light',(0,8,9),(0,0,0),(1,.64,.43),610,5)
    hero=actor('hero',-.8,-1,2.55)
    baker=actor('baker',1.8,1.8,-.58)
    glow=light('Hero rim',(.9,-.4,3.2),(-.8,-1,1),(.56,.93,1),93,1.35)
    if 'walk' in args.only:
        for p in [True,False]:
            dims(p)
            c=cam('Street '+('portrait' if p else 'landscape'),(-2.9,-15.5,12.6),(0,.85,.76),7.9 if p else 17.95)
            shot('walk-'+('p' if p else 'l'),{'feet':(-.8,-1,.01),'head':(-.8,-1,1.87),'baker':(1.8,1.8,1.93),'bakerground':(1.8,1.8,0)})
            if not p and args.save:
                s.render.resolution_percentage=50
                bpy.ops.wm.save_as_mainfile(filepath=str(root/'Briarwick.blend'),compress=True)
                s.render.resolution_percentage=100
    if 'talk' in args.only:
        lights=[light('Lantern',(1,-.2,2.35),(1.8,1.8,1.45),(1,.63,.35),96,1.7),
                light('Arctic rim',(2.8,2.5,2.4),(1.8,1.8,1.48),(.47,.68,1),85,1.3)]
        for p in [True,False]:
            dims(p)
            cam('Conversation '+('portrait' if p else 'landscape'),(.57,-1.29,1.68),(1.8,1.8,1.53),1.24 if p else 3.6,(.5,.267) if p else (.247,.351),dof=1.08 if p else .45)
            shot('talk-'+('p' if p else 'l'))
        for o in lights:props(o)
    if 'board' in args.only:
        props(baker)
        hero.location=(-1,-2,0)
        hero.rotation_euler.z=2.86
        wolf=actor('wolf',1,0,-1.08)
        light('Wolf rim',(2,1,3.15),(1,0,.6),(.96,.52,.26),120,1.3)
        for p in [True,False]:
            dims(p)
            cam('Battle '+('portrait' if p else 'landscape'),(0,-5.5,15.2),(0,0,0),7.55 if p else 16.8,(.5,.461) if p else (.444,.478),ortho=True)
            shot('board-'+('p' if p else 'l'),{'origin':(0,0,0),'x':(1,0,0),'y':(0,1,0)})
            # Foreground alpha keeps ground overlays below each figurine.
            hidden=[o for o in s.objects if o.type=='MESH' and o not in {hero,wolf}]
            for o in hidden:o.visible_camera=False
            s.render.film_transparent=True
            s.render.image_settings.color_mode='RGBA'
            n=s.cycles.samples
            s.cycles.samples=3
            shot('pieces-'+('p' if p else 'l'))
            s.cycles.samples=n
            s.render.film_transparent=False
            s.render.image_settings.color_mode='RGB'
            for o in hidden:o.visible_camera=True
print('Views complete', flush=True)
sys.stdout.flush()
os._exit(0)
