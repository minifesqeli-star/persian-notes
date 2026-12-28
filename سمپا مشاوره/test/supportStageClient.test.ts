import {test} from "node:test";
import assert from "node:assert/strict";
import {createSupportStageClient,SupportStageRequestError} from "../src/supportStageClient";
const receipt={id:"fixture_ticket_1",category:"technical",status:"received",updatedAt:100,version:0,response:null};
test("isolated support client keeps the received receipt and scoped projection",async()=>{
 const requests:unknown[]=[];
 const client=createSupportStageClient(async input=>{requests.push(input);return {status:200,body:receipt};});
 assert.deepEqual(await client.subject.receive({category:"technical",description:"Synthetic request"}),receipt);
 assert.deepEqual(requests,[{method:"POST",path:"/subject/receive",body:{category:"technical",description:"Synthetic request"}}]);
});
test("isolated support client distinguishes stale state from transport failure and checks projection",async()=>{
 let result:{status:number;body:unknown}={status:409,body:{code:"STALE_VERSION",message:"Review the updated state."}};
 const client=createSupportStageClient(async()=>result);
 await assert.rejects(client.subject.appeal(receipt.id,0),(e)=>e instanceof SupportStageRequestError&&e.code==="STALE_VERSION");
 result={status:200,body:{...receipt,extra:"unexpected"}};
 await assert.rejects(client.subject.appeal(receipt.id,0),(e)=>e instanceof SupportStageRequestError&&e.code==="INVALID_RESPONSE");
});
