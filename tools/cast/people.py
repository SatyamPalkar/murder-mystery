from cast import *
MC=(0,-.027,1.722); FC=(0,.046,1.655)         # where a hat sits: men, women

def felt(c): return plain('felt',c,.95,sheen=.35,bump=.35,scale=700)
def fedora(p,colour,band,tilt=(-7,-3)):
    c=(0,-.024,1.728); rx,ry=.092,.120
    def ring(r,z): return lambda t:(rx*r*math.cos(t),ry*r*math.sin(t),z)
    def brim(k):
        def f(t):
            w=.066*k; front=max(0,-math.sin(t))**2; back=max(0,math.sin(t))**2; side=math.cos(t)**2
            return ((rx+w)*math.cos(t),(ry+w)*math.sin(t),-.024*front*k**1.5+.016*back*k**2+.012*side*k**2)
        return f
    def crown(h,u):                             # h: height up the wall, u: 1 at the wall, 0 in the middle of the top
        def f(t):
            front=smooth(.1,1,-math.sin(t)); taper=1-.13*h/.115; pinch=1-.24*front*smooth(.35,1,h/.115)*abs(math.cos(t))**.5
            x=rx*taper*pinch*u*math.cos(t); y=ry*(1-.10*h/.115)*u*math.sin(t)
            z=h+(.012*(1-u) if h>.1 else 0); dent=.030*math.exp(-(x/.026)**2)*smooth(.98,.72,abs(y)/ry)*(1 if h>.1 else 0); z-=dent; z-=.010*max(0,math.sin(t))*u*(h>.1)
            return (x,y,z)
        return f
    rows=[brim(1),brim(.97),brim(.6),brim(.25),ring(1,0),ring(1.0,.004),ring(1.012,.005),ring(1.0,.034),ring(.985,.036)]+[crown(h,1) for h in(.055,.08,.1)]+[crown(.113,u) for u in(.97,.9,.78,.62,.45,.28,.1)]
    o=hat(rows,c,tilt,mats=[felt(colour),plain('band',band,.5,sheen=.2)],matrow=lambda i,j:1 if i in(5,6,7) else 0,cap=True,subd=2,thick=.0025)
    tuck(p,c,rx*.965,ry*.965,.0,tilt,top=.08); return p.add(o,'Bip01 Head')

def lantern(p,side='L'):
    """A brass storm lantern hanging from the hand. Built at the origin and moved each frame."""
    br=plain('brass','#8a6526',.32,.9,bump=.1,scale=200); dk=plain('iron','#2b2722',.5,.7); fl=plain('flame','#ffb050',emit=28)
    parts=[lathe('base',[(0,-.262),(.05,-.262),(.054,-.255),(.052,-.235),(.038,-.222),(.034,-.215),(.034,-.208)],br,(0,0,0)),
      lathe('glass',[(.034,-.208),(.046,-.185),(.048,-.155),(.040,-.125),(.033,-.112)],glass(),(0,0,0)),
      lathe('cap',[(.036,-.112),(.038,-.106),(.026,-.092),(.024,-.075),(.032,-.070),(.020,-.056),(0,-.052)],br,(0,0,0)),
      lathe('flame',[(0,-.196),(.008,-.186),(.011,-.172),(.007,-.152),(0,-.135)],fl,(0,0,0),n=10)]
    for a in range(4):
        x,y=math.cos(TAU*(a+.5)/4)*.053,math.sin(TAU*(a+.5)/4)*.053; parts.append(tube('w',[(x*.95,y*.95,-.235),(x,y,-.16),(x*.72,y*.72,-.1)],.0018,dk))
    parts.append(tube('h',[(.040*math.cos(t),0,-.092+.095*math.sin(t)) for t in np.linspace(0,math.pi,14)],.0022,dk)); o=join(parts); o.name='lantern'
    d=bpy.data.lights.new('lamp','POINT'); d.color=(1,.6,.28); d.energy=5; d.shadow_soft_size=.02; l=bpy.data.objects.new('lamp',d); bpy.context.scene.collection.objects.link(l)
    p.lantern=(o,l,side); return o
def hang(p):
    if not getattr(p,'lantern',None): return
    o,l,side=p.lantern; h=(p.at(f'{side} Finger1')+p.at(f'{side} Finger3'))/2; k=(p.at(f'{side} Finger11')+p.at(f'{side} Finger31'))/2; g=h.lerp(k,.6)+Vector((0,0,-.012)); R=Matrix.Rotation(math.radians(getattr(p,'swing',(0,0))[0]),3,'X')@Matrix.Rotation(math.radians(getattr(p,'swing',(0,0))[1]),3,'Y'); o.rotation_euler=R.to_euler(); o.location=g; l.location=g+R@Vector((0,0,-.17))

def coat_tail(p,grow,waist):
    """Lengthen a coat below the waist."""
    t=load(tex(p.bodyname,'body')); H,W,_=t.shape; uv=p.body.data.uv_layers.active.data; ok=set(); no=set()
    for f in p.body.data.polygons:
        u=np.mean([uv[l].uv[:] for l in f.loop_indices],0); c=t[min(H-1,int((1-u[1])*H)),min(W-1,int(u[0]*W))]; (ok if c.min()>.45 and c.max()-c.min()<.14 else no).update(f.vertices)
    names=[g.name for g in p.body.vertex_groups]; idx=np.array([i in ok and not any('Hand' in names[g.group] or 'Forearm' in names[g.group] or 'Finger' in names[g.group] or 'Foot' in names[g.group] or 'Toe' in names[g.group] for g in p.body.data.vertices[i].groups) for i in range(len(p.body.data.vertices))])
    def fn(w):
        w=w.copy(); low=idx&(w[:,2]<waist); d=waist-w[low,2]; w[low,2]=waist-d*grow; w[low,0]*=1+.10*np.clip(d/.4,0,1); return w
    p.move(p.body,fn)
def belt(p,z,mat,buckle,width=.045,out=.007,y0=0):
    b=p.bvh([p.body]); n=56; R=[]
    for dz in(-width/2,-width*.42,0,width*.42,width/2):
        r=[]
        for j in range(n):
            a=TAU*j/n; d=Vector((math.cos(a),math.sin(a),0)); h=b.ray_cast(Vector((0,y0,z+dz))+d*(.215-.045*abs(d.y)),-d,.6)[0]; r.append((h-Vector((0,y0,z+dz))).length if h else .15)
        r=np.array(r); r=np.maximum(r,np.maximum(np.roll(r,1),np.roll(r,-1))*.98); R.append(r)
    m=np.max(R,0); m=(np.roll(m,1)+m*2+np.roll(m,-1))/4; rows=[[(math.cos(TAU*j/n)*(m[j]+o),y0+math.sin(TAU*j/n)*(m[j]+o),z+dz) for j in range(n)] for dz,o in((-width/2,out*.3),(-width*.46,out),(0,out*1.1),(width*.46,out),(width/2,out*.3))]
    o=sheet('belt',rows,mat,subd=1); j=int(n*.75); r=m[j]+out+.004; w=width*.62
    k=tube('buckle',[(-w*.8,y0-r,z-w),(w*.8,y0-r,z-w),(w*.8,y0-r,z+w),(-w*.8,y0-r,z+w)],.004,buckle,closed=True); p.add(o); p.add(k)

