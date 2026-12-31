import {db} from "./db";
import {User} from "../../server/src/models/User.js";
import {rosterPublicationCandidates,ROSTER_PUBLICATION_VERSION,APPROVED_ROSTER_UIDS,ROSTER_BIO_UPDATE_VERSION,rosterBioRefreshCandidates,ROSTER_DEC31_UPDATE_VERSION,rosterDec31RefreshCandidates} from "../coachRosterPublication";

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

// Call from release startup after the existing owner-approved roster seed.
// Only exact previous published templates are eligible; no drafts, withdrawn,
// inactive, manually edited or unrelated records can be changed.
export async function refreshOwnerApprovedRosterBios(apply=false){
 const rows=await db("coaches").find({},{projection:{uid:1,name:1,active:1,publicProfile:1,publicProfileWithdrawnAt:1,publicProfileRosterVersion:1,publicProfileDraft:1}}).toArray();
 const ids=[APPROVED_ROSTER_UIDS["سارا اصولی"],APPROVED_ROSTER_UIDS["مهدیس مالکی"],APPROVED_ROSTER_UIDS["سینا پیرزاد"],APPROVED_ROSTER_UIDS["پرهام حاجی آقا"]];
 const users=await User.find({_id:{$in:ids},blocked:{$ne:true},$or:[{role:"user"},{role:{$exists:false}}]}).select("_id").lean();
 const eligible=new Set(users.map(u=>String(u._id)));
 const snapshot=rows.map(r=>({uid:r.uid,name:r.name,active:r.active,publicProfile:r.publicProfile,publicProfileWithdrawnAt:r.publicProfileWithdrawnAt,publicProfileRosterVersion:r.publicProfileRosterVersion,publicProfileDraft:r.publicProfileDraft}));
 const at=new Date().toISOString();
 const candidates=[...rosterBioRefreshCandidates(snapshot,eligible,at).map(candidate=>({...candidate,nextVersion:ROSTER_BIO_UPDATE_VERSION})),...rosterDec31RefreshCandidates(snapshot,eligible,at).map(candidate=>({...candidate,nextVersion:ROSTER_DEC31_UPDATE_VERSION}))];
 let changed=0;
 if(apply)for(const {uid,name,profile,previousVersion,nextVersion} of candidates){
  const row=rows.find(r=>r.uid===uid&&r.name===name)!;
  const currentUser=await User.exists({_id:uid,blocked:{$ne:true},$or:[{role:"user"},{role:{$exists:false}}]});
  if(!currentUser)continue;
  const result=await db("coaches").updateOne({_id:row._id,uid,name,active:true,publicProfile:row.publicProfile,publicProfileDraft:null,publicProfileWithdrawnAt:null,publicProfileRosterVersion:previousVersion},{$set:{publicProfile:profile,publicProfileRosterVersion:nextVersion}});
  changed+=result.modifiedCount;
 }
 return {candidates,changed};
}
