"""Build the original Niskala meshes in Blender, then export glTF for mobile.

Run with npm run models. Geometry is described with the swimmer looking down +X,
Y up, +Z toward the viewer. The conversion to Blender space happens once in put().
The glTF texcoord pair carries light organ strength and an articulation region.
"""
from math import pi, tau, sin, cos, sqrt, exp, atan2, asin
from pathlib import Path
import random
import bpy
from mathutils import Vector, Matrix

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'models'
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.image_settings.file_format = 'PNG'
scene.render.resolution_percentage = 100
scene.render.resolution_x = 1600
scene.render.resolution_y = 1000
scene.world = bpy.data.worlds.new('Laut')
scene.world.color = (.035, .1, .16)
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
creatures = bpy.data.collections.new('01  •  Penghuni laut')
reef = bpy.data.collections.new('02  •  Terumbu')
studio = bpy.data.collections.new('03  •  Cahaya dan kamera')
for col in (creatures, reef, studio):
    scene.collection.children.link(col)

def sat(x):
    return min(1., max(0., x))

def smooth(a,b,x):
    t=sat((x-a)/(b-a))
    return t*t*(3-2*t)

def mix(a,b,t):
    t=sat(t)
    return tuple(x+(y-x)*t for x,y in zip(a,b))

def tint(rgb,t):
    return tuple(v*t for v in rgb)

def rgb(h):
    return tuple(c/255 for c in bytes.fromhex(h.lstrip('#')))

def spline(controls, steps):
    """Interpolating centripetal-looking sections with clamped end tangents."""
    for i in range(len(controls)-1):
        a,b,c,d=[controls[min(len(controls)-1,max(k,0))] for k in (i-1,i,i+1,i+2)]
        for j in range(steps):
            f=j/steps
            yield tuple(y + f*.5*((z-x)+f*((2*x-5*y+4*z-w)+f*(3*(y-z)+w-x)))
                        for x,y,z,w in zip(a,b,c,d))
    yield controls[-1]

def at(profile,x):
    for p,q in zip(profile,profile[1:]):
        if x <= q[0]:
            return mix(p,q,(x-p[0])/max(.000001,q[0]-p[0]))
    return profile[-1]

def ellipsoid(vec,scale):
    return Vector((vec[0]*scale[0],vec[1]*scale[1],vec[2]*scale[2]))

def pbr(name,rough,metal):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get('Principled BSDF')
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    pigment = nodes.new('ShaderNodeVertexColor')
    pigment.layer_name = 'Pigmen'
    pigment.location = (-310,260)
    mat.node_tree.links.new(pigment.outputs['Color'],bsdf.inputs['Base Color'])
    return mat

skin = pbr('Sisik  •  sutra',.38,.17)
stone = pbr('Karang  •  kapur',.79,.02)

class Sculpt:
    def __init__(self, name):
        self.name=name
        self.v=[]
        self.faces=[]
        self.c=[]
        self.uv=[]
        self.region='Badan'
        self.groups={}

    def put(self, p, color, glow=0., zone=0.):
        idx=len(self.v)
        self.v.append((p[0],-p[2],p[1]))
        self.c.extend((*color,1.))
        self.uv.append((glow,1.-zone))
        self.groups.setdefault(self.region,[]).append(idx)
        return idx

    def stitch(self,rings,reverse=False,closed=True):
        for a,b in zip(rings,rings[1:]):
            for j in range(len(a) if closed else len(a)-1):
                k=(j+1)%len(a)
                f=(a[j],b[j],b[k],a[k])
                self.faces.append(f[::-1] if reverse else f)

    def orb(self, p, size, color, glow=0., zone=0., seg=12, rows=8, basis=None):
        rings=[]
        for i in range(rows+1):
            a=(i/rows-.5)*(pi-.001)
            ring=[]
            for j in range(seg):
                b=j*tau/seg
                v=ellipsoid((sin(a),cos(a)*sin(b),cos(a)*cos(b)),size)
                if basis is not None:
                    v=basis @ v
                ring.append(self.put(Vector(p)+v,color,glow,zone))
            rings.append(ring)
        self.stitch(rings)

    def cord(self, points, radii, color, glow=0., zone=0., seg=7):
        rings=[]
        points=[Vector(v) for v in points]
        u=Vector((0,0,1))
        for i,p in enumerate(points):
            direction=(points[min(len(points)-1,i+1)]-points[max(0,i-1)]).normalized()
            if abs(u.dot(direction)) > .98:
                u=Vector((1,0,0)) if abs(direction.x)<.97 else Vector((0,1,0))
            v=u.cross(direction).normalized()
            u=direction.cross(v).normalized()
            r=radii[i]
            c=color(i/(len(points)-1)) if callable(color) else color
            rings.append([self.put(p+r*(u*cos(a*tau/seg)+v*sin(a*tau/seg)),c,glow,zone)
                          for a in range(seg)])
        self.stitch(rings)

    def fin(self, profile, palette, side=0, steps=3, seg=12, zone=0.):
        """Swept hydrofoil. Rows specify fore, aft, elevation, half-span, thickness."""
        rings=[]
        rows=list(spline(profile,steps))
        for i,(front,back,h,depth,thickness) in enumerate(rows):
            f=i/(len(rows)-1)
            ring=[]
            for j in range(seg):
                a=j*tau/seg
                s=.5+.5*cos(a)
                t=sin(a)*max(thickness,.00035)*(.65+.42*s)
                x=back+(front-back)*s
                pos=(x,h+t,depth*side) if side else (x,h,t)
                c,e=palette(f,s,t)
                ring.append(self.put(pos,c,e,zone))
            rings.append(ring)
        self.stitch(rings,reverse=side>0 if side else profile[-1][2]<profile[0][2])

    def build(self, location=(0,0,0), mat=skin, collection=creatures, export=True):
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.v,[],self.faces)
        mesh.update()
        mesh.polygons.foreach_set('use_smooth',[True]*len(mesh.polygons))
        colors=mesh.color_attributes.new(name='Pigmen',type='BYTE_COLOR',domain='POINT')
        colors.data.foreach_set('color_srgb',self.c)
        mesh.color_attributes.active_color_index=0
        uv=mesh.uv_layers.new(name='Arus')
        uv.data.foreach_set('uv',[x for loop in mesh.loops for x in self.uv[loop.vertex_index]])
        obj=bpy.data.objects.new(self.name,mesh)
        collection.objects.link(obj)
        mesh.materials.append(mat)
        for name,ids in self.groups.items():
            obj.vertex_groups.new(name=name).add(ids,1.,'REPLACE')
        if export:
            bpy.ops.object.select_all(action='DESELECT')
            obj.select_set(True)
            bpy.context.view_layer.objects.active=obj
            bpy.ops.export_scene.gltf(filepath=str(OUT/(self.name+'.glb')),export_format='GLB',
                    export_animations=False,export_yup=True,use_selection=True,
                    export_vertex_color='ACTIVE',export_normals=True,export_texcoords=True,
                    export_materials='EXPORT',export_loglevel=-1)
            print(f'{self.name:<14} {len(mesh.vertices):6} verts {len(mesh.loop_triangles):7} tris')
        obj.location=location
        return obj