def detective(p): lantern(p); p.lamp=True; return p
def carry(p,bob=0):
    p.reach('L',(p.reachx,-.13-getattr(p,'near',0),(1.01 if p.sex=='m' else .96)+bob),(.55,.75,-.4) if not getattr(p,'near',0) else (.1,.7,-1)); p.hand('L',(.10,-.38,-1),(-1,.1,0)); p.curl('L',48)
def pocket(p,side,z=.905,y=-.015,x=.190):
    s=-1 if side=='R' else 1; p.reach(side,(s*x,y,z+(.0 if p.sex=='m' else -.03)),(s*1,.7,0)); p.hand(side,(-s*.12,-.30,-1),(-s,0,0)); p.curl(side,25)
def cheeks(x,y,z,sex='m'):
    """Where a man's beard grows, 0..1."""
    ax=abs(x); top=1.622+.055*smooth(.045,.074,ax); lip=(x/.031)**2+((z-1.614)/.0125)**2<1 and y<-.095
    return 0 if lip or z>top or z<1.553 or y>.004 or (ax<.03 and z<1.565 and y>-.1) else float(smooth(top,top-.008,z)*smooth(1.553,1.572,z))
def lipline(x,y,z): return 1. if y<-.1 and abs(x)<.034 and 1.6265<z<1.641-.18*abs(x) else 0.
def down(x,y,z): return (x*4,.25,-1)
def aside(x,y,z): return ((1 if x>0 else -1)*(.5 if abs(x)<.006 else 1.1),0,-.65)
def stubble(p,c,n,l): strands(p,lambda *q:max(cheeks(*q),lipline(*q)),n,l,down,hair_mat('stubble',c),radius=.00016,seed=3,lift=0)

def cloche(p,colour,band,tilt=(-6,-4)):
    c=(0,.050,1.672); rx,ry=.103,.122
    def dome(u): return lambda t:(rx*math.sin(u)*math.cos(t),ry*math.sin(u)*math.sin(t),.092*math.cos(u)**.75 if u<math.pi/2 else 0)
    def bell(z,o): return lambda t:((rx+o)*math.cos(t),(ry+o)*math.sin(t)-.004*max(0,-math.sin(t)),z*(1-.52*max(0,-math.sin(t))**3)*(1+.25*max(0,math.sin(t))))
    rows=[bell(-.070,.024),bell(-.066,.022),bell(-.052,.012),bell(-.036,.0055),bell(-.034,.0085),bell(-.012,.0075),bell(-.010,.004),bell(0,.0)]+[dome(u) for u in np.linspace(1.4,.12,9)]
    o=hat(rows,c,tilt,mats=[felt(colour),plain('band',band,.4,sheen=.3)],matrow=lambda i,j:1 if i in(3,4,5) else 0,cap=True,subd=2,thick=.0025); p.add(o,'Bip01 Head')
    R=Matrix.Rotation(math.radians(tilt[0]),3,'X')@Matrix.Rotation(math.radians(tilt[1]),3,'Y'); V=[]
    for k in range(7):                          # a ribbon rosette at the side
        a=TAU*k/7; V+=[Vector(c)+R@Vector((.105+.006*(k%2),.02+.014*math.cos(a),-.022+.014*math.sin(a)))]
    p.add(balls('rosette',V+[Vector(c)+R@Vector((.110,.02,-.022))],[.0085]*7+[.007],plain('band',band,.4,sheen=.3)),'Bip01 Head'); tuck(p,c,rx*.95,ry*.95,-.045,tilt,top=.082)
def N0(a): N=a.shape[0]; return (np.mgrid[0:N,0:N][0]/N)>.83
def bob(p):
    '''Cut long hair to the jaw.'''
    def fn(w):
        w=w.copy(); lo=(w[:,2]<1.60)&((abs(w[:,0])>.072)|(w[:,1]>.10)); d=1.60-w[lo,2]; w[lo,2]=1.60-d*.42; k=np.clip(d/.25,0,1); w[lo,0]*=1-.10*k; w[lo,1]-=.03*k; return w
    p.move(p.head,fn)
def chest(p,name,top):
    '''Borrow the bare neck and collarbones of another model, toned to match.'''
    a2,o=avatar(name,False); p.keep(o,lambda m:'head' in m); p.drop(o,lambda c,u,m:c.z>top or c.y>.12)
    for md in o.modifiers:
        if md.type=='ARMATURE': md.object=p.arm
    M=o.matrix_world.copy(); o.parent=p.arm; o.matrix_world=M; bpy.data.objects.remove(a2)
    def fn(w): r=w.copy(); k=smooth(top-.07,top,w[:,2]); r[:,0]*=1-.09*k-.01; r[:,1]=.03+(r[:,1]-.03)*(1-.09*k-.01); return r
    p.move(o,fn); t=load(tex(name,'head')); t=np.clip(t*(neck_colour(tex(p.headname,'head'))/neck_colour(tex(name,'head'))),0,1)
    for m in o.data.materials:
        if 'head' in m.name: m.node_tree.nodes['color'].image=as_image('chest_'+p.id,t)
    p.extra.append(o)
def beret(p,colour):
    c=(0,.054,1.660); rx,ry=.099,.122; tilt=(-12,11)
    def r(k,z,dx=0): return lambda t:(rx*k*math.cos(t)+dx,ry*k*math.sin(t)+dx*.3,z+.004*math.sin(3*t+k*9)*(k>1.1))
    rows=[r(1.0,-.012),r(1.015,-.012),r(1.02,.004),r(1.10,.010,-.004),r(1.26,.022,-.018),r(1.33,.036,-.030),r(1.27,.052,-.034),r(1.06,.065,-.030),r(.72,.074,-.022),r(.38,.084,-.012),r(.12,.085,-.012)]
    p.add(hat(rows,c,tilt,mats=[felt(colour)],cap=True,subd=2,thick=.002),'Bip01 Head'); tuck(p,c,rx*.95,ry*.95,-.012,tilt,top=.055)
