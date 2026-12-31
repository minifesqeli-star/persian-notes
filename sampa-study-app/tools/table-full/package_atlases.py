"""Pack exact accepted full atlas masters, no pixel deletion/crop/warp.
WebP compressed RGB, alpha must be exactly unchanged. Per-pose anchors
are preliminary from opaque geometry; semantic/seat QA stays mandatory.
"""
from pathlib import Path
import argparse,hashlib,json,math,sys
import numpy as np
from PIL import Image
from validate_atlas import inspect,DIRS,POSES

def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def geom(a,dir):
    yy,xx=np.where(a>=128); h,w=a.shape
    bodyh=yy.max()-yy.min()+1
    # Seat contact estimated at lower torso/pelvis; direction-specific
    # position is taken from the opaque band, not arms/props.
    fraction=.79 if 'rear-diagonal' in dir else (.78 if dir=='rear-center' else .74)
    y=int(round(yy.min()+bodyh*fraction)); y=min(h-1,max(0,y))
    band=a[max(0,y-18):max(1,y-6),:]; _,bx=np.where(band>=128)
    if not len(bx): bx=xx
    left,right=np.quantile(bx,[.04,.96])
    if dir=='rear-center': bias=.50
    elif dir in ('diagonal-left','diagonal-right'):bias=.40 if dir.endswith('left') else .60
    else:bias=.25 if dir.endswith('left') else .75
    x=float(left+(right-left)*bias)/w
    # Heel-ground reference remains independent of pelvis registration.
    feet=xx[yy>=yy.max()-max(3,int(bodyh*.05))]
    return [round(x,4),round(y/h,4)],[round(float(np.median(feet))/w,4),round(float(yy.max())/h,4)]

def main():
    parser=argparse.ArgumentParser();parser.add_argument('source',type=Path);parser.add_argument('--project',type=Path,default=Path('.')); args=parser.parse_args()
    out=args.project/'assets/table-full';out.mkdir(parents=True,exist_ok=True)
    metadata=[]
    manifest_path=args.project/'tools/table-full/atlas_manifest.json'
    previous={}
    if manifest_path.exists():
        previous={(m['model'],m['direction']):m for m in json.loads(manifest_path.read_text())['assets']}
    for src in sorted(args.source.glob('model*/*.png')):
        if src.stem not in DIRS:continue
        model=int(src.parent.name.removeprefix('model')); direction=src.stem
        validation=inspect(src); original=Image.open(src); arr=np.asarray(original)
        stem=f'm{model}-{direction}'; dest=out/(stem+'.webp'); tint=out/(stem+'-tint.webp')
        old=previous.get((model,direction))
        if not dest.exists() or old is None or old['sha256']!=validation['sha256'] or sha(dest)!=old['packedSha256']:
            # Full atlas encoded at exact original dimensions. No source pixels
            # removed; alpha is independently checked bit-for-bit below.
            original.save(dest,'WEBP',quality=94,method=4,exact=True)
        packed=np.asarray(Image.open(dest).convert('RGBA'))
        if packed.shape!=arr.shape or not np.array_equal(packed[:,:,3],arr[:,:,3]):raise ValueError(f'alpha altered: {src}')
        valid=arr[:,:,3]>=128
        mse=float(np.mean((arr[:,:,:3][valid].astype(float)-packed[:,:,:3][valid].astype(float))**2))
        psnr=99 if mse==0 else 10*math.log10(255**2/mse)
        if psnr<32:raise ValueError(f'RGB quality too low {src}: {psnr}')
        for i,fr in enumerate(validation['frames']):
            x,y,w,h=fr['rect']; p,f=geom(arr[y:y+h,x:x+w,3],direction)
            if model==0 and direction=='rear-diagonal-left':
                p=[[.401,.754],[.409,.754],[.421,.758],[.402,.751],[.433,.754],[.438,.754]][i]
            fr['pelvis']=p;fr['feet']=f
        validation.update(model=model,direction=direction,packedAsset=str(dest.relative_to(args.project)),packedSha256=sha(dest),packedBytes=dest.stat().st_size,psnr=round(psnr,2),alphaExact=True,selectorAsset=str(tint.relative_to(args.project)),selectorApproved=False)
        metadata.append(validation)
    manifest={'sourceCommit':'8b79e2b63eafbb7fe574a606a613365cfdcfb9ff','atlasCount':len(metadata),'frameCount':len(metadata)*6,'requiredAtlasCount':42,'requiredFrameCount':252,'selectorApprovedCount':0,'assets':metadata}
    (args.project/'tools/table-full/atlas_manifest.json').write_text(json.dumps(manifest,indent=2))
    parts=["part of 'table_atlas.dart';","const roomAtlases = <String, RoomAtlasSpec>{"]
    for m in metadata:
        parts.append(f"  '{m['model']}/{m['direction']}': RoomAtlasSpec('{m['packedAsset']}','{m['selectorAsset']}',Size({m['width']},{m['height']}),[")
        for fr in m['frames']:
            x,y,w,h=fr['rect']; px,py=fr['pelvis'];fx,fy=fr['feet']; body_fraction=fr['bodyHeightFraction']
            parts.append(f'    RoomAtlasFrame(Rect.fromLTWH({x},{y},{w},{h}),Offset({px},{py}),Offset({fx},{fy}),{body_fraction}),')
        parts.append('  ],selectorApproved:false),')
    parts.append('};')
    (args.project/'lib/table_atlas_manifest.dart').write_text('\n'.join(parts)+'\n')
    print(f"Packaged {len(metadata)} atlases/{6*len(metadata)} frames, {sum(m['packedBytes'] for m in metadata)/1e6:.2f}MB; alpha exact; min PSNR {min(m['psnr'] for m in metadata):.2f}dB")
if __name__=='__main__':main()
