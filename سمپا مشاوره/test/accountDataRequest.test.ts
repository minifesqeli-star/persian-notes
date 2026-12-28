import { test } from "node:test";
import assert from "node:assert/strict";
import { isAccountDataRequest } from "../accountDataRequest";
test("account data requests are independent of counseling assignment, other request types remain separate",()=>{
  assert.equal(isAccountDataRequest("حذف اطلاعات"),true);
  assert.equal(isAccountDataRequest("اصلاح اطلاعات حساب"),true);
  assert.equal(isAccountDataRequest("انصراف"),false);
  assert.equal(isAccountDataRequest("تغییر مشاور"),false);
});
