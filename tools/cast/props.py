"""Renders the small objects that lie in the rooms: the covered body, the galoshes, the wrap, the running order, the torn silk.
   python props.py <body|shoes|wrap|paper|silk> <folder for the pictures>   then   python pack_props.py <folder> <game folder>
   paper needs order.png in the folder first: python order.py <folder>"""
import sys, os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from rb import *
import random
which,OUT=sys.argv[1:3]; s=reset(); C=s.collection.objects.link
def mat(col,rough,sheen=0,metal=0):
    m=bpy.data.materials.new('m'); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if sheen: b.inputs['Sheen Weight'].default_value=sheen
    return m
def view(center,el,ortho,yaw=-90):
    a,e=math.radians(yaw),math.radians(el); d=Vector((math.cos(a)*math.cos(e),math.sin(a)*math.cos(e),math.sin(e))); camera(Vector(center)+d*8,center,ortho=ortho)
def run(frames):
    for f in range(1,frames+1): s.frame_set(f)
def catcher():
    bpy.ops.mesh.primitive_plane_add(size=30); p=bpy.context.object; p.is_shadow_catcher=True; return p
if which=='body':
    from mathutils import Matrix, Quaternion
    import glob as G
    fac=bool(G.glob(f'{ROOT}Avatars/*/Business_Male_01/Export/*_facial.fbx')); arm,me=avatar('Business_Male_01',fac); B=arm.pose.bones; A=arm.matrix_world
    at=lambda n:A@B['Bip01 '+n].head
    def aim(a,b,to):
        bpy.context.view_layer.update(); v=(at(b)-at(a)).normalized(); R=v.rotation_difference(to.normalized()).to_matrix().to_4x4(); bn=B['Bip01 '+a]; M=A@bn.matrix; T=Matrix.Translation(M.to_translation()); bn.matrix=A.inverted()@(T@R@T.inverted()@M); bpy.context.view_layer.update()
    h=(at('Head')-at('Pelvis')).normalized(); l=(at('L UpperArm')-at('R UpperArm')); l=(l-h*l.dot(h)).normalized(); f=l.cross(h)
    aim('L UpperArm','L Forearm',l+h*.02-f*.12); aim('L Forearm','L Hand',l+h*.30-f*.05); aim('R UpperArm','R Forearm',-h-l*.25-f*.1); aim('R Forearm','R Hand',-h*.6+l*.5+f*.25)
    aim('L Thigh','L Calf',-h+l*.16); aim('R Thigh','R Calf',-h-l*.2+f*.35); aim('R Calf','R Foot',-h+l*.1-f*.4)
    for fi in range(5):          # his left hand is shut
        for part in ('','1','2'):
            bn=B.get(f'Bip01 L Finger{fi}{part}')
            if not bn: continue
            bn.rotation_mode='QUATERNION'; base=bn.rotation_quaternion.copy(); tip=B.get(f'Bip01 L Finger{fi}2') or bn; best=None
            for ax in ((0,0,1),(0,1,0),(1,0,0)):
                for sg in (1,-1):
                    bn.rotation_quaternion=base@Quaternion(ax,math.radians((28 if fi==0 else 62)*sg)); bpy.context.view_layer.update()
                    d=((A@tip.tail)-(at('L Hand')*.45+at('L Finger2')*.55)).length
                    if best is None or d<best[0]: best=(d,bn.rotation_quaternion.copy())
            bn.rotation_quaternion=best[1]; bpy.context.view_layer.update()
    e=me.evaluated_get(bpy.context.evaluated_depsgraph_get()); m=bpy.data.meshes.new_from_object(e); m.transform(e.matrix_world)
    R=Matrix((h,-l,f)).to_4x4(); m.transform(R); o=bpy.data.objects.new('dead',m); C(o)
    xs=[v.co for v in m.vertices]; lo=[min(v[i] for v in xs) for i in range(3)]; hi=[max(v[i] for v in xs) for i in range(3)]; pel=R@at('Spine2')
    o.location=(-(lo[0]+hi[0])/2,-pel.y,-lo[2]); hip=lo[2]; me.hide_render=True; arm.hide_render=True; me.hide_viewport=True; print('box',lo,hi)
    m3=m.copy(); hull=bpy.data.objects.new('hull',m3); C(hull); hull.location=o.location; hull.hide_render=True
    x=hull.modifiers.new('r','REMESH'); x.mode='VOXEL'; x.voxel_size=.022; x=hull.modifiers.new('s','SMOOTH'); x.factor=.6; x.iterations=8
    bpy.context.view_layer.update(); m4=bpy.data.meshes.new_from_object(hull.evaluated_get(bpy.context.evaluated_depsgraph_get())); hull.modifiers.clear(); hull.data=m4; print('hull',len(m4.vertices))
    hull.modifiers.new('c','COLLISION'); hull.collision.thickness_outer=.016; hull.collision.cloth_friction=8; hull.collision.use_culling=False
    fl=catcher(); fl.modifiers.new('c','COLLISION'); fl.collision.thickness_outer=.008; fl.collision.cloth_friction=12
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=130,y_subdivisions=86,size=1,location=(-.03,.09,.40)); q=bpy.context.object; q.scale=(2.22,1.36,1); q.rotation_euler=(0,0,math.radians(5)); bpy.ops.object.transform_apply(scale=True,rotation=True)
    c=q.modifiers.new('cloth','CLOTH'); c.settings.quality=8; c.settings.mass=.35; c.settings.bending_stiffness=1.2; c.settings.air_damping=2; c.settings.tension_stiffness=15; c.settings.compression_stiffness=15; c.collision_settings.collision_quality=3; c.collision_settings.distance_min=.008; c.point_cache.frame_end=90
    run(50); x=q.modifiers.new('t','SOLIDIFY'); x.thickness=.004; x=q.modifiers.new('s','SUBSURF'); x.levels=x.render_levels=2
    q.data.materials.append(mat((.105,.100,.094),.9,.2)); print('cloth top',max((q.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh().vertices),key=lambda v:v.co.z).co)
    for p in q.data.polygons: p.use_smooth=True
    view((.0,-.12,.08),50,2.2,yaw=-90-8)
    light('k',(-2.2,-1.6,1.5),(0,0,0),60,(1,.70,.42),.7); light('m',(1.0,2.0,2.0),(.2,0,.1),110,(.45,.6,1),.5); light('t',(0,-1,3.2),(0,0,0),14,(.7,.78,1),2)
    render(OUT+'/body.png',896,592,48)