def flatcap(p,colour):
    c=(0,-.026,1.728); rx,ry=.094,.122; tilt=(-3,2)
    def r(k,z,f=0): return lambda t:(rx*k*math.cos(t),ry*k*math.sin(t)-f*max(0,-math.sin(t))**2,z-.012*max(0,-math.sin(t))**2*(k>.6))
    peak=lambda k,z:(lambda t:(rx*math.cos(t)*(1+.02*k),ry*math.sin(t)-.052*k*smooth(.25,.95,-math.sin(t)),z-.016*k*smooth(.25,.95,-math.sin(t))))
    m=plain('tweed',colour,.95,sheen=.3,bump=.9,scale=420)
    p.add(hat([peak(1,.002),peak(.95,.006),peak(.5,.010),peak(0,.006)],c,tilt,mats=[m],subd=2,thick=.003),'Bip01 Head')
    tilt=(3,3); p.add(hat([r(1,-.012),r(1.02,-.010),r(1.07,.008,.030),r(1.13,.022,.046),r(1.10,.036,.046),r(.92,.049,.030),r(.6,.057,.014),r(.2,.060)],c,tilt,mats=[m],cap=True,subd=2,thick=.002),'Bip01 Head')
    p.add(balls('button',[Vector((0,-.026,1.788))],.007,m),'Bip01 Head'); tuck(p,c,rx*.95,ry*.95,-.008,tilt,top=.048)

def around(p,z,lift,n=48,tiltback=0,front=0,objs=None,cy=.03,reach=.2):
    """Points round the neck or body at a height, lying on whatever is there. front lowers the front."""
    b=p.bvh(objs); out=[]
    for j in range(n):
        a=TAU*j/n; d=Vector((math.cos(a),math.sin(a),0)); zz=z-front*max(0,-math.sin(a))**.9; o=Vector((0,cy,zz)); h,nn,_,_=b.ray_cast(o+d*reach,-d,reach); q=h if h else o+d*.07; out.append(q+((nn if nn and nn.dot(d)>0 else d)*.5+d*.5).normalized()*lift)
    return out
def necklace(p,z,front,mat,r,n,**k):
    P=around(p,z,r*.8,160,front=front,**k); 
    for _ in range(14): P=[(P[i-1]+P[i]*2+P[(i+1)%len(P)])/4 for i in range(len(P))]
    L=[0]
    for i in range(len(P)): L.append(L[-1]+(P[(i+1)%len(P)]-P[i]).length)
    Q=[]
    for k in range(n):
        d=L[-1]*k/n; i=max(j for j in range(len(P)) if L[j]<=d); t=(d-L[i])/(L[i+1]-L[i]+1e-9); Q.append(P[i].lerp(P[(i+1)%len(P)],t))
    p.add(balls('pearls',Q,r,mat)); return L[-1]
def loft(p,fn,rows,n,mats,weights,matrow=None,subd=1,thick=.002):
    R=[[fn(i/(rows-1),TAU*j/n) for j in range(n)] for i in range(rows)]; o=sheet('cloth',R,mats,matrow=matrow,subd=subd,thick=thick); W={}
    for i in range(rows):
        for j in range(n):
            for b,x in weights(i/(rows-1),TAU*j/n).items(): W.setdefault('Bip01 '+b,[0]*(rows*n))[i*n+j]=x
    return p.add(o,weights=W)
def rope(name,path,width,mats,n=70,turns=3,seed=2,rad=.0011):
    """Hair gathered along a path: many strands that wind round it."""
    rnd=random.Random(seed); obs=[]; T=np.linspace(0,1,len(path))
    for mi,m in enumerate(mats):
        cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=rad; cu.bevel_resolution=1; cu.materials.append(m)
        for k in range(n):
            if (k%len(mats))!=mi: continue
            a0=rnd.random()*TAU; r0=math.sqrt(rnd.uniform(.35,1)); sp=cu.splines.new('POLY'); sp.points.add(len(path)-1)
            for i,(c,u,v,w) in enumerate(path):
                a=a0+turns*TAU*T[i]; q=Vector(c)+(Vector(u)*math.cos(a)+Vector(v)*math.sin(a))*r0*w*width; sp.points[i].co=(*q,1)
        o=bpy.data.objects.new(name,cu); bpy.context.scene.collection.objects.link(o); dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o); q=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(q)
        for f in me.polygons: f.use_smooth=True
        obs.append(q)
    return obs
def hair_dye(id,head,dark,light,streak=0,seed=5):
    """Recolour the hair painted on a head, optionally with silver running through it."""
    a=load(tex(head,'head')); l=a.mean(2); N=a.shape[0]; yy,xx=np.mgrid[0:N,0:N]/N; h,s,v=hsv(a); m=((yy<.52)|(yy>.62)&(xx>.38))&(v<.50)&~((xx>.27)&(xx<.73)&(yy>.22)&(yy<.52)); m=np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.GaussianBlur(5)))/255.
    k=np.clip(l/max(.05,np.percentile(l[m>.5],85)),0,1.4)[...,None]; new=srgb(dark)*(1-np.clip(k,0,1))*.6+srgb(light)*k
    if streak:
        rng=np.random.default_rng(seed); ang=np.arctan2(yy-.60,xx-.5); row=np.convolve(rng.random(900),np.ones(5)/5,'same'); g=smooth(.52,.68,np.interp(ang,np.linspace(-math.pi,math.pi,900),row))*streak; new=new*(1-g[...,None])+srgb('#b9b6b4')*np.clip(k*.9+.12,0,1)*g[...,None]
    return a*(1-m[...,None])+np.clip(new,0,1)*m[...,None]