# Profiles are (longitudinal station, crown, keel, beam radius).
SHARK=[(-1.44,.125,.112,.003),(-1.36,.161,.026,.047),(-1.23,.148,-.03,.066),
       (-1.11,.139,-.055,.077),(-.93,.148,-.077,.089),(-.7,.19,-.121,.122),
       (-.43,.254,-.195,.169),(-.1,.333,-.273,.226),(.24,.388,-.327,.276),
       (.5,.398,-.35,.306),(.7,.371,-.341,.305),(.89,.328,-.301,.279),
       (1.065,.273,-.25,.242),(1.209,.21,-.204,.203),(1.32,.151,-.149,.162),
       (1.414,.101,-.088,.118),(1.49,.052,-.032,.068),(1.523,.024,.005,.021),
       (1.526,.016,.014,.001)]
deep=rgb('112441')
slate=rgb('29577c')
blue=rgb('4080a1')
light=rgb('8cbccc')
ivory=rgb('edf5ed')
turquoise=rgb('57fff7')
glass=rgb('a3ffff')
gold=rgb('ffbd54')
ink=rgb('071323')

def hull(row,a,extrude=0.):
    x,hi,lo,w=row
    return (x,(hi+lo)*.5+((hi-lo)*.5+extrude)*sin(a),(w+extrude)*cos(a))

def skin_at(x,a,enemy):
    y=sin(a)
    # The asymmetric tide line runs through the flank like refracted sunlight.
    line=-.265+.036*sin(13*x+.7)+.045*sin(5*x)+.017*sin(19*x-2)+.12*smooth(.92,1.5,x)
    c=mix(blue,deep,smooth(-.24,.96,y))
    c=mix(c,slate,.24+.12*cos(x*17+2*y))
    c=mix(c,light,.55*(1.-smooth(.02,.32,abs(line-y))))
    c=mix(ivory,c,smooth(line-.065,line+.065,y))
    c=tint(c,.86+.14*smooth(-.95,-.1,y))
    if enemy:
        c=mix(c,rgb('632f47'),.38)
        c=mix(c,rgb('201d33'),.62*smooth(.25,.1,abs(sin(14*x+2*y)))*smooth(-.2,.32,y))
    return c

def outer(profile,x,y):
    _,top,bot,r=at(profile,x)
    return r*sqrt(max(0,1-((y-(top+bot)*.5)/max(.0001,(top-bot)*.5))**2))

def basis_for(n):
    v=Vector(n).normalized()
    a=Vector((0,1,0)).cross(v).normalized()
    return Matrix((a,v.cross(a),v)).transposed()

