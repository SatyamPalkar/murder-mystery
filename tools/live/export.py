"""One guest for the browser: a skinned figure with a face of shapes, combed hair and recorded movements, in one packed file.
   python tools/live/export.py vera|felix|iris <game folder>      writes art/live/<guest>.fig and art/live/<guest>/*.webp
   Needs what tools/cast needs (Blender as a module, Microsoft Rocketbox) and scipy. design/art.md says how the file is read."""
import sys,os,json,time,random,gzip,struct
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE+'/../cast')
ID,GAME=sys.argv[1:3]; os.environ['HAIR']='.6'
from people import *
import numpy as np, scipy.sparse as sp
from scipy.spatial import cKDTree
OUT=f'{GAME}/art/live/{ID}'; os.makedirs(OUT,exist_ok=True); began=time.time()
def note(*a): print(round(time.time()-began,1),*a,flush=True)
reset(); p=CAST[ID](); arm=p.arm; W=arm.matrix_world; man={'id':ID,'sex':p.sex,'meshes':[],'clips':{},'morphs':[],'materials':{}}
C=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)                     # Blender has z up, three.js y up

# ------------------------------------------------------------ what each guest needs
OFF=('Eye','Lip','Mouth','Jaw','Tongue','Cheek','Caninus','Masseter','Nose','Thigh','Calf','Foot','Toe')   # the face has shapes instead, and the legs are never seen
FACE_SHAPES={'BrowDownLeft','BrowDownRight','BrowInnerUp','BrowOuterUpLeft','BrowOuterUpRight','CheekPuff','CheekSquintLeft','CheekSquintRight','EyeBlinkLeft','EyeBlinkRight','EyeLookDownLeft','EyeLookDownRight','EyeLookInLeft','EyeLookInRight','EyeLookOutLeft','EyeLookOutRight','EyeLookUpLeft','EyeLookUpRight','EyeSquintLeft','EyeSquintRight','EyeWideLeft','EyeWideRight','JawForward','JawOpen','MouthClose','MouthDimpleLeft','MouthDimpleRight','MouthFrownLeft','MouthFrownRight','MouthFunnel','MouthPressLeft','MouthPressRight','MouthShrugLower','MouthShrugUpper','MouthSmileLeft','MouthSmileRight','MouthStretchLeft','MouthStretchRight','NoseSneerLeft','NoseSneerRight'}
sex=p.sex; idle=f'{sex}_idle_breathe_01'
def left(): p.reach('L',(.035,-.175,1.06),(1,.35,-.5)); p.hand('L',(-.95,-.15,-.1),(0,1,.1)); p.curl('L',22)
def bow(d): p.turn('Head',(1,0,0),d)
def right(wrist,elbow,fingers,palm,curl,head=0,tuck=None):
    def f():
        if ID=='vera': left()
        elif ID=='felix': pocket(p,'L')
        else: p.reach('L',(.075,-.19,1.06),(1,.35,-.6)); p.hand('L',(-.9,-.3,.1),(0,1,.1)); p.curl('L',20)
        p.reach('R',wrist,elbow); p.hand('R',fingers,palm); p.curl('R',curl)
        if tuck: p.curl('R',tuck,fingers=(3,4))
        if head: bow(head)
    return f
