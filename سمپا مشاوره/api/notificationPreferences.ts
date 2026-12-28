import {Router} from "express";
import {z} from "zod";
import {db,handle,Req} from "./db";
import {noticeCategories,normalizeNoticePreferences} from "../notificationPreferences";
export const notificationPreferences=Router();
export async function notificationPreferenceIndexes(){await db("notification_preferences").createIndex({uid:1},{unique:true});}
export async function readNotificationPreferences(uid:string){return normalizeNoticePreferences((await db("notification_preferences").findOne({uid},{projection:{preferences:1}}))?.preferences);}
const input=z.object({key:z.enum([...noticeCategories,"preview"]),value:z.boolean()}).strict();
notificationPreferences.get("/",handle(async(req:Req,res)=>res.json(await readNotificationPreferences(req.user!.id))));
notificationPreferences.post("/",handle(async(req:Req,res)=>{
 const uid=req.user!.id,{key,value}=input.parse(req.body);
 // The server owns the account scope; individual key updates don't erase concurrent preferences.
 const update={$set:{["preferences."+key]:value},$setOnInsert:{uid}};
 try{await db("notification_preferences").updateOne({uid},update,{upsert:true});}
 catch(e){if((e as {code?:number}).code!==11000)throw e;await db("notification_preferences").updateOne({uid},{$set:update.$set});}
 res.json(await readNotificationPreferences(uid));
}));