def scalp(p,low=.30,high=.42,z0=0):
    """Where hair grows on this head: the dark part of its painted scalp."""
    from mathutils.kdtree import KDTree
    a=load(tex(p.headname,'head')); l=np.asarray(Image.fromarray((a.mean(2)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(14)))/255.; N=l.shape[0]; me=p.head.data; uv=me.uv_layers.active.data; W=p.head.matrix_world; pts=[]
    hm=[i for i,m in enumerate(me.materials) if 'head' in m.name]
    for f in me.polygons:
        if f.material_index not in hm: continue
        for k in list(f.loop_indices):
            u=uv[k].uv; pts.append((W@me.vertices[me.loops[k].vertex_index].co,l[min(N-1,int((1-u[1])*N)),min(N-1,int(u[0]*N))] if 1-u[1]<.56 or u[0]>.38 else 1))
    t=KDTree(len(pts)); [t.insert(c,i) for i,(c,_) in enumerate(pts)]; t.balance()
    def f(x,y,z):
        if z<z0: return 0
        n=t.find_n((x,y,z),4); w=sum(1/(d+.002) for _,_,d in n); v=sum(pts[i][1]/(d+.002) for _,i,d in n)/w; return float(smooth(high,low,v))
    return f
def combed(p,region,flow,colours,count,length,radius=.00030,lift=.0010,seed=11):
    for i,(c,share) in enumerate(colours):
        m=hair_mat(f'comb{i}',c); b=m.node_tree.nodes['Principled BSDF'].inputs; b['Roughness'].default_value=.36; b['Specular IOR Level'].default_value=.5
        strands(p,region,int(count*share),length,flow,m,radius=radius,seed=seed+i,lift=lift)

# ------------------------------------------------------------------ the cast
def ash():
    p=Person('m','Medical_Male_03','Male_Adult_07'); p.id='ash'
    p.drop(p.body,lambda c,u,m:'opacity' in m or (u[1]<.075 and (.24<u[0]<.36 or .64<u[0]<.75) or .400<u[0]<.480 and .035<u[1]<.09 and c.z>1.2 and c.x>.05))
    a=load(tex('Medical_Male_03','body')); h,s,v=hsv(a); N=a.shape[0]; yy,xx=np.mgrid[0:N,0:N]/N
    coat=(v>.33)&(s<.16)&((yy<.882)|(yy<.905)&((xx<.3)|(xx>.7)))&~((xx>.42)&(xx<.58)&(yy>.40)&(yy<.76)&(s>.09)); shirt=(h>185)&(h<235)&(s>=.13)&(v>.35)&(yy<.87); tie=(yy>.89)&(xx>.36)&(xx<.66); hands=skin_mask(a)&(yy>.82)
    a=dye(a,coat,'#66503a',gamma=1.5); a=dye(a,shirt,'#b8b09f'); a=dye(a,tie,'#481a18'); a=tone(a,hands,neck_colour(tex('Male_Adult_07','head'))); p.body_texture(a)
    coat_tail(p,1.42,1.0); belt(p,1.065,plain('belt','#4a3524',.75,bump=.2,scale=300),plain('buckle','#5a3a1e',.4),y0=-.02)
    fedora(p,'#4b3a2a','#1d1713'); stubble(p,'#1a1310',9000,.0016)
    p.stand=lambda t: pocket(p,'R'); return detective(p)


def reed():
    p=Person('f','Medical_Female_02','Female_Adult_15'); p.id='reed'
    a=load(tex(p.bodyname,'body')); h,s,v=hsv(a); N=a.shape[0]; yy,xx=np.mgrid[0:N,0:N]/N
    coat=(v>.33)&(s<.12)&(yy>.02)&~((xx>.42)&(xx<.58)&(yy>.48)&(yy<.84)&(s>.10)); shirt=(h>200)&(h<250)&(s>=.12)&(v>.4)
    a=dye(a,coat,'#1b4042',gamma=1.5); a=dye(a,shirt,'#b5aa94'); a=tone(a,skin_mask(a),neck_colour(tex(p.headname,'head'))); p.body_texture(a)
    p.drop(p.body,lambda c,u,m:'opacity' in m or (u[1]>.925 and .5<u[0]<.7 and c.y<0)); coat_tail(p,1.5,.98)
    belt(p,1.03,plain('belt','#122b2d',.8,bump=.2,scale=300),plain('buckle','#b08a48',.3,.8),y0=.03)
    p.head_texture(hair_dye('reed',p.headname,'#3a140a','#a4481f')); bob(p); cloche(p,'#14302f','#a8946e')
    w=plain('wool','#b9ab8d',.95,sheen=.4,bump=.8,scale=350)
    def scarf(u,t):
        a=TAU*u; r=.021; f=max(0,-math.sin(t)); return ((.071+r*math.cos(a)*(1+.12*math.sin(5*t)))*math.cos(t),.028+(.076+.012*f+r*math.cos(a))*math.sin(t),1.448-.030*f+.010*math.sin(t*2+1)+r*1.15*math.sin(a))
    loft(p,scarf,13,40,w,lambda u,t:{'Neck':.45,'Spine2':.55})
    b=p.bvh(); lay=[(b.ray_cast(Vector((.018+.012*u,-.6,1.418-.21*u)),Vector((0,1,0)))[0] or Vector((0,-.1,0))).y for u in np.linspace(0,1,12)]; lay=np.minimum(lay,np.minimum(np.roll(lay,1),np.roll(lay,-1)))
    def end(u,t):
        k=.030*(1+.5*u); return (.018+.012*u+k*math.cos(t),np.interp(u,np.linspace(0,1,12),lay)-.013+.009*math.sin(t)+.003*math.sin(3*t),1.418-.21*u)
    loft(p,end,12,16,w,lambda u,t:{'Spine2':1},thick=0)
    def stand(t): p.reach('R',(-.215,.015,1.0),(-1,.55,-.1)); p.hand('R',(.55,-.75,-.35),(1,.4,0)); p.curl('R',18)
    p.stand=stand; return detective(p)

def third():
    p=Person('m','Male_Adult_03','Male_Adult_12'); p.id='third'
    a=load(tex(p.bodyname,'body')); h,s,v=hsv(a); N=a.shape[0]; yy,xx=np.mgrid[0:N,0:N]/N; l=a.mean(2)
    shirt=((h>335)|(h<8))&(s>.4)&(v>.12)&~((yy>.84)&(xx<.23)&(v>.5))&~((yy>.84)&(xx>.77)&(v>.5)); hands=skin_mask(a)&(yy>.84); cloth=(~shirt)&(~hands)&((xx>.32)&(xx<.67)&(yy<.92)|(yy>.40)&(yy<.86)&((xx<.29)|(xx>.68)))
    a=dye(a,cloth,'#372b3a',gamma=1.1); a=dye(a,shirt,'#a3967c',gamma=.8); a=tone(a,hands,neck_colour(tex(p.headname,'head'))*1.08); p.body_texture(a)
    flatcap(p,'#2d2430'); dk,gr=hair_mat('dark','#17110e'),hair_mat('grey','#8f8983')
    L=lambda x,y,z:.0035+.004*smooth(.07,.045,abs(x))+.010*smooth(1.61,1.57,z)*smooth(.06,.02,abs(x))
    for m,n,sd in((dk,5200,1),(gr,2600,2)): strands(p,cheeks,n,L,down,m,radius=.00028,seed=sd); strands(p,lipline,n//5,.010,aside,m,radius=.00028,seed=sd+5)
    g=plain('gold','#b98a35',.25,1); b=p.bvh([p.body]); P=[]
    for i in range(15):
        x=.006-.105*i/14; z=1.12-.045*math.sin(math.pi*i/14); h=b.ray_cast(Vector((x,-.6,z)),Vector((0,1,0)))[0]; P.append(h+Vector((0,-.004,0)))
    p.add(tube('chain',P,.0026,g))
    def stand(t): p.reach('R',(-.10,-.205,1.075),(-1,.5,-.5)); p.hand('R',(.9,-.15,.15),(0,1,.1)); p.curl('R',30)
    p.stand=stand; return detective(p)

def drape(p,src,rows,n):
    """Hang a cape over the arms, in every pose: cloth is pushed out where an arm is, and falls from there to the hem."""
    src.hide_render=True
    for m in [m for m in src.modifiers if m.type!='ARMATURE']: src.modifiers.remove(m)
    def build():
        e=src.evaluated_get(bpy.context.evaluated_depsgraph_get()); me=e.to_mesh(); W=e.matrix_world; V=np.array([W@v.co for v in me.vertices]); F=[f.vertices[:] for f in me.polygons]; I=[f.material_index for f in me.polygons]; e.to_mesh_clear()
        c=np.array([0,.03]); d=V[:,:2]-c; R=np.hypot(d[:,0],d[:,1]); D=d/R[:,None]; need=np.zeros(len(V))
        for q in 'LR':
            S,E,H=[np.array(p.at(f'{q} {b}')) for b in('UpperArm','Forearm','Hand')]
            for a,b,ks,r0,r1 in((S,E,np.linspace(.12,1,12),.066,.060),(E,H,np.linspace(.08,.72,9),.060,.046)):
                for k in ks:
                    o=a+(b-a)*k; r=r0+(r1-r0)*k; x=o[:2]-c; along=D@x; off=(D**2).sum(1)*(x@x)-along**2; dz=V[:,2]-o[2]; dz=np.where(dz<0,dz*.18,dz); h=r*r-off-dz*dz
                    need=np.maximum(need,np.where((h>0)&(along>0),along+np.sqrt(np.maximum(h,0))-R,0))
        P=need.reshape(rows,n); Q=P.copy()
        for _ in range(14): Q=np.maximum(P,(Q+np.roll(Q,1,1)+np.roll(Q,-1,1)+np.vstack([Q[:1],Q[:-1]])+np.vstack([Q[1:],Q[-1:]]))/5)
        for _ in range(2): Q=(2*Q+np.roll(Q,1,1)+np.roll(Q,-1,1))/4
        V[:,:2]+=D*(Q.ravel()+.004*(Q.ravel()>.002))[:,None]; return mesh('cape',V,F,list(src.data.materials),I,subd=1,thick=.002)
    p.live.append(build)
def fourth():
    p=Person('f','Female_Adult_11','Female_Adult_11'); p.id='fourth'
    a=load(tex(p.bodyname,'body')); N=a.shape[0]; yy,xx=np.mgrid[0:N,0:N]/N; legs=(yy>.56)&((xx<.36)|(xx>.66))&(a.mean(2)>.36); sk=skin_mask(a)&(a.mean(2)>.5)&~legs; a=dye(a,~sk&~legs,'#2a2833',gamma=.9); a=dye(a,legs,'#33241f',gamma=.7); p.body_texture(a)
    p.head_texture(hair_dye('fourth',p.headname,'#1d0f09','#6a3d22')); p.drop(p.head,lambda c,u,m:c.y>.165 or ('opacity' in m and c.y>.12))
    p.drop(p.body,lambda c,u,m:c.z>1.14 and abs(c.x)<.24)
    beret(p,'#4d1512'); hm=[hair_mat('h1','#40210f'),hair_mat('h2','#5a3219')]
    path=[]                                   # a plait that comes forward over the right shoulder
    ctl=[(-.045,.155,1.60),(-.075,.135,1.54),(-.098,.075,1.475),(-.105,-.005,1.435),(-.100,-.075,1.385),(-.092,-.115,1.31),(-.086,-.128,1.23),(-.082,-.130,1.16)]
    from mathutils import geometry
    pts=[]
    for i in range(len(ctl)-1):
        a_=Vector(ctl[max(0,i-1)]);b_=Vector(ctl[i]);c_=Vector(ctl[i+1]);d_=Vector(ctl[min(len(ctl)-1,i+2)])
        for t in np.linspace(0,1,14,endpoint=i==len(ctl)-2): pts.append(.5*((2*b_)+(c_-a_)*t+(2*a_-5*b_+4*c_-d_)*t*t+(3*b_-a_-3*c_+d_)*t**3))
    M=len(pts)
    for s_ in range(3):
        path=[]
        for i,q in enumerate(pts):
            d=(pts[min(M-1,i+1)]-pts[max(0,i-1)]).normalized(); u=d.cross(Vector((0,-1,.3))).normalized(); v=d.cross(u); ph=TAU*(i/M*5.5+s_/3); k=1-.35*i/M; path.append((q+u*.0125*math.sin(ph)*k+v*.0065*math.sin(2*ph)*k,u,v,k))
        for o in rope('plait',path,.0098,hm,n=60,turns=1.2,seed=s_,rad=.0010): p.add(o,weights={'Bip01 Spine2':[1.]*len(o.data.vertices)})
    p.add(tube('tie',[Vector(ctl[-1])+Vector((.0095*math.cos(t),.0095*math.sin(t),.012)) for t in np.linspace(0,TAU,16)],.004,plain('ribbon','#c9b48a',.6),closed=True),'Bip01 Spine2')
    m=plain('cape','#4a1512',.9,sheen=.5,bump=.45,scale=500); ln=plain('lining','#d0a860',.5)
    def cape(u,t):
        f=max(0,-math.sin(t)); k=smooth(0,.30,u); z=1.462-.012*f-.105*k-.40*max(0,u-.22)/.78; x=.060+(.150)*k+.085*max(0,u-.25); y=.058+(.060)*k+.10*max(0,u-.25); fold=1+.050*math.sin(11*t+.6+.6*math.sin(3*t))*smooth(.16,.75,u)+.02*math.sin(23*t)*smooth(.3,1,u)
        return (x*fold*math.cos(t)*(1+.12*k*abs(math.cos(t))),.034+(y+.018*f*k)*fold*math.sin(t),z)
    side=lambda t:smooth(.55,.95,abs(math.cos(t)))
    def cw(u,t):
        s=side(t)*smooth(.1,.4,u)*.35; L=s if math.cos(t)>0 else 0; return {'Spine2':1-s,'L UpperArm':L*.8,'R UpperArm':(s-L)*.8,'L Clavicle':L*.2,'R Clavicle':(s-L)*.2}
    drape(p,loft(p,cape,20,72,[m,ln],cw,matrow=lambda i,j:1 if i==18 else 0),20,72)
    def collar(u,t): f=max(0,-math.sin(t)); return ((.057+.034*u)*math.cos(t),.034+(.056+.038*u)*math.sin(t),1.485-.045*u-.020*f*u-.012*f+.012*math.sin(math.pi*u))
    loft(p,collar,7,48,m,lambda u,t:{'Spine2':.7,'Neck':.3}); p.add(balls('clasp',[Vector((0,-.068,1.425))],.011,plain('brass','#c79a45',.3,.9)),'Bip01 Spine2')
    p.near=.055; p.stand=lambda t:None; return detective(p)

def vera():
    p=Person('f','Female_Adult_11','Female_Adult_02'); p.id='vera'
    a=load(tex(p.bodyname,'body')); sk=skin_mask(a)&(a.mean(2)>.5); h,s,v=hsv(a); gold=(h>35)&(h<65)&(s>.35)&(v>.35)&~sk; a=dye(a,~sk&~gold,'#0e0b11',gamma=.8); a=tone(a,sk,neck_colour(tex(p.headname,'head'))); m=p.body_texture(a)
    for nd in m.node_tree.nodes:
        if nd.type=='NORMAL_MAP': nd.inputs[0].default_value=.22
        if nd.type=='MAP_RANGE': nd.inputs[3].default_value=.55; nd.inputs[4].default_value=.38
    p.drop(p.body,lambda c,u,m:.12<c.z<1.0 and abs(c.x)<.27); p.drop(p.head,lambda c,u,m:c.y>.150 and c.z<1.675 or 'opacity' in m and (c.y>.1 or c.z<1.52) or .125<u[0]<.205 and .2<u[1]<.37); chest(p,'Female_Adult_11',1.53)
    t=hair_dye('vera',p.headname,'#0f0b0b','#30272a',streak=.55); N=t.shape[0]; yy,xx=np.mgrid[0:N,0:N]/N; q=load(tex(p.headname,'head')); h,s,v=hsv(q); lips=((xx-.5)/.055)**2+((yy-.405)/.020)**2<1; lm=np.asarray(Image.fromarray(((lips&(s>.33))*255).astype('uint8')).filter(ImageFilter.GaussianBlur(2)))/255.*.55; t=t*(1-lm[...,None])+srgb('#7c2028')*lm[...,None]; p.head_texture(t)
    hm=[hair_mat('h1','#1c1513'),hair_mat('h2','#2f2522'),hair_mat('h3','#8f8a87')]
    knot=Vector((0,.168,1.612)); wave=lambda x,y,z:Vector((.10*math.sin(z*150+y*60),0,.16*math.sin(y*85+abs(x)*70)))
    def back(x,y,z): d=(knot-Vector((x,y,z))).normalized(); return d+wave(x,y,z)+Vector((0,0,.5*smooth(.05,-.03,y)))
    sc=scalp(p); vein=lambda x,y,z:smooth(.25,.7,math.sin(math.atan2(z-1.60,abs(x)+.004)*13+(1.3 if x<0 else 0)))
    combed(p,sc,back,[('#1a1311',.62),('#33292a',.24)],30000,.042); combed(p,lambda *q:sc(*q)*vein(*q),back,[('#a9a4a2',1)],3600,.042,lift=.0016,seed=31)
    for r,cx,z,w in((.030,0,1.612,.017),(.012,0,1.612,.018)):   # a coiled knot at the nape
        path=[]
        for i in range(40):
            a_=TAU*i/39; e=Vector((math.cos(a_),0,math.sin(a_))); path.append((Vector((cx,.168+.012*(r<.02),z))+e*r,e,Vector((0,1,0)),1))
        for o in rope('knot',path,w,hm,n=150,turns=2,rad=.0011): p.add(o,'Bip01 Head')
    silk=plain('silk','#121016',.52,sheen=.25); gd=plain('gold','#c39a48',.35,.8)
    b=p.bvh([p.body]); WA=np.linspace(0,TAU,49); WR=[]
    for t in WA:
        d=Vector((math.cos(t),math.sin(t),0)); o=Vector((0,.045,1.045)); q=b.ray_cast(o+d*.22,-d,.2)[0]; WR.append(((q-o).length if q else .15)+.004)
    def gown(u,t):
        k=u**.75; rx=.172+.030*smooth(.05,.25,u)+.075*u**3+.012*u; ry=.128+.030*smooth(.05,.25,u)+.115*u**3+.02*u; f=1+(.030+.030*u)*math.sin(11*t+.7*math.sin(2*t))*smooth(.12,.8,u)+.012*math.sin(23*t)*u
        w=smooth(.16,0,u); d=np.interp(t%TAU,WA,WR); X=rx*f*math.cos(t)*(1-w)+d*math.cos(t)*w; Y=(.045+(ry*f+.09*u**3*max(0,math.sin(t)))*math.sin(t))*(1-w)+(.045+d*math.sin(t))*w
        return (X,Y,1.045-1.025*u)
    def gw(u,t):
        k=smooth(.1,.6,u)*.5; s=smooth(-.5,.5,math.cos(t)); return {'Pelvis':1-k,'L Thigh':k*s*.6,'R Thigh':k*(1-s)*.6,'L Calf':k*s*.4,'R Calf':k*(1-s)*.4}
    p.drop(p.body,lambda c,u,m:c.z<.62)   # nothing under a floor-length gown, or a heel pokes through the hem as she walks
    loft(p,gown,34,96,[silk,gd],gw,matrow=lambda i,j:1 if i==32 else 0)
    pearl=plain('pearl','#e9e0d2',.22,coat=.6,sss=.2); necklace(p,1.482,.056,pearl,.0050,58); necklace(p,1.476,.098,pearl,.0050,70)
    si=plain('paste','#d5dde6',.12,1); b=p.bvh([p.body]); P=[];R=[]; o=Vector((.088,0,1.335))
    for k in range(5):
        for i in range(7):
            an=math.radians(200+k*28); q=o+Vector((math.cos(an),0,math.sin(an)))*(.007+.0085*i); h=b.ray_cast(Vector((q.x,-.6,q.z)),Vector((0,1,0)))[0]
            if h: P.append(h+Vector((0,-.003,0))); R.append(.0042-.0004*i)
    p.add(balls('clip',P,R,si))
    p.add(balls('ears',[Vector((x,.052,1.578)) for x in(-.071,.071)],.0055,pearl),'Bip01 Head')
    def stand(t):
        w=.004*math.sin(TAU*t); p.reach('L',(.062,-.165+w,.985),(1,.45,-.3)); p.reach('R',(-.058,-.185-w,.995),(-1,.45,-.3)); p.hand('L',(-.8,-.25,-.45),(0,1,-.2)); p.hand('R',(.8,-.1,-.5),(0,1,-.2)); p.curl('L',22); p.curl('R',24); p.turn('Head',(1,0,0),5)
    p.calm=dict(BrowInnerUp=.25,EyeBlinkLeft=.14,EyeBlinkRight=.14); p.stand=stand; p.slow=True; return p

def felix():
    p=Person('m','Business_Male_01','Business_Male_03'); p.id='felix'
    a=load(tex(p.bodyname,'body')); h,s,v=hsv(a); hands=skin_mask(a)&(a.mean(2)>.45); red=((h>340)|(h<12))&(s>.55)&(v>.22)&(N0(a)); cloth=~hands&~red&(v<.35); a=dye(a,cloth,'#13151d',gamma=.8); a=dye(a,red,'#bdb8ae',gamma=.25); a=tone(a,hands,neck_colour(tex(p.headname,'head'))); p.body_texture(a)
    N=a.shape[0]; p.drop(p.body,lambda c,u,m:'opacity' in m)
    p.drop(p.head,lambda c,u,m:'opacity' in m); part=.030
    combed(p,scalp(p),lambda x,y,z:((x-part)*(9 if x<part else 5)*smooth(1.80,1.74,z)*.5+(-.35 if x<part else .35)*smooth(1.76,1.80,z),1.,-.25-1.3*smooth(1.77,1.68,z)*smooth(.03,.08,abs(x))),[('#15100e',.7),('#2c211c',.3)],26000,.034)
    k=plain('bow','#0d0d12',.35,sheen=.3); b=p.bvh([p.body]); h_=b.ray_cast(Vector((0,-.6,1.488)),Vector((0,1,0)))[0]; c=Vector((0,(h_.y if h_ else -.08)-.009,1.488))
    for sd in(-1,1):
        def wing(u,t,sd=sd): w=.006+.0135*smooth(0,.85,u)-.002*smooth(.85,1,u); return tuple(c+Vector((sd*(.004+.044*u),.006*u+.0045*math.sin(t)*(1+.5*math.sin(u*3)),w*math.cos(t)*(1+.05*math.sin(6*u)))))
        loft(p,wing,9,16,k,lambda u,t:{'Neck':.4,'Spine2':.6},thick=0,subd=2)
    p.add(balls('knot',[c+Vector((0,-.003,0))],.0085,k),'Bip01 Spine2')
    st=[]
    for z in(1.46,1.405):
        h=b.ray_cast(Vector((0,-.6,z)),Vector((0,1,0)))[0]
        if h: st.append(h+Vector((0,-.001,0)))
    p.add(balls('studs',st,.0042,plain('jet','#0b0b0e',.15)),'Bip01 Spine2')
    strands(p,lambda x,y,z:lipline(x,y,z)*(.0025<abs(x)<.029)*(z<1.6350-.16*abs(x)),1100,.0055,aside,hair_mat('m','#1a1210'),radius=.0002,seed=4)
    def stand(t): pocket(p,'L'); p.reach('R',(-.262,-.03,.86),(-.6,.8,0)); p.curl('R',10+4*math.sin(TAU*t*3),fingers=(1,2)); p.turn('Spine1',(0,1,0),2.5)
    p.calm=dict(MouthSmileLeft=.38,MouthSmileRight=.12,BrowOuterUpLeft=.2); p.stand=stand; return p

def iris():
    p=Person('f','Business_Female_03','Business_Female_01'); p.id='iris'
    a=load(tex(p.bodyname,'body')); h,s,v=hsv(a); sk=(skin_mask(a)&(s>.27)&(v>.62)); N=a.shape[0]; yy,xx=np.mgrid[0:N,0:N]/N; blouse=(xx>.40)&(xx<.60)&(yy>.44)&(yy<.615)&((v<.33)|(s>.24))&(abs(xx-.5)<.012+.36*np.clip(.62-yy,0,1))&~sk; blouse=np.asarray(Image.fromarray((blouse*255).astype('uint8')).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(9)))>127
    a=dye(a,~sk&~blouse,'#3a4048',gamma=1.1); a=dye(a,blouse,'#b5afa2',gamma=.35); a=tone(a,sk,neck_colour(tex(p.headname,'head'))); p.body_texture(a)
    w=plain('wire','#b9a06a',.25,1); G=glass()
    p.drop(p.head,lambda c,u,m:'opacity' in m); knot=Vector((0,.165,1.57)); part=-.022
    def flow(x,y,z):
        d=(knot-Vector((x,y,z))).normalized(); s=1 if x>part else -1; front=smooth(.09,-.03,y); return d*(1-.45*front)+Vector((s*(.75*smooth(.0,.02,abs(x-part))+.1),.75,-.12*smooth(1.72,1.66,z)))*front+Vector((0,0,.08*math.sin(y*70+z*50)))
    sc=scalp(p,.25,.38); mine=lambda x,y,z:0 if z<1.60 and y<.055 or z<1.52 else sc(x,y,z)
    combed(p,mine,flow,[('#0f0b0a',.72),('#241a16',.28)],34000,.036)
    p.add(balls('bun',[knot+Vector((0,.012,0))],.027,hair_mat('bun','#100c0b')),'Bip01 Head')
    for sd in(-1,1):
        c=Vector((sd*.0315,-.0585,1.6105)); ring=[c+Vector((.0225*math.cos(t),.006*abs(math.cos(t))*(1 if math.cos(t)*sd>0 else 0)*1.6,.0215*math.sin(t))) for t in np.linspace(0,TAU,36,endpoint=False)]
        p.add(tube('rim',ring,.00095,w,closed=True),'Bip01 Head'); p.add(mesh('lens',ring,[list(range(36))],G),'Bip01 Head')
        p.add(tube('arm',[c+Vector((sd*.0225,.0095,.004)),Vector((sd*.0665,-.01,1.615)),Vector((sd*.076,.035,1.618)),Vector((sd*.076,.058,1.606))],.0009,w),'Bip01 Head')
    p.add(tube('bridge',[Vector((x,-.060-.007*math.cos(x/.0095*1.4),1.612+.004*math.cos(x/.0095*1.4))) for x in np.linspace(-.0095,.0095,9)],.00095,w),'Bip01 Head')
    bk=mesh('book',[(x*.055,y*.080,z*.006) for x in(-1,1) for y in(-1,1) for z in(-1,1)],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],[plain('leather','#5a2a22',.6),plain('paper','#d9cfb6',.9)],index=[0,0,0,0,0,1],smooth_shade=False)
    pen=tube('pen',[(0,0,0),(0,0,.13)],.0034,plain('pen','#1a1a1e',.3)); p.book=(bk,pen)
    def stand(t):
        w=math.sin(TAU*t*2)*.006; p.reach('L',(.075,-.215,1.055),(1,.35,-.8)); p.hand('L',(-.45,-.85,.12),(0,0,1)); p.curl('L',14); p.reach('R',(-.105+w,-.235,1.125),(-1,.35,-.6)); p.hand('R',(.75,-.45,-.35),(-.1,.2,-1)); p.curl('R',32); p.turn('Head',(1,0,0),9+3*math.sin(TAU*t))
    p.stand=stand; return p
