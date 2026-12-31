"""Conservative cleanup of backdrop spill in OLD furniture-only alpha layers.
No character image, generated atlas, silhouette or body pixel is touched.
Upper chair backs are cool upholstery; obvious warm rug/table contamination
above the original near-chair rail is suppressed from the physical foreground
layer. Day geometry is reused for dusk/night (identical original alpha).
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import label,gaussian_filter
assets=Path('assets');out=assets/'table-full'
for chairs in (2,4):
 stem=f'room-{chairs}'
 a=np.asarray(Image.open(assets/f'{stem}-chair-occlusion.webp').convert('RGBA'))
 alpha=a[:,:,3].astype(float)/255
 l,n=label(alpha>.5)
 yy,xx=np.indices(alpha.shape);r,g,b=a[:,:,:3].astype(float).transpose(2,0,1)
 # The source foreground chairs' physical backrests are blue and mauve.
 # A warm pixel above the existing backrest/rail is background contamination,
 # not upholstered material. Lower wood rails and legs are kept untouched.
 reduction=np.zeros(alpha.shape,float)
 for k in range(1,n+1):
  y,x=np.where(l==k)
  if len(y)<1500:continue
  top,bot=y.min(),y.max()
  upper=top+.34*(bot-top)
  vertical=np.clip((upper-yy)/12,0,1)
  warm=np.clip((r-b-20)/15,0,1)*np.clip((g-b-3)/10,0,1)
  reduction=np.maximum(reduction,(l==k)*warm*vertical)
 reduction=gaussian_filter(reduction,.55)
 for theme in ('','-dusk','-night'):
  for suffix in ('chair-occlusion','chair-front-tint'):
   p=assets/f'{stem}{theme}-{suffix}.webp'
   img=np.array(Image.open(p).convert('RGBA'))
   before=img[:,:,3].copy()
   img[:,:,3]=np.round(before.astype(float)*(1-reduction)).astype(np.uint8)
   # Lossless furniture RGB exactly retained; only foreground alpha changes.
   dest=out/f'{stem}{theme}-{suffix}-clean.webp'
   Image.fromarray(img).save(dest,'WEBP',lossless=True,method=4,exact=True)
   check=np.array(Image.open(dest).convert('RGBA'))
   assert np.array_equal(check[:,:,3],img[:,:,3])
   print(dest,'alpha suppressed pixels',int(np.count_nonzero(before!=img[:,:,3])))
