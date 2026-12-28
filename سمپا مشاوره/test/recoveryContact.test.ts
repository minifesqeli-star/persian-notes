import test from "node:test";
import assert from "node:assert/strict";
import { recoveryContact } from "../src/recoveryContact";
test("recovery accepts an email or normalized phone, never both",()=>{
  assert.deepEqual(recoveryContact(" example@example.invalid ",false),{email:"example@example.invalid"});
  assert.deepEqual(recoveryContact("۰۹۱۲ ۰۰۰ ۰۰۰۰",true),{phone:"09120000000"});
  assert.deepEqual(recoveryContact("+98 912 000 0000",true),{phone:"09120000000"});
});
test("unavailable phone and malformed contacts cannot submit a recovery request",()=>{
  assert.throws(()=>recoveryContact("09120000000",false),/در دسترس نیست/);
  assert.throws(()=>recoveryContact("abc09120000000",true),/معتبر نیست/);
  assert.throws(()=>recoveryContact("",true),/وارد کن/);
});
