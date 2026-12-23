"""Room frames: every person from eight sides, walking, standing and coming to rest.
   python sprites.py <id> [views, comma separated] [walk,idle,settle]   Frames that exist are kept."""
import sys; sys.path.insert(0,'.')
import json
from people import *
U=94; W,H=270,437; S=2.25; EL=math.radians(14); WALK,IDLE,SIDE,SETTLE=16,12,8,3
YAW={'front':-90,'front-left':-45,'left':0,'back-left':45,'back':90,'back-right':135,'right':180,'front-right':225}   # where the camera stands; the person faces -90
def axes(view):
    a=math.radians(YAW[view]); d=Vector((math.cos(a),math.sin(a),0)); r=Vector((-d.y,d.x,0)); up=Vector((0,0,1)); f=-(d*math.cos(EL)+up*math.sin(EL)); return d,r,up,f,(up-f*f.dot(up)).normalized()
def rig(p,view):
    for o in [o for o in bpy.data.objects if o.get('rig')]: bpy.data.objects.remove(o)
    d,r,up,f,u=axes(view); o=Vector((0,.012,0)); m=o+up*1.15; aim=o+u*(85/U); L=[]
    c=camera(aim-f*8,aim,ortho=H/S/U); L.append(c)
    L.append(light('k',m+d*2.0+r*1.7+up*1.5,m,95,(1,.76,.50),.7)); L.append(light('r',m-d*2+r*-1.5+up*1.4,m,75,(.50,.64,1),.8)); L.append(light('f',m+d*2.6-r*1.6+up*.3,m,26,(.62,.72,1),1.6))
    for l in L: l['rig']=1
def seen(view,q):
    """A point of the scene in figure units: right of the feet, up from the feet."""
    _,r,_,_,u=axes(view); q=q-Vector((0,.012,0)); return round(q.dot(r)*U,1),round(q.dot(u)*U,1)
def heel(p,q):
    """The heel as a point fixed to the foot, taken from the standing pose."""
    pose(p,'idle',0); F=p.world(f'{q} Foot'); a=F.to_translation(); h=F.inverted()@Vector((a.x,a.y+.045,.005)); return h
def soles(p):
    """Lowest point of each shoe."""
    dg=bpy.context.evaluated_depsgraph_get(); e=p.body.evaluated_get(dg); m=e.to_mesh(); out=[]
    if not hasattr(p,'shoe'):
        n=[g.name for g in p.body.vertex_groups]; p.shoe=[[v.index for v in p.body.data.vertices if sum(g.weight for g in v.groups if n[g.group] in(f'Bip01 {s} Foot',f'Bip01 {s} Toe0'))>.6] for s in 'LR']
    for q,idx in zip('LR',p.shoe):
        if idx: out.append(min((e.matrix_world@m.vertices[i].co).z for i in idx))
        else: F=p.world(f'{q} Foot'); out.append(min((F@p.flat[q]).z,p.at(f'{q} Toe0').z))   # under a long gown there are no shoes
    e.to_mesh_clear(); return out
def measure(p):
    """What the engine needs to know: distance covered in a cycle, when each foot lands, where the lantern hangs."""
    p.flat={q:heel(p,q) for q in 'LR'}; N=64; feet=[]; low=[]; lamp={v:[] for v in YAW}
    for i in range(N):
        pose(p,'walk',i/N); feet.append([p.at(f'{s} Foot').y for s in 'LR']); low.append(soles(p))
        if getattr(p,'lantern',None): [lamp[v].append(seen(v,p.lantern[1].location)) for v in YAW]
    stride=p.stride; f=np.array(feet); low=np.array(low); land=[]; slope=[]
    for s in(0,1):
        front=int(np.argmin(f[:,s])); floor=low[:,s].min(); land.append(next(((front+k)%N)/N for k in range(N//2) if low[(front+k)%N,s]<floor+.012)); a=int(land[-1]*N)+4   # on the ground from here for a third of the cycle
        slope.append((f[(a+16)%N,s]-f[a%N,s])/16*N)
    out={'pace':round(stride*U,2),'grip':round(float(np.mean(slope))*U,2),'land':{'left':round(land[0],3),'right':round(land[1],3)}}
    if getattr(p,'lantern',None): pose(p,'idle',0); out['lamp']={v:[round(float(x),1) for x in np.mean(lamp[v],0)] for v in YAW}; out['lampIdle']={v:seen(v,p.lantern[1].location) for v in YAW}
    return out
def frames(views,kinds):
    for v in views:
        if 'walk' in kinds: yield from((v,'walk',i,i/WALK) for i in range(WALK))
        if 'idle' in kinds: n=IDLE if v=='front' else SIDE; yield from((v,'idle',i,i/n) for i in range(n))
        if 'settle' in kinds: yield from((v,'settle',i,(i%SETTLE+1)/(SETTLE+1)) for i in range(2*SETTLE))
if __name__=='__main__':
    id=sys.argv[1]; views=sys.argv[2].split(',') if len(sys.argv)>2 else list(YAW); kinds=sys.argv[3].split(',') if len(sys.argv)>3 else ['walk','idle','settle']; out=f'spr/{id}'
    reset(); p=CAST[id](); os.makedirs(out,exist_ok=True); now=None
    m=measure(p); print(id,m,flush=True); json.dump(m,open(f'{out}/meta.json','w'))
    if 'none' in views: sys.exit()
    for v,k,i,t in frames(views,kinds):
        path=f'{out}/{v}-{k}-{i}.png'; lid=f'{out}/{"" if v=="front" else v+"-"}blink-{i}.png' if k=='idle' and v.startswith('front') else None
        if os.path.exists(path) and(not lid or os.path.exists(lid)): continue
        if now!=v: rig(p,v); now=v
        pose(p,f'settle{i//SETTLE}' if k=='settle' else k,t); mood(p,'calm',0); grow(p); render(path,W,H,28)
        if lid: mood(p,'calm',2); render(lid,W,H,28)
