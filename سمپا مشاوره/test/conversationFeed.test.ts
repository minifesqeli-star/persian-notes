import test from "node:test";
import assert from "node:assert/strict";
import { conversationFeed } from "../src/conversationFeed";

const events = ["message","meeting","private","analysis","exam","analysisDraft","unknown"].map((kind,i)=>({
  kind, _id:kind, body:kind, author:"coach", at:new Date(i*1000).toISOString(),
  pinned:true, media:"file",
}));
const reports = [{key:"1", version:"v1", at:new Date(2500).toISOString(),
  subject:"زیست",topic:"سلول",note:"تمرین بیشتر",done:true,tests:10,minutes:20}];
const data = {events,reports};
test("coach notes and unpublished analyses stay out of shared views and filters", () => {
  for (const coach of [false,true]) {
    const all=conversationFeed(data,"student","all",coach);
    assert.deepEqual(all.map(e=>e.kind),["message","meeting","report","analysis","exam"]);
    assert.equal(all[2].author,"student");
    assert.match(all[2].body,/تمرین بیشتر/);
    for(const filter of ["pinned","media"] as const) {
      assert.deepEqual(conversationFeed(data,"student","all",coach,filter),[events[0]]);
    }
    assert.deepEqual(conversationFeed(data,"student","private",coach),coach?[events[2]]:[]);
    assert.deepEqual(conversationFeed(data,"student","exam",coach),[events[3],events[4]]);
    assert.deepEqual(conversationFeed(data,"student","meeting",coach),[events[1]]);
  }
  assert.equal(events.length,7);
});
test("blank report notes are not copied to the thread", () => {
  assert.deepEqual(conversationFeed({events:[], reports:[{...reports[0], note:"  "}]}, "student", "all",true),[]);
});

test("exam view includes nested replies from the shared timeline for both participants", () => {
  const reply = { ...events[0], _id:"reply", reply:"analysis", at:new Date(7000).toISOString() };
  const followUp = { ...reply, _id:"next", reply:"reply", at:new Date(8000).toISOString() };
  const unrelated = { ...reply, _id:"other", reply:"message" };
  const hidden = { ...events[2], reply:"analysis" };
  const data = { events:[followUp, unrelated, reply, hidden, events[0], events[3]], reports:[] };
  for (const coach of [false,true]) {
    assert.deepEqual(conversationFeed(data,"student","exam",coach).map(e=>e._id), ["analysis","reply","next"]);
    assert.equal(conversationFeed(data,"student","all",coach).filter(e=>e._id==="reply").length, 1);
  }
});
