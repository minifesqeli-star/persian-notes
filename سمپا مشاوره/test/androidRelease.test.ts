import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import express from "express";
import {ANDROID_PACKAGE,androidFilename,parseAndroidRelease,installedAndroid,updateStatus} from "../androidRelease";
import {createAndroidReleaseRouter} from "../api/androidRelease";
const bytes=Buffer.from("synthetic fixture only"),version="1.0.0",versionCode=2015,filename=androidFilename(version);
const release={version,versionCode,bytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex"),downloadPath:"/downloads/consulting/"+filename};
test("compare actual installed code; legacy only when fixed newer release; browser and unknown never popup",()=>{
 assert.equal(updateStatus(installedAndroid({protocol:1,packageName:ANDROID_PACKAGE,version:"0.3.3",versionCode:2014},true),release),"available");
 assert.equal(updateStatus(installedAndroid({protocol:1,packageName:ANDROID_PACKAGE,version,versionCode},true),release),"current");
 assert.equal(updateStatus(installedAndroid(undefined,true),release),"available");
 assert.equal(updateStatus(installedAndroid({protocol:1},true),release),"unknown");
 assert.equal(updateStatus(installedAndroid(undefined,false),release),"unknown");
 assert.equal(updateStatus(installedAndroid(undefined,true),{...release,versionCode:2013}),"unknown");
 assert.equal(parseAndroidRelease({...release,downloadPath:"https://bad.invalid/apk"}),undefined);
 assert.equal(parseAndroidRelease({...release,version:"../escape"}),undefined);
});
test("public manifest and exact download fail closed until bytes exist and hash matches",async()=>{
 const folder=await mkdtemp(join(tmpdir(),"sampa-release-test-"));
 const app=express();app.use("/downloads/consulting",createAndroidReleaseRouter(folder));
 const server=app.listen(0,"127.0.0.1");await new Promise<void>(r=>server.once("listening",r));
 const port=(server.address() as {port:number}).port,root="http://127.0.0.1:"+port+"/downloads/consulting/";
 try{
  assert.equal((await fetch(root+"latest.json")).status,503);
  await writeFile(join(folder,"latest.json"),JSON.stringify(release));
  assert.equal((await fetch(root+"latest.json")).status,503);
  await writeFile(join(folder,filename),bytes);
  const manifest=await fetch(root+"latest.json");assert.equal(manifest.status,200);assert.deepEqual(await manifest.json(),release);assert.equal(manifest.headers.get("cache-control"),"no-store");
  const file=await fetch(root+filename);assert.equal(file.status,200);assert.deepEqual(Buffer.from(await file.arrayBuffer()),bytes);assert.match(file.headers.get("content-disposition")||"",/attachment/);
  assert.equal((await fetch(root+"other.apk")).status,404);
  await writeFile(join(folder,filename),Buffer.alloc(bytes.length,42));
  assert.equal((await fetch(root+"latest.json")).status,503);assert.equal((await fetch(root+filename)).status,404);
 }finally{server.closeAllConnections();server.close();await rm(folder,{recursive:true,force:true});}
});
