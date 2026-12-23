"""Writes the text of the running order as a picture: python order.py <folder>"""
import sys
import random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
random.seed(7); W,H=1000,1175; im=Image.new('RGB',(W,H),(214,196,158)); d=ImageDraw.Draw(im)
n=Image.effect_noise((W//4,H//4),26).resize((W,H)); im=Image.blend(im,Image.merge('RGB',(n,n,n)),.07)
F=lambda s:ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf',s)
def line(x,y,t,s,ink=(38,30,40)):
    for ch in t:
        f=F(s+random.randint(-5,3)); g=Image.new('L',(s*2,s*2)); ImageDraw.Draw(g).text((s*.5,s*.3),ch,font=f,fill=255,stroke_width=1); g=g.rotate(-6+random.uniform(-5,5),resample=3)
        im.paste(ink,(int(x-s*.5),int(y+random.uniform(-3,3))),g); x+=f.getlength(ch)*.86
line(260,70,'This evening',96); ImageDraw.Draw(im).line((255,215,745,203),fill=(38,30,40),width=6)
for y,a,b in ((265,'9:10','The nocturne.'),(365,'','Miss Bell’s camera, from'),(465,'','the first note.'),(600,'9:25','Supper, and the truth.')): line(60,y,a,88,(94,22,22)); line(265,y,b,74)
line(110,770,'Doors closed throughout.',74); line(110,890,'I need only ten minutes.',74); line(690,1010,'E. V.',84)
im.save(sys.argv[1]+'/order.png')
