"""Model5 final conservative skin/hairline guard, tint-only.
Do not flood hair colors; ambiguous fringe pixels remain original."""
from pathlib import Path
import numpy as np
from PIL import Image
from validate_atlas import inspect,DIRS
source=Path('../study-new-true-renders/model5')
for master in sorted(source.glob('*.png')):
 if master.stem not in DIRS:continue
 src=np.asarray(Image.open(master).convert('RGBA'));path=Path('assets/table-full')/f'm5-{master.stem}-tint.webp';m=np.asarray(Image.open(path).convert('RGB')).copy()
 for fr in inspect(master)['frames']:
  x0,y0,w,h=fr['rect'];cell=src[y0:y0+h,x0:x0+w];s=m[y0:y0+h,x0:x0+w];alpha=cell[:,:,3]
  ys,xs=np.where(alpha>=128);yy,xx=np.indices(alpha.shape);x=(xx-xs.min())/max(1,xs.max()-xs.min());y=(yy-ys.min())/max(1,ys.max()-ys.min())
  d=master.stem
  if d=='rear-center':face=np.zeros_like(alpha,dtype=bool)
  else:
   if d.startswith('diagonal'):cx=.56 if d.endswith('left') else .44;rx=.24
   elif d.startswith('rear-diagonal'):cx=.70 if d.endswith('left') else .30;rx=.14
   else:cx=.66 if d.endswith('left') else .34;rx=.17
   face=((x-cx)/rx)**2+((y-.265)/.195)**2<=1
  hands=(fr['pose']=='m7')&((x<.24)|(x>.76))&(y>.08)
  # Upper hair highlight mistakenly classified as skin is safely left
  # original. Keep raised hands and the true face region.
  forbidden=(y<.43)&(~face)&(~hands)
  s[:,:,1][forbidden]=0
 Image.fromarray(m).save(path,'WEBP',lossless=True,method=4)
 print(master.stem)