if which=='shoes':
    arm,me=avatar('Male_Adult_07',True); n=[g.name for g in me.vertex_groups]; bpy.context.view_layer.update()
    keep=[]
    m=me.data; W=me.matrix_world
    for sd in 'LR':
        idx={v.index for v in m.vertices if sum(g.weight for g in v.groups if n[g.group] in(f'Bip01 {sd} Foot',f'Bip01 {sd} Toe0'))>.5}
        import bmesh; bm=bmesh.new(); bm.from_mesh(m); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.index not in idx or (W@v.co).z>.115],context='VERTS'); bmesh.ops.transform(bm,matrix=W,verts=bm.verts)
        z=[v.co.copy() for v in bm.verts]; cx=sum(v.x for v in z)/len(z); cy=sum(v.y for v in z)/len(z); lz=min(v.z for v in z)
        for v in bm.verts: v.co=Vector(((v.co.x-cx)*1.12,(v.co.y-cy)*1.05,v.co.z-lz))
        me2=bpy.data.meshes.new('g'); bm.to_mesh(me2); o=bpy.data.objects.new('g',me2); C(o); me2.materials.clear(); me2.materials.append(mat((.018,.019,.024),.2)); me2.materials.append(mat((.22,.11,.05),.8))
        x=o.modifiers.new('t','SOLIDIFY'); x.thickness=.007; x.offset=1; x.material_offset=0; x=o.modifiers.new('s','SUBSURF'); x.levels=x.render_levels=2
        for p in me2.polygons: p.use_smooth=True; p.material_index=0
        o.location=(-.11,.03,0) if sd=='L' else (.085,-.03,0); o.rotation_euler=(0,0,math.radians(6 if sd=='L' else 38))
    me.hide_render=True; catcher()
    bpy.ops.mesh.primitive_plane_add(size=.055,location=(.145,.085,.052)); t=bpy.context.object; t.scale=(1,.55,1); t.rotation_euler=(.9,.15,.35); t.data.materials.append(mat((.55,.45,.29),.8))
    view((0,.012,.04),50,.68,yaw=-65); light('k',(-1,-.8,1),(0,0,0),30,(1,.72,.45),.45); light('m',(.8,1,1.3),(0,0,0),34,(.4,.62,1),.4); light('t',(0,-1,1.6),(0,0,0),12,(.7,.8,1),.8)
    render(OUT+'/shoes.png',528,364,64)
