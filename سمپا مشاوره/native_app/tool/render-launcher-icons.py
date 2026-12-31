#!/usr/bin/env python3
"""Render the official SamPa cap mark for native launchers; requires Inkscape and Pillow.
Android's 108dp layer uses a 66dp guaranteed-safe circle, while iOS and legacy
icons are opaque, full-bleed square masters. The cap path is the unchanged
public/mark.svg brand geometry; only its material and optical size differ.
"""
from pathlib import Path
import subprocess
from PIL import Image, ImageDraw, ImageFont
from tempfile import TemporaryDirectory

OUTPUT = Path(__file__).resolve().parents[1] / 'assets' / 'launcher'
OUTPUT.mkdir(parents=True, exist_ok=True)
BG = '#281137'
LIME = '#DDFA77'
CAP = 'M1 39 57 3Q61 0 66 2L124 23Q129 25 126 30Q135 43 133 70A4 4 0 0 1 125 70Q126 48 119 35L108 42L106 52C113 63 116 84 110 95Q103 114 66 113C34 113 21 104 21 77Q20 55 38 42L11 48Q1 48 1 39'

def render(name, size, width, bg, mark, eye, adaptive=False):
    height=width*115/134
    x=(size-width)/2
    y=(size-height)/2
    defs='''<defs><linearGradient id="ground" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#402052"/><stop offset="1" stop-color="#281137"/></linearGradient><linearGradient id="accent" x1="0" y1="0" x2=".8" y2="1"><stop offset="0" stop-color="#EDFF9D"/><stop offset="1" stop-color="#DDFA77"/></linearGradient></defs>'''
    rect=f'<rect width="{size}" height="{size}" fill="{bg}"/>' if bg else ''
    svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">{defs}{rect}<svg x="{x}" y="{y}" width="{width}" height="{height}" viewBox="0 0 134 115"><path fill="{mark}" d="{CAP}"/><g fill="{eye}" transform="rotate(-9 68 75)"><ellipse cx="54" cy="75" rx="9" ry="14"/><ellipse cx="83" cy="77" rx="9" ry="14"/></g></svg></svg>'
    with TemporaryDirectory() as td:
        f=Path(td)/'icon.svg'; f.write_text(svg)
        png=Path(td)/'icon.png'
        subprocess.run(['inkscape',str(f),'--export-filename='+str(png)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        im=Image.open(png).convert('RGBA' if adaptive else 'RGB')
        im.save(OUTPUT / name,optimize=True)
    return im

# The 290px adaptive foreground is 85% of the 72dp visible viewport, and its
# most distant opaque point remains inside the 66dp guaranteed-safe circle.
fg=render('android-foreground-512.png',512,290,None,'url(#accent)',BG, True)
ios=render('ios-icon-1024.png',1024,810,'url(#ground)','url(#accent)',BG)
legacy=render('android-legacy-192.png',192,152,'url(#ground)','url(#accent)',BG)
# Required final foreground does not contain any pre-rounded corners or baked background.
from math import hypot
radius=max(hypot(x-255.5,y-255.5) for y in range(512) for x in range(512) if fg.getpixel((x,y))[3]>=32)
assert radius<512*33/108, radius
print(f'Adaptive safe radius: {radius:.2f} / {512*33/108:.2f} px')
assert ios.mode=='RGB' and legacy.mode=='RGB'
# Simulated 72dp viewport, masks for visual inspection only.
canvas=Image.new('RGBA',(512,512),BG); canvas.alpha_composite(fg)
viewport=canvas.crop((86,86,426,426)).resize((256,256),Image.Resampling.LANCZOS)
preview=Image.new('RGB',(960,440),'#F3EFF6'); draw=ImageDraw.Draw(preview)
font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',20)
font_small=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',16)
for i,(label,image,shape) in enumerate([('Android circle',viewport,'circle'),('Android squircle',viewport,'round'),('iOS full master',ios.resize((256,256),Image.Resampling.LANCZOS),'ios')]):
    mask=Image.new('L',(256,256)); md=ImageDraw.Draw(mask)
    if shape=='circle':md.ellipse((0,0,255,255),fill=255)
    else:md.rounded_rectangle((0,0,255,255),radius=60 if shape=='round' else 56,fill=255)
    x=32+320*i; preview.paste(image,(x,40),mask)
    draw.text((x+128,312),label,fill=BG,font=font,anchor='mt')
    thumb=image.resize((55,55),Image.Resampling.LANCZOS); thumb_mask=mask.resize((55,55),Image.Resampling.LANCZOS)
    preview.paste(thumb,(x+100,352),thumb_mask)
preview.save(OUTPUT/'preview.png')
