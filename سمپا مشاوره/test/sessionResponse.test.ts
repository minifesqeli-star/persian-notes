import {test} from "node:test";
import assert from "node:assert/strict";
import {shouldClearSessionOnUnauthorized} from "../sessionResponse";
test("only the exact current session is cleared after its own protected unauthorized response",()=>{
 const input={status:401,path:"desk",requestToken:"fixture_previous",currentToken:"fixture_previous"};
 assert.equal(shouldClearSessionOnUnauthorized(input),true);
 assert.equal(shouldClearSessionOnUnauthorized({...input,currentToken:"fixture_new"}),false);
 assert.equal(shouldClearSessionOnUnauthorized({...input,currentToken:null}),false);
 assert.equal(shouldClearSessionOnUnauthorized({...input,aborted:true}),false);
 assert.equal(shouldClearSessionOnUnauthorized({...input,path:"auth/login"}),false);
 assert.equal(shouldClearSessionOnUnauthorized({...input,path:"auth/me"}),true);
 assert.equal(shouldClearSessionOnUnauthorized({...input,status:503}),false);
});