def books(p,on):
    if not hasattr(p,'book'): return
    bk,pen=p.book
    for o in p.book: o.hide_render=not on
    if on:
        h=(p.at('L Finger2')+p.at('L Finger21'))/2; bk.matrix_world=Matrix.Translation(h+Vector((-.012,-.028,.034)))@Matrix.Rotation(math.radians(24),4,'X')@Matrix.Rotation(math.radians(8),4,'Z')
        g=(p.at('R Finger12')+p.at('R Finger02'))/2; pen.matrix_world=Matrix.Translation(g)@Vector((-.35,.25,.9)).to_track_quat('Z','Y').to_matrix().to_4x4()@Matrix.Translation((0,0,-.035))
CAST={f.__name__:f for f in(ash,reed,third,fourth,vera,felix,iris)}

def walk_name(p): return ('f_walk_slow_01' if getattr(p,'slow',0) else 'f_walk_neutral_01') if p.sex=='f' else 'm_walk_neutral_01'
def shoulder(p):
    """Where the lantern shoulder is on average in the walk; the hand rides on its movement."""
    if not hasattr(p,'mid'):
        P=[]
        for i in range(8): p.action(walk_name(p),i/8); P.append(p.at('L UpperArm'))
        p.mid=sum(P,Vector())/8
    return p.mid
