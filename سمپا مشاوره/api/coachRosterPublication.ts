import {db} from "./db";
import {User} from "../../server/src/models/User.js";
import {rosterPublicationCandidates,ROSTER_PUBLICATION_VERSION,APPROVED_ROSTER_UIDS} from "../coachRosterPublication";

export async function publishOwnerApprovedRoster(bindings:Readonly<Record<string,string>>=APPROVED_ROSTER_UIDS){
 const rows=await db("coaches").find({},{projection:{uid:1,name:1,active:1,publicProfile:1,publicProfileWithdrawnAt:1,publicProfileRosterVersion:1}}).toArray();
 const ids=rows.filter(row=>row.active===true&&typeof row.uid==="string"&&/^[0-9a-f]{24}$/.test(row.uid)).map(row=>row.uid);
 if(!ids.length)return 0;
 const users=await User.find({_id:{$in:ids},blocked:{$ne:true},$or:[{role:"user"},{role:{$exists:false}}]}).select("_id").lean();
 const eligible=new Set(users.map(u=>String(u._id)));
 const candidates=rosterPublicationCandidates(rows.map(r=>({uid:r.uid,name:r.name,active:r.active,publicProfile:r.publicProfile,publicProfileWithdrawnAt:r.publicProfileWithdrawnAt,publicProfileRosterVersion:r.publicProfileRosterVersion})),eligible,new Date().toISOString(),bindings);
 let count=0;
 for(const {uid,name,profile} of candidates){
  // Concurrency guard: a manager's profile edit/withdrawal takes precedence.
  const result=await db("coaches").updateOne({uid,name,active:true,publicProfile:null,publicProfileWithdrawnAt:null,publicProfileRosterVersion:null},
   {$set:{publicProfile:profile,publicProfileRosterVersion:ROSTER_PUBLICATION_VERSION}});
  count+=result.modifiedCount;
 }
 return count;
}
