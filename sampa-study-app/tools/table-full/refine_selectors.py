"""Conservative semantic refinement for TINT only; never edits source RGBA.
Prop protection is angle/pose-conditioned. Ambiguous regions stay original.
Candidate output requires actual per-model visual review before approval.
"""
import argparse,json,hashlib
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import label,binary_fill_holes,gaussian_filter
from validate_atlas import inspect,DIRS

def features(rgb):
 a=rgb.astype(float);r,g,b=a.transpose(2,0,1);mx=np.maximum.reduce([r,g,b])+15
 return np.stack([(r-g)/mx,(g-b)/mx, (r-b)/mx, (r+g+b)/3/255],-1)

def expand_color(seed,src,allowed,head=False):
 # Estimate actual current render material palette from its confident pixels,
 # not from a different camera. Chromaticity tolerance preserves lighting.
 if seed.sum()<20:return seed
 f=features(src[:,:,:3]); samples=f[seed]; median=np.median(samples,axis=0)
 mad=np.median(abs(samples-median),axis=0)
 scale=np.maximum(3.2*mad,[.045,.04,.05,.12])
 d=np.sum(((f-median)/scale)**2,axis=2)
 candidates=allowed & (d<3.6)
 lab,n=label(candidates|seed); valid=np.unique(lab[seed]);valid=valid[valid>0]
 return np.isin(lab,valid)&allowed

def refine(src,masks,model,direction,pose):
 alpha=src[:,:,3].astype(float)/255;h,w=alpha.shape
 yy,xx=np.indices((h,w));ys,xs=np.where(alpha>.5)
 bodyh=max(1,ys.max()-ys.min());bodyw=max(1,xs.max()-xs.min())
 y=(yy-ys.min())/bodyh;x=(xx-xs.min())/bodyw
 valid=alpha>.2
 m=masks.astype(float)/255
 r,g,b=src[:,:,:3].astype(float).transpose(2,0,1)
 # Re-estimate hair/hijab from actual top region, then propagate only through
 # contiguous, similarly hued anatomical materials. Never to free-standing props.
 headseed=(m[:,:,0]>.55)&(y<.38)&valid
 if model==2:
  # Head scarf olive material is established from central top of the exact
  # sprite. Distinct from peach skin and pale knitted blouse.
  headseed|=(y<.20)&(x>.30)&(x<.70)&valid
 hairallowed=(y<(.66 if model in (2,5) else .47))&valid&(m[:,:,1]<.55)
 hair=expand_color(headseed,src,hairallowed)
 if model==2:
  olive=(r-g<35)&(g-b>7)&(r-b<78)&(r<200)&hairallowed
  lab,n=label(olive|hair); ids=np.unique(lab[headseed]); ids=ids[ids>0]
  hair|=np.isin(lab,ids)&hairallowed
 m[:,:,0]=np.maximum(m[:,:,0],hair*.78)*hairallowed
 # Preserve shoes and non-clothing bottom edges, and keep known hair out of
 # outfit tint. Main outfit components remain colored with source texture.
 clothesallowed=(y>.20)&(y<.90)&valid&(m[:,:,0]<.35)&(m[:,:,1]<.65)
 clothingseed=(m[:,:,2]>.62)&clothesallowed
 if model in (0,1,3,5):
  cloth=expand_color(clothingseed,src,clothesallowed)
  m[:,:,2]=np.maximum(m[:,:,2],cloth*.65)
 m[:,:,2]*=clothesallowed
 # Broad *location* only limits color-confidence protections; it is not a
 # body crop. Genuine props are held toward camera-facing table direction.
 left=direction.endswith('left'); right=direction.endswith('right')
 if direction=='rear-center':
  prop_side=(x<.40)|(x>.60)
 elif direction.startswith('diagonal'):
  prop_side=(x>.32 if left else x<.68)
 else:
  prop_side=(x>.48 if left else x<.52)
 if pose=='break':
  roi=prop_side&(y>.18)&(y<.52)
  pale=(r>145)&(r-g<43)&(g-b<50)
  protect=roi&pale
 elif pose=='m12':
  roi=prop_side&(y>.28)&(y<.72)
  gold=(r>125)&(g>75)&(g-b>30)&(r-b>50)
  pale=(r>190)&(g>150)&(g-b>24)
  protect=roi&(gold|pale)
 elif pose=='m3':
  roi=prop_side&(y>.29)&(y<.69)
  pale=(r>145)&(r-g<43)&(g-b<55)
  protect=roi&pale
 elif pose=='m1':
  roi=prop_side&(y>.31)&(y<.69)
  # Large skin-like components on chest are notebook material, not hands.
  lab,n=label(m[:,:,1]>.22)
  large=np.zeros_like(valid)
  for k in range(1,n+1):
   yy1,xx1=np.where(lab==k)
   if len(yy1)>.020*valid.sum() and np.mean(y[lab==k])>.38:large|=lab==k
  # Pale/brown rectangle may resemble cloth. Suppress styling on
  # confidently prop-positioned neutral beige/wood pixels.
  pale=(r>135)&(r-g<48)&(g-b<58)
  protect=roi&(pale|large)
 elif pose=='study':
  roi=prop_side&(y>.32)&(y<.67)
  pale=(r>160)&(r-g<42)&(g-b<50)
  darkbook=(r<150)&(r-g>23)&(g-b>8)
  protect=roi&(pale|darkbook)
 else:protect=np.zeros_like(valid)
 # Hard protection of props, with a tiny soft edge only on selector.
 m*=1-gaussian_filter(protect.astype(float),.5)[:,:,None]
 # Keep hand/face tint only where not assigned hair or outfit.
 best=m.argmax(2); strongest=m.max(2)
 m=np.eye(3)[best]*strongest[:,:,None]
 m*=alpha[:,:,None]
 return np.round(m.clip(0,1)*255).astype(np.uint8)

def main():
 p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('--project',type=Path,default=Path('.')); args=p.parse_args()
 records=[]
 for src in sorted(args.source.glob('model*/*.png')):
  if src.stem not in DIRS:continue
  model=int(src.parent.name.removeprefix('model'))
  path=args.project/'assets/table-full'/f'm{model}-{src.stem}-tint.webp'
  if not path.exists():continue
  raw=np.asarray(Image.open(src).convert('RGBA'));m=np.asarray(Image.open(path).convert('RGB')).copy();out=np.zeros_like(m)
  val=inspect(src)
  for fr in val['frames']:
   x,y,w,h=fr['rect'];out[y:y+h,x:x+w]=refine(raw[y:y+h,x:x+w],m[y:y+h,x:x+w],model,src.stem,fr['pose'])
  Image.fromarray(out).save(path,'WEBP',lossless=True,method=4)
  assert (out[raw[:,:,3]==0]==0).all()
  record={'model':model,'direction':src.stem,'selector':str(path),'sourceSha256':val['sha256'],'selectorSha256':hashlib.sha256(path.read_bytes()).hexdigest(),'approved':False,'review':'visual review required'}
  records.append(record);print(model,src.stem,flush=True)
 (args.project/'tools/table-full/refined_selectors.json').write_text(json.dumps(records,indent=2))
if __name__=='__main__':main()