if which=='wrap':
    # a silk wrap over a hanger, with a fringe of silver tassels
    N,K=150,90; vs=[]; fs=[]; random.seed(4)
    prof=lambda t:.5*math.sin(t*math.pi*7+.4)+.3*math.sin(t*math.pi*13+2)+.2*math.sin(t*math.pi*23)
    for j in range(K+1):
        v=j/K; z=-v*1.18; 
        for i in range(N+1):
            u=i/N; x=(u-.5)*(.36+.13*v**.7); sh=.085*abs(u-.5)*2; y=prof(u+.02*math.sin(v*5+u*9))*(.016+.05*v**.8)
            x+=(.0 if v<62/K else (v-62/K)*(.10 if i>88 else -.10)*math.exp(-abs(i-88)/16))
            vs.append((x+.012*math.sin(v*6+u*20)*v,y,z-sh*(1-v*.7)))
    for j in range(K):
        for i in range(N):
          if i==88 and j>=62: continue
          a=j*(N+1)+i; fs.append((a,a+1,a+N+2,a+N+1))
    d=bpy.data.meshes.new('w'); d.from_pydata(vs,[],fs); o=bpy.data.objects.new('w',d); C(o); [setattr(p,'use_smooth',True) for p in d.polygons]; o.modifiers.new('t','SOLIDIFY').thickness=.004; d.materials.append(mat((.010,.011,.017),.30,.4))
    sil=mat((.75,.77,.82),.45,metal=.35); gold=mat((.6,.42,.18),.35,metal=1)
    for k in range(40):
        i=round((k+.5)/40*N); x,y,z=vs[K*(N+1)+i]
        bpy.ops.mesh.primitive_cone_add(vertices=10,radius1=.0068,radius2=.0032,depth=.085+random.random()*.012,location=(x,y,z-.045)); t=bpy.context.object; t.rotation_euler=(random.uniform(-.06,.06),random.uniform(-.06,.06),0); t.data.materials.append(sil)
    cu=bpy.data.curves.new('h','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.006; sp=cu.splines.new('BEZIER'); pts=[(-.19,0,-.075),(0,0,.012),(.19,0,-.075)]; sp.bezier_points.add(2)
    for b,p in zip(sp.bezier_points,pts): b.co=p; b.handle_left_type=b.handle_right_type='AUTO'
    sp=cu.splines.new('BEZIER'); pts=[(0,0,.01),(0,0,.05),(.032,0,.082),(0,0,.112),(-.028,0,.092)]; sp.bezier_points.add(4)
    for b,p in zip(sp.bezier_points,pts): b.co=p; b.handle_left_type=b.handle_right_type='AUTO'
    h=bpy.data.objects.new('h',cu); C(h); cu.materials.append(gold)
    view((0,0,-.585),16,1.504); light('k',(-1.3,-1.5,.5),(0,0,-.5),42,(1,.72,.45),.5); light('m',(1.4,-.6,.6),(0,0,-.6),40,(.42,.58,1),.5); light('f',(0,-2,-.4),(0,0,-.6),7,(.7,.78,1),1)
    render(OUT+'/wrap.png',384,752,64)

if which=='paper':
    N=40; vs=[]; fs=[]; uv=[]
    for j in range(N+1):
        for i in range(N+1):
            u,v=i/N,j/N; vs.append(((u-.5)*.20,(v-.5)*.235,.004+.020*max(0,u+v-1.35)**1.5+.010*max(0,.35-u)*max(0,v-.4)+.0025*math.sin(v*9+1)*math.sin(u*3))); uv.append((u,v))
    for j in range(N):
        for i in range(N): a=j*(N+1)+i; fs.append((a,a+1,a+N+2,a+N+1))
    d=bpy.data.meshes.new('p'); d.from_pydata(vs,[],fs); o=bpy.data.objects.new('p',d); C(o); L=d.uv_layers.new()
    for l in d.loops: L.data[l.index].uv=uv[l.vertex_index]
    for p in d.polygons: p.use_smooth=True
    m=mat((1,1,1),.85); nt=m.node_tree; t=nt.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(OUT+'/order.png'); nt.links.new(t.outputs[0],nt.nodes['Principled BSDF'].inputs['Base Color']); d.materials.append(m)
    o.rotation_euler=(0,0,math.radians(-27)); catcher(); view((0,0,0),66,.30); light('k',(-.8,-.5,.8),(0,0,0),6.5,(1,.76,.5),.15); light('m',(.8,.5,1),(0,0,0),3,(.5,.65,1),.4)
    render(OUT+'/paper.png',576,592,64)
if which=='silk':
    random.seed(2); N=36; vs=[]; fs=[]; import mathutils.noise as no
    for j in range(N+1):
        for i in range(N+1):
            x,y=i/N*2-1,j/N*2-1; vs.append((x*.05,y*.036,.004+.012*(no.noise((x*2.1,y*2.1,3))+.6)+.004*math.sin(x*9+y*4)))
    for j in range(N):
        for i in range(N):
            x,y=(i+.5)/N*2-1,(j+.5)/N*2-1; an=math.atan2(y,x)
            if math.hypot(x,y)>.74+.14*math.sin(an*3+1)+.07*no.noise((an*5,0,1)): continue
            a=j*(N+1)+i; fs.append((a,a+1,a+N+2,a+N+1))
    d=bpy.data.meshes.new('p'); d.from_pydata(vs,[],fs); o=bpy.data.objects.new('p',d); C(o); [setattr(p,'use_smooth',True) for p in d.polygons]; x=o.modifiers.new('s','SUBSURF'); x.levels=x.render_levels=2; d.materials.append(mat((.012,.013,.019),.28,.5))
    cu=bpy.data.curves.new('h','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.0011; sp=cu.splines.new('BEZIER'); pts=[(-.012,.004,.020),(.010,-.008,.022),(.028,.004,.018),(.046,-.010,.004),(.058,.004,.003)]; sp.bezier_points.add(4)
    for b,p in zip(sp.bezier_points,pts): b.co=p; b.handle_left_type=b.handle_right_type='AUTO'
    h=bpy.data.objects.new('h',cu); C(h); cu.materials.append(mat((.8,.82,.88),.3,metal=.6)); catcher()
    view((.004,0,.004),55,.13); light('k',(-.4,-.4,.4),(0,0,0),1.6,(1,.76,.5),.1); light('m',(.4,.2,.5),(0,0,0),1.8,(.45,.62,1),.15)
    render(OUT+'/silk.png',480,352,64)
