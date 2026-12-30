// Local operator command; never imported by the HTTP server or startup.
import mongoose from "mongoose";
import {User} from "../../server/src/models/User.js";
import {db} from "../api/db";
import {APPROVED_ROSTER_UIDS,ROSTER_PUBLICATION_VERSION,ROSTER_BIO_UPDATE_VERSION,rosterBioRefreshCandidates} from "../coachRosterPublication";

async function main(){
 const args=process.argv.slice(2);
 if(args.length>1||args.some(a=>a!=="--apply"))throw Error("Use no argument for dry-run or --apply after checking the preview.");
 const uri=process.env.CONSULT_MONGO_URI?.trim();
 if(!uri)throw Error("CONSULT_MONGO_URI must be specified; no default database is used.");
 await mongoose.connect(uri,{autoCreate:false,autoIndex:false,serverSelectionTimeoutMS:10000});
 if(!await mongoose.connection.db!.listCollections({name:"consult_coaches"},{nameOnly:true,authorizedCollections:true}).hasNext())throw Error("Consulting database not found.");
 const rows=await db("coaches").find({},{projection:{uid:1,name:1,active:1,publicProfile:1,publicProfileWithdrawnAt:1,publicProfileRosterVersion:1,publicProfileDraft:1}}).toArray();
 const ids=[APPROVED_ROSTER_UIDS["سارا اصولی"],APPROVED_ROSTER_UIDS["مهدیس مالکی"]];
 const users=await User.find({_id:{$in:ids},blocked:{$ne:true},$or:[{role:"user"},{role:{$exists:false}}]}).select("_id").lean();
 const eligible=new Set(users.map(u=>String(u._id)));
 const candidates=rosterBioRefreshCandidates(rows.map(r=>({uid:r.uid,name:r.name,active:r.active,publicProfile:r.publicProfile,publicProfileWithdrawnAt:r.publicProfileWithdrawnAt,publicProfileRosterVersion:r.publicProfileRosterVersion,publicProfileDraft:r.publicProfileDraft})),eligible,new Date().toISOString());
 const apply=args[0]==="--apply";
 for(const {uid,name,profile} of candidates){
  console.log(name+": "+(apply?"apply":"dry-run")+"; رتبه "+profile.rank+"، "+profile.rankContext+"؛ "+profile.followUp);
  if(!apply)continue;
  const row=rows.find(r=>r.uid===uid&&r.name===name)!;
  // Match exact previous profile object, account and publication version again
  // so concurrent owner edits/withdrawal cannot be overwritten.
  const currentUser=await User.exists({_id:uid,blocked:{$ne:true},$or:[{role:"user"},{role:{$exists:false}}]});
  if(!currentUser){console.log(name+": skipped; account unavailable");continue;}
  const result=await db("coaches").updateOne({_id:row._id,uid,name,active:true,publicProfile:row.publicProfile,publicProfileDraft:null,publicProfileWithdrawnAt:null,publicProfileRosterVersion:ROSTER_PUBLICATION_VERSION},{$set:{publicProfile:profile,publicProfileRosterVersion:ROSTER_BIO_UPDATE_VERSION}});
  console.log(name+": "+(result.modifiedCount===1?"updated":"skipped; changed concurrently"));
 }
 for(const name of ["سارا اصولی","مهدیس مالکی"])if(!candidates.some(c=>c.name===name))console.log(name+": unchanged; already updated, manually reviewed, withdrawn, inactive, or missing. Check the existing admin profile if necessary.");
}
try{await main()}catch{console.error("Profile refresh stopped. Check database connection, input and deployment configuration.");process.exitCode=1}finally{await mongoose.disconnect();}
