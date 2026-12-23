"""Turns the rendered frames into the pictures the game loads: art/portraits, art/sprites and atlas.js.
   python pack.py <work folder with png/ and spr/> <game folder> [ids... | atlas]   (atlas: only writes atlas.js again)"""
import sys, os, json, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
WORK,GAME=sys.argv[1:3]; IDS=[] if sys.argv[3:]==['atlas'] else sys.argv[3:] or ['ash','reed','third','fourth','vera','felix','iris']
SCALE,WALK,IDLE,IDLE_SIDE,SETTLE=2.25,16,12,8,3; SIZE,GAP=2048,2; QUALITY=int(os.environ.get('QUALITY','86')); SMALL=.75 # SMALL also stands in src/world/assets.js
SP,PO=f'{GAME}/art/sprites',f'{GAME}/art/portraits'

def shadow(w=270,h=437):
    """A soft patch of dark where the feet meet the floor."""
    a=Image.new('L',(w,h)); d=ImageDraw.Draw(a); d.ellipse((w/2-54,398,w/2+54,424),fill=120); return np.asarray(a.filter(ImageFilter.GaussianBlur(6))).astype(float)/255
SH=shadow()
def frame(path):
    im=np.asarray(Image.open(path).convert('RGBA')).astype(float)/255; a=im[...,3:]; s=SH[...,None]*(1-a); out=a+s
    rgb=np.where(out>0,im[...,:3]*a/np.maximum(out,1e-6),0); return Image.fromarray((np.dstack([rgb,out])*255+.5).astype('uint8'))
def bounds(mask): y,x=np.where(mask); return int(x.min()),int(y.min()),int(x.max()+1),int(y.max()+1)

def pack(id):
    items=[]
    for p in sorted(glob.glob(f'{WORK}/spr/{id}/*.png')):
        n=os.path.basename(p)[:-4]; im=frame(p); q=np.asarray(im).astype(int)
        if 'blink' in n:                     # blink-3 goes over front-idle-3, front-left-blink-3 over front-left-idle-3
            o=np.asarray(frame(f'{WORK}/spr/{id}/'+(n.replace('blink','idle') if n[0]=='f' else 'front-'+n.replace('blink','idle'))+'.png')).astype(int); m=np.abs(q-o)[...,:3].sum(2)>14; m[int(437*.3):]=False   # only the eyes
            if not m.any(): m[60:62,134:136]=True
            box=bounds(m)
        else: box=bounds(q[...,3]>3)
        items.append((n,im.crop(box),box))
    items.sort(key=lambda i:-i[1].height); pages=[]; frames={}; x=y=row=0; used=[]
    for n,im,b in items:
        if not pages or (x+im.width>SIZE and y+row+GAP+im.height>SIZE): pages.append(Image.new('RGBA',(SIZE,SIZE))); used.append([0,0]); x=y=row=0
        elif x+im.width>SIZE: x=0; y+=row+GAP; row=0
        pages[-1].paste(im,(x,y)); frames[n]=[len(pages)-1,x,y,im.width,im.height,b[0],b[1],270,437]; row=max(row,im.height); used[-1]=[max(used[-1][0],x+im.width),y+row]; x+=im.width+GAP
    os.makedirs(f'{SP}/small',exist_ok=True)
    for f in glob.glob(f'{SP}/{id}-*.webp')+glob.glob(f'{SP}/small/{id}-*.webp'): os.remove(f)
    for i,(p,u) in enumerate(zip(pages,used)): q=p.crop((0,0,*u)); q.save(f'{SP}/{id}-{i}.webp',quality=QUALITY,method=6); q.convert('RGBa').resize((round(q.width*SMALL),round(q.height*SMALL)),Image.BICUBIC).convert('RGBA').save(f'{SP}/small/{id}-{i}.webp',quality=80,method=6)
    m=json.load(open(f'{WORK}/spr/{id}/meta.json')); keep={'pace':m['grip'],'stride':m['pace'],'land':m['land'],**({'lamp':m['lamp']} if 'lamp' in m else {})}
    json.dump({'pages':len(pages),'frames':frames,**keep},open(f'{SP}/{id}.json','w'),separators=(',',':'))
    for p in glob.glob(f'{WORK}/png/{id}-*.png'): Image.open(p).save(f'{PO}/{os.path.basename(p)[:-4]}.webp',quality=88,method=5)
    print(id,len(items),'frames',len(pages),'pages',sum(os.path.getsize(f) for f in glob.glob(f'{SP}/{id}-*.webp'))//1024,'KB')
for id in IDS: pack(id)
al={os.path.basename(f)[:-5]:json.load(open(f)) for f in sorted(glob.glob(f'{SP}/*.json'))}
open(f'{SP}/atlas.js','w').write(f'// Written by tools/cast/pack.py. frames: name -> [page, x, y, w, h, offsetX, offsetY, fullW, fullH]\n// pace: figure units covered in one walk cycle, measured at the planted foot. land: walk phase at which each foot meets the floor. lamp: the flame, right of and up from the feet, in figure units.\nexport const SCALE = {SCALE}, WALK = {WALK}, IDLE = {IDLE}, IDLE_SIDE = {IDLE_SIDE}, SETTLE = {SETTLE};\nexport const atlas = {json.dumps(al,separators=(",",":"))};\n')
