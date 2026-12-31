"""Last conservative tint-only semantic refinement. Actual full generated
body/alpha unchanged. Model1's gold trophy shares sweater hue: explicit
reviewed prop bounds below refer only to tint exclusion, not body editing."""
from pathlib import Path
import argparse
import numpy as np
from PIL import Image
from scipy.ndimage import label,binary_dilation,gaussian_filter
from validate_atlas import inspect,DIRS
# Individually reviewed trophy-only bounding rectangles in complete M1 m12 cells.
TROPHY_M1={
 'diagonal-left':(.35,.34,.54,.61),'diagonal-right':(.35,.34,.55,.61),
 'profile-right':(.25,.34,.45,.61),'near-side-left':(.49,.34,.67,.57),
 'rear-diagonal-left':(.60,.38,.79,.60),'rear-diagonal-right':(.21,.33,.41,.59),
 'rear-center':(.20,.34,.36,.57),
}
def refine(src,masks,model,direction,pose,expand_model5=True):
 alpha=src[:,:,3].astype(float)/255;h,w=alpha.shape;ys,xs=np.where(alpha>.5)
 yy,xx=np.indices(alpha.shape);x=(xx-xs.min())/max(1,xs.max()-xs.min());y=(yy-ys.min())/max(1,ys.max()-ys.min())
 valid=alpha>.2; r,g,b=src[:,:,:3].astype(float).transpose(2,0,1);m=masks.astype(float)/255
 # Exact material-only gold exclusion protects trophy and base while
 # authentic hand and sweater colors can carry to the rest of the pose.
 trophy=np.zeros_like(valid)
 if pose=='m12':
  if model==1:
   u,v,u2,v2=TROPHY_M1[direction];trophy=((xx/w)>=u)&((xx/w)<=u2)&((yy/h)>=v)&((yy/h)<=v2)
   sweater=(r>85)&(r-g>22)&(g-b>27)&((g-b)>(r-g)*.82)&(y>.25)&(y<.71)&valid&(~trophy)&(m[:,:,0]<.3)&(m[:,:,1]<.3)
   m[:,:,2]=np.maximum(m[:,:,2],sweater*.80)
  else:
   seed=(r>150)&(g-b>40)&((g-b)>(r-g)*1.12)&(y>.24)&(y<.70)&valid
   labs,n=label(seed);sizes=np.bincount(labs.ravel());sizes[0]=0
   if n and sizes.max()>18:
    ty,tx=np.where(labs==sizes.argmax())
    # Include the observed gold star and its immediately below pedestal.
    trophy=(xx>=tx.min()-w*.02)&(xx<=tx.max()+w*.02)&(yy>=ty.min()-h*.01)&(yy<=ty.max()+h*.12)
 # Recover high-confidence peach/brown skin in face/hands separately from
 # props. Small hand-like connected components only; large flat notebook
 # components cannot acquire a skin tint.
 minr=[180,170,165,175,145,175][model]
 rgrad=[47,50,35,46,46,46][model]; bgrad=[22,25,19,21,19,22][model]
 skin=(r>minr)&(r-g>rgrad)&(g-b>bgrad)&((g-b)<(r-g)*.94)&valid&(~trophy)&(m[:,:,0]<.40)&(m[:,:,2]<.50)
 if direction=='rear-center':face=np.zeros_like(valid)
 elif direction.endswith('left'):
  face=(x>(.36 if direction.startswith('diagonal') else .52))&(y>.09)&(y<.43)
 else:face=(x<(.64 if direction.startswith('diagonal') else .48))&(y>.09)&(y<.43)
 skin_face=skin&face
 hand=(skin&(y>.30)&(y<.72)) if pose!='m7' else (skin&(y<.72)&(~face))
 labs,n=label(hand);sizes=np.bincount(labs.ravel());sizes[0]=0
 keep=np.where((sizes>5)&(sizes<valid.sum()*(.033 if pose in ('m12','m7') else .019)))[0]
 hand=np.isin(labs,keep)
 m[:,:,1]=np.maximum(m[:,:,1],(skin_face|hand)*.82)
 if model==2:
  max_scarf=.56 if direction.startswith('diagonal') or direction=='profile-right' else .64
  m[:,:,0]*=(y<max_scarf)
 if model==4:
  # Lower tan cargo pants, above actual shoes; no prop in this region.
  pants=(y>.60)&(y<.87)&valid&(m[:,:,1]<.3)
  m[:,:,2]=np.maximum(m[:,:,2],pants*.74)
  # Rear-facing cream back is fully visible; props are ahead of the body.
  if direction=='rear-center':
   cream=(r>115)&(r-g<42)&(g-b<46)&(y>.32)&(y<.66)&(x>.22)&(x<.78)&valid&(m[:,:,0]<.3)&(m[:,:,1]<.3)
   m[:,:,2]=np.maximum(m[:,:,2],cream*.80)
 if model==5 and expand_model5:
  if direction=='rear-center':face_mask=np.zeros_like(valid)
  elif direction.startswith('diagonal'):face_mask=(y>.13)&(y<.42)&(x>.29)&(x<.71)
  elif direction.endswith('left'):face_mask=(y>.13)&(y<.43)&(x>.55)
  else:face_mask=(y>.13)&(y<.43)&(x<.45)
  warm=(r-g>17)&(g-b>7)&(r-b>30)&valid&(y<.70)&(~face_mask)
  seed=(m[:,:,0]>.40)&(y<.30)
  labs,n=label(warm|seed);ids=np.unique(labs[seed]);ids=ids[ids>0]
  hair=np.isin(labs,ids)&warm
  # Restore contiguous orange hair highlights; do not touch central face.
  m[:,:,0]=np.maximum(m[:,:,0],hair*.83);m[:,:,1]*=~hair
 # Absolute tint exclusion from identified trophy, not from source image.
 m*=1-gaussian_filter(trophy.astype(float),.5)[:,:,None]
 best=m.argmax(2);m=np.eye(3)[best]*m.max(2)[:,:,None];m*=alpha[:,:,None]
 return np.round(m.clip(0,1)*255).astype(np.uint8)

def main():
 p=argparse.ArgumentParser();p.add_argument('source',type=Path);args=p.parse_args()
 for source in sorted(args.source.glob('model*/*.png')):
  model=int(source.parent.name.removeprefix('model'))
  if source.stem not in DIRS:continue
  path=Path('assets/table-full')/f'm{model}-{source.stem}-tint.webp';src=np.asarray(Image.open(source).convert('RGBA'));m=np.asarray(Image.open(path).convert('RGB')).copy();out=np.zeros_like(m)
  val=inspect(source)
  for fr in val['frames']:
   x,y,w,h=fr['rect'];out[y:y+h,x:x+w]=refine(src[y:y+h,x:x+w],m[y:y+h,x:x+w],model,source.stem,fr['pose'])
  Image.fromarray(out).save(path,'WEBP',lossless=True,method=4)
  print(model,source.stem,flush=True)
if __name__=='__main__':main()