def arms_low(): p.reach('L',(.215,-.02,.90),(1,.6,0)); p.reach('R',(-.215,-.02,.90),(-1,.6,0)); p.curl('L',26); p.curl('R',26)
def clasp(): p.reach('L',(.05,-.20,1.03),(1,.45,-.4)); p.reach('R',(-.05,-.21,1.035),(-1,.45,-.4)); p.hand('L',(-.85,-.2,-.35),(0,1,-.2)); p.hand('R',(.85,-.1,-.4),(0,1,-.2)); p.curl('L',24); p.curl('R',26)
STILLS={
 'vera':{'rest':lambda:p.stand(0.),
   'own':right((-.075,-.200,1.285),(-1,.15,-.9),(.42,.18,.86),(.25,1,-.2),34,5,18), 'own2':right((-.053,-.200,1.263),(-1,.15,-.9),(.42,.18,.86),(.25,1,-.2),34,5,18), 'own3':right((-.093,-.200,1.301),(-1,.15,-.9),(.42,.18,.86),(.25,1,-.2),34,5,18),
   'breast':right((-.115,-.175,1.285),(-1,.25,-.7),(.80,.05,.55),(.1,1,0),9,6), 'offer':right((-.235,-.245,1.10),(-1,.3,-.7),(-.45,-.85,.25),(.1,.1,1),9), 'low':arms_low},
 'felix':{'rest':lambda:p.stand(0.),
   'own':right((-.085,-.225,1.375),(-1,.1,-.8),(.50,.30,.81),(.2,1,-.2),30,3,24), 'own2':right((-.070,-.225,1.385),(-1,.1,-.8),(.55,.30,.78),(.2,1,-.2),34,2,24), 'own3':right((-.095,-.225,1.362),(-1,.1,-.8),(.45,.30,.84),(.2,1,-.2),26,3,24),   # his bow tie
   'breast':right((-.105,-.215,1.325),(-1,.25,-.7),(.82,.12,.5),(.1,1,0),14,3), 'offer':right((-.25,-.27,1.16),(-1,.3,-.7),(-.40,-.85,.30),(.1,.1,1),10), 'low':arms_low},
 'iris':{'rest':clasp,
   'own':right((-.150,-.150,1.435),(-1,.0,-.6),(.45,.42,.79),(.6,.6,-.3),16,4,44), 'own2':right((-.144,-.148,1.445),(-1,.0,-.6),(.45,.42,.79),(.6,.6,-.3),16,2,44), 'own3':right((-.153,-.155,1.431),(-1,.0,-.6),(.45,.42,.79),(.6,.6,-.3),18,5,44),   # her glasses
   'breast':right((-.105,-.180,1.235),(-1,.25,-.7),(.80,.10,.55),(.1,1,0),12,5), 'offer':right((-.235,-.245,1.10),(-1,.3,-.7),(-.45,-.85,.25),(.1,.1,1),9), 'low':arms_low}}[ID]
# name in the game: recording, first and last second
CLIPS={'idle':('idle_neutral_01',0,10),'shrug':('gestic_shrug_01',0,3),'think':('gestic_thoughtful_01',0,8),'nervous':('gestic_talk_nervous_01',0,11),'sad':('gestic_talk_sad_01',0,11),'talk':('gestic_talk_neutral_01',0,11),'talk2':('gestic_talk_neutral_02',0,11),
 **({'easy':('gestic_talk_relaxed_01',0,11),'angry':('gestic_talk_excited_01',0,11),'laugh':('gestic_laugh_low',0,5)} if sex=='m' else {'easy':('gestic_talk_relaxed_01',0,11),'sure':('gestic_talk_self-assured_01',0,11),'angry':('gestic_talk_angry_01',2,13)})}
FPS=12

# ------------------------------------------------------------ joints
bones=[b.name for b in arm.data.bones if not any(k in b.name for k in OFF) and ('Pelvis' in b.name or any('Pelvis' in q.name for q in b.parent_recursive))]
assert 'Pelvis' in bones[0]
def up(n):
    b=arm.data.bones[n]
    while b.name not in bones:
        if not b.parent: return 0
        b=b.parent
    return bones.index(b.name)
parents=[bones.index(arm.data.bones[b].parent.name) if i else -1 for i,b in enumerate(bones)]
bones2=bones+['EyeL','EyeR']; HD=bones.index('Bip01 Head')
def rot(M): return np.array(M.to_3x3().normalized())
R0=[C@rot(W@arm.data.bones[b].matrix_local) for b in bones]; P0=[C@np.array((W@arm.data.bones[b].matrix_local).to_translation()) for b in bones]
def quat(R): q=Matrix(R).to_quaternion(); return [q.x,q.y,q.z,q.w]
blob=bytearray()
def put(a):
    while len(blob)%4: blob.append(0)
    o=len(blob); blob.extend(a.tobytes()); return [o,int(a.size),{'float32':'f','uint16':'H','int16':'h','uint32':'I','uint8':'B','int8':'b'}[a.dtype.name]]

