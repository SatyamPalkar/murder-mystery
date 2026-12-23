"""Puts the rendered objects into art/sprites/props-0.webp and props.json: python pack_props.py <folder> <game folder>
   Then write atlas.js again: python pack.py <work folder> <game folder> atlas"""
import sys, json
from PIL import Image, ImageChops
SRC, GAME = sys.argv[1:3]
NEW = {'veras_wrap': 'wrap', 'body': 'body', 'running_order': 'paper', 'wet_shoes': 'shoes', 'torn_silk': 'silk'}
sheet, book = f'{GAME}/art/sprites/props-0.webp', f'{GAME}/art/sprites/props.json'
old, data = Image.open(sheet).convert('RGBA'), json.load(open(book))
cut, frames = [], {}
for name, (page, x, y, w, h, ox, oy, fw, fh) in data['frames'].items():
    if name in NEW:
        im = Image.open(f'{SRC}/{NEW[name]}.png').convert('RGBA').convert('RGBa').resize((fw, fh), Image.LANCZOS).convert('RGBA')
        edge = Image.new('L', im.size); edge.putdata([min(255, 28 * min(i, j, fw - 1 - i, fh - 1 - j)) for j in range(fh) for i in range(fw)])  # shadows end softly
        im.putalpha(ImageChops.multiply(im.getchannel('A'), edge).point(lambda v: 0 if v < 5 else v)); box = im.getbbox(); im = im.crop(box); ox, oy = box[:2]
    else: im = old.crop((x, y, x + w, y + h))
    cut.append((name, im, ox, oy, fw, fh))
out = Image.new('RGBA', (sum(c[1].width + 2 for c in cut) - 2, max(c[1].height for c in cut))); x = 0
for name, im, ox, oy, fw, fh in cut:
    out.paste(im, (x, 0)); frames[name] = [0, x, 0, *im.size, ox, oy, fw, fh]; x += im.width + 2
out.save(sheet, quality=92, method=6); data['frames'] = frames
json.dump(data, open(book, 'w'), separators=(',', ':')); print(out.size)
