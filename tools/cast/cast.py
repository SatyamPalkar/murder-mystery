"""Builds each person of the Blackmere cast: head, clothes, hats, hair, props and poses."""
from rb import *
import numpy as np, bmesh, random, zlib
from mathutils import Matrix, Quaternion
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageFilter

TAU=math.tau
def srgb(h):                      # '#rrggbb' -> 0..1 sRGB
    return np.array([int(h[i:i+2],16)/255 for i in(1,3,5)])
def lin(h):
    c=srgb(h); c=np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); return (*c,1)
smooth=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))

# ---------------------------------------------------------------- textures
def hsv(a):
    mx=a.max(2); mn=a.min(2); d=mx-mn+1e-6; r,g,b=a[...,0],a[...,1],a[...,2]
    h=np.where(mx==r,((g-b)/d)%6,np.where(mx==g,(b-r)/d+2,(r-g)/d+4))*60
    return h,d/(mx+1e-6),mx
def dye(a,mask,colour,ref=None,gamma=1.,soft=1.5):
    """Re-dye cloth: keep the weave and folds, change the colour."""
    l=a@np.array([.3,.59,.11]); r=ref or max(.02,np.median(l[(mask>.5)&(l>.045)])); k=(l/r)**gamma
    new=np.clip(srgb(colour)*k[...,None],0,1)
    m=mask.astype(float)
    if soft: m=np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.GaussianBlur(soft)))/255.
    return a*(1-m[...,None])+new*m[...,None]
def skin_mask(a):
    h,s,v=hsv(a); return (h>5)&(h<36)&(s>.22)&(s<.72)&(v>.42)
def tone(a,mask,colour):
    """Shift skin to another complexion."""
    ref=np.array([np.median(a[...,i][mask]) for i in range(3)]); m=np.asarray(Image.fromarray((mask*255).astype('uint8')).filter(ImageFilter.GaussianBlur(2)))/255.
    new=np.clip(a*(np.asarray(colour)/ref),0,1); return a*(1-m[...,None])+new*m[...,None]
def neck_colour(tex):
    a=load(tex); h=a.shape[0]; p=a[int(h*.60):int(h*.68),int(h*.42):int(h*.58)]; return np.median(p.reshape(-1,3),0)
def load(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32)/255
def as_image(name,a):
    p=f'/home/user/three/work/tex/{name}.png'; os.makedirs(os.path.dirname(p),exist_ok=True)
    Image.fromarray((np.clip(a,0,1)*255+.5).astype('uint8')).save(p,compress_level=1); return bpy.data.images.load(p,check_existing=False)
def folder(n): return glob.glob(f'{ROOT}Avatars/*/{n}')[0]+'/Textures'
def tex(n,k): return glob.glob(f'{folder(n)}/*_{k}_color.tga')[0]