# ------------------------------------------------------------ the surface
def subdivide(T,U,M,co,Wt):
    """One round of Loop subdivision: triangles, their corner uvs and materials, positions and bone weights."""
    n=len(co); E={}; opp={}
    for t in T:
        for k in range(3): a,b,c=t[k],t[(k+1)%3],t[(k+2)%3]; e=(min(a,b),max(a,b)); E.setdefault(e,len(E)); opp.setdefault(e,[]).append(c)
    r=[];c_=[];v=[]; put_=lambda i,j,w:(r.append(i),c_.append(j),v.append(w)); near=[set() for _ in range(n)]; rim=[[] for _ in range(n)]
    for (a,b),i in E.items():
        o=opp[(a,b)]; near[a].add(b); near[b].add(a)
        if len(o)==2: put_(n+i,a,.375); put_(n+i,b,.375); put_(n+i,o[0],.125); put_(n+i,o[1],.125)
        else: put_(n+i,a,.5); put_(n+i,b,.5); rim[a].append(b); rim[b].append(a)
    for i in range(n):
        if len(rim[i])==2: put_(i,i,.75); put_(i,rim[i][0],.125); put_(i,rim[i][1],.125)
        elif rim[i] or not near[i]: put_(i,i,1)
        else:
            k=len(near[i]); be=(5/8-(3/8+math.cos(TAU/k)/4)**2)/k; put_(i,i,1-k*be); [put_(i,j,be) for j in near[i]]
    S=sp.csr_matrix((v,(r,c_)),shape=(n+len(E),n)); T2=[];U2=[];M2=[]
    for t,u,m in zip(T,U,M):
        e=[n+E[(min(t[k],t[(k+1)%3]),max(t[k],t[(k+1)%3]))] for k in range(3)]; q=[(u[k]+u[(k+1)%3])/2 for k in range(3)]
        for tt,uu in(((t[0],e[0],e[2]),(u[0],q[0],q[2])),((e[0],t[1],e[1]),(q[0],u[1],q[1])),((e[2],e[1],t[2]),(q[2],q[1],u[2])),((e[0],e[1],e[2]),(q[0],q[1],q[2]))): T2.append(tt); U2.append(uu); M2.append(m)
    return T2,U2,M2,S@co,S@Wt
def rims(T):
    c={}
    for t in T:
        for k in range(3): e=(min(t[k],t[(k+1)%3]),max(t[k],t[(k+1)%3])); c[e]=c.get(e,0)+1
    return [e for e,x in c.items() if x==1]
EDGE=[]
def weld(T,co):
    """The borrowed neck of Vera meets the edge of her gown."""
    q=np.unique(np.array(rims(T)).ravel()); d,i=cKDTree(np.array(EDGE)).query(co[q]); ok=(d<.014)&(co[q,1]<1.45); m=q[ok]; mv=np.array(EDGE)[i[ok]]-co[m]; old=co.copy(); co[m]+=mv+np.array([0,-.004,-.0012])
    dd,j=cKDTree(old[m]).query(old); f=np.clip(1-dd/.03,0,1); f[q]=0; return co+mv[j]*f[:,None]
def look_of(m):
    """What the page needs to know of a plain material."""
    n=m.name.split('.')[0]
    if n=='glass': return {'kind':'glass'}
    b=m.node_tree.nodes['Principled BSDF'].inputs; v=lambda k:round(float(b[k].default_value),3); return {'kind':'plain','color':[round(float(x),4) for x in b['Base Color'].default_value[:3]],'rough':v('Roughness'),'metal':v('Metallic'),'sheen':v('Sheen Weight'),'coat':v('Coat Weight')}
def kind(o,m):
    if o is p.head and m.name.startswith('eye'): return 'eye'
    if 'head' in m.name: return 'head' if o is p.head else 'chest'
    if 'body' in m.name: return 'body'
    n=m.name; man['materials'].setdefault(n,look_of(m)); return n
def whiskers(n,co,shapes):
    """A moustache, planted on the lip so that it goes with every shape the mouth makes: thin ribbons, as part of the head."""
    V=[];T=[];D=[[] for _ in shapes]; X=np.array(p.head.matrix_world)
    for b in p.live:
        g=dict(zip(b.__code__.co_freevars,[c.cell_contents for c in b.__closure__]))
        if 'moustache' not in str(g.get('name','')) and g['mat'].name!='m': continue
        for vs,i,j,k,q,l,r1,r2 in g['roots']:
            P=[Vector((co[x]@C).tolist()) for x in vs]; N=(P[1]-P[0]).cross(P[2]-P[0]).normalized(); o=P[0]*i+P[1]*j+P[2]*k; d=Vector(g['flow'](*q)); d=(d+Vector((r1,r2,r1*r2))*.22).normalized(); d=(d-N*d.dot(N)*.9).normalized()
            L=(g['length'](*q) if callable(g['length']) else g['length'])*l; s=N.cross(d).normalized(); a=n+len(V)
            for t in(0,.5,1):
                c=o+d*L*t+N*(.0007+L*(.16*t-.1*t*t)); w=.00042*(1-.7*t); V+=[c+s*w,c-s*w]
            T+=[(a,a+1,a+2),(a+2,a+1,a+3),(a+2,a+3,a+4),(a+4,a+3,a+5)]
            for S,A in zip(shapes,D): A+=[S[vs[0]]*i+S[vs[1]]*j+S[vs[2]]*k]*6
    return (np.array([list(v) for v in V])@C.T,T,[np.array(a) for a in D]) if V else None
