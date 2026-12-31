export const ANDROID_RELEASE_ROOT="/downloads/consulting/";
export const ANDROID_RELEASE_MANIFEST=ANDROID_RELEASE_ROOT+"latest.json";
export const ANDROID_PACKAGE="ir.sampastudy.sampa_consulting_native";
export type AndroidRelease={version:string;versionCode:number;bytes:number;sha256:string;downloadPath:string};
export type InstalledAndroid={kind:"web"|"legacy"|"unknown"}|{kind:"installed";version:string;versionCode:number};
export function androidFilename(version:string){return "SamPa-Consulting-"+version+"-arm64.apk"}
const validVersion=(v:unknown):v is string=>typeof v==="string"&&/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v);
const validCode=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0&&n<=2100000000;
export function parseAndroidRelease(input:unknown):AndroidRelease|undefined{
 if(!input||typeof input!=="object")return;
 const r=input as Record<string,unknown>;
 if(!validVersion(r.version)||!validCode(r.versionCode)||typeof r.bytes!=="number"||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>200*1024*1024||typeof r.sha256!=="string"||! /^[a-f0-9]{64}$/.test(r.sha256))return;
 const downloadPath=ANDROID_RELEASE_ROOT+androidFilename(r.version);
 if(r.downloadPath!==downloadPath)return;
 return {version:r.version,versionCode:r.versionCode,bytes:r.bytes,sha256:r.sha256,downloadPath};
}
export function installedAndroid(protocol:unknown,legacy:boolean):InstalledAndroid{
 if(protocol&&typeof protocol==="object"){
  const p=protocol as Record<string,unknown>;
  return p.protocol===1&&p.packageName===ANDROID_PACKAGE&&validVersion(p.version)&&validCode(p.versionCode)?{kind:"installed",version:p.version,versionCode:p.versionCode}:{kind:"unknown"};
 }
 return {kind:legacy?"legacy":"web"};
}
export function updateStatus(installed:InstalledAndroid,release:AndroidRelease|undefined){
 if(!release)return "unknown";
 if(installed.kind==="installed")return installed.versionCode<release.versionCode?"available":"current";
 // A native bridge without the protocol marker is the pre-0.3.3 family only.
 // Never infer its exact version number. 0.3.3 is the first verified protocol.
 if(installed.kind==="legacy"&&release.versionCode>=2014)return "available";
 return "unknown";
}