# ---------------------------------------------------------------- materials
def plain(name,colour,rough=.8,metal=0,sheen=0,bump=0,scale=900,alpha=1,coat=0,emit=0,sss=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; I=b.inputs
    I['Base Color'].default_value=lin(colour); I['Roughness'].default_value=rough; I['Metallic'].default_value=metal; I['Sheen Weight'].default_value=sheen; I['Sheen Roughness'].default_value=.4
    I['Coat Weight'].default_value=coat
    if emit: I['Emission Color'].default_value=lin(colour); I['Emission Strength'].default_value=emit
    if sss: I['Subsurface Weight'].default_value=sss; I['Subsurface Scale'].default_value=.004
    if bump:
        t=nt.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=scale; t.inputs['Detail'].default_value=4
        g=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(g.outputs['Object'],t.inputs['Vector'])
        u=nt.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value=bump; u.inputs['Distance'].default_value=.002
        nt.links.new(t.outputs[0],u.inputs['Height']); nt.links.new(u.outputs[0],I['Normal'])
        mix=nt.nodes.new('ShaderNodeMapRange'); mix.inputs[3].default_value=.8; mix.inputs[4].default_value=1.2; nt.links.new(t.outputs[0],mix.inputs[0])
        h=nt.nodes.new('ShaderNodeVectorMath'); h.operation='SCALE'; h.inputs[0].default_value=lin(colour)[:3]; nt.links.new(mix.outputs[0],h.inputs[3]); nt.links.new(h.outputs[0],I['Base Color'])
    return m
def hair_mat(name,colour,melanin=None,rough=.3):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=lin(colour); b.inputs['Roughness'].default_value=.45; b.inputs['Specular IOR Level'].default_value=.35; return m
def glass():
    m=bpy.data.materials.new('glass'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; t=nt.nodes.new('ShaderNodeBsdfTransparent'); x=nt.nodes.new('ShaderNodeMixShader'); x.inputs[0].default_value=.10
    b.inputs['Roughness'].default_value=.03; b.inputs['Base Color'].default_value=(.8,.85,.9,1); nt.links.new(t.outputs[0],x.inputs[1]); nt.links.new(b.outputs[0],x.inputs[2]); nt.links.new(x.outputs[0],nt.nodes['Material Output'].inputs[0]); return m

# ---------------------------------------------------------------- the person
class Person:
    def __init__(s,sex,body,head,facial=True):
        s.sex=sex; s.arm,s.body=avatar(body,False); a2,s.head=avatar(head,facial); s.extra=[]; s.live=[]
        s.keep(s.body,lambda m:'body' in m); s.keep(s.head,lambda m:'body' not in m)
        for md in s.head.modifiers:
            if md.type=='ARMATURE': md.object=s.arm
        M=s.head.matrix_world.copy(); s.head.parent=s.arm; s.head.matrix_world=M; bpy.data.objects.remove(a2)
        s.bodyname,s.headname=body,head; s.eyes()
        md=s.body.modifiers.new('round','SUBSURF'); md.levels=0; md.render_levels=1; md.boundary_smooth='PRESERVE_CORNERS'
    def keep(s,o,ok):
        bm=bmesh.new(); bm.from_mesh(o.data); bad=[f for f in bm.faces if not ok(o.data.materials[f.material_index].name)]
        bmesh.ops.delete(bm,geom=bad,context='FACES'); bm.to_mesh(o.data); bm.free()
    def drop(s,o,test):
        """Remove faces for which test(centre in world space, uv centre, material name) is true."""
        bm=bmesh.new(); bm.from_mesh(o.data); uv=bm.loops.layers.uv.active; W=o.matrix_world; bad=[]
        for f in bm.faces:
            u=sum((l[uv].uv for l in f.loops),Vector((0,0)))/len(f.loops)
            if test(W@f.calc_center_median(),u,o.data.materials[f.material_index].name): bad.append(f)
        bmesh.ops.delete(bm,geom=bad,context='FACES'); bm.to_mesh(o.data); bm.free(); return len(bad)
    def eyes(s):
        m=bpy.data.materials.new('eye'); src=[x for x in s.head.data.materials if 'head' in x.name][0]; i=[x.name for x in s.head.data.materials].index(src.name)
        m=src.copy(); m.name='eye'; b=[n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'][0]
        for k in('Roughness','Normal'):
            for l in list(b.inputs[k].links): m.node_tree.links.remove(l)
        b.inputs['Roughness'].default_value=.06; b.inputs['Subsurface Weight'].default_value=0; b.inputs['Coat Weight'].default_value=.6; b.inputs['Coat Roughness'].default_value=.02
        s.head.data.materials.append(m); j=len(s.head.data.materials)-1; uv=s.head.data.uv_layers.active.data
        for p in s.head.data.polygons:
            if p.material_index!=i: continue
            u=np.mean([uv[l].uv[:] for l in p.loop_indices],0)
            if .19<u[0]<.36 and u[1]<.165: p.material_index=j
    def body_texture(s,a):
        m=[x for x in s.body.data.materials if 'body' in x.name][0]; m.node_tree.nodes['color'].image=as_image('body_'+s.id,a); return m
    def head_texture(s,a):
        im=as_image('head_'+s.id,a)
        for m in s.head.data.materials:
            if 'head' in m.name or m.name=='eye': m.node_tree.nodes['color'].image=im
    def move(s,o,fn):
        """Reshape a mesh, carrying its expressions along. fn(points in world space) returns new points."""
        W=np.array(o.matrix_world); n=len(o.data.vertices); c=np.empty(n*3,np.float32); o.data.vertices.foreach_get('co',c); c=c.reshape(-1,3)
        w=c@W[:3,:3].T+W[:3,3]; d=(fn(w)-w)@np.linalg.inv(W[:3,:3]).T
        o.data.vertices.foreach_set('co',(c+d).ravel())
        if o.data.shape_keys:
            for k in o.data.shape_keys.key_blocks:
                k.data.foreach_get('co',c.ravel()) if False else None
                q=np.empty(n*3,np.float32); k.data.foreach_get('co',q); k.data.foreach_set('co',(q.reshape(-1,3)+d).ravel().astype(np.float32))
        o.data.update()
    def add(s,o,bone=None,weights=None,like=None):
        """Attach a garment: to one bone, by given weights, or by copying the nearest skin or cloth."""
        n=len(o.data.vertices)
        if bone: o.vertex_groups.new(name=bone).add(range(n),1,'REPLACE')
        elif weights: 
            for b,w in weights.items():
                g=o.vertex_groups.new(name=b)
                for i,x in enumerate(w):
                    if x>.001: g.add([i],float(x),'REPLACE')
        else:
            src=like or s.body; W=src.matrix_world; from mathutils.kdtree import KDTree
            t=KDTree(len(src.data.vertices)); [t.insert(W@v.co,v.index) for v in src.data.vertices]; t.balance(); names=[g.name for g in src.vertex_groups]
            for v in o.data.vertices:
                acc={}
                for co,i,d in t.find_n(o.matrix_world@v.co,4):
                    for g in src.data.vertices[i].groups: acc[names[g.group]]=acc.get(names[g.group],0)+g.weight/(d+.004)
                tot=sum(acc.values())
                for b,w in acc.items():
                    if w/tot>.01: (o.vertex_groups.get(b) or o.vertex_groups.new(name=b)).add([v.index],w/tot,'REPLACE')
        md=o.modifiers.new('arm','ARMATURE'); md.object=s.arm
        with bpy.context.temp_override(object=o): 
            while o.modifiers[0]!=md: bpy.ops.object.modifier_move_up(modifier='arm')
        s.extra.append(o); return o
    def bvh(s,objs=None):
        dg=bpy.context.evaluated_depsgraph_get(); V=[];F=[]
        for o in objs or [s.body,s.head]:
            e=o.evaluated_get(dg); m=e.to_mesh(); k=len(V); V+=[e.matrix_world@v.co for v in m.vertices]; F+=[[k+i for i in p.vertices] for p in m.polygons]; e.to_mesh_clear()
        return BVHTree.FromPolygons(V,F)
    # ---- pose
    def B(s,b): return s.arm.pose.bones[b if b.startswith('Bip01') else 'Bip01 '+b]
    def at(s,b): return s.arm.matrix_world@s.B(b).head
    def spin(s,b,q):
        """Turn a bone about its own joint by a rotation given in world space."""
        p=s.B(b); M=s.arm.matrix_world@p.matrix; c=M.to_translation(); T=Matrix.Translation(c)
        p.matrix=s.arm.matrix_world.inverted()@(T@q.to_matrix().to_4x4()@T.inverted()@M); bpy.context.view_layer.update()
    def turn(s,b,axis,deg): s.spin(b,Quaternion(axis,math.radians(deg)))
    def reach(s,side,target,elbow):
        """Put a wrist somewhere, with the elbow pointing towards `elbow` (a direction)."""
        U,F,H=f'{side} UpperArm',f'{side} Forearm',f'{side} Hand'; S=s.at(U); a=(s.at(F)-S).length; b=(s.at(H)-s.at(F)).length
        d=Vector(target)+getattr(s,'off',Vector())-S; L=min(d.length,(a+b)*.995); d.normalize(); x=(a*a-b*b+L*L)/(2*L); h=math.sqrt(max(0,a*a-x*x))
        e=Vector(elbow); e=(e-d*e.dot(d)).normalized(); E=S+d*x+e*h; T=S+d*L
        s.spin(U,(s.at(F)-S).rotation_difference(E-S)); s.spin(F,(s.at(H)-s.at(F)).rotation_difference(T-s.at(F)))
    def plant(s,side,foot):
        """Put a foot back where it was (a world matrix) after the hips have moved, bending the knee."""
        U,F,H=f'{side} Thigh',f'{side} Calf',f'{side} Foot'; S,K=s.at(U),s.at(F); a=(K-S).length; b=(s.at(H)-K).length; d=foot.to_translation()-S; L=min(d.length,(a+b)*.9995); d.normalize()
        x=(a*a-b*b+L*L)/(2*L); h=math.sqrt(max(0,a*a-x*x)); e=K-S+Vector((0,-.02,0)); e=(e-d*e.dot(d)).normalized(); E=S+d*x+e*h; T=S+d*L
        s.spin(U,(K-S).rotation_difference(E-S)); s.spin(F,(s.at(H)-s.at(F)).rotation_difference(T-s.at(F))); q=(s.arm.matrix_world@s.B(H).matrix).to_quaternion(); s.spin(H,foot.to_quaternion()@q.inverted())
    def world(s,b): return s.arm.matrix_world@s.B(b).matrix
    def hips(s,by,feet=None):
        """Move the hips; the feet stay on the floor."""
        feet=feet or {q:s.world(f'{q} Foot') for q in 'LR'}; b=s.B('Pelvis'); W=s.arm.matrix_world; b.matrix=W.inverted()@Matrix.Translation(by)@W@b.matrix; bpy.context.view_layer.update()
        for q in 'LR': s.plant(q,feet[q])
    def hand(s,side,fingers,palm=None):
        """Aim the hand: fingers along one direction, palm facing another."""
        H=f'{side} Hand'; tip=lambda: (s.at(f'{side} Finger2')-s.at(H)).normalized(); s.spin(H,tip().rotation_difference(Vector(fingers).normalized()))
        if palm:
            f=Vector(fingers).normalized(); across=(s.at(f'{side} Finger1')-s.at(f'{side} Finger4')).normalized(); n=across.cross(f)*(1 if side=='L' else -1); p=Vector(palm); p=(p-f*p.dot(f)).normalized()
            ang=math.atan2(n.cross(p).dot(f),n.dot(p)); F=f'{side} Forearm'; g=(s.at(H)-s.at(F)).normalized()
            s.spin(F,Quaternion(g,ang*.62)); s.spin(H,tip().rotation_difference(f)); across=(s.at(f'{side} Finger1')-s.at(f'{side} Finger4')).normalized(); n=across.cross(f)*(1 if side=='L' else -1); s.spin(H,Quaternion(f,math.atan2(n.cross(p).dot(f),n.dot(p))))
    def curl(s,side,deg,thumb=20,fingers=(1,2,3,4)):
        for i in fingers:
            for j in('','1','2'):
                b=f'{side} Finger{i}{j}'; f=(s.at(f'{side} Finger{i}1')-s.at(f'{side} Finger{i}')).normalized(); ax=(s.at(f'{side} Finger1')-s.at(f'{side} Finger4')).normalized()
                s.turn(b,ax,(deg*(.7 if j=='' else 1))*(1 if side=='L' else -1)*(1 if side=='L' else -1))
    def action(s,name,frame):
        """Take a pose from a recorded movement, bone by bone in world space. frame runs 0..1."""
        if not hasattr(s,'acts'): s.acts={}
        if name not in s.acts:
            before=set(bpy.data.objects)
            with quiet(): bpy.ops.import_scene.fbx(filepath=glob.glob(f'{ROOT}Animations/*/{name}.max.fbx')[0])
            for o in set(bpy.data.objects)-before:
                if o.type=='ARMATURE': s.acts[name]=o
                o.hide_render=True
        rig=s.acts[name]; lo,hi=rig.animation_data.action.frame_range; drift=Vector((0,0,0))
        if 'walk' in name:                   # walk on the spot; the game moves the person
            e=[]
            for q in(lo,hi): bpy.context.scene.frame_set(int(q)); e.append(rig.matrix_world@rig.pose.bones['Bip01 Pelvis'].head)
            s.stride=(e[1]-e[0]).length; drift=(e[1]-e[0])*frame+Vector((0,e[0].y-.02,0)); drift.z=0
        f=lo+frame*(hi-lo); bpy.context.scene.frame_set(int(f),subframe=f-int(f)); W=s.arm.matrix_world; Wi=W.inverted(); P={}
        for p in s.arm.pose.bones:           # parents come before children
            rest=p.bone.matrix_local; par=p.parent; t=rig.pose.bones.get(p.name)
            local=(par.bone.matrix_local.inverted()@rest) if par else rest; base=P[par.name]@local if par else rest
            if t and not any(k in p.name for k in('Eye','Lip','Mouth','Jaw','Tongue','Cheek','Caninus','Masseter','Nose')):
                M=Wi@rig.matrix_world@t.matrix; loc=base.to_translation() if par else Wi@(W@M.to_translation()-drift); M=Matrix.Translation(loc)@M.to_quaternion().to_matrix().to_4x4()
            else: M=base
            P[p.name]=M; p.matrix_basis=local.inverted()@(P[par.name].inverted()@M if par else M) 
        bpy.context.view_layer.update()
    def face(s,**k):
        for b in s.head.data.shape_keys.key_blocks[1:]: b.value=0
        for n,v in k.items():
            hit=[b for b in s.head.data.shape_keys.key_blocks if b.name.split('_',2)[-1]==n and b.name.startswith('AK')]
            for b in hit: b.slider_min=-1; b.value=v
            if not hit: raise KeyError(n)

# ---------------------------------------------------------------- making things
def mesh(name,verts,faces,mats,index=None,subd=0,thick=0,smooth_shade=True):
    me=bpy.data.meshes.new(name); me.from_pydata([tuple(map(float,v)) for v in verts],[],faces); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    for m in(mats if isinstance(mats,list) else [mats]): me.materials.append(m)
    if index: 
        for p,i in zip(me.polygons,index): p.material_index=i
    for p in me.polygons: p.use_smooth=smooth_shade
    if thick: md=o.modifiers.new('t','SOLIDIFY'); md.thickness=thick; md.offset=0
    if subd: md=o.modifiers.new('s','SUBSURF'); md.levels=md.render_levels=subd
    return o
def sheet(name,rows,mats,matrow=None,close=True,cap=False,**k):
    """A skin over rings of points (each row the same length)."""
    n=len(rows[0]); V=[p for r in rows for p in r]; F=[];I=[]
    for i in range(len(rows)-1):
        for j in range(n if close else n-1): F.append((i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j)); I.append(matrow(i,j) if matrow else 0)
    if cap: V.append(tuple(np.mean(rows[-1],0))); c=len(V)-1; F+=[((len(rows)-1)*n+j,(len(rows)-1)*n+(j+1)%n,c) for j in range(n)]; I+=[I[-1]]*n
    return mesh(name,V,F,mats,I,**k)
def tube(name,pts,r,mat,res=8,closed=False):
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=3; sp=cu.splines.new('POLY'); sp.points.add(len(pts)-1); sp.use_cyclic_u=closed; cu.use_fill_caps=True
    for p,q in zip(sp.points,pts): p.co=(*q,1)
    o=bpy.data.objects.new(name,cu); bpy.context.scene.collection.objects.link(o); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    q=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(q); me.materials.clear(); me.materials.append(mat)
    for p in me.polygons: p.use_smooth=True
    return q
def balls(name,pts,r,mat,seg=12):
    bm=bmesh.new()
    for i,p in enumerate(pts): bmesh.ops.create_uvsphere(bm,u_segments=seg,v_segments=seg//2+2,radius=r[i] if hasattr(r,'__len__') else r,matrix=Matrix.Translation(p))
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(mat)
    for p in me.polygons: p.use_smooth=True
    o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o); return o
def join(objs):
    with bpy.context.temp_override(active_object=objs[0],selected_editable_objects=objs,object=objs[0],selected_objects=objs): bpy.ops.object.join()
    return objs[0]
def lathe(name,prof,mat,centre,n=24,**k): return sheet(name,[[(centre[0]+r*math.cos(TAU*j/n),centre[1]+r*math.sin(TAU*j/n),centre[2]+z) for j in range(n)] for r,z in prof],mat,**k)

def hat(rows,centre,tilt=(0,0),n=48,**k):
    """rows: functions of the angle (0 at the wearer's left, -90 degrees at the front) giving (x,y,z) from the centre."""
    R=Matrix.Rotation(math.radians(tilt[0]),3,'X')@Matrix.Rotation(math.radians(tilt[1]),3,'Y'); out=[]
    for f in rows: out.append([tuple(Vector(centre)+R@Vector(f(TAU*j/n))) for j in range(n)])
    return sheet('hat',out,**k)
def tuck(p,centre,rx,ry,line,tilt=(0,0),top=.085,ease=.02):
    """Hair under a hat is pressed inside it."""
    R=np.array(Matrix.Rotation(math.radians(tilt[0]),3,'X')@Matrix.Rotation(math.radians(tilt[1]),3,'Y')); C=np.array(centre)
    def fn(w):
        q=(w-C)@R; r=np.hypot(q[:,0]/rx,q[:,1]/ry); k=smooth(line-ease,line,q[:,2]); s=np.where(r>1,1/np.maximum(r,1e-6),1); s=1+(s-1)*k; q=q.copy(); q[:,0]*=s; q[:,1]*=s
        zt=top*np.sqrt(np.clip(1-(r*s)**2*.55,0,1)); q[:,2]=np.where(q[:,2]>zt,zt,q[:,2]); return q@R.T+C
    p.move(p.head,fn)

def strands(p,region,count,length,flow,mat,radius=.00035,seed=1,curlx=0,lift=.0006,name='strands'):
    """Real strands planted on the face. region(x,y,z in rest)->density 0..1; flow(x,y,z)->direction. Rebuilt for each expression."""
    thin=float(os.environ.get('HAIR','1')); count=int(count*thin); radius=radius/thin**.6
    src=p.head; W=src.matrix_world; rest=[W@v.co for v in src.data.vertices]; rnd=random.Random(seed); tri=[]; src.data.calc_loop_triangles()
    hm=[i for i,m in enumerate(src.data.materials) if 'head' in m.name]
    cand=[]
    for t in src.data.loop_triangles:
        if t.material_index not in hm: continue
        a,b,c=[rest[i] for i in t.vertices]; g=(a+b+c)/3; d=max(region(*q) for q in(a,b,c,g))
        if d>0: cand.append((t.vertices[:],((b-a).cross(c-a)).length/2,a,b,c))
    tot=sum(c[1] for c in cand); roots=[]
    for vs,area,a,b,c in cand:
        for _ in range(max(1,int(count*area/tot+rnd.random()))):
            u,v=rnd.random(),rnd.random()
            if u+v>1: u,v=1-u,1-v
            q=a*(1-u-v)+b*u+c*v
            if rnd.random()<region(*q): roots.append((vs,1-u-v,u,v,q,rnd.uniform(.6,1.15),rnd.uniform(-1,1),rnd.uniform(-1,1)))
    def build():
        dg=bpy.context.evaluated_depsgraph_get(); e=src.evaluated_get(dg); m=e.to_mesh(); E=e.matrix_world; cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=radius; cu.bevel_resolution=0; cu.resolution_u=1
        Rh=(p.arm.matrix_world@p.B('Head').matrix@p.arm.data.bones['Bip01 Head'].matrix_local.inverted()@p.arm.matrix_world.inverted()).to_3x3().normalized()
        for vs,i,j,k,q,l,r1,r2 in roots:
            P=[E@m.vertices[x].co for x in vs]; N=(P[1]-P[0]).cross(P[2]-P[0]).normalized(); o=P[0]*i+P[1]*j+P[2]*k
            d=(Rh@Vector(flow(*q))); d=(d+Vector((r1,r2,r1*r2))*.22).normalized(); d=(d-N*d.dot(N)*.9).normalized(); L=length(*q)*l if callable(length) else length*l
            sp=cu.splines.new('POLY'); sp.points.add(3)
            for t,pt in zip((0,.35,.7,1),sp.points): pt.co=(*(o+d*L*t+N*(lift+L*(.16*t-.1*t*t))),1); pt.radius=1-.75*t
        e.to_mesh_clear(); ob=bpy.data.objects.new(name,cu); cu.materials.append(mat); bpy.context.scene.collection.objects.link(ob); return ob
    p.live.append(build)
