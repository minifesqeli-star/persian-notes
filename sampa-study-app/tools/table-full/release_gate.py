"""Refuse final release until complete true art and independently approved
material selections are all present and byte-verifiable."""
from pathlib import Path
import json,hashlib,sys
ROOT=Path(__file__).resolve().parents[2]
m=json.loads((ROOT/'tools/table-full/atlas_manifest.json').read_text())
expected={(model,d) for model in range(6) for d in ['diagonal-left','diagonal-right','profile-right','near-side-left','rear-diagonal-left','rear-diagonal-right','rear-center']}
actual={(a['model'],a['direction']) for a in m['assets']}
if actual!=expected or m['frameCount']!=252:
 sys.exit('REFUSING RELEASE: incomplete exact-angle true-render set')
for asset in m['assets']:
 for path,sha in [('packedAsset','packedSha256'),('selectorAsset','selectorSha256')]:
  f=ROOT/asset[path]
  if not f.is_file() or hashlib.sha256(f.read_bytes()).hexdigest()!=asset.get(sha):
   sys.exit(f'REFUSING RELEASE: art/selector hash mismatch: {asset[path]}')
 if not asset.get('selectorApproved'):
  sys.exit(f"REFUSING RELEASE: unapproved tint selector for {asset['model']}/{asset['direction']}")
print('42 exact atlases /252 full poses + independently approved selectors verified')
