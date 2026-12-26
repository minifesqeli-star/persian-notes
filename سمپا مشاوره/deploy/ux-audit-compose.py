from pathlib import Path
import json,sys
from PIL import Image,ImageDraw,ImageFont
base=Path(sys.argv[1]); reg=json.loads((base/"registry.json").read_text())
font=ImageFont.truetype("DejaVuSans-Bold.ttf",22)
for p in reg:
 a=Image.open(base/p["beforeImage"]).convert("RGB"); b=Image.open(base/p["afterImage"]).convert("RGB")
 assert a.size==b.size,(p["id"],a.size,b.size)
 r=p["measurements"]["region"]; crop=tuple(int(r[x]) for x in ["x","y","right","bottom"])
 if crop[2]-crop[0]<20 or crop[3]-crop[1]<20: crop=(0,0,a.width,a.height)
 aa=a.crop(crop);bb=b.crop(crop)
 # If region is large use original screenshot; if small enlarge both equally.
 factor= min(2, max(1, 420//max(aa.width,1)))
 if factor>1: aa=aa.resize((aa.width*factor,aa.height*factor),Image.Resampling.LANCZOS);bb=bb.resize(aa.size,Image.Resampling.LANCZOS)
 canvas=Image.new("RGB",(aa.width*2+48,aa.height+100),(245,240,249)); d=ImageDraw.Draw(canvas)
 d.text((16,12),p["id"]+"  |  "+str(p["viewport"]["width"])+" × "+str(p["viewport"]["height"]),font=font,fill=(40,17,55))
 d.text((16,51),"BEFORE",font=font,fill=(40,17,55)); d.text((aa.width+32,51),"AFTER (proposal)",font=font,fill=(40,17,55))
 canvas.paste(aa,(16,85));canvas.paste(bb,(aa.width+32,85))
 canvas.save(base/p["comparisonImage"],optimize=True)
# Match full-page composites by padding, never crop or distort actual render.
cov=json.loads((base/"coverage.json").read_text())
for x in cov.get("composites",[]):
 a=Image.open(base/x["beforeImage"]).convert("RGB");b=Image.open(base/x["afterImage"]).convert("RGB")
 width=max(a.width,b.width);height=max(a.height,b.height)
 if height>10000: continue
 canvas=Image.new("RGB",(width*2+48,height+100),(245,240,249));d=ImageDraw.Draw(canvas)
 d.text((16,12)," / ".join(x["ids"]),font=font,fill=(40,17,55))
 d.text((16,51),"BEFORE",font=font,fill=(40,17,55));d.text((width+32,51),"AFTER (proposal)",font=font,fill=(40,17,55))
 canvas.paste(a,(16,85)); canvas.paste(b,(width+32,85))
 rel=x["beforeImage"].replace("-page-before.png","-page-compare.png")
 canvas.save(base/rel,optimize=True);x["comparisonImage"]=rel;x["canvasDimensions"]=[width,height];x["note"]="Original images aligned at top; bottom whitespace padded if heights differ."
(base/"coverage.json").write_text(json.dumps(cov,ensure_ascii=False,indent=2))
print("composed",len(reg),"pairs",len(cov.get("composites",[])),"pages")