def eye(m,profile,x,y,r,iris,hd):
    m.region='Mata'
    for sign in (-1,1):
        center=Vector((x,y,sign*(outer(profile,x,y)-r*.055)))
        basis=basis_for((.39,.055,sign))
        def lens(depth,rad,thick,c,glow,dx=0.,dy=0.):
            p=center+basis@Vector((dx*r,dy*r,depth*r))
            m.orb(p,(rad*r,rad*r,thick*r),c,glow,1.,20 if hd else 9,10 if hd else 5,basis)
        if hd:
            lens(-.18,1.28,.36,rgb('183446'),0)
            lens(.04,1.03,.38,rgb('050f22'),0)
        lens(.13 if hd else .0,.82 if hd else 1.,.39,iris,.48)
        lens(.31,.6 if hd else .7,.31,rgb('030916'),0,.065*sign,.045)
        lens(.56,.18,.09,rgb('eeffff'),.88,.26*sign,.32)
        if hd:
            lens(.54,.069,.065,rgb('a8eeff'),.6,.025*sign,.46)

def shark(name,position,hd=True,enemy=False):
    m=Sculpt(name)
    profile=list(spline(SHARK,5 if hd else 2))
    rings=[]
    slit=[]
    # The ventral head is cut into upper and lower lofts around the actual bite.
    n=30 if hd else 12
    for row in profile:
        x,hi,lo,w=row
        mid=(hi+lo)*.5
        lip=-.057-.081*sin(sat((x-.883)/.49)*pi*.67)+.007*cos((x-.88)*16)
        a0=asin(min(.96,max(-.998,(lip-mid)/max(.0001,(hi-lo)*.5))))
        a0=max(-.5,a0) if x<.85 else a0
        a0=-1.56 if x>1.405 else a0
        upper=[]
        bottom=[]
        for j in range(n+1):
            a=a0+(pi-2*a0)*j/n
            topColor=skin_at(x,a,enemy)
            upper.append(m.put(hull(row,a),topColor))
            b=pi-a0+(pi+2*a0)*j/n
            pos=hull(row,b)
            c=skin_at(x,b,enemy)
            if x>.845 and x<1.405:
                f=sat((x-.845)/.52)
                opening=.079*sin(f*pi*.79)*smooth(1.353,1.198,x)
                c=mix(c,rgb('c3adb0'),.55*smooth(.35,.5,abs(j/n-.5)))
                pos=(x-.017*f, pos[1]-opening*(.6+.4*abs(2*j/n-1)),pos[2]*(1.-.025*f))
                bottom.append(m.put(pos,c,0.,.63))
            else:
                bottom.append(m.put(pos,c))
        rings.append((upper,bottom))
        if x>=.8 and x<1.41:
            pt=hull(row,a0)
            f=sat((x-.845)/.52)
            opening=.079*sin(f*pi*.79)*smooth(1.353,1.198,x)
            slit.append((x,pt[1],pt[2],opening,f))
    m.stitch([row[0] for row in rings],closed=False)
    m.stitch([row[1] for row in rings],closed=False)
    m.region='Rahang'
    for side in (-1,1):
        mouth=[]
        for x,h,w,g,f in slit:
            mouth.append([
                m.put((x,h+.007,w*side*.998),rgb('1a0e19')),
                m.put((x,h,w*side*.967),rgb('110c18')),
                m.put((x-.014*f,h-g-.007,w*side*(.994-.024*f)),rgb('361425'),0.,.63)])
        m.stitch(mouth,reverse=side==1,closed=False)
        if hd:
            for j in range(11):
                x=.918+j*.0365
                _,h,w,g,f=at(slit,x)
                if g<.008: continue
                width=.014+.003*f
                for top in (True,False):
                    tip=(x-.009,h-g*.56,(w+.008)*side) if top else (x-.018,h-g*.66,(w+.007)*side)
                    height=h+.002 if top else h-g-.001
                    offset=0 if top else -.014
                    a=m.put((x+offset-width,height,(w+.006+width*.53)*side),ivory,.17,0 if top else .63)
                    b=m.put((x+offset+width,height,(w+.006-width*.53)*side),ivory,.17,0 if top else .63)
                    c=m.put(tip,rgb('f2f3e7'),.09,0 if top else .63)
                    m.faces.append((a,b,c) if (side>0) != top else (a,c,b))
        # Slit nostril
        m.orb((1.397,-.003,side*(outer(profile,1.397,-.003)-.003)),(.023,.009,.01),
              rgb('172e3f'),0,0,9,5,basis_for((.48,.08,side)))
    eye(m,profile,1.112,.063,.055 if hd else .067,rgb('ff6944') if enemy else gold,hd)
    m.region='Insang'
    for s in (-1,1):
        for i in range(5):
            pts=[]
            count=10 if hd else 5
            for j in range(count+1):
                f=j/count
                x=.789-.062*i+.023*sin(pi*f)-.04*f+.011*(i-2)*f
                h=.110-.014*i-(.271-.013*i)*f
                pts.append((x,h,s*outer(profile,x,h)))
            radii=[.001+.0125*(sin(pi*j/count)**.73) for j in range(count+1)]
            m.cord(pts,radii,rgb('0b192b'),seg=7 if hd else 4)
            if hd:
                m.cord([(x-.01,h,z+s*.003) for x,h,z in pts],[r*.42 for r in radii],
                       rgb('6998a8'),seg=5)
    pale=rgb('ff724e') if enemy else turquoise
    target=rgb('ff8957') if enemy else rgb('6affff')
    # Each luminous organ lies on the actual elliptical cross-section, not a billboard.
    m.region='Rasi'
    rng=random.Random(1102)
    for side in (-1,1):
        for i in range(15 if hd else 8):
            x=-1.22+i*(.117 if hd else .215)
            line=.105+.089*sin(4*x)+.044*sin(10*x)
            def dapple(x,a,r,glow,stretched):
                shape=[]
                n=11 if hd else 6
                for k in range(n):
                    angle=k*tau/n
                    station=at(profile,x+r*stretched*cos(angle))
                    t=a+sin(angle)*r*2/(station[1]-station[2])
                    px,y,z=hull(station,t,.0036)
                    shape.append(m.put((px,y,z*side),target,glow))
                m.faces.append(shape if side>0 else shape[::-1])
            dapple(x,line,.008+.011*smooth(-1.36,-.31,x),1.,1.17+.23*sin(16*x))
            if hd:
                for j in range(4):
                    ax=x+rng.uniform(-.046,.046)
                    dapple(ax,.37+j*.23+.07*sin(x*14)+rng.uniform(-.08,.08),
                           rng.uniform(.005,.013)*(.8+.27*sin(8*x)),rng.uniform(.31,.91),1.28)
                dapple(x+.044,line-.14,rng.uniform(.004,.009),.53,1.5)
        if hd:
            for j in range(24):
                x=.525+rng.random()*.68
                dapple(x,.49+rng.random()*.72,rng.uniform(.004,.009),.57,1.4)

    m.region='Sirip'
    def paint(f,s,t):
        c=mix(slate,deep,.14+.9*f)
        if enemy: c=mix(c,rgb('51233e'),.54)
        rim=smooth(.82,.99,f)
        edge=smooth(.89,1.,s)*smooth(.14,.85,f)
        e=.75*rim+.43*edge
        c=mix(c,pale,.65*(rim+edge*.82))
        return c,e
    def wing(f,s,t):
        c,e=paint(f,s,t)
        if t<0: c=mix(c,light,.56*(1-f))
        return c,e
    def fin(points,side=0,small=False):
        m.fin(points,wing if side else paint,side,steps=(3 if hd else 1),
              seg=(10 if small else 16) if hd else 7,zone=.27 if side else 0.)
    fin([(.341,-.301,.25,0,.094),(.25,-.222,.382,0,.055),(.086,-.22,.563,0,.029),
         (-.083,-.264,.714,0,.017),(-.215,-.302,.788,0,.009),(-.302,-.31,.804,0,.001)])
    fin([(-.74,-1.025,.106,0,.042),(-.816,-.961,.189,0,.018),(-.968,-.977,.252,0,.002)],small=True)
    fin([(-.897,-1.137,-.016,0,.025),(-.97,-1.11,-.102,0,.013),(-1.088,-1.107,-.151,0,.001)],small=True)
    # Asymmetric fork in a thresher-like caudal fin.
    fin([(-1.116,-1.47,.044,0,.058),(-1.231,-1.59,.168,0,.038),
         (-1.385,-1.61,.321,0,.021),(-1.61,-1.773,.499,0,.012),
         (-1.821,-1.857,.608,0,.006),(-1.887,-1.894,.617,0,.001)])
    fin([(-1.155,-1.50,.083,0,.052),(-1.271,-1.561,-.031,0,.035),
         (-1.431,-1.613,-.208,0,.021),(-1.601,-1.686,-.322,0,.01),
         (-1.711,-1.722,-.353,0,.001)])
    for side in [-1,1]:
        fin([(.508,-.017,-.113,.154,.07),(.397,-.095,-.151,.298,.043),
             (.166,-.19,-.219,.471,.025),(-.097,-.336,-.325,.645,.018),
             (-.342,-.451,-.409,.779,.009),(-.498,-.509,-.457,.827,.001)],side)
        fin([(-.342,-.643,-.141,.054,.04),(-.462,-.642,-.185,.138,.027),
             (-.747,-.764,-.261,.246,.002)],side,True)
    if name=='Busur':
        # A pelagic elder with an elongated tail and gold light organs.
        for i,(x,z,h) in enumerate(m.v):
            r,g,b,a=m.c[4*i:4*i+4]
            k=smooth(-1.26,-1.89,x)*smooth(.036,.379,h)
            m.v[i]=(x-.79*k,z,h+.446*k)
            if r>g*1.24 and g>0.17:
                m.c[4*i:4*i+3]=rgb('ffca4a')
                m.uv[i]=(.94,m.uv[i][1])
            elif r<.48:
                m.c[4*i:4*i+3]=(b*.44,g*.53,b*.87)
        m.region='Mahkota'
        for j in range(6):
            x=.43-.169*j
            y=at(profile,x)[1]-.032
            for sign in (-1,1):
                def plume(f,s,t):
                    return mix(deep,gold,smooth(.3,.81,f)),.91*f
                m.fin([(x,x-.18,y,.051,.028),(x-.084,x-.247,y+.119,.144,.025),
                       (x-.46,x-.479,y+.214+.042*j,.266,.001)],
                      plume,sign,2,7,.27)
    return m.build(position)

