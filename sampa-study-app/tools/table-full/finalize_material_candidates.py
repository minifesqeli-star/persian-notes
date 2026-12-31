"""Model-specific conservative material-only improvement. No character
silhouette or source color pixels modified. All prop protection remains
deterministic and exact source alpha is preserved."""
from pathlib import Path
import argparse,json,hashlib
import numpy as np
from PIL import Image
from scipy.ndimage import label,binary_dilation,gaussian_filter
from validate_atlas import inspect,DIRS

def prop_region(rgb,x,y,dir,pose):
 r,g,b=rgb.astype(float).transpose(2,0,1)
 if dir=='rear-center':side=(x<.40)|(x>.60)
 elif dir.startswith('diagonal'):side=(x>.32 if dir.endswith('left') else x<.68)
 else:side=(x>.48 if dir.endswith('left') else x<.52)
 if pose=='break':return side&(y>.18)&(y<.52)&(r>145)&(r-g<43)&(g-b<50)
 if pose=='m12':return side&(y>.28)&(y<.72)&(((r>125)&(g>75)&(g-b>30)&(r-b>50))|((r>190)&(g>150)&(g-b>24)))
 if pose in ('study','m1','m3'):
  roi=side&(y>.29)&(y<.70)
  return roi&((r>135)&(r-g<48)&(g-b<58))
 return np.zeros_like(y,dtype=bool)

def improve(src,current,model,direction,pose):
 a=src[:,:,3].astype(float)/255;h,w=a.shape;ys,xs=np.where(a>.5)
 yy,xx=np.indices(a.shape); x=(xx-xs.min())/max(1,xs.max()-xs.min());y=(yy-ys.min())/max(1,ys.max()-ys.min())
 valid=a>.25;r,g,b=src[:,:,:3].astype(float).transpose(2,0,1)
 m=current.astype(float)/255
 if model==2:
  # Olive headscarf is distinctly greener/yellower than peach skin and
  # cream blouse. Use connected actual scarf material; not old frontal mask.
  olive=(r-g<31)&(g-b>8)&((g-b)>(r-g)*1.02)&(r<210)&valid&(y<.66)&(m[:,:,1]<.35)
  seeds=olive&(y<.24)&(x>.22)&(x<.78)
  lab,n=label(olive);ids=np.unique(lab[seeds]);ids=ids[ids>0]
  scarf=np.isin(lab,ids)
  # retain close shaded scarf folds, but never expand to pale shirt/skin.
  shade=(r-g<28)&(g-b>5)&(g-b>(r-g)*.85)&(r<190)&valid&(y<.64)&(m[:,:,1]<.23)
  scarf|=binary_dilation(scarf,iterations=3)&shade
  m[:,:,0]=scarf*.88
  shirt=(r>128)&(r-g<38)&(g-b<46)&(g-b<(r-g)*1.13+5)&(y>.28)&(y<.67)&valid&(~scarf)&(m[:,:,1]<.45)
  pants=(r<165)&(r-g<36)&(g-b>9)&(y>.60)&(y<.88)&valid
  m[:,:,2]=np.maximum(m[:,:,2]*(~scarf), np.maximum(shirt*.78,pants*.65))
 elif model==4:
  cream=(r>130)&(r-g<45)&(g-b<48)&(r-b<80)&(y>.28)&(y<.69)&valid&(m[:,:,0]<.3)&(m[:,:,1]<.35)
  m[:,:,2]=np.maximum(m[:,:,2],cream*.73)
 elif model==5:
  hair=m[:,:,0]>.25
  near=binary_dilation(hair,iterations=9)
  if direction=='rear-center':outside_face=(y<.37)
  elif direction.endswith('left'):outside_face=(y<.16)|((y<.43)&(x<.43))
  else:outside_face=(y<.16)|((y<.43)&(x>.57))
  reclaim=(m[:,:,1]>.08)&near&outside_face&valid&(x>.10)&(x<.90)
  m[:,:,0]=np.maximum(m[:,:,0],reclaim*.8);m[:,:,1]*=~reclaim
 # Keep every selected material above shoe line; restore nothing in
 # explicit likely-prop region. In model 2/4 newly recovered cream shirt,
 # cream prop pixels in the hand region are conservatively protected.
 if model in (2,4):m[:,:,2]*=1-gaussian_filter(prop_region(src[:,:,:3],x,y,direction,pose).astype(float),.5)
 m[:,:,2]*=(y<.90)
 # Prevent two color selections at one pixel.
 best=m.argmax(2);val=m.max(2);m=np.eye(3)[best]*val[:,:,None];m*=a[:,:,None]
 return np.round(m.clip(0,1)*255).astype(np.uint8)

def main():
 p=argparse.ArgumentParser();p.add_argument('source',type=Path);args=p.parse_args()
 for source in sorted(args.source.glob('model*/*.png')):
  model=int(source.parent.name.removeprefix('model'))
  if model not in (2,4,5) or source.stem not in DIRS:continue
  path=Path('assets/table-full')/f'm{model}-{source.stem}-tint.webp'
  src=np.asarray(Image.open(source).convert('RGBA'));m=np.asarray(Image.open(path).convert('RGB')).copy();out=np.zeros_like(m)
  val=inspect(source)
  for fr in val['frames']:
   x,y,w,h=fr['rect'];out[y:y+h,x:x+w]=improve(src[y:y+h,x:x+w],m[y:y+h,x:x+w],model,source.stem,fr['pose'])
  Image.fromarray(out).save(path,'WEBP',lossless=True,method=4)
  print(model,source.stem,flush=True)
if __name__=='__main__':main()
