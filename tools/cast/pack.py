"""Turns the rendered frames into the pictures the game loads: art/portraits, art/sprites and atlas.js.
   python pack.py <work folder with png/ and spr/> <game folder> [ids... | atlas]   (atlas: only writes atlas.js again)"""
import sys, os, json, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
WORK,GAME=sys.argv[1:3]; IDS=[] if sys.argv[3:]==['atlas'] else sys.argv[3:] or ['ash','reed','third','fourth','vera','felix','iris']
SCALE,WALK,IDLE,IDLE_SIDE=2.25,16,12,8; SIZE,GAP=2048,2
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
        if n.startswith('blink'):
            o=np.asarray(frame(f'{WORK}/spr/{id}/front-idle-{n[6:]}.png')).astype(int); m=np.abs(q-o)[...,:3].sum(2)>14; m[int(437*.3):]=False   # only the eyes
            if not m.any(): m[60:62,134:136]=True
            box=bounds(m)
        else: box=bounds(q[...,3]>3)
        items.append((n,im.crop(box),box))
    items.sort(key=lambda i:-i[1].height); pages=[]; frames={}; x=y=row=0; used=[]
    for n,im,b in items:
        if not pages or (x+im.width>SIZE and y+row+GAP+im.height>SIZE): pages.append(Image.new('RGBA',(SIZE,SIZE))); used.append([0,0]); x=y=row=0
        elif x+im.width>SIZE: x=0; y+=row+GAP; row=0
        pages[-1].paste(im,(x,y)); frames[n]=[len(pages)-1,x,y,im.width,im.height,b[0],b[1],270,437]; row=max(row,im.height); used[-1]=[max(used[-1][0],x+im.width),y+row]; x+=im.width+GAP
    for f in glob.glob(f'{SP}/{id}-*.webp'): os.remove(f)
    for i,(p,u) in enumerate(zip(pages,used)): p.crop((0,0,*u)).save(f'{SP}/{id}-{i}.webp',quality=90,method=5)
    json.dump({'pages':len(pages),'frames':frames,'pace':round(float(open(f'{WORK}/spr/{id}/pace.txt').read()),2)},open(f'{SP}/{id}.json','w'),separators=(',',':'))
    for p in glob.glob(f'{WORK}/png/{id}-*.png'): Image.open(p).save(f'{PO}/{os.path.basename(p)[:-4]}.webp',quality=88,method=5)
    print(id,len(items),'frames',len(pages),'pages',sum(os.path.getsize(f) for f in glob.glob(f'{SP}/{id}-*.webp'))//1024,'KB')
for id in IDS: pack(id)
al={os.path.basename(f)[:-5]:json.load(open(f)) for f in sorted(glob.glob(f'{SP}/*.json'))}
open(f'{SP}/atlas.js','w').write(f'// Written by tools/cast/pack.py. frames: name -> [page, x, y, w, h, offsetX, offsetY, fullW, fullH]\nexport const SCALE = {SCALE}, WALK = {WALK}, IDLE = {IDLE}, IDLE_SIDE = {IDLE_SIDE};\nexport const atlas = {json.dumps(al,separators=(",",":"))};\n')
