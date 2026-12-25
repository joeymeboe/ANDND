"""Seeded, independent Blender set for the Bell Lane interface study.
Call build() in the current scene. Units are metres. The middle 6.2 m of road
from y = -5.5 to 6 remains clear for a tactical board.
"""
import bpy
from math import pi, cos, sin, atan2, sqrt
from mathutils import Vector
from random import Random
from collections import defaultdict

def build():
    rng = Random(72558)
    pick, rr = rng.choice, rng.uniform
    mats, verts, faces = {}, defaultdict(list), defaultdict(list)
    def mat(h, power=0, rough=.79):
        key=(h,power,rough)
        if key in mats: return mats[key]
        color=tuple((int(h[i:i+2],16)/255)**2.2 for i in (0,2,4))
        m=bpy.data.materials.new('Lane / '+h)
        m.diffuse_color=(*color,1)
        m.use_nodes=True
        inputs=m.node_tree.nodes.get('Principled BSDF').inputs
        inputs['Base Color'].default_value=(*color,1)
        inputs['Roughness'].default_value=rough
        if power:
            inputs['Emission Color'].default_value=(*color,1)
            inputs['Emission Strength'].default_value=power
        mats[key]=m
        return m
    def pal(s,rough=.79): return [mat(x,0,rough) for x in s.split()]
    stake,wood,oak,rim,black,brass,plaster,bone=pal('321e1a 4d3024 78482c a66a3c 222738 b28045 d2b38e f3cf9b')
    slates=pal('303848 364352 454f5f 465366 354254 525d6f 3f4a57 3c4653',.56)
    shingles=pal('453f48 5e4d53 4b454b 45404b 564f58 58505b 51474b',.59)
    rocks=pal('807773 6b696a 77716d 969084 615e5e 57555c')
    stones=pal('5d6167 676569 5b5c62 70717a 636669 615e5d 6c6968 707378 595b61 666368',.48)
    brick=pal('793d31 864933 984835 663f38 98604f')
    leaves=pal('cf7532 9d4621 af4b2d b79737 73351d')
    greenery=pal('36433c 38463a 3d4e38 55603c 6e7342')
    pine=pal('13242a 243735 1c312e 263e37 273936')
    red,linen,lightred=pal('a4292e efcd96 c24437')
    fire,glass,honey=mat('ffab42',6),mat('ff8b25',2.1),mat('ffcd6b',9)
    def poly(m,p,f):
        i=len(verts[m])
        verts[m].extend(p)
        faces[m].extend(tuple(i+j for j in row) for row in f)
    def finish(name):
        v,f,ids=[],[],[]
        for k,m in enumerate(verts):
            i=len(v)
            ids.extend([k]*len(faces[m]))
            v.extend(verts[m])
            f.extend(tuple(i+j for j in r) for r in faces[m])
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(v,[],f)
        for m in verts: mesh.materials.append(m)
        mesh.polygons.foreach_set('material_index',ids)
        mesh.update()
        ob=bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(ob)
        verts.clear()
        faces.clear()
    def frame(x=0,y=0,a=0,z=0):
        c,s=cos(a),sin(a)
        def point(X,Y,Z): return Vector((x+X*c-Y*s,y+X*s+Y*c,z+Z))
        return point
    P=frame()
    def prism(m,a,b):
        n=len(a)
        poly(m,a+b,[tuple(reversed(range(n))),tuple(range(n,2*n))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)])
    def box(m,x,y,z,w,d,h,F=P):
        p=[F(x+w*i/2,y+d*j/2,z-h/2) for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))]
        dz=Vector((0,0,h))
        prism(m,p,[q+dz for q in p])
    def rod(m,a,b,r,t=None,n=8,square=False):
        a,b=Vector(a),Vector(b)
        if t is None:t=r
        z=(b-a).normalized()
        v=Vector((0,0,1)) if abs(z.z)<.99 else Vector((0,1,0))
        u=z.cross(v).normalized()
        v=z.cross(u)
        dirs=[u*cos(i*2*pi/n)+v*sin(i*2*pi/n) for i in range(n)] if not square else [u+v,v-u,-u-v,u-v]
        prism(m,[a+p*r for p in dirs],[b+p*t for p in dirs])
    def beam(m,a,b,w): rod(m,a,b,w*.5,square=True)
    def post(m,x,y,z,z2,r,t=None,n=8,F=P):
        rod(m,F(x,y,z),F(x,y,z2),r,t,n)
    def lamp(p,power=140,size=.46):
        l=bpy.data.lights.new('Apricot flame','POINT')
        l.energy=power
        l.color=(1,.33,.075)
        l.shadow_soft_size=size
        ob=bpy.data.objects.new(l.name,l)
        bpy.context.collection.objects.link(ob)
        ob.location=p
    def lantern(F,x,y,z,w=.2):
        post(black,x,y,z-.34,z-.24,.055,w,6,F)
        post(black,x,y,z-.24,z-.19,w,w,6,F)
        post(honey,x,y,z-.19,z+.19,w*.7,w*.94,6,F)
        post(black,x,y,z+.19,z+.24,w*1.23,w*1.23,6,F)
        post(black,x,y,z+.24,z+.43,w*1.26,.041,6,F)
        post(brass,x,y,z+.43,z+.5,.055,.025,6,F)
        for j in range(6):
            a=j*pi/3
            beam(black,F(x+w*.71*cos(a),y+w*.71*sin(a),z-.19),F(x+w*.96*cos(a),y+w*.96*sin(a),z+.2),.024)
    def streetlamp(x,y,a,power=180):
        F=frame(x,y,a)
        post(pick(rocks),0,0,0,.32,.22,.17,8,F)
        post(black,0,0,.25,3.36,.091,.052,8,F)
        for z,r in ((.3,.16),(.47,.115),(.68,.106),(2.78,.108),(3.2,.117),(3.33,.09)):
            post(brass if z==.68 else black,0,0,z,z+.08,r,r*.94,8,F)
        post(black,0,0,3.41,3.68,.087,.004,6,F)
        beam(black,F(-.21,0,3.24),F(.96,0,3.24),.082)
        beam(black,F(0,0,2.79),F(.45,0,3.24),.066)
        beam(black,F(.79,0,3.24),F(.79,0,2.99),.04)
        lantern(F,.79,0,2.52,.235)
        lamp(F(1.06,-.27,2.22),power,.54)
    def paver(x,y,w,d,z,h,m):
        # Clipped corners and a raised, subtly slanted wet face catch raking light.
        k=rr(.022,.047)
        points=[(-w+k,-d),(w-k,-d),(w,-d+k),(w,d-k),(w-k,d),(-w+k,d),(-w,d-k),(-w,-d+k)]
        a=rr(-.054,.054)
        p=[(x+u-a*v,y+v+a*u,z) for u,v in points]
        q=[(x+u*.91-a*v,y+v*.86+a*u,z+h+.01*u) for u,v in points]
        poly(m,p+q,[tuple(range(8,16))]+[(i,(i+1)%8,8+(i+1)%8,8+i) for i in range(8)])
    box(mat('38373a'),0,1,-.155,29,42,.27)
    for row in range(-47,61):
        x=-4.3+rr(-.38,0)
        y=row*.272
        while x<4.3:
            w=rr(.31,.57)
            paver(x+w/2,y,w*.5-.002,.135,-.024,rr(.022,.041),pick(stones))
            x+=w
    for side in (-1,1):
        box(rocks[-1],side*6,0,.002,5.4,29,.14)
        for j in range(-19,22):
            y=j*.69
            paver(side*3.32,y,.15,.343,.023,.111,pick(rocks))
            for i in range(3):
                paver(side*(3.825+i*.713),y,.355,.34,.06,rr(.062,.078),pick(rocks))
    for j in range(670):
        y=rr(-11,14)
        x=pick((-1,1))*(3.16-3.04*rng.random()**3.8)
        a=rr(0,2*pi)
        F=frame(x,y,a,.14 if abs(x)>3.16 else .02)
        h=rr(.026,.084)
        poly(pick(leaves),[F(h,0,0),F(0,.5*h,.01),F(-h,0,.023),F(-h*.52,-h*.46,.018)],[(0,1,2),(0,2,3)])
    finish('Lane • paving and autumn leaves')

    def barrel(x,y,r=.4):
        F=frame(x,y,rr(-.3,.3),.13)
        for j in range(14):
            a,b=2*pi*j/14,2*pi*(j+1)/14
            p=[F(cos(t)*r*k,sin(t)*r*k,z*r) for k,z in ((.86,0),(1,1.18),(.86,2.42)) for t in (a,b)]
            poly(pick((oak,wood,rim)),p,[(0,1,3,2),(2,3,5,4)])
        for h,k in ((.19,.91),(.65,.97),(1.74,.98),(2.23,.91)):
            post(black,0,0,h*r,(h+.135)*r,k*r,k*r,14,F)
        post(wood,0,0,2.34*r,2.4*r,.86*r,.86*r,14,F)
        for j in range(-2,3):
            box(oak if j%2 else rim,r*j*.297,0,2.411*r,.28*r,(1.44-abs(j)*.24)*r,.013,F)
    def crate(x,y,z,w,a):
        F=frame(x,y,a,z)
        box(wood,0,0,w/2,w*.92,w*.92,w,F)
        for s in (-1,1):
            for j in range(5):
                box(pick((oak,wood)),s*w*.46,(j-2)*.186*w,w*.499,w*.034,w*.178,w*.92,F)
                box(pick((oak,wood)),(j-2)*.186*w,s*w*.46,w*.499,w*.178,w*.034,w*.92,F)
            for j in (-1,1):
                box(rim,s*w*.456,j*w*.454,w*.5,w*.092,w*.092,w,F)
                box(oak,s*w*.45,0,w*(.5+j*.45),w*.11,w,w*.105,F)
                box(oak,0,s*w*.45,w*(.5+j*.45),w,w*.11,w*.105,F)
            beam(rim,F(s*w*.485,-w*.43,.07*w),F(s*w*.485,w*.43,.92*w),w*.069)
            beam(rim,F(-w*.43,s*w*.485,.07*w),F(w*.43,s*w*.485,.92*w),w*.069)
            beam(oak,F(-w*.45,s*w*.42,w),F(w*.45,-s*w*.42,w),w*.08)
    def tuft(x,y,z=.12,s=.9):
        for j in range(22):
            a=rr(0,2*pi)
            F=frame(x+rr(-.18,.18),y+rr(-.22,.22),a,z)
            h=rr(.2,.62)*s
            poly(pick(greenery),[F(-.036,0,0),F(.036,0,0),F(.035,.29*h,.57*h),F(-.045,.29*h,.57*h),F(0,.68*h,h*.84)],[(0,1,2,3),(3,2,4)])
    def pine_tree(x,y,h):
        post(wood,x,y,-.22,h*.7,h*.039,h*.012)
        for j in range(5):
            z=h*(.12+j*.141)
            r=h*(.245-j*.032)
            n=10
            p=[(x,y,z+h*(.43-.03*j))]
            for i in range(n):
                a=i*2*pi/n+j
                p.append((x+r*cos(a)*rr(.88,1),y+r*sin(a)*rr(.88,1),z+rr(-.065,.06)*h))
            poly(pick(pine),p,[(0,1+i,1+(i+1)%n) for i in range(n)]+[tuple(range(n,0,-1))])
    def casement(F,x,z,w,h,lit=True,shutter=False):
        box(wood,x,-.078,z,w+.14,.17,h+.16,F)
        box(pick((glass,fire)) if lit else slates[0],x,-.178,z,w,.04,h,F)
        for i in (-1,0,1): box(stake,x+w*.474*i,-.212,z,.052,.075,h,F)
        for j in (-1,1): box(stake,x,-.214,z+j*h*.183,w,.072,.044,F)
        box(rim,x,-.179,z-h*.5-.06,w+.29,.29,.097,F)
        box(wood,x,-.13,z+h*.5+.06,w+.2,.21,.11,F)
        if shutter:
            for i in (-1,1):
                box(oak,x+i*w*.81,-.099,z,w*.42,.1,h*.99,F)
                for j in (-1,1): box(wood,x+i*w*.81,-.17,z+j*h*.32,w*.43,.067,.09,F)
                beam(wood,F(x+i*w*.64,-.17,z-h*.32),F(x+i*w*.98,-.17,z+h*.32),.066)
    def doorway(F,x):
        for i in range(11):
            k=(i-5)/5
            h=1.58+sqrt(max(0,1-k*k*.88))*.57
            box(pick([wood,oak]),x+k*.103,-.074,.23+h*.5,.097,.17,h,F)
        for i in range(11):
            a,b=pi*i/11,pi*(i+1)/11
            beam(pick(rocks),F(x+.673*cos(a),-.137,1.815+.668*sin(a)),F(x+.673*cos(b),-.137,1.815+.668*sin(b)),.226)
        for s in (-1,1):
            for i in range(6):
                box(pick(rocks),x+s*.666,-.136,.356+i*.267,.225,.28,.258,F)
        for z in (.62,1.66):
            box(black,x-.19,-.18,z,.764,.046,.069,F)
        box(rocks[3],x,-.34,.164,1.72,.739,.198,F)
        box(rocks[0],x,-.64,.113,1.9,.599,.066,F)
        rod(brass,F(x+.32,-.19,1.05),F(x+.32,-.29,1.05),.067)
        box(fire,x,-.185,1.923,.42,.043,.265,F)
        for i in (-1,0,1): box(black,x+.144*i,-.223,1.923,.023,.03,.271,F)
    def bakery(F):
        # striped sailcloth, carved hanging sign, outdoor shelf and bread
        for i in range(11):
            x=.9+(i-5)*.213
            m=lightred if i%2==0 else linen
            p=[F(x+dx,y,z) for y,z in ((-.06,2.78),(-.76,2.42),(-1.33,2.27),(-1.33,2.12)) for dx in (-.107,.107)]
            poly(m,p+[F(x,-1.33,2.034)],[(0,2,3,1),(2,4,5,3),(4,6,7,5),(6,8,7)])
        beam(wood,F(-.36,-1.315,2.275),F(2.12,-1.315,2.275),.061)
        for x in (-.28,2.086):
            beam(wood,F(x,-.06,1.43),F(x,-1.315,2.275),.06)
        box(wood,.91,-.43,.498,2,.619,.798,F)
        box(oak,.91,-.47,.93,2.12,.806,.114,F)
        for j in range(6):
            for i in range(2):
                x,y=.14+j*.296,-.293-i*.327
                post(oak,x,y,.985,1.043,.127,.137,9,F)
                post(pick([rim,rim]),x,y,1.043,1.106,.137,.117,9,F)
                post(rim,x,y,1.106,1.152,.117,.061,9,F)
                for u in (-.055,.011):
                    rod(bone,F(x-.062,y+u-.009,1.118),F(x+.031,y+u-.053,1.134),.009,.016,6)
                    rod(bone,F(x+.031,y+u-.053,1.134),F(x+.073,y+u-.066,1.096),.016,.003,6)
        beam(black,F(-1.81,-.08,3.15),F(-1.81,-1.51,3.15),.064)
        beam(black,F(-1.81,-.06,3.61),F(-1.81,-.74,3.15),.059)
        for s in (.57,1.283):beam(black,F(-1.81,-s,3.16),F(-1.81,-s,2.754),.032)
        rod(brass,F(-1.887,-.91,2.558),F(-1.75,-.91,2.558),.478,n=12)
        rod(wood,F(-1.898,-.91,2.558),F(-1.74,-.91,2.558),.423,n=12)
        for x in (-1.911,-1.733):
            beam(bone,F(x,-1.098,2.32),F(x,-.728,2.81),.035)
            for j in range(4):
                a=-1.01+j*.067
                b=2.408+j*.091
                for s in (-1,1):rod(bone,F(x,a,b),F(x,a+.069-s*.11,b+.095+s*.069),.052,.012)
        lantern(F,-.206,-.47,2.246)
        beam(black,F(-.206,0,2.738),F(-.206,-.48,2.738),.061)
        lamp(F(-.238,-.98,2.031),126,.44)
        lamp(F(1.16,-.51,1.57),50,.36)
    def roof(F,w,d,h,peak,tiles):
        # Transverse individual pitched slate courses. Alternating raised courses
        # keep the outline readable from the near-overhead game camera.
        r=w/2+.33
        n=int((d+.74)/.47)+1
        q=int(peak/.28)
        for s in (-1,1):
            for row in range(q):
                z=h+row*peak/q-.044
                x=r*(1-row/q)
                for j in range(n):
                    y0=-.37+(d+.74)*j/n
                    y1=y0+(d+.74)/n-.009
                    dz=rr(.006,.04)
                    p=[F(s*(x+.056),y0,z+dz),F(s*(x+.056),y1,z+dz),F(s*(x-r/q),y1,z+peak/q+dz),F(s*(x-r/q),y0,z+peak/q+dz)]
                    if s<0:p.reverse()
                    prism(pick(tiles),[v-Vector((0,0,.09)) for v in p],p)
            beam(stake,F(s*r,-.39,h-.04),F(s*r,d+.38,h-.04),.18)
            for y in (-.39,d+.39):
                beam(wood,F(s*(r+.21),y,h-.21),F(-s*.1,y,h+peak+.169),.189)
                beam(rim,F(s*(r+.21),y-.076,h-.16),F(-s*.1,y-.076,h+peak+.215),.051)
        beam(wood,F(0,-.5,h+peak+.06),F(0,d+.52,h+peak+.06),.21)
        post(black,0,-.38,h+peak,h+peak+.54,.082,.002,6,F)
    def house(x,y,a,w,d,h,peak,shop=False):
        F=frame(x,y,a)
        wall=pick(pal('c7ae92 998372 c5a77f b29b82 bba48d ccb299')) if not shop else plaster
        box(wall,0,d/2,h/2,w,d,h,F)
        box(rocks[1],0,d/2,.253,w+.175,d+.22,.521,F)
        pr=[F(-w/2,0,h),F(0,0,h+peak-.18),F(w/2,0,h)]
        prism(wall,pr,[v+F(0,d,0)-F(0,0,0) for v in pr])
        for z in (.54,2.96,h):
            box(wood,0,d/2,z,w+.26,d+.238,.182,F)
            if z>2.9: box(rim,0,d/2,z+.115,w+.29,d+.245,.052,F)
        for s in (-1,1):
            for j in range(6):
                box(wood,s*w*.5,j*d/5,h*.5,.173,.151,h,F)
                if j<5:
                    beam(wood,F(s*(w/2+.034),j*d/5,3.07),F(s*(w/2+.034),(j+1)*d/5,h-.03),.116)
            box(wood,s*w*.5,-.072,h*.5,.192,.152,h,F)
            beam(wood,F(s*w*.496,-.035,h),F(0,-.035,h+peak-.18),.16)
            beam(wood,F(s*w*.495,-.09,3.04),F(s*w*.28,-.09,h-.054),.134)
            beam(wood,F(s*w*.468,-.092,h),F(s*w*.16,-.092,h+peak*.51),.122)
            casement(F,s*w*.214,(h+3.08)*.5,.793,min(1.217,h-3.384),shop or rng.random()>.4,True)
        for i in (-1,0,1):
            box(wood,i*w*.277,-.05,(h+3.07)*.5,.128,.13,h-3.07,F)
        box(wood,0,-.058,h+peak*.345,.154,.128,peak*1.31,F)
        box(wood,0,-.077,h+peak*.511,w*.446,.176,.143,F)
        casement(F,0,h+peak*.251,.611,.861,rng.random()>.45)
        doorway(F,-w*.223)
        casement(F,w*.185,1.643,1.552,1.285,True)
        if shop:
            bakery(F)
        else:
            lantern(F,-.099,-.48,1.937,.163)
            beam(black,F(-.099,-.485,2.438),F(-.099,.04,2.438),.057)
            lamp(F(.26,-.9,1.62),90,.52)
        roof(F,w,d,h,peak,slates if shop or rng.random()>.29 else shingles)
        cx,cy=w*pick([-.229,.217]),rr(.246,.74)*d
        for j in range(13):
            box(pick(brick),cx,cy,h+peak*.35+j*.17,.594,.652,.162,F)
        for j in (7,11,12):box(rocks[1],cx,cy,h+peak*.35+j*.17,.741,.773,.146,F)
        for j in (-1,1): post(black,cx,cy+j*.153,h+peak*.35+2.12,h+peak*.35+2.397,.118,.146,8,F)
        finish('Lane • bakehouse' if shop else 'Lane • half-timbered house')
    house(4.81,2.32,-1.01,4.63,5.21,5.31,3.42,True)
    house(-4.26,1.97,1.32,4.96,4.56,5.55,3.45)
    house(-4.94,7.05,1.04,4.73,4.54,5.86,3.93)
    house(4.76,7.814,-1.38,5.31,4.17,5.01,3.21)
    house(7.72,-2.82,-1.56,5.61,5.417,4.96,3.58)
    house(-7.74,-4.23,1.532,5.758,5.182,5.42,3.53)
    house(4.34,-10.77,-1.31,5,5.2,5.08,3.91)
    house(-4.43,-11.11,1.25,5,5.21,5.12,3.62)
    # Arch at the upper end of the street, open to the forest.
    for s in (-1,1):
        x=s*2.556
        box(rocks[2],s*3.5,10.84,1.91,3.94,1.48,3.82)
        for j in range(21):
            box(pick(rocks),s*1.663,10.11,.152+j*.29,.424,.298,.269)
        post(rocks[1],x,10.438,0,7.98,1.197,1.042)
        for h in (1.,4.67,7.45,7.76):
            post(rocks[0],x,10.438,h,h+.203,1.245,1.24)
        for j in range(7):
            post(pick(slates),x,10.438,7.94+j*.564,7.94+(j+1)*.564,(7-j)*.229,(6-j)*.223)
        post(brass,x,10.438,11.805,12.59,.074,.005)
        for z in (3.8,5.893):
            box(glass,x,9.371,z,.311,.28,.866)
            box(black,x,9.191,z,.055,.031,.866)
        lantern(P,x,8.983,2.16)
        lamp((x,8.457,2.22),152)
    for i in range(15):
        a,b=i*pi/15,(i+1)*pi/15
        y=9.78
        p=[P(r*cos(t),y,2.15+r*sin(t)) for r,t in ((1.5,a),(1.5,b),(2,b),(2,a))]
        prism(pick(rocks),p,[v+Vector((0,1.69,0)) for v in p])
    box(rocks[1],0,10.46,4.38,3.73,1.461,1.503)
    box(wood,0,10.46,5.09,4.036,1.677,.21)
    # A gilt compass mark and relieved voussoirs above the gateway.
    for i in range(15):
        a,b=pi*(i+.02)/15,pi*(i+.98)/15
        p=[P(r*cos(t),9.615,2.15+r*sin(t)) for r,t in ((1.5,a),(1.5,b),(1.98,b),(1.98,a))]
        prism(rocks[(i*2)%5],p,[v+Vector((0,.195,0)) for v in p])
    for r,y,m in ((.617,9.538,wood),(.55,9.488,brass),(.515,9.431,red)):
        rod(m,(0,y,4.354),(0,y+.189,4.354),r,n=8)
    for i in range(8):
        a=i*pi/4
        u=Vector((cos(a),0,sin(a)))
        v=Vector((-sin(a),0,cos(a)))
        o=Vector((0,9.41,4.354))
        poly(bone,[o+u*.113-v*.095,o+u*(.315 if i%2 else .452),o+u*.113+v*.095],[(0,1,2)])
    rod(brass,(0,9.327,4.354),(0,9.438,4.354),.145,n=8)
    for s in (-1,1):
        for z in (.53,1.44,2.31,3.13,4.32,5.74,6.53,7.425):
            r=1.237-z*.02
            post(rocks[0],s*2.556,10.438,z,z+.083,r,r)
        beam(brass,(s*.73,9.648,4.45),(s*1.72,9.648,4.45),.066)
        box(red,s*2.59,9.171,5.018,.625,.086,1.073)
        box(brass,s*2.59,9.135,5.551,.839,.097,.081)
        for j in (-1,1):box(brass,s*2.59+j*.247,9.113,5.025,.04,.039,1.042)
        poly(red,[(s*2.59-.311,9.131,4.487),(s*2.59,9.131,4.14),(s*2.59+.311,9.131,4.487)],[(0,1,2)])
        poly(bone,[(s*2.59-.149,9.101,5),(s*2.59,9.1,4.611),(s*2.59+.149,9.101,5),(s*2.59,9.1,5.389)],[(0,1,2,3)])
    # Cooled skyline spilling into the far end of the arch.
    box(mat('465983',.65),0,16.14,7.3,12,.25,15)
    glow=bpy.data.lights.new('Winter light beyond the walls','POINT')
    glow.energy=542
    glow.color=(.241,.419,1)
    glow.shadow_soft_size=2.1
    ob=bpy.data.objects.new(glow.name,glow)
    bpy.context.collection.objects.link(ob)
    ob.location=(0,12.61,3.1)
    for y in (9.774,11.139):
        for i in range(-3,4):box(rocks[2],i*.587,y,5.421,.379,.383,.632)
    finish('Lane • twin gate')
    streetlamp(-3.43,-1.73,.07,230)
    streetlamp(3.47,-3.82,pi+.089,203)
    streetlamp(-3.54,4.29,.223,161)
    streetlamp(3.58,6.011,pi-.232,188)
    for s in (-1,1):
        for i in range(7):
            x=s*rr(3.76,4.23)
            y=-5.35+i*.779
            if i in [1,3,6]:barrel(x,y,rr(.332,.4))
            else:crate(x,y,.14,rr(.568,.815),rr(-.26,.26))
        for i in range(18):tuft(s*rr(3.4,4.7),rr(-7.64,8.01))
        for i in range(17):pine_tree(s*rr(4.647,8.743),rr(-7.49,-1.826),rr(2.554,5.17))
        for i in range(17):pine_tree(s*rr(7.71,12.31),rr(-7.4,11.86),rr(4.671,12.784))
        for i in range(44):pine_tree(s*rr(0,13.32),rr(13.34,24.31),rr(6.671,16.714))
    barrel(3.614,.695,.39)
    barrel(-3.841,3.663,.389)
    crate(-3.831,-3.826,.93,.562,.325)
    crate(3.914,-2.246,.847,.491,-.356)
    finish('Lane • fir trees, handwares and lights')
    for row in range(-65,-47):
        x=-4.3+rr(-.38,0)
        while x<4.3:
            w=rr(.31,.57)
            paver(x+w/2,row*.272,w*.5-.002,.135,-.024,rr(.022,.041),pick(stones))
            x+=w
    finish('Lane • foreground set extension')
