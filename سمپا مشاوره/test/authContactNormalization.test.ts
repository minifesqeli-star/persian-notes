import test from "node:test";
import assert from "node:assert/strict";
import {normalizeContactDigits,normalizeContactPhone} from "../src/authContactNormalization";
import {readFileSync} from "node:fs";
test("Latin, Persian and Arabic digits normalize without changing the contact",()=>{
  assert.equal(normalizeContactDigits("۰۱۲٣٤٥6789"),"0123456789");
  for(const candidate of ["09120000000","۰۹۱۲ ۰۰۰ ۰۰۰۰","٠٩١٢ ٠٠٠ ٠٠٠٠","+98 912 000 0000","00989120000000"])
    assert.equal(normalizeContactPhone(candidate),"09120000000");
  assert.equal(normalizeContactPhone("x09120000000"),"");
});
test("public auth pattern uses LTR contact inputs and associates inline errors",()=>{
  const script=readFileSync("public/auth-v2.js","utf8");
  assert.match(script,/opts\.errors && opts\.errors\[opts\.key\]/);
  assert.match(script,/aria-describedby="[^"]*"/);
  assert.match(script,/opts\.key === "email" \|\| opts\.key === "phone"/);
});

import {preferredSignupMethod} from "../src/authContactNormalization";
test("prefer verified phone availability only before a contact or deliberate method choice",()=>{
  const base={phoneAvailable:true,current:"email" as const,interacted:false,email:"",phone:""};
  assert.equal(preferredSignupMethod(base),"phone");
  for (const patch of [{phoneAvailable:false},{interacted:true},{email:"a"},{phone:"0"}])
    assert.equal(preferredSignupMethod({...base,...patch}),"email");
  assert.equal(preferredSignupMethod({...base,current:"phone",phoneAvailable:false,phone:"0912"}),"phone");
});
test("standalone auth starts with unverified contact routes unavailable and shows an explicit retry",()=>{
  const source=readFileSync("public/auth-v2.js","utf8");
  assert.match(source,/emailVerification: "unavailable",\s+phoneVerification: false,\s+loaded: false/);
  assert.match(source,/data-action="retry-features"/);
  assert.match(source,/features.phoneVerification = f.phoneVerification === true/);
});