hero=shark('Niskala',(0,0,1.2))
lite=shark('NiskalaLite',(0,0,-4.1),False)
shark('Busur',(.15,0,-2.23),False,True)
shark('Bara',(0,0,-.55),False,True)

# Young reef fish and open-water hunters. Each species has its own proportions,
# pattern, swimming silhouette, tail sweep and eye placement.
FISH={
    'Teri': dict(height=.29, width=.161, pinch=.068, nose=.93, eye=(.658,.041,.081),
                 top='0c788d', flank='42eae0', belly='f8ffec', fin='ffc440', accent='e0ffff'),
    'Kepe': dict(height=.539,width=.173,pinch=.121,nose=.812,eye=(.618,.083,.08),
                 top='ff9b18',flank='ffc637',belly='fff7cd',fin='ff9a16',accent='ffe98d'),
    'Botana': dict(height=.455,width=.18,pinch=.112,nose=.83,eye=(.599,.112,.089),
                  top='2336a6',flank='277efd',belly='93edff',fin='ffb923',accent='6af2ff'),
    'Cakalang': dict(height=.326,width=.226,pinch=.077,nose=.993,eye=(.692,.052,.066),
                    top='112856',flank='589abb',belly='fff8db',fin='ffb72e',accent='daedff'),
    'Lepu': dict(height=.364,width=.2,pinch=.141,nose=.87,eye=(.586,.121,.079),
                top='6e1a35',flank='e54629',belly='ffb283',fin='dd3a29',accent='fff6db'),
    'Napoleon': dict(height=.463,width=.228,pinch=.16,nose=.878,eye=(.587,.081,.072),
                    top='106883',flank='28bead',belly='87ecd0',fin='187c82',accent='b2ffda'),
    'Barakuda': dict(height=.192,width=.122,pinch=.052,nose=1.084,eye=(.655,.037,.06),
                    top='28193e',flank='935585',belly='f6bec0',fin='fb4b48',accent='ff9360')
}
def fish(name,index):
    m=Sculpt(name)
    spec=FISH[name]
    hi,wid,pinch,nose=[spec[key] for key in ('height','width','pinch','nose')]
    top,flank,belly,fin,accent=[rgb(spec[key]) for key in ('top','flank','belly','fin','accent')]
    short=name in ('Kepe','Botana','Lepu','Napoleon')
    lean=name in ('Teri','Cakalang','Barakuda')
    low=name=='Teri'
    barb=name=='Barakuda'
    bump=name=='Napoleon'
    lion=name=='Lepu'
    high=.115 if bump else 0.
    h=hi
    profile=list(spline([
        (-.79,.59*pinch,-.59*pinch,.026),(-.68,pinch,-pinch,.18*wid),
        (-.49,.54*hi,-.49*hi,.382*wid),(-.19,.865*hi,-.874*hi,.76*wid),
        (.204,hi,-hi,wid),(.446,.942*hi+high,-.856*hi,.91*wid),
        (nose*.743,.682*hi+high*.75,-.649*hi,.715*wid),
        (nose*.91,.196*hi,-.433*hi,.427*wid),(nose,.004*hi,-.164*hi,.131*wid),
        (nose*1.015,-.068*hi,-.073*hi,.006)],2 if low else 4 if short or barb else 3))
    rings=[]
    segments=14 if low else 24 if short else 16
    for row in profile:
        ring=[]
        for j in range(segments):
            a=j*tau/segments
            x,y,z=hull(row,a)
            p=sin(a)
            c=mix(flank,top,smooth(-.05,.93,p))
            c=mix(c,belly,smooth(-.1,-.91,p))
            g=.0
            if name=='Teri':
                line=.09*sin(4.5*x)
                g=.63*smooth(.3,.06,abs(p-line))
                c=mix(c,accent,g*1.5)
                c=mix(c,rgb('ffe58f'),.89*smooth(.13,.033,abs(p+.39)))
            if name=='Kepe':
                k=x-.118*p+.093*sin(p*3.3)
                # Dark eye bar and two pearlescent vertical ribbons
                c=mix(c,rgb('281f36'),smooth(.102,.048,abs(k-.63)))
                d=min(abs(k+.219),abs(k-.211))
                c=mix(c,rgb('813423'),smooth(.13,.074,d))
                c=mix(c,ivory,smooth(.096,.042,d))
            if name=='Botana':
                j=.22+.35*cos(3.8*x)
                dark=max(smooth(.212,.065,abs(p-j)),
                         smooth(.23,.114,abs(p+.02))*smooth(.43,-.45,x))
                c=mix(c,rgb('080e2e'),dark)
                c=mix(c,fin,smooth(-.46,-.641,x))
            if name=='Cakalang':
                d=abs(sin(p*14+.21*sin(5*x)))
                c=mix(c,top,.79*smooth(-.18,-.33,p)*smooth(.68,.12,x)*smooth(.68,.12,d))
                c=mix(c,gold,smooth(.16,.028,abs(p-.04))*.6)
            if lion:
                mask=abs(sin(16*x-1.61*p+.45*cos(p*4+3*x)))
                c=mix(c,accent,smooth(.57,.124,mask))
            if bump:
                c=mix(c,rgb('d4fb66'),.58*smooth(.41,.08,abs(sin(27*x+sin(8*p)))))
                c=mix(c,rgb('255676'),smooth(.12,.054,abs(p-.18-.21*cos(5*x)))*smooth(.2,.65,x))
            if barb:
                c=mix(c,rgb('251730'),smooth(.92,.14,abs(sin(17*x-abs(1.6*p))))*
                      smooth(-.4,.32,p)*smooth(.61,.27,x))
                c=mix(c,rgb('fd977a'),smooth(.11,.028,abs(p+.37)))
            ring.append(m.put((x,y,z),c,g))
        rings.append(ring)
    m.stitch(rings)
    eye(m,profile,*spec['eye'],gold if not barb else rgb('ff512e'),False)
    def scale(f,s,t):
        c=mix(top,fin,smooth(-.3,.52,f))
        c=mix(c,accent,.83*smooth(.76,1.,f))
        if lion: c=mix(c,accent,smooth(.68,.29,abs(sin(f*13))))
        return c,.21*f
    def dorsal(f,s,t):
        c=mix(top,flank,.35*s)
        c=mix(c,fin,smooth(.23,.81,f))
        return mix(c,accent,smooth(.87,1.,f)*.63),.18*f
    m.region='Sirip'
    # The webs and lobes meet at a common caudal peduncle.
    for side in (-1,1):
        if short:
            m.fin([(-.612,-.948,-side*.024,0,.04),(-.683,-.97,side*.125,0,.025),
                   (-.841,-.95,side*.237,0,.02),(-.909,-.922,side*.253,0,.001)],scale,
                  steps=2,seg=8)
        else:
            m.fin([(-.636,-.85,-side*.014,0,.025),(-.72,-.916,side*.103,0,.022),
                   (-.896,-.986,side*.254,0,.014),(-1.064,-1.067,side*.362,0,.0005)],scale,
                  steps=1 if low else 2,seg=8)
        if lion:
            for n in range(6):
                f=n/5
                span=.33+f*.27
                m.fin([(.394,.186,-.03,wid*.54,.045),(.22-f*.36,.098-f*.41,-.09-f*.24,span*.77,.018),
                       (.095-f*.71,.082-f*.71,-.19-f*.43,span,.002)],scale,
                      side,2,6,.27)
        else:
            m.fin([(.461,.114,-.039,.77*wid,.062),(.219,-.093,-.098,wid*1.31,.035),
                   (-.209,-.233,-.203,.29 if lean else .337,.001)],scale,
                  side,1 if low else 2,7,.27)
        m.fin([(.09,-.256,-hi*.59,wid*.39,.041),(-.128,-.307,-hi,.84*wid,.023),
               (-.341,-.373,-hi*1.19,wid,.001)],dorsal,side,1,6,.27)
    if lion:
        for j in range(10):
            x=.52-.096*j
            y=at(profile,x)[1]-.074
            reach=.55-.026*j
            m.fin([(x,x-.12,y,0,.025),(x-.111,x-.223,y+reach*.49,0,.018),
                   (x-.298,x-.306,y+reach,0,.002)],scale,steps=3,seg=7)
        for s in (-1,1):
            m.cord([(.616,.121,.10*s),(.571,.32,.147*s),(.633,.49,.13*s)],
                   [.045,.024,.001],accent,.21,seg=5)
    elif short:
        m.fin([(.671,-.517,.38*h,0,.083),(.434,-.612,h*.945,0,.049),
               (-.034,-.653,h*1.241,0,.019),(-.377,-.413,h*1.36,0,.002)],dorsal,
              steps=2,seg=10)
    else:
        m.fin([(.428,-.272,.62*hi,0,.048),(.134,-.167,1.089*hi,0,.032),
               (-.128,-.154,hi+(.184 if not low else .127),0,.001)],dorsal,steps=2,seg=7)
    m.fin([(.02,-.55,-h*.47,0,.038),(-.159,-.61,-h*.991,0,.029),
           (-.587,-.606,-h*(1.36 if short else 1.26),0,.001)],dorsal,
          steps=1 if low else 2,seg=7)
    if barb or name=='Cakalang':
        for j in range(5):
            x=-.113*j
            for s in (-1,1):
                y=at(profile,x)[1 if s==1 else 2]
                m.fin([(x,x-.17,y*.78,0,.024),(x-.169,x-.18,y+s*(.107-.011*j),0,.001)],
                      scale,steps=2,seg=6)
    if not low:
        for s in (-1,1):
            pts=[]
            for i in range(8):
                f=i/7
                x=.397-.059*sin(f*pi)+.112*f
                y=(.458-f*1.05)*h
                pts.append((x,y,outer(profile,x,y)*s))
            m.cord(pts,[.004+sin(i/7*pi)*.009 for i in range(8)],mix(top,ink,.36),seg=5)
            pts=[]
            for i in range(6):
                f=i/5
                x=nose*(.793+.209*f)
                y=-h*(.166+.077*sin(f*2.6)-.098*f)
                pts.append((x,y,s*outer(profile,x,y)))
            m.cord(pts,[.003,.014,.012,.011,.009,.005],ink,seg=6)
    return m.build((3+(index%2)*2.43,0,2.54-(index//2)*1.83))

for i,species in enumerate(FISH):
    fish(species,i)

def manta():
    m=Sculpt('Pari')
    profile=list(spline([(-.85,.01,-.01,.033),(-.39,.117,-.096,.183),
            (.027,.212,-.168,.315),(.37,.15,-.135,.354),(.58,.023,-.023,.261)],4))
    m.stitch([[m.put(hull(row,j*tau/20),mix(ivory,deep,smooth(-.24,.043,sin(j*tau/20))))
               for j in range(20)] for row in profile])
    eye(m,profile,.451,.049,.049,light,False)
    for side in (-1,1):
        m.region='Kepala'
        m.cord([(.29,.019,.285*side),(.54,.031,.32*side),(.74,.051,.281*side),
                (.92,.105,.243*side)], [.08,.098,.072,.009],deep,seg=8)
        m.region='Sayap'
        def wing(f,s,t):
            c=mix(deep,slate,.45*f)
            c=mix(c,ivory,smooth(.18,.46,f)*smooth(.57,.94,s)*.65)
            return (c if t>0 else light),.0
        m.fin([(.45,-.48,.0,.12,.159),(.373,-.543,.034,.363,.107),
               (.198,-.452,.078,.789,.057),(-.092,-.523,.11,1.23,.028),
               (-.436,-.588,.237,1.506,.014),(-.649,-.658,.325,1.67,.001)],
              wing,side,4,14,.27)
    m.region='Ekor'
    m.cord([(-.592,.035,0),(-.991,.012,0),(-1.38,-.116,0),(-2.04,-.18,.043)],
           [.072,.032,.019,.004],slate)
    m.build((-4.43,0,2.17)).rotation_euler.x=.7

manta()

def distant():
    # A tiny 3D herring for the distant schools that only span a handful of pixels.
    m=Sculpt('Kawanan')
    profile=[(-.71,.067,-.067,.039),(-.36,.18,-.18,.09),
             (.27,.232,-.228,.132),(.681,.147,-.132,.11),(.919,.008,-.009,.01)]
    m.stitch([[m.put(hull(row,j*tau/6),slate) for j in range(6)] for row in profile])
    for s in (-1,1):
        m.fin([(-.551,-.84,-.031*s,0,.024),(-1.045,-1.055,.332*s,0,.001)],
              lambda f,q,t:(slate,0.),steps=1,seg=4)
    m.fin([(.268,-.234,.127,0,.029),(-.092,-.098,.374,0,.001)],
          lambda f,q,t:(slate,0.),steps=1,seg=4)
    m.build((5.43,0,-2.95))

distant()
rng=random.Random(3489)

def crag(m,c,r,base,rows=7,seg=11):
    rings=[]
    phase=rng.random()*tau
    for i in range(rows+1):
        ring=[]
        for j in range(seg):
            a=i*(pi-.004)/rows-pi*.5+.002
            f=j*tau/seg
            d=1+.099*cos(f*4+phase)+.078*sin(7*a+f)+rng.uniform(-.074,.074)*cos(a)
            off=ellipsoid((sin(f)*cos(a),sin(a),cos(f)*cos(a)),r)
            v=Vector(c)+off*d
            k=rng.uniform(.86,1.11)*(.67+.48*sin(a))
            color=tint(mix(base,rgb('52968a'),smooth(.4,.96,sin(a))*.52),k)
            ring.append(m.put(v,color))
        rings.append(ring)
    m.stitch(rings,reverse=True)

def sponge(m,c,h,r,col,edge):
    rings=[]
    lean=rng.uniform(-.32,.32)
    for y,k,b in [(0,.81,.18),(.32,.72,.55),(.69,.89,.72),(.97,1.,1.),(1.,.88,1.),
                  (.99,.7,.84),(.67,.52,.12),(.61,.005,.012)]:
        ring=[]
        for j in range(11):
            a=j*tau/11
            w=k*r*(1+.08*sin(3*a+c[0]))
            p=(c[0]+w*cos(a)+lean*h*y,c[1]+y*h+.067*sin(2*a+1)*r,c[2]-w*sin(a))
            ring.append(m.put(p,tint(mix(col,edge,smooth(.86,.996,y)),b*(.94+.08*sin(j*13))),
                              .39*smooth(.93,1.,y),.27))
        rings.append(ring)
    m.stitch(rings,reverse=True)

def branch(m,origin,scale,direction,level,base,tip):
    v=Vector(direction).normalized()
    middle=origin+scale*Vector((v.x,.81*v.y,v.z))*.51
    end=origin+v*scale
    radius=scale*(.136 if level>0 else .17)
    def color(t):
        return mix(base,tip,smooth(.21,1.,t)*.98) if level==0 else tint(base,.92-.11*level+.24*t)
    m.cord([origin,middle,end,end+v*radius*.67],[radius*1.23,radius,radius*.73,.003],
           color,.07 if level else .31,.27,6)
    if level:
        for i in range(3):
            a=rng.uniform(0,tau)+i*2
            d=Vector((sin(a),rng.uniform(.36,1.61),cos(a)))+v*rng.uniform(.02,.83)
            branch(m,end if i==0 else middle+.29*v*scale,scale*rng.uniform(.56,.79),
                   d,level-1,base,tip)

def plate(m,c,r,base,frill):
    rings=[]
    phase=c[0]*5+c[2]
    for k,h in [(.01,0),(.32,.02),(.66,.06),(.94,.16),(1.,.19),
                (.984,.12),(.71,-.01),(.18,-.16),(.001,-.23)]:
        ring=[]
        for j in range(23):
            a=tau*j/23
            d=r*k*(1+.118*sin(5*a+phase)+.097*cos(3*a))
            y=r*(h+k*(.075*sin(a*5+phase)+.064*sin(3*a+1.)+.035*cos(7*a)))
            col=mix(base,frill,smooth(.89,1.,k))
            col=tint(col,.47+.5*k if h>=0 else .37)
            ring.append(m.put((c[0]+d*cos(a),c[1]+y,c[2]-d*sin(a)),col,.17 if k>.96 else 0.))
        rings.append(ring)
    m.stitch(rings)

def garden(name,location,cold=False):
    m=Sculpt(name)
    m.region='Batu'
    crag(m,(0,-.42,0),(1.71,.92,.88),rgb('12485a'),10,20)
    for i in range(16):
        a=i*tau/16
        s=rng.uniform(.19,.46)
        crag(m,(cos(a)*1.4,rng.uniform(-.46,.13),sin(a)*.58),(s,s*.86,s*.8),rgb('295464'))
    m.region='Acropora'
    for j in range(4):
        c=Vector((-1.2+j*.76,rng.uniform(.12,.27),-.21))
        base=rgb('1651a1' if cold else 'd97145')
        tip=rgb('5efbec' if cold else 'ffe497')
        branch(m,c,rng.uniform(.38,.64),(.27*cos(j*7),1,rng.uniform(-.21,.32)),2,base,tip)
    m.region='Spons'
    for j in range(14):
        x=rng.uniform(-.71,.7)
        sponge(m,(x,.221,rng.uniform(.24,.47)),rng.uniform(.21,.68),rng.uniform(.061,.136),
               rgb('68329e' if cold else 'cb4929'),rgb('76ebfe' if cold else 'ffd477'))
    m.region='Karang meja'
    for j in range(7):
        x=(-1 if j%2==0 else 1)*rng.uniform(.7,1.34)
        plate(m,(x,.09+j*.069,rng.uniform(.25,.63)),rng.uniform(.31,.59),
              rgb('2742a6' if cold else 'f26954'),rgb('98ffff' if cold else 'ffdf8b'))
    m.build(location,mat=stone,collection=reef)

garden('Taman',(-4.66,0,-.83))
garden('Palung',(-4.66,0,-3.58),True)

def look(o,p,target):
    o.location=p
    o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()

def softbox(pos,c,power,width):
    lamp=bpy.data.lights.new('Pendar',type='AREA')
    lamp.energy=power
    lamp.color=c
    lamp.shape='DISK'
    lamp.size=width
    ob=bpy.data.objects.new('Cahaya',lamp)
    studio.objects.link(ob)
    look(ob,pos,(0,0,0))

softbox((3,-4,6),(.81,.97,1),1200,6)
softbox((-3,-3,2),(.54,.85,1),491,5)
softbox((0,3,4),(.21,.82,1),1266,4)
softbox((3,-3,-6),(.37,.65,1),425,6)
camera=bpy.data.objects.new('Kamera',bpy.data.cameras.new('Katalog'))
studio.objects.link(camera)
camera.data.type='ORTHO'
camera.data.ortho_scale=15.1
scene.camera=camera
look(camera,(0,-17,1.94),(0,0,-.79))
scene.render.engine='CYCLES'
scene.cycles.samples=32
scene.cycles.use_denoising=False
scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.014,.081,.181,1)
scene.render.resolution_x=1680
scene.render.resolution_y=1080
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.shading.color_type='VERTEX'
        space.shading.light='STUDIO'
        space.shading.show_cavity=True
        space.overlay.show_overlays=False
        space.region_3d.view_perspective='CAMERA'
        space.region_3d.view_camera_zoom=8
bpy.ops.object.select_all(action='DESELECT')
hero.select_set(True)
bpy.context.view_layer.objects.active=hero
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art'/'Niskala.blend'),compress=True)
