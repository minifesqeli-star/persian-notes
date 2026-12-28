/* Production persistence and authenticated administration. All writes are
 * optimistic atomic CAS on a bounded ledger and include an immutable event. */
import {Router} from "express";
import {requireAdmin} from "../../../server/src/middleware/auth.js";
import {db} from "../db";
import {type KnowledgeKind} from "./knowledgeSchema";
import {type KnowledgeLedger,type KnowledgeRepository} from "./knowledgeStore";
import {knowledgeManagementHandlers} from "./knowledgeAdminRoutes";

const keyOf=(kind:KnowledgeKind,year:string)=>kind+":"+year;
let indexReady:Promise<unknown>|undefined;
export async function initSaieKnowledgeIndexes(){
 if(!indexReady)indexReady=db("saie_knowledge").createIndex({key:1},{unique:true}).catch(e=>{indexReady=undefined;throw e;});
 await indexReady;
}
export const mongoKnowledgeRepository:KnowledgeRepository={
 async get(kind,academicYear){
  const row=await db("saie_knowledge").findOne({key:keyOf(kind,academicYear)},{projection:{_id:0,key:0}});
  return row as unknown as KnowledgeLedger|null;
 },
 async compareAndSet(expectedRevision,next){
  await initSaieKnowledgeIndexes();
  const key=keyOf(next.kind,next.academicYear);
  if(next.revision!==expectedRevision+1)return false;
  if(expectedRevision===0){
   try{await db("saie_knowledge").insertOne({key,...next});return true;}
   catch(e){if((e as {code?:number})?.code===11000)return false;throw e;}
  }
  const result=await db("saie_knowledge").updateOne({key,revision:expectedRevision},{$set:next});
  return result.modifiedCount===1;
 },
};
// Mount after application's requireAuth. Existing requireAdmin includes the
// verified administrator-factor requirement and role/bootstrap checks.
export function createSaieKnowledgeAdminRouter(){
 const router=Router();router.use(requireAdmin);router.use(knowledgeManagementHandlers(mongoKnowledgeRepository));return router;
}
