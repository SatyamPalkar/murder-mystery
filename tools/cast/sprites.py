import sys; sys.path.insert(0,'.')
from people import *
U=94; W,H=270,437; S=2.25; EL=math.radians(14); WALK,IDLE,SIDE=16,12,8
def rig(p,view):
    for o in [o for o in bpy.data.objects if o.get('rig')]: bpy.data.objects.remove(o)
    a={'front':-90,'back':90,'left':0,'right':180}[view]; a=math.radians(a); d=Vector((math.cos(a),math.sin(a),0)); r=Vector((-d.y,d.x,0)); up=Vector((0,0,1)); o=Vector((0,.012,0)); m=o+up*1.15
    f=-(d*math.cos(EL)+up*math.sin(EL)); u=(up-f*f.dot(up)).normalized(); aim=o+u*(85/U); L=[]
    c=camera(aim-f*8,aim,ortho=H/S/U); L.append(c)
    L.append(light('k',m+d*2.0+r*1.7+up*1.5,m,95,(1,.76,.50),.7)); L.append(light('r',m-d*2+r*-1.5+up*1.4,m,75,(.50,.64,1),.8)); L.append(light('f',m+d*2.6-r*1.6+up*.3,m,26,(.62,.72,1),1.6))
    for l in L: l['rig']=1
def pace(p):
    pose(p,'walk',0); return p.stride*U
def frames():
    for v in('front','back','left','right'):
        for i in range(WALK): yield v,'walk',i,WALK
        n=IDLE if v=='front' else SIDE
        for i in range(n): yield v,'idle',i,n
if __name__=='__main__':
    id=sys.argv[1]; test=len(sys.argv)>2; reset(); p=CAST[id](); os.makedirs(f'spr/{id}',exist_ok=True); now=None
    print(id,'pace',round(pace(p),1),flush=True); open(f'spr/{id}/pace.txt','w').write(str(pace(p)))
    for v,k,i,n in frames():
        if test and not (k=='walk' and i in(2,9) and v!='back' or k=='idle' and i==0): continue
        if os.path.exists(f'spr/{id}/{v}-{k}-{i}.png') and not test and not(v=='front' and k=='idle' and not os.path.exists(f'spr/{id}/blink-{i}.png')): continue
        if now!=v: rig(p,v); now=v
        pose(p,'stand' if k=='idle' else 'walk',i/n); mood(p,'calm',0)
        if i==0 or k=='idle' or test: grow(p)
        elif p.live: grow(p)
        render(f'spr/{id}/{v}-{k}-{i}.png',W,H,28)
        if v=='front' and k=='idle' and not test: mood(p,'calm',2); render(f'spr/{id}/blink-{i}.png',W,H,28)
