import {createHash} from "node:crypto";
import type {MongoClient} from "mongodb";
import { z } from "zod";
import type {ServerQuote} from "../orderServiceV2";

const id=z.string().trim().min(1).max(160);
const time=z.number().int().nonnegative().safe();
const money=z.number().int().min(0).max(1_000_000_000);
const snapshot=z.object({
  id,studentId:id,tier:z.enum(["base","smart","all"]),field:z.enum(["experimental","math","humanities"]),
  periodDays:z.literal(30),pricingVersion:id,termsVersion:id,termsDigest:z.string().regex(/^[a-f0-9]{64}$/),
  listAmountToman:money,discountToman:money,amountToman:money,introductory:z.boolean(),issuedAt:time,expiresAt:time,
}).strict().refine(q=>q.amountToman>0&&q.amountToman+q.discountToman===q.listAmountToman&&q.expiresAt>q.issuedAt);
type StoredQuote={_id:string;fixture:string;quote:ServerQuote;termsText:string};
const digest=(text:string)=>createHash("sha256").update(text,"utf8").digest("hex");
function verifiedRecord(quote:unknown,termsText:unknown) {
  const clean=snapshot.parse(quote);
  if(typeof termsText!=="string"||!termsText.trim()||termsText.length>50000||digest(termsText)!==clean.termsDigest)throw Error("QUOTE_TERMS_MISMATCH");
  return {quote:Object.freeze(clean),termsText};
}

/**
 * Immutable quote archive in the synthetic database. Expiration controls
 * whether a new order may be opened; it does not erase the terms accepted
 * by an earlier order. This fixture is never mounted in production.
 */
export function createPurchaseQuoteFixtureStore(client:MongoClient,fixtureId:string) {
  function guard(){if(process.env.NODE_ENV!=="test"||!/^fixture-[a-zA-Z0-9_-]{1,80}$/.test(fixtureId))throw Error("SYNTHETIC_QUOTE_SCOPE_REQUIRED");}
  guard();
  const collection=client.db("sampa_consult_synthetic").collection<StoredQuote>("purchase_quote_fixtures");
  const key=(quoteId:string)=>JSON.stringify([fixtureId,id.parse(quoteId)]);
  return {
    async save(quote:ServerQuote,termsText:string){
      guard();const record=verifiedRecord(quote,termsText),_id=key(record.quote.id);
      // Immutable insert, idempotent on an exact retry. Never replace terms
      // or amount behind an already displayed quote ID.
      try {await collection.updateOne({_id,fixture:fixtureId},{$setOnInsert:{fixture:fixtureId,...record}},{upsert:true});}
      catch(e){if((e as {code?:number})?.code!==11000)throw e;}
      const stored=await collection.findOne({_id,fixture:fixtureId});
      if(!stored)throw Error("QUOTE_ARCHIVE_UNAVAILABLE");
      const persisted=verifiedRecord(stored.quote,stored.termsText);
      if(JSON.stringify(persisted)!==JSON.stringify(record))throw Error("QUOTE_SNAPSHOT_CONFLICT");
      return persisted;
    },
    async readForStudent(studentId:string,quoteId:string){
      guard();const stored=await collection.findOne({_id:key(quoteId),fixture:fixtureId,"quote.studentId":id.parse(studentId)});
      return stored?verifiedRecord(stored.quote,stored.termsText):undefined;
    },
  };
}
