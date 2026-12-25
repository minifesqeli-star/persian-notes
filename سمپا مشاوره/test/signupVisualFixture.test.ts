import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {samplePhone,signupFixtureResponse} from "../deploy/signupVisualFixture.mjs";
test("synthetic visual fixture permits only capability and exact mock start, not OTP verification or account creation",()=>{
  assert.equal(signupFixtureResponse("GET","/api/auth/features").body.phoneVerification,true);
  assert.equal(signupFixtureResponse("POST","/api/auth/phone/start",{phone:samplePhone}).status,200);
  assert.equal(signupFixtureResponse("POST","/api/auth/phone/start",{phone:"other"}).status,503);
  assert.equal(signupFixtureResponse("GET","/api/auth/phone/start").status,503);
  for(const path of ["/api/auth/phone/verify","/api/auth/register","/api/billing"])
    assert.equal(signupFixtureResponse("POST",path,{}).status,503);
});
test("standalone OTP destination is visible with LTR direction and escaped fixture value",()=>{
  const source=readFileSync("public/auth-v2.js","utf8");
  assert.match(source,/class="av-verify-to"[^\n]*<bdi dir="ltr">['"] \+ esc\(target\)/);
});
