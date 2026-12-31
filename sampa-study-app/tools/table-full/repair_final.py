"""Last reviewed pose-specific tint-only corrections.
The atlas source, alpha, pose, anatomy, and complete cells stay intact."""
from pathlib import Path
import argparse
import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation,gaussian_filter
from validate_atlas import inspect,DIRS
from build_selector import train,select
from refine_selectors import refine as general_refine
from finalize_material_candidates import improve
from restore_material_detail import refine as restore

def safe_model5_hair(src,masks,direction,pose):
 alpha=src[:,:,3].astype(float)/255;ys,xs=np.where(alpha>.5)
 yy,xx=np.indices(alpha.shape);x=(xx-xs.min())/max(1,xs.max()-xs.min());y=(yy-ys.min())/max(1,ys.max()-ys.min())
 m=masks.astype(float)/255;r,g,b=src[:,:,:3].astype(float).transpose(2,0,1)
 old=m[:,:,0]>.28
 near=binary_dilation(old,iterations=9)
 if direction=='rear-center':
  allowed=(x>.18)&(x<.82)&(y<.66)
 elif direction.endswith('left'):
  allowed=(y<.17)|((y<.67)&(x<.47))
 else:
  allowed=(y<.17)|((y<.67)&(x>.53))
 # Book, trophy, waist and raised fists cannot acquire a new hair selection.
 if pose=='m7':allowed&=~(((x<.25)|(x>.75))&(y>.1)&(y<.43))
 if direction.startswith('diagonal'):allowed&=(y<.38)|((x<.35) if direction.endswith('left') else (x>.65))
 if direction=='rear-center':allowed&=(x>.24)&(x<.76)
 warm=(r-g>15)&(g-b>5)&(r-b>25)&(alpha>.3)
 recover=near&allowed&warm&(m[:,:,2]<.42)
 m[:,:,0]=np.maximum(m[:,:,0],recover*.80);m[:,:,1]*=~recover
 best=m.argmax(2);m=np.eye(3)[best]*m.max(2)[:,:,None];m*=alpha[:,:,None]
 return np.round(m.clip(0,1)*255).astype(np.uint8)

def scoped(src,masks,model,direction,pose):
 a=src[:,:,3].astype(float)/255;ys,xs=np.where(a>.5);yy,xx=np.indices(a.shape)
 x=(xx-xs.min())/max(1,xs.max()-xs.min());y=(yy-ys.min())/max(1,ys.max()-ys.min());r,g,b=src[:,:,:3].astype(float).transpose(2,0,1)
 m=masks.astype(float)/255;valid=a>.25
 if model==0 and direction=='profile-right' and pose=='m3':
  # Raised forearm is the same violet fabric as the torso. It has no prop.
  sleeve=(b>g-2)&(r-g<35)&(y>.17)&(y<.61)&valid&(m[:,:,0]<.3)&(m[:,:,1]<.3)
  m[:,:,2]=np.maximum(m[:,:,2],sleeve*.87)
 if model==1 and direction=='rear-diagonal-left' and pose=='m12':
  # Exact expanded star/pedestal exclusion (tint only).
  h,w=a.shape;prop=(xx/w>.52)&(xx/w<.82)&(yy/h>.34)&(yy/h<.62)
  m*=1-gaussian_filter(prop.astype(float),.5)[:,:,None]
 if model in (2,3) and pose=='m12':
  # Hands are peach, not yellow metallic trophy, and remain below face.
  skin=(r>174)&(r-g>(34 if model==2 else 43))&(g-b>20)&(g-b<(r-g)*.98)&(y>.42)&(y<.72)&valid&(m[:,:,0]<.25)&(m[:,:,2]<.35)
  m[:,:,1]=np.maximum(m[:,:,1],skin*.82)
 if model==3 and direction=='rear-center':
  sweater=(r>65)&(b>g-3)&(r>g+6)&(y>.30)&(y<.67)&valid&(m[:,:,0]<.25)&(m[:,:,1]<.25)
  m[:,:,2]=np.maximum(m[:,:,2],sweater*.80)
 if model==2 and direction=='rear-center':
  cream=(r>135)&(r-g<36)&(g-b<44)&(y>.46)&(y<.64)&valid&(m[:,:,0]<.25)&(m[:,:,1]<.25)
  m[:,:,2]=np.maximum(m[:,:,2],cream*.75)
 best=m.argmax(2);m=np.eye(3)[best]*m.max(2)[:,:,None];m*=a[:,:,None]
 return np.round(m.clip(0,1)*255).astype(np.uint8)

def main():
 p=argparse.ArgumentParser();p.add_argument('source',type=Path);args=p.parse_args()
 classifier=train(Path('assets'),5)
 for source in sorted(args.source.glob('model*/*.png')):
  model=int(source.parent.name.removeprefix('model'))
  if source.stem not in DIRS:continue
  if model not in (0,1,2,3,5):continue
  path=Path('assets/table-full')/f'm{model}-{source.stem}-tint.webp';src=np.asarray(Image.open(source).convert('RGBA'));m=np.asarray(Image.open(path).convert('RGB')).copy();out=m.copy()
  val=inspect(source)
  for fr in val['frames']:
   x,y,w,h=fr['rect'];cell=src[y:y+h,x:x+w];sel=m[y:y+h,x:x+w];pose=fr['pose']
   if model==5:
    # Rebuild from original labels, not unsafe previous expansion.
    sel=select(classifier,cell,model)
    sel=general_refine(cell,sel,model,source.stem,pose)
    sel=improve(cell,sel,model,source.stem,pose)
    sel=restore(cell,sel,model,source.stem,pose,expand_model5=False)
    sel=safe_model5_hair(cell,sel,source.stem,pose)
   else:sel=scoped(cell,sel,model,source.stem,pose)
   out[y:y+h,x:x+w]=sel
  Image.fromarray(out).save(path,'WEBP',lossless=True,method=4)
  print(model,source.stem,flush=True)
if __name__=='__main__':main()
