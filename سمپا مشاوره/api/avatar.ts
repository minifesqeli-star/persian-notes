import {recordActivity,accountActivityRole} from "./adminActivity";
import {randomUUID} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {z} from "zod";
import {db, ApiError} from "./db";
import {avatarPreference,clayAvatarPath,clayAssetNames,type AvatarInfo,type AvatarPreference} from "../avatarKit";

const assetRoot=fileURLToPath(new URL("../dist/avatars/",import.meta.url));
export async function verifyClayAssets(dir:string):Promise<boolean>{
  // Static release files only. A partial set or malformed WebP disables the feature.
  return Promise.all(clayAssetNames.map(async file=>{
    try {
      const buf=await readFile(join(dir,file));
      return buf.length>=20&&buf.toString("ascii",0,4)==="RIFF"&&buf.toString("ascii",8,12)==="WEBP"&&buf.readUInt32LE(4)+8===buf.length;
    } catch {return false;}
  })).then(results=>results.length===10&&results.every(Boolean));
}
let ready:Promise<boolean>|undefined;
export function clayAssetsReady(){return ready??=verifyClayAssets(assetRoot);}
export async function initAvatarIndexes(){await db("avatar_preferences").createIndex({uid:1},{unique:true});}
export async function readAvatarPreferences(ids:string[],available=clayAssetsReady){
  if(!await available())return undefined;
  const uids=[...new Set(ids.filter(uid=>/^[a-f0-9]{24}$/i.test(uid)))];
  try {
    const rows=await db("avatar_preferences").find({uid:{$in:uids}},{projection:{_id:0,uid:1,preference:1}}).toArray();
    return new Map<string,AvatarPreference>(rows.map(row=>[String(row.uid),avatarPreference(row.preference)]));
  } catch {return undefined;}
}
export function avatarInfo(uid:string,preferences:Map<string,AvatarPreference>|undefined):AvatarInfo{
  const preference=avatarPreference(preferences?.get(uid));
  return {enabled:!!preferences,preference,path:preferences?clayAvatarPath(uid,preference):undefined};
}
const selection=z.object({preference:z.enum(["none","girl","boy"])}).strict();
export async function saveAvatarPreference(uid:string,input:unknown,available=clayAssetsReady):Promise<AvatarInfo>{
  if(!await available())throw new ApiError(503,"آواتارهای پیش‌فرض هنوز در دسترس نیستند.");
  const {preference}=selection.parse(input);
  const collection=db("avatar_preferences");
  let changed=false;
  if(preference==="none")changed=!!(await collection.deleteOne({uid})).deletedCount;
  else {
    try {const result=await collection.updateOne({uid},{$set:{preference}},{upsert:true});changed=!!(result.modifiedCount||result.upsertedCount);}
    catch(e){if((e as {code?:number}).code!==11000)throw e;changed=!!(await collection.updateOne({uid},{$set:{preference}})).modifiedCount;}
  }
  if(changed)await recordActivity({type:"avatar-updated",actorRole:await accountActivityRole(uid),actorId:uid,key:randomUUID()});
  return {enabled:true,preference,path:clayAvatarPath(uid,preference)};
}
