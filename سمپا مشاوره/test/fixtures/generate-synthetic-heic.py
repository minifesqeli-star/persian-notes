import struct
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
u16=lambda n:struct.pack('>H',n)
u32=lambda n:struct.pack('>I',n)
box=lambda t,*payload:u32(8+sum(map(len,payload)))+t.encode()+b''.join(payload)
full=lambda t,v,flags,*a:box(t,bytes([v])+flags.to_bytes(3,'big'),*a)
def scan(data):
 i=0
 while i+8<=len(data):
  n=struct.unpack_from('>I',data,i)[0]
  if n<8 or i+n>len(data): break
  yield data[i+4:i+8],data[i+8:i+n];i+=n
with TemporaryDirectory() as td:
 path=Path(td)/'sample.mp4'
 run(['ffmpeg','-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=purple:s=64x64:r=1','-frames:v','1','-c:v','libx265','-pix_fmt','yuv420p','-tag:v','hvc1','-x265-params','pools=none:frame-threads=1:log-level=error:keyint=1','-y',str(path)],check=True)
 data=path.read_bytes()
 hvcc=data.find(b'hvcC')
 assert hvcc>4
 start=hvcc-4;n=struct.unpack_from('>I',data,start)[0]
 hvcc_payload=data[hvcc+4:start+n]
 mdat=next(payload for typ,payload in scan(data) if typ==b'mdat')
 # Generated one intra frame, exactly one sample in mdat.
 ftyp=box('ftyp',b'heic',u32(0),b'mif1',b'heic')
 hdlr=full('hdlr',0,0,u32(0),b'pict',bytes(12),b'PictureHandler\0')
 pitm=full('pitm',0,0,u16(1))
 infe=full('infe',2,0,u16(1),u16(0),b'hvc1',b'Image\0')
 iinf=full('iinf',0,0,u16(1),infe)
 ispe=full('ispe',0,0,u32(64),u32(64))
 pixi=full('pixi',0,0,bytes([3,8,8,8]))
 ipco=box('ipco',ispe,pixi,box('hvcC',hvcc_payload))
 ipma=full('ipma',0,0,u32(1),u16(1),bytes([3,1,2,0x83]))
 iprp=box('iprp',ipco,ipma)
 def meta(offset):
  iloc=full('iloc',0,0,b'\x44\x00',u16(1),u16(1),u16(0),u16(1),u32(offset),u32(len(mdat)))
  return full('meta',0,0,hdlr,pitm,iloc,iinf,iprp)
 meta0=meta(0); meta1=meta(len(ftyp)+len(meta0)+8)
 out=ftyp+meta1+box('mdat',mdat)
 Path('test/fixtures/synthetic-still.heic').write_bytes(out)
 print('Generated genuine HEVC still',len(out),'bytes')
