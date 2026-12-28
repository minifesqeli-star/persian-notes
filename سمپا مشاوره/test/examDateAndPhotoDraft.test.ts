import test from "node:test";
import assert from "node:assert/strict";
import {examDateIso,examDay} from "../src/examDateFields";
import {photoDraftType} from "../photoDraft";
test("Jalali civil date validates leap day and converts without shifting the day",()=>{
 assert.equal(examDateIso("1405","10","6"),"2026-12-27");
 assert.equal(examDateIso("1403","12","30"),"2025-03-20");
 assert.equal(examDateIso("1405","12","30"),"");
 assert.equal(examDateIso("1399","7","31"),"");
 assert.equal(examDateIso("0","1","1"),"");
 assert.equal(examDateIso("1405","10",""),"");
 assert.equal(examDay("2026-12-27"),"۶ دی ۱۴۰۵");
});
const heic=(brand="heic",compatible="heic")=>{const b=Buffer.alloc(20);b.writeUInt32BE(20);b.write("ftyp",4);b.write(brand,8);b.write(compatible,16);return b};
test("HEIC/HEIF local selection hints retain supported upload MIME and reject spoof headers",async()=>{
 assert.equal(await photoDraftType(new File([heic()],"photo.heic",{type:"image/heic"})),"image/heic");
 assert.equal(await photoDraftType(new File([heic()],"photo.heif")),"image/heif");
 assert.equal(await photoDraftType(new File([heic()],"photo.heic",{type:"application/octet-stream"})),"image/heic");
 assert.equal(await photoDraftType(new File([heic("avif")],"photo.heic",{type:"image/heic"})),"");
 assert.equal(await photoDraftType(new File(["broken"],"photo.heic",{type:"image/heic"})),"");
 assert.equal(await photoDraftType(new File([heic()],"photo.pdf",{type:"application/octet-stream"})),"");
});