def mesh_out(o,face=False):
    rounds=1 if o is p.body else 0
    for m in o.modifiers:
        if m.type=='ARMATURE' and face: m.show_viewport=False
        if m.type=='SOLIDIFY' or m.type=='SUBSURF' and rounds: m.show_viewport=False
        if m.type=='SUBSURF': m.levels=1
    if face: p.face()
    dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg); me=e.to_mesh(); X=np.array(o.matrix_world); n=len(me.vertices)
    co=np.empty(n*3,np.float32); me.vertices.foreach_get('co',co); co=(co.reshape(-1,3)@X[:3,:3].T+X[:3,3])@C.T
    names=[g.name for g in o.vertex_groups]; Wt=np.zeros((n,len(bones2)))
    for v in me.vertices:
        for g in v.groups:
            if g.group<len(names) and g.weight>0:
                nm=names[g.group]; nm=nm if nm.startswith('Bip01') else 'Bip01 '+nm
                if nm in arm.data.bones: Wt[v.index,up(nm)]+=g.weight
    Wt[Wt.sum(1)==0,bones.index('Bip01 Spine2')]=1
    me.calc_loop_triangles(); uv=me.uv_layers.active; arms=np.isin(np.argmax(Wt,1),[i for i,b in enumerate(bones) if any(k in b for k in('Forearm','Hand','Finger'))]); tri=[t for t in me.loop_triangles if o is p.head or max(co[i,1] for i in t.vertices)>.93 or any(arms[i] for i in t.vertices)]   # nothing below the waist is ever in the picture, but the hands come up from there
    if not tri: e.to_mesh_clear(); return
    T=[t.vertices[:] for t in tri]; U=[[np.array(uv.data[l].uv) if uv else np.zeros(2) for l in t.loops] for t in tri]; Mi=[t.material_index for t in tri]; mats=[kind(o,m) for m in o.data.materials]
    if rounds:
        # the mesh is cut along its uv seams in places: join what touches first
        key={}; first=[key.setdefault(tuple(np.round(c,5)),i) for i,c in enumerate(co)]; T=[tuple(first[i] for i in t) for t in T]
        T,U,Mi,co,Wt=subdivide(T,U,Mi,co,Wt)
        for a,b in rims(T): EDGE.extend(co[a]*(1-t)+co[b]*t for t in(0,.25,.5,.75))
    elif 'chest' in mats: co=weld(T,co.astype(float))
    shapes=[]; eye=None
    if face:
        ev=np.array(sorted({v for f in me.polygons if mats[f.material_index]=='eye' for v in f.vertices})); q=co[ev]; cen={}; mid=np.median(q[:,1])
        kb=o.data.shape_keys.key_blocks; base=np.empty(n*3,np.float32); kb[0].data.foreach_get('co',base)
        for s,b in((1,'EyeL'),(-1,'EyeR')):
            S=ev[(q[:,0]*s>.012)&(abs(q[:,1]-mid)<.03)]; Q=co[S].astype(float); A=np.c_[2*Q,np.ones(len(Q))]; x=np.linalg.lstsq(A,(Q**2).sum(1),rcond=None)[0]; r=math.sqrt(x[3]+(x[:3]**2).sum()); note(b,len(S),x[:3].round(4),round(r,4)); cen[b]=x[:3]; Wt[S]=0; Wt[S,bones2.index(b)]=1; eye=S if eye is None else np.r_[eye,S]
        man['eyes']={k:v.tolist() for k,v in cen.items()}
        for k in kb[1:]:
            if not k.name.startswith(('AK_','AA_VI')) or 'Tongue' in k.name: continue
            nm=k.name.split('_',2)[-1] if k.name.startswith('AK') else 'V_'+k.name.split('_')[-1]
            if nm not in FACE_SHAPES and not nm.startswith('V_'): continue
            a=np.empty(n*3,np.float32); k.data.foreach_get('co',a); D=((a-base).reshape(-1,3)@X[:3,:3].T)@C.T; D[eye]=0; D[np.abs(D).max(1)<3e-5]=0; man['morphs'].append([nm]); shapes.append(D)
        w=whiskers(n,co,shapes)
        if w:
            V,T3,D3=w; src=bones2.index('Bip01 Head'); wt=np.zeros((len(V),len(bones2))); wt[:,src]=1; co=np.r_[co,V]; Wt=np.r_[Wt,wt]; T+=T3; U+=[[np.zeros(2)]*3]*len(T3); Mi+=[len(mats)]*len(T3); mats.append('whiskers'); man['materials']['whiskers']={'kind':'plain','color':[.012,.007,.005],'rough':.85,'metal':0,'sheen':0,'coat':0}
            shapes=[np.r_[a,b] for a,b in zip(shapes,D3)]; note('whiskers',len(V))
    used=np.unique(np.array(T).ravel()); back=np.full(len(co),-1); back[used]=range(len(used)); T=[tuple(int(back[i]) for i in t) for t in T]; co=co[used]; Wt=Wt[used]; shapes=[s[used] for s in shapes]
    co=co.astype(np.float32); top=np.argsort(-Wt,1)[:,:4]; sw=np.take_along_axis(Wt,top,1); si=top.astype(np.uint8); si[sw==0]=0; sw=sw/sw.sum(1,keepdims=True)
    key={}; vid=[]; uvs=[]; idx=[[] for _ in mats]
    for t,u3,mi in zip(T,U,Mi):
        for v,u in zip(t,u3):
            k=(v,round(float(u[0]),5),round(float(u[1]),5),mi)
            if k not in key: key[k]=len(vid); vid.append(v); uvs.append(k[1:3])
            idx[mi].append(key[k])
    I=[]; groups=[]
    for mi,l in enumerate(idx):
        if l: groups.append([len(I),len(l),mats[mi]]); I+=l
    lo,hi=co.min(0),co.max(0); uvs=np.array(uvs); ul,uh=uvs.min(0),np.maximum(uvs.max(0),uvs.min(0)+1e-6)
    d={'name':o.name,'posed':not face,'lo':lo.tolist(),'hi':hi.tolist(),'pos':put(np.round((co-lo)/np.maximum(hi-lo,1e-6)*65535).astype(np.uint16)),'vid':put(np.array(vid,np.uint16)),'ulo':ul.tolist(),'uhi':uh.tolist(),'uv':put(np.round((uvs-ul)/(uh-ul)*65535).astype(np.uint16)),'index':put(np.array(I,np.uint16 if len(vid)<65536 else np.uint32)),'groups':groups}
    for m,D in zip(man['morphs'],shapes if face else []): s=float(np.abs(D).max()) or 1; m+=[s,put(np.round(D/s*32767).astype(np.int16))]
    d['si']=put(si); d['sw']=put(np.round(sw*255).astype(np.uint8)); man['meshes'].append(d); note(o.name,len(co),len(vid),len(I)//3,[g[2] for g in groups]); e.to_mesh_clear()

# ------------------------------------------------------------ hair, combed over the skull
HAIR={'vera':dict(count=11000,ink=(24,17,15),dark='#1b1310',brown='#3a2c28',grey='#77716d'),'felix':dict(count=11000,ink=(20,15,13),dark='#15100e',brown='#2f231d',grey='#4a3a32'),'iris':dict(count=13500,ink=(16,12,11),dark='#0f0b0a',brown='#2a1f1a',grey='#40302a')}[ID]
from mathutils.bvhtree import BVHTree
def hair():
    rnd=random.Random(4); h=p.head; X=h.matrix_world; me=h.data; me.calc_loop_triangles(); V=[X@v.co for v in me.vertices]; hm=[i for i,m in enumerate(me.materials) if 'head' in m.name]
    T=[t.vertices[:] for t in me.loop_triangles if t.material_index in hm]; bv=BVHTree.FromPolygons(V,T); K=10
    vein=lambda x,y,z:0
    if ID=='vera':
        knot=Vector((0,.158,1.612)); s=scalp(p,.27,.40); skip=lambda q:q.y<-.012 and q.z<1.668; near=lambda q:q.z>1.50
        vein=lambda x,y,z:smooth(.45,.85,math.sin(math.atan2(z-1.60,abs(x)+.004)*11+(1.3 if x<0 else 0)))
        def step(g,t): d=(knot-g).normalized(); return d+Vector((0,0,.55*smooth(.06,-.04,g.y)*smooth(0,.3,1-t)))
        length=lambda q:max(.03,(knot-q).length*1.12); stop=lambda g:(knot-g).length-.02; lift=lambda x,l,t:(.0008+.0085*l*smooth(0,.30,t)*(1-.35*smooth(.7,1,t)))*(.55+.45*smooth(1.60,1.70,x.z))
    elif ID=='iris':
        knot=Vector((0,.165,1.57)); part=-.022; sc=scalp(p,.25,.38); crown=lambda x,y,z:z>1.715 and y>-.05 or y>.008 and z>1.645 or y>.075 and z>1.53 and abs(x)<.066; s=lambda x,y,z:1 if crown(x,y,z) else 0 if z<1.60 and y<.055 or z<1.52 else sc(x,y,z); skip=lambda q:q.y<.0 and q.z<1.672 or q.y<.028 and q.z<1.635; over=lambda g:skip(g) or g.y<.03 and s(*g)<.04; near=lambda q:q.z>1.50
        def step(g,t):
            d=(knot-g).normalized(); e=1 if g.x>part else -1; front=smooth(.07,.0,g.y); return d*(1-front)+Vector((e*(.5*smooth(.0,.03,abs(g.x-part))+.05)*smooth(.05,-.02,g.y),1.,.10+.5*smooth(1.74,1.67,g.z)))*front+Vector((0,0,.05*math.sin(g.y*70+g.z*50)))
        length=lambda q:max(.03,(knot-q).length*1.25); stop=lambda g:(knot-g).length-.022; lift=lambda x,l,t:(.0008+.0070*l*smooth(0,.25,t)*(1-.35*smooth(.7,1,t)))*(.5+.5*smooth(1.60,1.72,x.z))*(1-.4*math.exp(-((x.x-part)/.004)**2)*smooth(.06,.0,x.y))
    else:
        part=.030; s=scalp(p); skip=lambda q:q.y<-.035 and q.z<1.752 or q.y<.012 and q.z<1.70; near=lambda q:q.z>1.56
        def step(g,t): x,y,z=g; side=1 if x>part else -1; high=smooth(1.72,1.79,z); return Vector((side*(.85 if side<0 else .7)*high*smooth(0,.02,abs(x-part))+ (x*3*smooth(1.80,1.74,z)*.3),1.,-.15-1.1*smooth(1.77,1.68,z)*smooth(.03,.08,abs(x))+.25*high*smooth(-.02,-.09,y)))
        length=lambda q:.030+.075*smooth(1.69,1.78,q.z); stop=lambda g:9.; lift=lambda x,l,t:(.0008+(.0025+.0085*smooth(1.70,1.78,x.z))*l*smooth(0,.30,t)*(1-.45*smooth(.6,1,t)))*(1-.6*math.exp(-((x.x-part)/.005)**2)*smooth(.10,.02,x.y))
    if ID!='iris': over=skip
    cand=[]; uvr=[]; L=me.uv_layers.active.data; roots=[]
    for lt in me.loop_triangles:
        if lt.material_index not in hm: continue
        a,b,c=[V[i] for i in lt.vertices]; tu=[np.array(L[l].uv) for l in lt.loops]; g=(a+b+c)/3; d=max(s(*q) for q in(a,b,c,g))
        if d>.02 and near(g): cand.append((a,b,c,((b-a).cross(c-a)).length/2,tu))
    tot=sum(c[3] for c in cand)
    for a,b,c,ar,uvt in cand:
        for _ in range(int(HAIR['count']*ar/tot+rnd.random())):
            u,v=rnd.random(),rnd.random()
            if u+v>1: u,v=1-u,1-v
            q=a*(1-u-v)+b*u+c*v
            if not skip(q) and rnd.random()<s(*q): roots.append(q); uvr.append(uvt[0]*(1-u-v)+uvt[1]*u+uvt[2]*v)
    out=[]; col=[]
    for q in roots:
        layer=rnd.random(); jit=Vector((rnd.uniform(-1,1),rnd.uniform(-1,1),rnd.uniform(-1,1))); P=[]; x=q.copy(); st=length(q)*rnd.uniform(.85,1.05)/(K-1)
        for i in range(K):
            t=i/(K-1); g,n,_,_=bv.find_nearest(x); P.append(g+n*lift(x,layer,t))
            d=step(g,t).normalized()+jit*.05+Vector((.10*math.sin(g.z*90+g.y*40),0,.06*math.sin(g.y*70+abs(g.x)*60))); d=(d-n*d.dot(n)).normalized(); x=g+d*min(st,max(stop(g),.001))
        if any(over(g) for g in P[1:]): continue   # never across the face
        out.append(P); r=rnd.random(); v_=vein(*q); col.append(1.0 if r<.45*v_ else (.35+.3*rnd.random() if r<.62*v_ else .25*rnd.random()))
    n1=len(out)
    # the scalp under it is stained, so that nothing pale shows through
    src=f'/home/user/three/work/tex/head_{ID}.png'; im=Image.open(src if p.__dict__.get('dyed') or ID=='vera' else tex(p.headname,'head')).convert('RGB'); S=im.size[0]; m=np.zeros((S,S),np.float32); Uv=np.array(uvr); np.add.at(m,(np.clip(((1-Uv[:,1])*S).astype(int),0,S-1),np.clip((Uv[:,0]*S).astype(int),0,S-1)),1)
    m=np.asarray(Image.fromarray((np.clip(m*255,0,255)).astype('uint8')).filter(ImageFilter.GaussianBlur(16))).astype(np.float32); m=np.clip(m/np.percentile(m[m>1],35),0,1)[...,None]*.88; a=np.asarray(im).astype(np.float32); a=a*(1-m)+np.array(HAIR['ink'])*m
    Image.fromarray(a.astype('uint8')).resize((1536,1536),Image.LANCZOS).save(f'{OUT}/head.webp',quality=84,method=6)
    if ID=='vera':
        for (R,cx,cz,wid,cnt) in((.031,.158,1.612,.0165,1000),(.012,.170,1.612,.016,450)):
            for k in range(cnt):
                a0=rnd.uniform(0,TAU); r=wid*math.sqrt(rnd.uniform(.72,1)); ph=rnd.uniform(0,TAU); P=[]; ln=rnd.uniform(1.1,2.2)
                for i in range(K): a=a0+ln*i/(K-1); e=Vector((math.cos(a),0,math.sin(a))); w=ph+a*1.6; P.append(Vector((0,cx,cz))+e*(R+r*math.cos(w))+Vector((0,r*math.sin(w)*.85,0)))
                out.append(P); g=math.sin(ph*3+.6); col.append(1.0 if g>.80 and rnd.random()<.5 else .25*rnd.random())
        man['core']=[.024,.0195,0,1.612,-.160,.85]
    if ID=='iris':
        c=Vector((0,.177,1.57))
        for k in range(1100):                      # wound round the bun
            ax=Vector((rnd.gauss(0,.35),rnd.gauss(0,.35),1 if rnd.random()<.5 else -1)).normalized() if k%3 else Vector((rnd.gauss(0,1),rnd.gauss(0,1),rnd.gauss(0,1))).normalized(); u=ax.orthogonal().normalized(); v=ax.cross(u); a0=rnd.uniform(0,TAU); ln=rnd.uniform(1.2,2.4); tilt=rnd.uniform(-.9,.9); R=.0278+rnd.uniform(0,.0022)
            out.append([c+(u*math.cos(a0+ln*i/(K-1))*math.cos(tilt)+v*math.sin(a0+ln*i/(K-1))*math.cos(tilt)+ax*math.sin(tilt))*R for i in range(K)]); col.append(.25*rnd.random())
    A=np.array([[list(v) for v in P] for P in out])@C.T; order=np.random.default_rng(3).permutation(len(A)); A=A[order]; col=np.array(col)[order]; lo,hi=A.min((0,1)),A.max((0,1)); note('hair',n1,A.shape)
    Q=np.round((A-lo)/(hi-lo)*16383).astype(np.int32); D=np.diff(Q,axis=1,prepend=0).astype(np.int16)                 # each point as a step from the one before: it packs smaller
    c=(A[:,:,:].mean((0,1))).tolist(); man['hair']={'n':len(A),'k':K,'lo':lo.tolist(),'hi':hi.tolist(),'p':put(np.ascontiguousarray(D.transpose(2,1,0))),'c':put(np.round(col*255).astype(np.uint8)),'dark':HAIR['dark'],'brown':HAIR['brown'],'grey':HAIR['grey'],'centre':[0,float(man['eyes']['EyeL'][1])+.03,-.045 if sex=='f' else -.01],'width':.00055}

# ------------------------------------------------------------ poses and movements
def world2local(R): return [quat((R[pa].T if pa>=0 else np.eye(3))@R[i]) for i,pa in enumerate(parents)]
def grab(): R=[C@rot(W@arm.pose.bones[b].matrix) for b in bones]; return world2local(R),(C@np.array(p.at('Pelvis'))).tolist()
def keep(name,fps,q,h): man['clips'][name]={'fps':fps,'n':len(q),'q':put(np.round(np.array(q)*32767).astype(np.int16)),'h':put(np.array(h,np.float32))}
def still(name,f): p.off=Vector(); p.action(idle,.1); f(); q,h=grab(); keep(name,1,[q],[h]); note(name,[round(x,3) for x in p.at('R Hand')],[round(x,3) for x in p.at('R Finger22')],'pelvis',[round(x,3) for x in h])
def clip(name,src,a,b):
    src=f'{sex}_{src}'; p.off=Vector(); p.action(src,0); lo,hi=p.acts[src].animation_data.action.frame_range; b=min(b,(hi-lo)/30); n=int((b-a)*FPS); q=[];h=[];z=[]
    for i in range(n): p.action(src,min(1,(a+i/FPS)*30/(hi-lo))); Q,H=grab(); q.append(Q); h.append(H); z.append(max(p.at('L Hand').z,p.at('R Hand').z))
    keep(name,FPS,q,h)
    # where the hands set out on something: a line may begin there
    z=np.array(z); man['clips'][name]['from']=[round(i/FPS,2) for i in range(1,n-FPS*2) if z[i]<=z[max(0,i-6):i+7].min()+1e-6 and z[i:i+FPS*2].max()-z[i]>.07] or [0]; note(name,n,round(float(z.min()),2),round(float(z.max()),2),man['clips'][name]['from'])

for o in list(p.extra):
    if ID=='vera' and o.name.startswith('knot'): p.extra.remove(o); bpy.data.objects.remove(o)
hid=[o for o in bpy.data.objects if o.type=='MESH']
mesh_out(p.head,True); hair()
p.off=Vector(); p.action(idle,.1); STILLS['rest'](); bpy.context.view_layer.update()
man['bind']=[quat(C@rot(W@arm.pose.bones[b].matrix))+(C@np.array(p.at(b))).tolist() for b in bones]
for o in [p.body]+p.extra: mesh_out(o)
for o in hid: o.hide_viewport=True
for k,f in STILLS.items(): still(k,f)
for k,v in CLIPS.items(): clip(k,*v)
man['bones']=[b.replace('Bip01 ','') for b in bones2]; man['parents']=parents+[HD]*2; rest=[]
for i,(R,P) in enumerate(zip(R0,P0)): pa=parents[i]; rest.append(quat(R0[pa].T@R if pa>=0 else R)+((R0[pa].T@(P-P0[pa])) if pa>=0 else P).tolist())
for k in('EyeL','EyeR'): rest.append(quat(R0[HD].T)+(R0[HD].T@(np.array(man['eyes'][k])-P0[HD])).tolist())
man['rest']=rest

# ------------------------------------------------------------ pictures
HANDS={'vera':(1,1,1),'felix':(1.24,1.27,1.27),'iris':(.92,.88,.84)}[ID]   # so that the hands belong to the face
def picture(src,name,size,q):
    a=np.asarray(Image.open(src).convert('RGB').resize((size,size),Image.LANCZOS)).astype('float32')
    if name=='body': skin=((a[...,0]>a[...,2]*1.25)&(a[...,0]>70))[...,None]; a=np.where(skin,np.clip(a*np.array(HANDS,'float32'),0,240),a)
    Image.fromarray(a.astype('uint8')).save(f'{OUT}/{name}.webp',quality=q,method=6)
normal=lambda n,k:glob.glob(f'{folder(n)}/*_{k}_normal.tga')[0]
picture(normal(p.headname,'head'),'head_n',1024,86); picture(f'/home/user/three/work/tex/body_{ID}.png','body',1024,80); picture(normal(p.bodyname,'body'),'body_n',1024,78)
if ID=='vera': picture('/home/user/three/work/tex/chest_vera.png','chest',1024,82); picture(normal(p.bodyname,'head'),'chest_n',1024,82)
man['tex']=sorted(f[:-5] for f in os.listdir(OUT) if f.endswith('.webp'))
head=json.dumps(man,separators=(',',':')).encode(); head+=b' '*(-len(head)%4)
open(f'{GAME}/art/live/{ID}.fig','wb').write(gzip.compress(struct.pack('<I',len(head))+head+bytes(blob),9,mtime=0))
note('done',len(blob),os.path.getsize(f'{GAME}/art/live/{ID}.fig'),sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)))
