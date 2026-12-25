"""Original faceted miniatures. Units in metres, local front along -Y."""
import bpy
from math import sin, cos, pi
from mathutils import Vector, Euler

def actor(kind, x, y, yaw):
    v, f, colors, indices = [], [], [], []
    def face(points, c):
        if c not in colors: colors.append(c)
        f.append(tuple(points));indices.append(colors.index(c))
    def surface(rows,c,closed=True,cap=True):
        n = len(rows[0]); start=len(v)
        for row in rows: v.extend(row)
        if cap: face(reversed(range(start,start+n)),c)
        for j in range(len(rows)-1):
            for i in range(n if closed else n-1):
                a=start+j*n+i; b=start+j*n+(i+1)%n
                face((a,b,b+n,a+n),c)
        if cap: face(range(len(v)-n,len(v)),c)
    def loft(c,rows,n=16,fold=0):
        rings=[]
        for z,rx,ry,*offset in rows:
            cx,cy=offset or (0,0)
            rings.append([(cx+rx*sin(i*2*pi/n)*(1-fold*(i%2)),cy-ry*cos(i*2*pi/n)*(1-fold*(i%2)),z) for i in range(n)])
        surface(rings,c)
    def ball(c,p,r,rot=(0,0,0),n=12):
        m=Euler(rot).to_matrix()
        if isinstance(r,(int,float)): r=(r,)*3
        a,b,h=r
        rows=[]
        for j in range(n//2+1):
            t=pi*(j+.04)/(n//2+.08)-pi/2
            rows.append([m@Vector((a*cos(t)*sin(i*2*pi/n),-b*cos(t)*cos(i*2*pi/n),h*sin(t)))+Vector(p) for i in range(n)])
        surface(rows,c)
    def line(c,ps,rs,n=8):
        if isinstance(rs,(float,int)): rs=[rs]*len(ps)
        ps=list(map(Vector,ps));rows=[];u=None
        for i,p in enumerate(ps):
            d=(ps[min(len(ps)-1,i+1)]-ps[max(0,i-1)]).normalized()
            if u is None:u=Vector((1,0,0)) if abs(d.x)<.88 else Vector((0,1,0))
            w=d.cross(u).normalized(); u=w.cross(d)
            rows.append([p+rs[i]*(u*cos(j*2*pi/n)+w*sin(j*2*pi/n)) for j in range(n)])
        surface(rows,c)
    def box(c,p,r,bevel=.02):
        a,b,h=r;cx,cy,cz=p
        rings=[]
        for z,t in ((-h,bevel),(-h+bevel,0),(h-bevel,0),(h,bevel)):
            a1=a-t;b1=b-t;k=bevel*.65
            rings.append([(cx+u,cy+w,cz+z) for u,w in ((-a1+k,-b1),(a1-k,-b1),(a1,-b1+k),(a1,b1-k),(a1-k,b1),(-a1+k,b1),(-a1,b1-k),(-a1,-b1+k))])
        surface(rings,c)
    gold='f5b950'; leather='744031';dark='36232b';cream='ffe6b7';ink='261821'
    if kind=='baker':
        skin='aa5d42'; blush='b95640';ivory='f4dfb8';rust='ac3928';hair='cbc2b8';hi='f8edd5';gray='82757a'
        for s in (-1,1):ball(dark,(s*.13,-.06,.075),(.11,.165,.075))
        loft(rust,[(.09,.4,.323),(.13,.41,.325),(.58,.32,.26),(.86,.223,.172),(1.12,.279,.2),(1.18,.26,.172),(1.23,.13,.126)],32,.08)
        for z in (.14,.175):loft('e89052',[(z,.411,.33),(z+.012,.41,.33)],32,.08)
        loft(skin,[(1.14,.146,.13),(1.25,.108,.1),(1.36,.097,.088)])
        loft(ivory,[(1.157,.262,.195),(1.205,.242,.181),(1.234,.157,.14)],32,.05)
        # Linen apron follows the skirt and gathers at the waist
        drape=[(.214,.402,.329,1.04),(.254,.395,.323,1.05),(.62,.326,.27,1.05),(.82,.248,.202,1.02),(.896,.236,.199,.82),(1.064,.275,.213,.78),(1.133,.263,.215,.76)]
        def apron(z,a,b,arc,d=0):
            return [(a*sin(i*arc/10),-(b+.009*cos(i*1.86)+d)*cos(i*arc/10),z) for i in range(-10,11)]
        surface([apron(*r) for r in drape],ivory,False,False)
        for z in [.238,.259]:surface([apron(j,.403,.333,1.047) for j in (z,z+.008)],'ba6952',False,False)
        loft('dfc399',[(.811,.262,.226),(.885,.251,.218)])
        for s in (-1,1):
            line(ivory,[(s*.134,-.171,1.098),(s*.15,-.146,1.188),(s*.169,-.065,1.218),(s*.193,.09,1.18)],.029)
            ball(gold,(s*.147,-.19,1.119),.014)
            ball(rust,(s*.276,.004,1.091),(.124,.132,.166),(0,-s*.31,0),16)
            line(rust,[(s*.293,0,1.072),(s*.338,-.055,.945),(s*.363,-.09,.904)],[.096,.085,.084])
            line(ivory,[(s*.331,-.047,.99),(s*.337,-.063,.943),(s*.36,-.083,.897)],[.094,.101,.092],12)
        # Hand clutching apron at collar
        line(skin,[(-.36,-.083,.919),(-.372,-.121,.87),(-.301,-.198,.945),(-.174,-.239,1.06)],[.075,.074,.066,.044],12)
        ball(skin,(-.123,-.235,1.091),(.056,.037,.083),(0,.88,0))
        for i in range(4):
            line(skin,[(-.12,-.25,1.123-.018*i),(-.066,-.244,1.156-.022*i),(-.033,-.224,1.165-.022*i)],[.016,.014,.009])
        line(skin,[(-.165,-.219,1.09),(-.16,-.203,1.144),(-.141,-.19,1.175)],[.022,.02,.008])
        line(skin,[(.36,-.079,.92),(.376,-.111,.869),(.392,-.209,.893),(.386,-.32,.946)],[.067,.074,.067,.045],12)
        # Woven basket and loaves
        bx=.387;by=-.36
        loft('87502d',[(.483,.153,.127,bx,by),(.685,.24,.18,bx,by)],20)
        for i in range(9):
            k=i/8;z=.484+.197*k
            loft(['b67239','cf8642'][i%2],[(z,.161+.088*k,.134+.052*k,bx,by),(z+.018,.165+.088*k,.137+.052*k,bx,by)],20)
        for i in range(14):
            t=i*pi/7;line('ad6233',[(bx+a*sin(t),by-b*cos(t),z) for a,b,z in ((.161,.137,.485),(.25,.19,.699))],.009)
        for i in range(3):
            u=bx+.123*(i-1);h=.709+i*.021;angle=(i-1)*.48
            ball('d88935',(u,by-.025,h),(.084,.099,.183),(0,angle,0),16)
            for j in range(3):
                d=.024+.04*j
                ball('ffe39b',(u+sin(angle)*d,by-.123+.019*j*j/3,h+cos(angle)*d),(.049,.01,.01),(0,angle-.29,0))
        line('92552c',[(bx+.23*cos(i*pi/18),by,.685+.269*sin(i*pi/18)) for i in range(19)],.017)
        ball(skin,(bx,by+.01,.964),(.064,.055,.052))
        for i in range(4):line(skin,[(bx-.038+i*.025,by-.018,.986),(bx-.038+i*.025,by-.041,.96),(bx-.038+i*.025,by-.035,.925)],[.016,.017,.012])
        # Face and hair
        loft(skin,[(1.275,.057,.068,0,-.072),(1.296,.112,.118,0,-.04),(1.344,.156,.145,0,-.028),(1.413,.194,.171,0,-.014),(1.462,.204,.18,0,-.008),(1.54,.204,.182,0,-.003),(1.61,.195,.179),(1.684,.146,.126),(1.72,.081,.074)],32)
        ball(gray,(0,.066,1.565),(.233,.204,.2),n=20)
        ball(hair,(.114,.202,1.72),(.149,.137,.139),n=16)
        for i in range(4):
            ball(['afa4a4',hair,hi,hair][i],(.1+.03*i,.207,1.704),(.056,.142,.155),(0,.23,-.22))
        for s in (-1,1):
            ball(skin,(s*.205,-.008,1.432),(.044,.043,.065),(0,s*.25,0))
            ball('823e34',(s*.219,-.04,1.437),(.02,.013,.043))
            ball(gold,(s*.223,-.045,1.39),.014)
            ball(gold,(s*.225,-.05,1.355),(.017,.018,.034))
            ball('209692',(s*.225,-.061,1.348),(.014,.014,.021))
            for i in range(4):
                z=i*.035+.018
                ps=[(-.007,-.18+z*.56,1.632+z*.72),(s*.065,-.184+z*.68,1.607+z),(s*.149,-.146+z*.49,1.574+z),(s*.202,-.075+z*.33,1.503+z),(s*.205,.027+z*.31,1.439+z*.7),(s*.146,.156,1.4+z*.64)]
                line([gray,hair,'e5dcd1',hair][i],ps,[.027,.044,.045,.041,.035,.016],10)

            line('e6d9cb',[(s*.166,-.127,1.61),(s*.2,-.115,1.53),(s*.188,-.104,1.467),(s*.201,-.102,1.438)],[.013,.018,.011,.001])
            # Eyelids, irises and brow
            rot=(0,0,s*.35)
            ball('8e4336',(s*.083,-.165,1.476),(.067,.014,.045),rot,16)
            ball('ffecd3',(s*.083,-.171,1.479),(.054,.019,.036),rot,20)
            ball('59352a',(s*.082,-.188,1.48),(.025,.01,.031),rot,16)
            ball(ink,(s*.081,-.194,1.483),(.0175,.008,.0245),rot,16)
            ball('fff8db',(s*.082-.007,-.202,1.495),.0067)
            line(ink,[(s*a,b,c) for a,b,c in [(.03,-.187,1.48),(.054,-.189,1.509),(.084,-.184,1.516),(.113,-.171,1.507),(.14,-.153,1.481),(.152,-.146,1.488)]],[.002,.005,.006,.006,.006,.001])
            line('542d2b',[(s*a,b,c) for a,b,c in [(.029,-.191,1.563),(.054,-.188,1.567),(.092,-.172,1.553),(.127,-.153,1.546),(.152,-.134,1.532)]],[.005,.013,.012,.009,.001])
            line('844131',[(s*.064,-.181,1.432),(s*.1,-.162,1.427),(s*.14,-.137,1.437)],[.001,.002,.001])
            for j in range(3):ball('834435',(s*(.111+.015*j),-.159+.01*j,1.41+.008*(j%2)),.0035)
        loft('b86246',[(1.398,.022,.02,0,-.191),(1.41,.04,.034,0,-.195),(1.435,.031,.037,0,-.198),(1.5,.019,.022,0,-.179),(1.539,.018,.008,0,-.176)],14)
        for s in (-1,1):
            ball('b86146',(s*.026,-.193,1.413),(.02,.02,.015))
            ball('713633',(s*.023,-.212,1.404),(.011,.006,.004))
        ball('a8493b',(0,-.174,1.355),(.051,.011,.013))
        line('5f2a29',[(-.061,-.165,1.361),(-.04,-.177,1.365),(-.015,-.184,1.368),(0,-.184,1.366),(.019,-.184,1.369),(.044,-.176,1.367),(.063,-.163,1.364)],[.001,.004,.005,.004,.005,.004,.001])
    elif kind=='hero':
        skin='d9925e';teal='087281';aqua='13b6bc';deep='105162';cloak='07919c';copper='ca4d1c';stitch='d58d4b'
        for s in (-1,1):
            dx=s*.134;dy=.077*s
            line('31303d',[(s*.116,0,.883),(dx,dy-.019,.516),(dx,dy,.268)],[.121,.092,.072])
            loft(leather,[(.054,.089,.093,dx,dy),(.16,.084,.083,dx,dy),(.323,.099,.097,dx,dy),(.397,.107,.105,dx,dy)],10)
            loft('a75c33',[(.33,.115,.117,dx,dy),(.417,.109,.111,dx,dy)])
            ball(leather,(dx,dy-.055,.103),(.098,.17,.094))
            ball(dark,(dx,dy-.058,.038),(.102,.176,.038))
            for z in (.16,.31):loft(dark,[(z,.104,.108,dx,dy),(z+.027,.105,.107,dx,dy)])
        loft(deep,[(.654,.258,.2),(.905,.218,.169),(1.16,.275,.191),(1.264,.176,.15)])
        loft(leather,[(.84,.243,.19),(.93,.24,.185)])
        box(gold,(0,-.187,.885),(.066,.02,.046),.008)
        for s in (-1,1):
            line(deep,[(s*.239,0,1.165),(s*.336,-.044,.937),(s*.346,-.116,.77)],[.111,.082,.066])
            line(leather,[(s*.329,-.045,.942),(s*.347,-.105,.77)],[.091,.08])
            line(gold,[(s*.344,-.096,.804),(s*.347,-.105,.784)],.084)
            ball('995334',(s*.346,-.134,.725),(.073,.066,.089))
        def cape(z,a,b,cy,arc,pleat):
            pts=[]
            for i in range(-16,17):
                t=i*arc/16; k=1-pleat*(i%2)
                pts.append((-a*sin(t)*k,cy+b*cos(t)*k,z+(.5+.5*cos(4*t))*.018+.065*(i/16)**4))
            return pts
        shape=[(.416,.462,.312,.242,1.97,.128),(.46,.46,.308,.239,1.96,.125),(.798,.381,.249,.154,1.97,.122),(1.097,.374,.231,.05,2.22,.077),(1.222,.33,.192,.01,2.59,.043),(1.291,.16,.145,0,2.95,.016)]
        drape=[cape(*r) for r in shape]
        surface(drape,teal,False,False)
        for i in range(32):
            if i%4 in [1,2]:
                for j in range(5):
                    idx=len(indices)-160+j*32+i
                    indices[idx]=colors.index(teal) if i%4==1 else colors.index(deep)
        for i in range(2,32,4):
            line(aqua,[row[i] for row in drape],[.006,.01,.016,.016,.009,.003])
        for i in [0,-1]:line(gold,[row[i] for row in drape],.012)
        for j in range(2):line([aqua,gold][j],drape[j],.011)
        loft(aqua,[(1.17,.309,.209),(1.221,.359,.24),(1.31,.278,.219),(1.37,.211,.19)],24,.077)
        loft(cloak,[(1.26,.322,.232),(1.322,.288,.248),(1.387,.228,.202)],24,.055)
        for s in (-1,1):
            ball(gold,(s*.105,-.227,1.296),.027)
            line(leather,[(s*.172,.264,1.12),(s*.224,.086,1.359),(s*.207,-.123,1.34),(s*.18,-.219,1.23),(s*.163,-.19,.923)],.037)
        box(leather,(0,.316,.975),(.207,.122,.206),.039)
        box('a6562b',(0,.433,1.032),(.192,.032,.11),.024)
        for s in (-1,1):
            box('46272a',(s*.116,.457,.962),(.024,.018,.156),.008)
            box(gold,(s*.116,.484,.965),(.03,.011,.029),.006)
        line('ba7e43',[(-.279,.29,1.191),(.279,.29,1.191)],.093,16)
        for s in (-1,1):
            line(leather,[(s*.157,.29,1.191),(s*.205,.29,1.191)],.101,16)
            line('82502e',[(s*.28,.29+.004*i*cos(i*.68),1.191+.004*i*sin(i*.68)) for i in range(20)],.007)
        ball(gold,(0,.473,1.016),(.05,.011,.05),n=8)
        ball(teal,(0,.483,1.016),(.024,.009,.024),n=8)
        ball(skin,(0,-.01,1.512),(.19,.181,.205),n=20)
        ball(copper,(0,.034,1.59),(.237,.224,.209),n=16)
        for s in (-1,1):
            ball(skin,(s*.185,-.018,1.489),(.041,.041,.061))
            ball('f2dbab',(s*.08,-.174,1.512),(.041,.013,.024),(0,0,s*.42))
            ball(ink,(s*.078,-.187,1.512),(.015,.009,.021))
            line('6f301f',[(s*.038,-.189,1.55),(s*.09,-.173,1.569),(s*.138,-.141,1.567)],.01)
        ball(skin,(0,-.184,1.46),(.032,.027,.031))
        line('6d3028',[(-.035,-.173,1.419),(.011,-.179,1.411),(.051,-.169,1.418)],.004)
        for i in range(17):
            t=i*2*pi/17
            r=.24+.036*sin(i*12);h=1.56-.168*(1-cos(t))*.5+.034*sin(i*3)
            line(['d7541c','e46121','b63d18'][i%3],[(.074*sin(t-.83),-.075*cos(t-.83),1.751),(.185*sin(t-.36),-.189*cos(t-.36),1.679),(.194*sin(t),-.194*cos(t),h+.055),(r*sin(t+.1),-r*cos(t+.1),h)],[.054,.079,.063,.004],7)
        for i in range(5):
            line(['dc5f1e','fe8c30','c04a1b'][i%3],[(-.132,-.126+i*.06,1.662),(-.072+i*.025,-.13+i*.065,1.731+.013*sin(i*1.6)),(.103+.023*sin(i*2.2),-.134+i*.06,1.766-.014*(i-2)**2),(.208+.02*sin(i),-.183+i*.06,1.652+.048*sin(i*1.3))],[.032,.052,.051,.002])
    elif kind=='wolf':
        fur='424553';light='787989';shadow='272735';facefur='57596a'
        ball(fur,(0,.005,.631),(.215,.537,.252))
        ball(shadow,(0,.277,.623),(.193,.264,.199))
        line(fur,[(0,-.18,.616),(0,-.34,.76),(0,-.483,.94)],[.248,.24,.168])
        line(shadow,[(0,.398,.738),(.015,.604,.675),(.028,.798,.483),(.092,.941,.369),(.13,1.059,.394)],[.071,.116,.116,.072,.006])
        for s in (-1,1):
            dx=s*.14;d=.081*s
            ball(fur,(dx,.282,.538),(.119,.164,.218),(-.36,0,0))
            line(fur,[(dx,.303,.568),(dx,.151+d,.339),(dx,.402+d,.221),(dx,.351+d,.063)],[.131,.096,.054,.042])
            line(fur,[(dx,-.289,.626),(dx,-.185+d,.371),(dx,-.297+d,.154),(dx,-.309+d,.067)],[.124,.071,.048,.042])
            for w in (.323+d,-.346+d):ball(shadow,(dx,w,.052),(.065,.103,.052))
            for i in range(3):
                line(facefur,[(s*.101,-.435+i*.073,.914-i*.061),(s*.181,-.375+i*.073,.826-i*.065),(s*.211,-.212+i*.067,.741-i*.071)],[.071,.086,.003],6)
        ball(fur,(0,-.522,.969),(.198,.216,.207))
        line(facefur,[(0,-.576,.966),(0,-.727,.922),(0,-.862,.918)],[.144,.102,.071],8)
        line(shadow,[(0,-.548,.832),(0,-.705,.812),(0,-.848,.837)],[.094,.07,.039])
        ball('181723',(0,-.86,.936),(.069,.058,.054))
        for s in (-1,1):
            line(fur,[(s*.098,-.514,1.043),(s*.116,-.491,1.174),(s*.166,-.447,1.328)],[.096,.084,.003],7)
            line('a45c53',[(s*.106,-.565,1.12),(s*.123,-.549,1.172),(s*.157,-.475,1.292)],[.046,.044,.002])
            ball(ink,(s*.127,-.669,1.016),(.046,.034,.033))
            ball('ffb524',(s*.141,-.685,1.015),(.029,.027,.023))
            ball(ink,(s*.156,-.704,1.014),(.012,.01,.018))
            line(shadow,[(s*.063,-.726,1.036),(s*.141,-.674,1.049),(s*.181,-.578,1.095)],[.007,.032,.003])
            line(light,[(s*.082,-.71,.92),(s*.153,-.577,.914),(s*.235,-.411,.822)],[.041,.069,.003])
    else:
        raise ValueError(f'Unknown miniature {kind}')
    mesh=bpy.data.meshes.new(kind)
    mesh.from_pydata(v,[],f);mesh.update()
    for c in colors:
        mat=bpy.data.materials.get('actor_'+c)
        if mat is None:
            mat=bpy.data.materials.new('actor_'+c)
            mat.diffuse_color=tuple((int(c[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
            mat.roughness=.71
            if c==gold: mat.metallic=.4
            mat.use_nodes=True
            shader=mat.node_tree.nodes.get("Principled BSDF")
            shader.inputs["Base Color"].default_value=mat.diffuse_color
            shader.inputs["Metallic"].default_value=mat.metallic
            shader.inputs["Roughness"].default_value=mat.roughness
        mesh.materials.append(mat)
    mesh.polygons.foreach_set('material_index',indices)
    obj=bpy.data.objects.new(kind,mesh)
    bpy.context.collection.objects.link(obj)
    obj.location=(x,y,0);obj.rotation_euler.z=yaw
    return obj
