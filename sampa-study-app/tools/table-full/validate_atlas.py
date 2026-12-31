"""Non-destructive alpha-cell and provenance validator for true 3x2 atlases.
No frame file is written; use reported source rectangles and explicit
pelvis/foot calibration in the rendering manifest. Semantic/material/pose
review remains separate and cannot be inferred from alpha geometry.
"""
import argparse,hashlib,json
from pathlib import Path
import numpy as np
from PIL import Image
POSES=['study','break','m1','m3','m7','m12']
DIRS={'diagonal-left','diagonal-right','profile-right','near-side-left',
      'rear-diagonal-left','rear-diagonal-right','rear-center'}
def inspect(p):
    im=Image.open(p)
    if im.mode!='RGBA': raise ValueError(f'{p} not RGBA')
    a=np.asarray(im)[:,:,3]; h,w=a.shape
    out=[]
    for i,pose in enumerate(POSES):
        row,col=divmod(i,3)
        x0,x1=round(col*w/3),round((col+1)*w/3)
        y0,y1=round(row*h/2),round((row+1)*h/2)
        cell=a[y0:y1,x0:x1]
        yy,xx=np.where(cell>=128)
        if not len(xx): raise ValueError(f'{p} empty pose {pose}')
        margin=[int(xx.min()),int(yy.min()),int(cell.shape[1]-1-xx.max()),int(cell.shape[0]-1-yy.max())]
        if min(margin)<2: raise ValueError(f'{p} pose {pose} opaque body touches cell edge: {margin}')
        out.append({'pose':pose,'rect':[x0,y0,x1-x0,y1-y0],
                    'bodyMarginPx':margin,'nearEdgeReview':min(margin)<4,'bodyHeightFraction':round((yy.max()-yy.min()+1)/cell.shape[0],6),'opaqueBodyPixels':int((cell>=128).sum())})
    return {'path':str(p),'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),
            'width':w,'height':h,'bytes':p.stat().st_size,
            'frames':out,'semanticReviewRequired':True,'selectorApproved':False}
def main():
    parser=argparse.ArgumentParser();parser.add_argument('root',type=Path);args=parser.parse_args()
    outputs=[]
    for p in sorted(args.root.glob('model*/*.png')):
        if p.stem not in DIRS: continue
        outputs.append(inspect(p))
    print(json.dumps({'atlases':len(outputs),'frames':6*len(outputs),'expectedIndependentAtlases':42,'expectedNewFrames':252,'assets':outputs},indent=2))
if __name__=='__main__':main()
