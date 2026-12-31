import {Router} from "express";
import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";
import {lstat,readFile} from "node:fs/promises";
import {isAbsolute,join} from "node:path";
import {androidFilename,parseAndroidRelease,type AndroidRelease} from "../androidRelease";
export function createAndroidReleaseRouter(directory=process.env.CONSULT_ANDROID_RELEASE_DIR){
 const router=Router();
 let last:{key:string;value:AndroidRelease}|undefined,flight:{key:string;value:Promise<AndroidRelease|undefined>}|undefined;
 async function ready(){
  if(!directory||!isAbsolute(directory))return;
  try{
   const manifest=join(directory,"latest.json"),ms=await lstat(manifest);
   if(!ms.isFile()||ms.size>4096)return;
   const release=parseAndroidRelease(JSON.parse(await readFile(manifest,"utf8")));if(!release)return;
   const file=join(directory,androidFilename(release.version)),s=await lstat(file);
   if(!s.isFile()||s.size!==release.bytes)return;
   const key=JSON.stringify([file,s.dev,s.ino,s.size,s.mtimeMs,s.ctimeMs,release]);
   if(last?.key===key)return last.value;
   if(flight?.key===key)return flight.value;
   const value=(async()=>{
    const hash=createHash("sha256");for await(const data of createReadStream(file))hash.update(data);
    if(hash.digest("hex")!==release.sha256)return;
    const final=await lstat(file);
    if(final.ino!==s.ino||final.size!==s.size||final.mtimeMs!==s.mtimeMs||final.ctimeMs!==s.ctimeMs)return;
    last={key,value:release};return release;
   })().catch(()=>undefined);
   flight={key,value};try{return await value}finally{if(flight?.key===key)flight=undefined;}
  }catch{return;}
 }
 router.use((_,res,next)=>{res.set({"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow"});next()});
 router.get("/latest.json",async(_,res)=>{const release=await ready();if(!release){res.status(503).json({status:"unavailable"});return;}res.json(release)});
 router.get("/:filename",async(req,res)=>{
  const release=await ready();
  if(!release||req.params.filename!==androidFilename(release.version)){res.sendStatus(404);return;}
  res.download(join(directory!,androidFilename(release.version)),androidFilename(release.version),{cacheControl:false},error=>{if(error&&!res.headersSent)res.sendStatus(404)});
 });
 return router;
}
