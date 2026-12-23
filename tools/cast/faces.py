import sys; sys.path.insert(0,'.')
from people import *
def studio(p):
    """Head and shoulders by lantern light: amber from the right, moonlight behind on the left."""
    f=1 if p.sex=='m' else 0; c=Vector((0,-.045 if f else .02,1.655 if f else 1.585))
    light('k',c+Vector((.62,-1.25,.30)),c,31,(1,.68,.38),.32); light('r',c+Vector((-.75,.85,.55)),c,22,(.50,.64,1),.45); light('f',c+Vector((-1.1,-1.3,.2)),c,5.5,(.55,.68,1),1.1); light('e',c+Vector((-.25,-1.9,.35)),c,3.4,(1,.86,.7),.25)
    camera(c+Vector((-.66,-2.05,.04)),c+Vector((.020,0,-.060 if p.id in('vera','felix','iris') else -.030)),132 if p.id in('vera','felix','iris') else 122)
def portrait(p,expr,frame,path,w=800,h=960,spp=36,cache={}):
    if cache.get('k')!=(p.id,expr):
        pose(p,'stand',.1); books(p,False)
        d,y,r=NOD[expr]; p.turn('Head',(1,0,0),d*.6); p.turn('Neck',(1,0,0),d*.4); p.turn('Head',(0,0,1),-y+4); p.turn('Head',(0,1,0),r); cache['k']=(p.id,expr)
        if getattr(p,'lantern',None): p.lantern[0].hide_render=True; p.lantern[1].hide_render=True
    mood(p,expr,frame); grow(p); render(path,w,h,spp)
if __name__=='__main__':
    id=sys.argv[1]; reset(); p=CAST[id](); studio(p); big=len(sys.argv)>2
    if big:
        for e in (MOODS if p.id in('vera','felix','iris') or 'all' in sys.argv else ['calm']):   # the game never shows a detective in another mood
            for f in range(3): os.path.exists(f'png/{id}-{e}-{f}.png') or portrait(p,e,f,f'png/{id}-{e}-{f}.png')
    else:
        for e in MOODS: portrait(p,e,0,f'mood/{id}-{e}.png',300,360,24)
        portrait(p,'calm',1,f'mood/{id}-x1.png',300,360,24); portrait(p,'calm',2,f'mood/{id}-x2.png',300,360,24)