def breathe(p,t):
    """Standing: one slow breath and one shift of the weight from foot to foot in a loop. The recorded breathing is too small to see at game size."""
    s=math.sin(TAU*t); b=.5-.5*math.cos(TAU*t); d=Vector((.017*s,0,-.004*abs(s)-.002)); p.hips(d); p.off=d+Vector((0,-.003*b,.007*b))
    p.turn('Pelvis',(0,1,0),-1.2*s); [p.plant(q,m) for q,m in p.feet.items()]   # the thighs hang from Spine, so nothing below Spine1 may turn after this
    p.turn('Spine1',(0,1,0),2*s); p.turn('Spine1',(1,0,0),-1.1*b); p.turn('Spine2',(1,0,0),-1.3*b)
    p.turn('L Clavicle',(0,1,0),-5.5*b); p.turn('R Clavicle',(0,1,0),5.5*b); p.turn('Neck',(1,0,0),1.2*b); p.turn('Head',(0,1,0),-.6*s); p.turn('Head',(0,0,1),3*s)
def pose(p,kind,t=0):
    """kind: stand (portraits), idle, walk, or settle0 / settle1 (coming to rest from phase 0 / .5 of the walk); t runs 0..1 round the loop."""
    x=p.sex; p.reachx=(.30 if x=='m' else .27)-getattr(p,'near',0); p.off=Vector(); p.swing=(0,0); lamp=getattr(p,'lamp',0)
    if kind.startswith('settle'):
        # The passing step is the nearest to standing: the free foot comes down beside the other, the knees give, the body and the lantern run on a little.
        pose(p,'walk',int(kind[-1])/2); sw=p.swing; A={b.name:b.matrix_basis.decompose() for b in p.arm.pose.bones}; FA={q:p.world(f'{q} Foot') for q in 'LR'}
        pose(p,'idle',0); FB={q:p.world(f'{q} Foot') for q in 'LR'}; k=np.interp
        w,foot,dip,lean,lag=[float(k(t,(0,.25,.5,.75,1),r)) for r in((0,.30,.64,.90,1),(0,.62,1,1,1),(0,-.012,-.024,-.009,0),(0,1.6,2.6,.4,0),(0,-7,-10,-3,0))]
        for b in p.arm.pose.bones:
            l,q,c=A[b.name]; l2,q2,c2=b.matrix_basis.decompose(); b.matrix_basis=Matrix.LocRotScale(l.lerp(l2,w),q.slerp(q2,w),c)
        bpy.context.view_layer.update(); p.hips(Vector((0,0,dip)),{q:Matrix.Translation(FA[q].to_translation().lerp(FB[q].to_translation(),foot))@FA[q].to_quaternion().slerp(FB[q].to_quaternion(),foot).to_matrix().to_4x4() for q in 'LR'})
        p.turn('Spine1',(1,0,0),lean); p.turn('Neck',(1,0,0),-lean*.6); p.swing=(sw[0]*(1-w)+lag,sw[1]*(1-w)); on=t>.6
    elif kind=='walk':
        if lamp: shoulder(p)
        p.action(walk_name(p),t); on=False
        if lamp:                              # the lantern arm rides on the shoulder and swings a little against the left leg; the lantern lags behind the hand
            a=TAU*(t-(.67 if x=='m' else .17)); p.off=(p.at('L UpperArm')-p.mid)*.85+Vector((0,.028*math.cos(a),.004*math.cos(2*a))); p.swing=(-9*math.cos(a-2.1),3.5*math.cos(a-1.2)); carry(p)
    else:
        p.action(x+'_idle_breathe_01',t); on=True
        if kind=='idle': p.feet={q:p.world(f'{q} Foot') for q in 'LR'}; breathe(p,t); p.swing=(1.2*math.sin(TAU*t-1),2.2*math.cos(TAU*t))
        p.stand(t)
        if lamp: carry(p,.003*math.sin(TAU*t) if kind=='stand' else 0)
    p.face(EyeSquintLeft=.18,EyeSquintRight=.18,EyeBlinkLeft=.06,EyeBlinkRight=.06); books(p,on); hang(p); bpy.context.view_layer.update()
