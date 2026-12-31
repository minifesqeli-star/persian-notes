"""Experimental, automated per-material selectors: never modifies source art.
Every output is review-required. These are candidates, not approved masks."""
from pathlib import Path
import argparse,json
import numpy as np
from PIL import Image
from build_selector import train,select
from validate_atlas import DIRS,inspect

def main():
 p=argparse.ArgumentParser();p.add_argument('source',type=Path);p.add_argument('--project',type=Path,default=Path('.')); args=p.parse_args()
 records=[]
 previous={}
 recordPath=args.project/'tools/table-full/selector_candidates.json'
 if recordPath.exists():previous={(r['model'],r['direction']):r for r in json.loads(recordPath.read_text())}
 for model in range(6):
  files=[f for f in sorted((args.source/f'model{model}').glob('*.png')) if f.stem in DIRS]
  if not files:continue
  clf=None
  for f in files:
   manifest=inspect(f)
   out=args.project/'assets/table-full'/f'm{model}-{f.stem}-tint.webp'
   prev=previous.get((model,f.stem))
   if prev and prev['sha256']==manifest['sha256'] and out.exists():
    records.append(prev);continue
   if clf is None:clf=train(args.project/'assets',model)
   src=np.asarray(Image.open(f).convert('RGBA'));h,w,_=src.shape
   all_channels=np.zeros((h,w,3),np.uint8)
   for fr in manifest['frames']:
    x,y,cw,ch=fr['rect'];all_channels[y:y+ch,x:x+cw]=select(clf,src[y:y+ch,x:x+cw],model)
   Image.fromarray(all_channels).save(out,'WEBP',lossless=True,method=4)
   assert np.array_equal(np.asarray(Image.open(out).convert('RGB')),all_channels)
   assert (all_channels[src[:,:,3]==0]==0).all()
   rec={'model':model,'direction':f.stem,'sha256':manifest['sha256'],'selector':str(out),'bytes':out.stat().st_size,
        'selectedPixels':[(all_channels[:,:,i]>127).sum().item() for i in range(3)],'approved':False}
   records.append(rec);print(f'{model}/{f.stem}',rec['bytes'],flush=True)
   (args.project/'tools/table-full/selector_candidates.json').write_text(json.dumps(records,indent=2))
if __name__=='__main__':main()
