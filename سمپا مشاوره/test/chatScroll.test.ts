import test from "node:test";
import assert from "node:assert/strict";
import {hasNewChatTail} from "../src/useChatScroll";
test("changing query, channel, order or pin metadata is not a new tail",()=>{
 const previous={key:"all",all:new Set(["a","b","c"]),last:"c"};
 assert.equal(hasNewChatTail(previous,["a","b","c"],["a","b"]),false);
 assert.equal(hasNewChatTail(previous,["a","b","c"],["c","b"]),false);
 assert.equal(hasNewChatTail(previous,["a","b","c","old"],["old","a","b","c"]),false);
});
test("only actual appended visible events count, including an initially empty thread",()=>{
 const previous={key:"all",all:new Set(["a","b","c"]),last:"c"};
 assert.equal(hasNewChatTail(previous,["a","b","c","d"],["a","b","c","d"]),true);
 assert.equal(hasNewChatTail(previous,["a","b","c","d"],["a","b","c"]),false);
 assert.equal(hasNewChatTail(previous,["a","b","c","d"],["d"]),false);
 assert.equal(hasNewChatTail({key:"all",all:new Set<string>()},["a"],["a"]),true);
});
