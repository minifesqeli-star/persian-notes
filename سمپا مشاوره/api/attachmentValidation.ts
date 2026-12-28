import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, open, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ApiError } from "./db";
import type { Request } from "express";

export const EXAM_UPLOAD_BYTES=25*1024*1024;
export const CHAT_UPLOAD_BYTES=5*1024*1024;
const HEIF_BRANDS=new Set(["heic","heix","heim","heis","hevc","hevx","hevm","hevs"]);
const UNSUPPORTED_BRANDS=new Set(["avif","avis","msf1","hevc","hevx","hevm","hevs","avci","avcs"]);
const MIME_EXT:Record<string,string>={"application/pdf":"pdf","image/jpeg":"jpg","image/png":"png","image/heic":"heic","image/heif":"heif","audio/webm":"webm","audio/mp4":"mp4","audio/ogg":"ogg"};
export function requestMime(req:Request){return (req.get("content-type")||"").split(";")[0].trim().toLowerCase();}
export function requestFileName(req:Request){
  const value=req.get("x-file-name");
  if(!value)return undefined;
  if(value.length>1500)throw new ApiError(400,"نام فایل معتبر نیست.");
  let name:string;try{name=decodeURIComponent(value);}catch{throw new ApiError(400,"نام فایل معتبر نیست.");}
  // Keep the original display name, never use it as filesystem path.
  name=name.normalize("NFC").replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069/\\]/g,"_").trim();
  if(!name||name.length>240)return undefined;
  return name;
}
export function servedName(mime:string,name:unknown,prefix:string){
  const ext=MIME_EXT[mime];
  if(!ext)throw new ApiError(400,"نوع فایل معتبر نیست.");
  if(typeof name==="string"&&name.length<=240&&name.toLowerCase().endsWith("."+ext))return name;
  if(typeof name==="string"&&mime==="image/jpeg"&&/\.jpeg$/i.test(name))return name;
  if(typeof name==="string"&&/^image\/hei[cf]$/.test(mime)&&/\.hei[cf]$/i.test(name))return name;
  return prefix+"."+ext;
}
export function allowedPhotoMime(mime:string,name?:string){
  return ["application/pdf","image/jpeg","image/png","image/heic","image/heif"].includes(mime) ||
    mime==="application/octet-stream"&&/\.hei[cf]$/i.test(name||"");
}
export function validateMagic(mime:string,b:Buffer,includeAudio=false){
  const magic:Record<string,string>={"application/pdf":"255044462d","image/jpeg":"ffd8ff","image/png":"89504e470d0a1a0a"};
  if(includeAudio)Object.assign(magic,{"audio/webm":"1a45dfa3","audio/ogg":"4f676753","audio/mp4":"66747970"});
  if(!magic[mime]||!b.subarray(mime==="audio/mp4"?4:0,12).toString("hex").startsWith(magic[mime]))throw new ApiError(400,"نوع یا محتوای فایل معتبر نیست.");
}
function invalidHeif():never{throw new ApiError(400,"تصویر HEIC/HEIF معتبر یا قابل پشتیبانی نیست.");}
type Box={type:string,from:number,payload:number,end:number};
/** Bounded ISO-BMFF structural screen before native decoding. Header alone is never acceptance. */
export function screenHeif(bytes:Buffer,declared:string,name?:string):string{
  if(bytes.length<32||bytes.length>EXAM_UPLOAD_BYTES)invalidHeif();
  let total=0;
  function boxes(from:number,end:number):Box[]{
    const out:Box[]=[];
    for(let i=from;i<end;){
      if(++total>8192||end-i<8)invalidHeif();
      const type=bytes.toString("latin1",i+4,i+8),n=bytes.readUInt32BE(i);
      let len=n,header=8;
      if(n===1){if(end-i<16)invalidHeif();const wide=bytes.readBigUInt64BE(i+8);if(wide>BigInt(end-i))invalidHeif();len=Number(wide);header=16;}
      else if(n===0)len=end-i;
      if(len<header||len>end-i)invalidHeif();
      out.push({type,from:i,payload:i+header,end:i+len});i+=len;
    }
    return out;
  }
  const top=boxes(0,bytes.length),ftyp=top[0],metas=top.filter(b=>b.type==="meta");
  if(ftyp?.type!=="ftyp"||ftyp.end-ftyp.payload<8||(ftyp.end-ftyp.payload)%4||ftyp.end-ftyp.payload>256||metas.length!==1||top.some(b=>["moov","moof"].includes(b.type)))invalidHeif();
  const brands=[bytes.toString("latin1",ftyp.payload,ftyp.payload+4)];
  for(let i=ftyp.payload+8;i<ftyp.end;i+=4)brands.push(bytes.toString("latin1",i,i+4));
  if(brands.some(b=>UNSUPPORTED_BRANDS.has(b))||!brands.some(b=>HEIF_BRANDS.has(b)||b==="mif1"))invalidHeif();
  const meta=metas[0];if(meta.end-meta.payload<4)invalidHeif();
  const children=boxes(meta.payload+4,meta.end);
  const props=children.filter(b=>b.type==="iprp");
  if(props.length!==1||!children.some(b=>b.type==="pitm")||!children.some(b=>b.type==="iloc")||!children.some(b=>b.type==="iinf"))invalidHeif();
  const ipco=boxes(props[0].payload,props[0].end).filter(b=>b.type==="ipco");
  if(ipco.length!==1)invalidHeif();
  const properties=boxes(ipco[0].payload,ipco[0].end);
  let dimensions=0,totalPixels=0;
  for(const p of properties){
    if(["av1C","avcC","vvcC","j2kH"].includes(p.type))invalidHeif();
    if(p.type!=="ispe")continue;
    if(p.end-p.payload!==12)invalidHeif();
    const w=bytes.readUInt32BE(p.payload+4),h=bytes.readUInt32BE(p.payload+8);
    if(w<1||h<1||w>8192||h>8192||w*h>50_000_000)invalidHeif();
    dimensions++;totalPixels+=w*h;
  }
  if(!dimensions||dimensions>64||totalPixels>130_000_000||!properties.some(p=>p.type==="hvcC"))invalidHeif();
  return declared==="image/heif"||declared==="application/octet-stream"&&/\.heif$/i.test(name||"")?"image/heif":"image/heic";
}
let decoders=0;
const exec=promisify(execFile);
/** Fail closed if local native validation is unavailable. No network or user-controlled arguments.
 * The decoder's default security limits stay enabled; additional OS address-space/CPU/file caps
 * and wall timeout bound hostile content. All output is disposed, original stays untouched. */
