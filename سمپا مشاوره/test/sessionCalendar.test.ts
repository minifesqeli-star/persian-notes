import assert from "node:assert/strict";
import {test} from "node:test";
import {sessionInstant,tehranJalaliDay,sessionGroups,normalizeSessionDigits} from "../sessionCalendar";
test("Jalali session time resolves to Tehran independent of browser timezone",()=>{
 assert.equal(sessionInstant("۱۴۰۵","۱۰","۶","۱۵","۳۰"),"2026-12-27T12:00:00.000Z");
 assert.equal(sessionInstant("١٤٠٥","١٠","٦","٠","٠"),"2026-12-26T20:30:00.000Z");
 assert.deepEqual(tehranJalaliDay(Date.parse("2026-12-26T20:30:00Z")),{jy:1405,jm:10,jd:6});
 assert.equal(normalizeSessionDigits("۰١۲٣۴٥۶٧۸٩"),"0123456789");
});
test("rejects incomplete or impossible date/time; leap-day validation",()=>{
 for(const args of [["1405","12","30","0","0"],["1405","10","6","24","0"],["1405","10","6","","0"],["1405","10","6","1","60"],["1405","0","6","1","0"]])assert.throws(()=>sessionInstant(...args as [string,string,string,string,string]));
 assert.equal(sessionInstant("1403","12","30","1","0"),"2025-03-19T21:30:00.000Z");
});
test("meeting classification never treats past as completed or invents missing time",()=>{
 const now=Date.parse("2026-12-27T12:00:00Z"),events=[{id:"past",date:"2026-12-26T12:00:00Z",at:"2026-12-24T12:00:00Z"},{id:"future2",date:"2026-12-28T15:00:00Z",at:"2026-12-24T12:00:00Z"},{id:"future1",date:"2026-12-27T12:00:00Z",at:"2026-12-24T12:00:00Z"},{id:"unknown",at:"2026-12-24T12:00:00Z"},{id:"invalid",date:"bogus",at:"2026-12-25T12:00:00Z"}];
 const g=sessionGroups(events,now);assert.deepEqual(g.upcoming.map(e=>e.id),["future1","future2"]);assert.deepEqual(g.past.map(e=>e.id),["past"]);assert.deepEqual(g.unknown.map(e=>e.id),["invalid","unknown"]);
});
