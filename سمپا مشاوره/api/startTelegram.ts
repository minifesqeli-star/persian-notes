import mongoose from "mongoose";
import {createInterface} from "node:readline/promises";
import {stdin,stdout} from "node:process";
import {createTelegramTransport,readTelegramConfig,telegramChallenge} from "./telegramActivityProvider";
import {bindTelegramActivity,createTelegramActivityWorker,telegramActivityIndexes} from "./telegramActivity";

// Standalone operator process; the website never waits for Telegram.
// This entry point has no HTTP routes and does not receive bot commands.
async function main(){
 const mode=process.argv[2]??"worker";
 if(!["worker","--bind"].includes(mode))throw Error("Unsupported Telegram operation");
 const config=await readTelegramConfig();if(!config){console.info("Telegram activity disabled.");return;}
 const uri=process.env.CONSULT_MONGO_URI?.trim();if(!uri)throw Error("Missing consulting database configuration");
 await mongoose.connect(uri,{serverSelectionTimeoutMS:10_000});
 await telegramActivityIndexes();
 const transport=createTelegramTransport(config);
 if(mode==="--bind"){
  if(!stdin.isTTY||!stdout.isTTY)throw Error("Binding requires the owner's interactive server terminal");
  const challenge=telegramChallenge(),issuedAt=new Date();
  const rl=createInterface({input:stdin,output:stdout});
  try{
   console.info(`In the configured private Telegram chat, send: /start ${challenge}`);
   await rl.question("Press ENTER after sending (expires in five minutes): ");
   if(!await bindTelegramActivity(config,transport,challenge,issuedAt))throw Error("Telegram private recipient verification failed");
   console.info("Telegram private recipient verified. Future activity only.");
  }finally{rl.close();}
  return;
 }
 const worker=createTelegramActivityWorker(config,transport);let stopping=false;
 process.once("SIGINT",()=>{stopping=true;});process.once("SIGTERM",()=>{stopping=true;});
 console.info("Telegram activity worker started; outbound delivery requires an independently verified private binding.");
 while(!stopping){try{await worker.tick();}catch{console.warn("Telegram activity worker: database or delivery pending; no raw credential/provider detail retained.");}if(!stopping)await new Promise(r=>setTimeout(r,1500));}
}
try{await main();}catch{console.error("Telegram activity worker unavailable or invalid configuration; delivery disabled.");process.exitCode=1;}
finally{await mongoose.disconnect().catch(()=>{});}