async function decodeHeif(path:string,dir:string){
  if(decoders>=2)throw new ApiError(503,"بررسی تصویر در حال حاضر شلوغ است؛ دوباره تلاش کن.");
  decoders++;
  try{
    await exec("prlimit",["--as=805306368","--cpu=10","--fsize=67108864","--nofile=64","--","heif-convert",path,join(dir,"decoded.jpg")],{timeout:15_000,killSignal:"SIGKILL",maxBuffer:64*1024,env:{PATH:process.env.PATH||"/usr/bin:/bin",HOME:dir,TMPDIR:dir,OMP_NUM_THREADS:"1"},cwd:dir});
    const outputs=(await readdir(dir)).filter(n=>/^decoded.*\.jpg$/i.test(n));
    if(outputs.length!==1)invalidHeif();
    const s=await stat(join(dir,outputs[0]));if(s.size<4||s.size>64*1024*1024)invalidHeif();
    const fd=await open(join(dir,outputs[0]),"r");
    try{const magic=Buffer.alloc(3);await fd.read(magic,0,3,0);validateMagic("image/jpeg",magic);}finally{await fd.close();}
  }catch(e){
    if(e instanceof ApiError)throw e;
    const failure=e as {code?:number|string,stderr?:string};
    if(failure.code==="ENOENT"||failure.code===127||String(failure.stderr||"").includes("failed to execute"))
      throw new ApiError(503,"بررسی محلی تصویر HEIC در دسترس نیست؛ فایل دیگری انتخاب کن.",{code:"heif_decoder_unavailable"});
    invalidHeif();
  }finally{decoders--;}
}
export async function validatePhoto(mime:string,name:string|undefined,bytes:Buffer,path?:string,dir?:string){
  if(!allowedPhotoMime(mime,name))throw new ApiError(400,"نوع فایل معتبر نیست.");
  if(!["image/heic","image/heif","application/octet-stream"].includes(mime)){
    validateMagic(mime,bytes);return mime;
  }
  const normalized=screenHeif(bytes,mime,name);
  if(path&&dir){await decodeHeif(path,dir);return normalized;}
  const work=await mkdtemp(join(tmpdir(),"sampa-heif-"));
  try{
    const original=join(work,"original.heic");await writeFile(original,bytes,{mode:0o600});
    await decodeHeif(original,work);return normalized;
  }finally{await rm(work,{recursive:true,force:true});}
}