MOODS={'calm':{},'guarded':dict(BrowDownLeft=.45,BrowDownRight=.35,EyeSquintLeft=.5,EyeSquintRight=.5,MouthPressLeft=.55,MouthPressRight=.55,MouthDimpleLeft=.15,EyeLookOutRight=.22,EyeLookInLeft=.22),
 'shaken':dict(BrowInnerUp=1.,BrowOuterUpLeft=.15,EyeWideLeft=.45,EyeWideRight=.45,MouthStretchLeft=.25,MouthStretchRight=.25,MouthFrownLeft=.45,MouthFrownRight=.45,JawOpen=.07,EyeLookDownLeft=.15,EyeLookDownRight=.15),
 'angry':dict(BrowDownLeft=1.,BrowDownRight=1.,EyeSquintLeft=.55,EyeSquintRight=.55,EyeWideLeft=.3,EyeWideRight=.3,NoseSneerLeft=.55,NoseSneerRight=.55,MouthFrownLeft=.45,MouthFrownRight=.45,MouthUpperUpLeft=.2,MouthUpperUpRight=.2,JawForward=.3)}
NOD={'calm':(0,0,0),'guarded':(2,7,0),'shaken':(5,-3,3),'angry':(6,0,-2)}      # down, away, to the side
def mood(p,expr,frame=0):
    k=dict(EyeSquintLeft=.18,EyeSquintRight=.18,EyeBlinkLeft=.06,EyeBlinkRight=.06)
    for d in(getattr(p,'calm',{}) if expr in('calm','guarded') else {},MOODS[expr]):
        for a,b in d.items(): k[a]=k.get(a,0)+b if a.startswith('Mouth') else max(k.get(a,0),b)
    if frame==1: k['JawOpen']=k.get('JawOpen',0)+.30; k['MouthFunnel']=.18; k['MouthPressLeft']=k['MouthPressRight']=0; k['MouthUpperUpLeft']=k.get('MouthUpperUpLeft',0)+.12; k['MouthUpperUpRight']=k.get('MouthUpperUpRight',0)+.12
    if frame==2:
        k['EyeBlinkLeft']=k['EyeBlinkRight']=1
        for q in('EyeWideLeft','EyeWideRight','EyeSquintLeft','EyeSquintRight'): k[q]=0
    p.face(**k)
def grow(p):
    for o in getattr(p,'grown',[]): bpy.data.objects.remove(o)
    p.grown=[b() for b in p.live]
