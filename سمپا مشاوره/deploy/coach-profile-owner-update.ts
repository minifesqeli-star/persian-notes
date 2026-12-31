// Optional local operator command. Default is dry-run. Same guarded update as release startup.
import mongoose from "mongoose";
import {refreshOwnerApprovedRosterBios} from "../api/coachRosterPublication";
async function main(){
 const args=process.argv.slice(2);
 if(args.length>1||args.some(a=>a!=="--apply"))throw Error("Use no argument for dry-run or --apply after checking the preview.");
 const uri=process.env.CONSULT_MONGO_URI?.trim();
 if(!uri)throw Error("CONSULT_MONGO_URI must be specified; no default database is used.");
 await mongoose.connect(uri,{autoCreate:false,autoIndex:false,serverSelectionTimeoutMS:10000});
 if(!await mongoose.connection.db!.listCollections({name:"consult_coaches"},{nameOnly:true,authorizedCollections:true}).hasNext())throw Error("Consulting database not found.");
 const apply=args[0]==="--apply";
 const {candidates,changed}=await refreshOwnerApprovedRosterBios(apply);
 for(const {name,profile} of candidates)console.log(name+": "+(apply?"apply":"dry-run")+"; رتبه "+profile.rank+"، "+profile.rankContext+"؛ "+profile.followUp);
 for(const name of ["سارا اصولی","مهدیس مالکی","سینا پیرزاد","پرهام حاجی آقا"])if(!candidates.some(c=>c.name===name))console.log(name+": unchanged; already updated, manually reviewed, withdrawn, inactive, or missing. Check the existing admin profile if necessary.");
 console.log("Updated records: "+changed);
}
try{await main()}catch{console.error("Profile refresh stopped. Check database connection, input and deployment configuration.");process.exitCode=1}finally{await mongoose.disconnect();}
