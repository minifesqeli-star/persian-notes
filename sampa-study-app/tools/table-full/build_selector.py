"""Generate color-selection atlas, never altering source artwork/alpha.
Classifier is trained against original per-material masks of the same model.
The source RGB and seat geometry remain unchanged; generated selectors are
preview-only until visually approved per pose/direction.
"""
from pathlib import Path
import argparse
import numpy as np
from PIL import Image
from sklearn.ensemble import RandomForestClassifier
from scipy.ndimage import gaussian_filter, label, binary_fill_holes, binary_propagation
POSES=['study','break','m1','m3','m7','m12']
MATERIALS=['hair','skin','outfit']
def features(img):
    a=img[:,:,3]; opaque=a>128
    ys,xs=np.where(opaque)
    if not len(xs): raise ValueError('empty sprite')
    rgb=img[:,:,:3].astype(np.float32)/255
    # Chromaticities robust under brightness and texture; vertical position
    # differentiates shoes/hair/skin from props, without imposing cutouts.
    r,g,b=rgb.transpose(2,0,1)
    maximum=rgb.max(2); minimum=rgb.min(2)
    yy,xx=np.indices(a.shape)
    y=(yy-ys.min())/max(1,ys.max()-ys.min())
    return np.stack([r,g,b,r-g,g-b,r-b,maximum-minimum,
                     (r-g)/(maximum+.05),(g-b)/(maximum+.05)],2)
def train(root,model):
    xx=[]; yy=[]
    for pose in POSES:
        src=np.asarray(Image.open(root/f'poses/model{model}_{pose}.webp').convert('RGBA'))
        masks=np.stack([np.asarray(Image.open(root/f'masks/model{model}_{pose}_{mat}.webp').convert('RGBA'))[:,:,3] for mat in MATERIALS],2)
        top=masks.max(2)
        label=np.where(top>170,masks.argmax(2)+1,0)
        use=(src[:,:,3]>230)&((top>170)|(top<12))
        xx.append(features(src)[use]); yy.append(label[use])
    x=np.concatenate(xx); y=np.concatenate(yy)
    rng=np.random.default_rng(2026)
    sel=np.concatenate([rng.choice(np.flatnonzero(y==k), min(25000,(y==k).sum()),replace=False) for k in range(4)])
    clf=RandomForestClassifier(n_estimators=60,min_samples_leaf=6,max_depth=19,n_jobs=2,random_state=2026,class_weight='balanced')
    return clf.fit(x[sel],y[sel])
def select(clf,src,model):
    h,w,_=src.shape
    alpha=src[:,:,3].astype(np.float32)/255
    use=alpha>.1
    probabilities=clf.predict_proba(features(src)[use])
    channels=np.zeros((h,w,3),np.float32)
    # Confidence gating prevents indiscriminate color changes to props. Soft
    # edges are confined to source alpha, not silhouettes of an older pose.
    channels[use]=np.clip((probabilities[:,1:4]-.48)/.46,0,1)
    # Semantics transferred from the original labeled model colors. Group
    # connected anatomical materials and leave all ambiguous prop pixels
    # unchanged. These are tint-only selectors, never body alpha edits.
    r,g,b=src[:,:,:3].astype(np.float32).transpose(2,0,1)
    yy,xx=np.indices((h,w))
    opaque_y=np.where(alpha>.5)[0]
    body_top,body_bot=opaque_y.min(),opaque_y.max()
    body_height=max(1,body_bot-body_top)
    y=(yy-body_top)/body_height
    # Hair/hijab: component connected to head; excludes independent colored
    # notebook binding, pants, shoes and trophies.
    hair_candidates=(channels[:,:,0]>.18)&(alpha>.15)&(y<.65)
    labels,count=label(hair_candidates)
    sizes=np.bincount(labels.ravel()); sizes[0]=0
    if count:
        upper=np.unique(labels[y<.25]);upper=upper[upper>0]
        if len(upper):
            chosen=upper[np.argmax(sizes[upper])]
            hair=binary_fill_holes(labels==chosen)
            channels[:,:,0]*=hair
    # Outfit: components associated with torso/legs, not isolated prop specks.
    # Keep multiple substantial components where an original outfit contains
    # separate jacket and trousers.
    clothes=(channels[:,:,2]>.18)&(alpha>.15)&(y>.20)&(y<.94)
    labels,count=label(clothes)
    sizes=np.bincount(labels.ravel());sizes[0]=0
    keep=np.where(sizes>max(40,int(sizes.max()*.12)))[0] if count else []
    if len(keep):
        channels[:,:,2]*=np.isin(labels,keep)
    # Skin: robust model-specific chroma seeds from original source masks.
    # Reject beige paper, gold/high-yellow objects, shoe highlights, hair.
    # Prop shades can be ambiguous: do not claim a complete semantic mask.
    min_r=[186,170,170,180,132,174][model]
    min_rg=[43,48,32,43,42,45][model]
    min_gb=[20,26,19,20,16,19][model]
    skin_seed=(r>min_r+12)&(r-g>min_rg+3)&(g-b>min_gb+2)&((g-b)<(r-g)*1.12)
    skin_allowed=(r>min_r)&(r-g>min_rg)&(g-b>min_gb)&((g-b)<(r-g)*1.12)
    skin_seed&=(channels[:,:,1]>.40)&(alpha>.75)&(y<.78)
    allowed=skin_allowed&(channels[:,:,1]>.48)&(alpha>.5)&(y<.78)&(channels[:,:,0]<.35)&(channels[:,:,2]<.45)
    lab,n=label(allowed)
    approved=np.unique(lab[skin_seed]);approved=approved[approved>0]
    channels[:,:,1]*=np.isin(lab,approved)
    # No material can double-tint a pixel; keep its dominant confident class.
    best=channels.argmax(2); strongest=channels.max(2)
    channels=np.eye(3,dtype=np.float32)[best]*strongest[:,:,None]
    for k in range(3): channels[:,:,k]=gaussian_filter(channels[:,:,k],.38)
    channels*=alpha[:,:,None]
    return np.round(channels*255).astype(np.uint8)
def main():
    p=argparse.ArgumentParser(); p.add_argument('model',type=int); p.add_argument('source',type=Path); p.add_argument('out',type=Path); p.add_argument('--assets',type=Path,default=Path('assets')); args=p.parse_args()
    src=np.asarray(Image.open(args.source).convert('RGBA'))
    h,w,_=src.shape; out=np.zeros((h,w,3),np.uint8)
    clf=train(args.assets,args.model)
    for row in range(2):
      for col in range(3):
        y0,y1=round(row*h/2),round((row+1)*h/2); x0,x1=round(col*w/3),round((col+1)*w/3)
        out[y0:y1,x0:x1]=select(clf,src[y0:y1,x0:x1],args.model)
    args.out.parent.mkdir(parents=True,exist_ok=True)
    Image.fromarray(out).save(args.out,'WEBP',lossless=True,method=4)
    print('selector pixels for hair/skin/outfit:',[(out[:,:,i]>127).sum() for i in range(3)])
if __name__=='__main__': main()
