"""Shared loading, materials, light and rendering for the Blackmere cast."""
import bpy, glob, os, math, sys, io, contextlib
from mathutils import Vector
ROOT='/home/user/three/rocketbox/Assets/'

@contextlib.contextmanager
def quiet():
    fd=os.dup(1); n=os.open(os.devnull,os.O_WRONLY); os.dup2(n,1)
    try: yield
    finally: sys.stdout.flush(); os.dup2(fd,1); os.close(fd); os.close(n)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; c=s.cycles
    c.device='CPU'; c.use_denoising=True; c.max_bounces=5; c.transparent_max_bounces=12; c.use_adaptive_sampling=True
    s.render.use_persistent_data=True; s.render.film_transparent=True; s.render.threads_mode='FIXED'; s.render.threads=int(os.environ.get('THREADS','4'))
    s.view_settings.view_transform='AgX'; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True
    w.node_tree.nodes['Background'].inputs[0].default_value=(.10,.13,.22,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
    return s

def img(path,data=False):
    i=bpy.data.images.load(path,check_existing=True)
    if data: i.colorspace_settings.name='Non-Color'
    return i

def material(m,tex,kind):
    m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); N=nt.nodes.new; L=nt.links.new
    out=N('ShaderNodeOutputMaterial'); b=N('ShaderNodeBsdfPrincipled'); L(b.outputs[0],out.inputs[0])
    get=lambda s,d=False:(lambda g: img(g[0],d) if g else None)(glob.glob(f'{tex}/*_{kind}_{s}.tga'))
    c=N('ShaderNodeTexImage'); c.image=get('color'); c.name='color'
    L(c.outputs[0],b.inputs['Base Color'])
    if kind=='opacity':
        L(c.outputs[1],b.inputs['Alpha']); b.inputs['Roughness'].default_value=.62; b.inputs['Specular IOR Level'].default_value=.08
        return
    n=get('normal',True)
    if n:
        t=N('ShaderNodeTexImage'); t.image=n; nm=N('ShaderNodeNormalMap'); nm.inputs[0].default_value=1.
        L(t.outputs[0],nm.inputs[1]); L(nm.outputs[0],b.inputs['Normal'])
    sp=get('specular',True)
    if sp:
        t=N('ShaderNodeTexImage'); t.image=sp; r=N('ShaderNodeMapRange'); r.inputs[3].default_value=.72; r.inputs[4].default_value=.32
        L(t.outputs[0],r.inputs[0]); L(r.outputs[0],b.inputs['Roughness'])
    if kind=='head':
        b.inputs['Subsurface Weight'].default_value=.12; b.inputs['Subsurface Radius'].default_value=(1,.35,.2); b.inputs['Subsurface Scale'].default_value=.006
        b.inputs['Specular IOR Level'].default_value=.4

def avatar(name,facial=True):
    d=glob.glob(f'{ROOT}Avatars/*/{name}')[0]
    before=set(bpy.data.objects)
    with quiet(): bpy.ops.import_scene.fbx(filepath=f'{d}/Export/{name}{"_facial" if facial else ""}.fbx')
    new=[o for o in bpy.data.objects if o not in before]
    arm=[o for o in new if o.type=='ARMATURE'][0]; me=max((o for o in new if o.type=='MESH'),key=lambda o:len(o.data.vertices))
    for m in me.data.materials:
        for k in('body','head','opacity'):
            if k in m.name: material(m,d+'/Textures',k)
    for p in me.data.polygons: p.use_smooth=True
    return arm,me

def light(kind,loc,to,power,color,size):
    d=bpy.data.lights.new('l','AREA'); d.energy=power; d.color=color; d.size=size
    o=bpy.data.objects.new('l',d); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    bpy.context.scene.collection.objects.link(o); return o

def camera(loc,to,lens=85,ortho=None):
    d=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',d); d.lens=lens
    if ortho: d.type='ORTHO'; d.ortho_scale=ortho
    o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera=o; return o

def render(path,w,h,spp):
    s=bpy.context.scene; s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=100; s.cycles.samples=spp; s.render.filepath=path
    with quiet(): bpy.ops.render.render(write_still=True)

def head(arm):
    b=arm.data.bones['Bip01 Head']; return arm.matrix_world@b.head_local, arm.matrix_world@b.tail_local
