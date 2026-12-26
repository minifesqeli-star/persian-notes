"""Audit-only image annotations: actual same-scale before/after Chromium screenshots."""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
root=Path(sys.argv[1] if len(sys.argv)>1 else "build/ux-audit-coach")
rows=json.loads((root/"registry.json").read_text())
font=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",19)
small=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",15)
for r in rows:
    before=Image.open(root/r["beforeImage"]).convert("RGB")
    after=Image.open(root/r["afterImage"]).convert("RGB")
    assert before.size == after.size == (r["viewport"]["width"],r["viewport"]["height"])
    crop=r["crop"]; rect=(crop["x"],crop["y"],crop["right"],crop["bottom"])
    assert rect[0]<rect[2] and rect[1]<rect[3]
    b=before.crop(rect); a=after.crop(rect)
    # Annotation is added only to a comparison copy, never to the raw evidence.
    for img,kind in [(b,"before"),(a,"after")]:
        d=ImageDraw.Draw(img); t=r["measurements"][kind]["rect"]
        xx0=max(0,int(t["x"])-rect[0]); yy0=max(0,int(t["y"])-rect[1])
        xx1=min(img.width-1,int(t["x"]+t["width"])-rect[0]); yy1=min(img.height-1,int(t["y"]+t["height"])-rect[1])
        if xx1>xx0 and yy1>yy0:
            d.rectangle((xx0,yy0,xx1,yy1),outline=(142,44,114),width=2)
    gap=14; pad=14; header=63
    canvas=Image.new("RGB",(b.width+a.width+gap+pad*2,b.height+header+pad),(255,248,255))
    d=ImageDraw.Draw(canvas); d.text((pad,10),r["id"]+" | "+str(r["viewport"]["width"])+"x"+str(r["viewport"]["height"])+" CSS px",font=font,fill=(40,17,55))
    d.text((pad,39),"BEFORE",font=small,fill=(40,17,55)); d.text((pad+b.width+gap,39),"PROPOSED",font=small,fill=(40,17,55))
    canvas.paste(b,(pad,header));canvas.paste(a,(pad+b.width+gap,header));canvas.save(root/r["comparisonImage"],optimize=True)
    b.save(root/(r["id"]+"-before-crop.png"),optimize=True);a.save(root/(r["id"]+"-after-crop.png"),optimize=True)
    r["beforeCrop"]=r["id"]+"-before-crop.png";r["afterCrop"]=r["id"]+"-after-crop.png"
    r["imageNote"]="Raw screenshots unchanged; comparison/crop includes a purple rectangle pointing at the measured component."
ids={r["id"] for r in rows}
for f in root.glob("UX-*-before.png"):
    if f.name.split("-before.png")[0] not in ids:f.unlink()
(root/"registry.json").write_text(json.dumps(rows,ensure_ascii=False,indent=2))
assert rows, "No evidence-backed proposals survived"
print("Actual same-scale comparisons:",len(rows), sorted(ids))
