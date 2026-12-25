import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("both auth shells retain a tablet brand panel and shrink OTP controls when constrained",()=>{
  const shell=readFileSync("public/auth-v2.css","utf8");
  const fallback=readFileSync("src/style.css","utf8");
  const experience=readFileSync("src/experience.css","utf8");
  assert.match(shell,/@media \(min-width: 761px\) and \(max-width: 1000px\)[\s\S]*?\.av-aside \{ display: flex/);
  assert.match(fallback,/@media \(min-width: 761px\) and \(max-width: 980px\)[\s\S]*?\.auth-aside \{ display: flex/);
  assert.match(experience,/\.auth-shell \.authMini \{ display: none/);
  assert.match(shell,/\.av-otp input \{ min-width: 0; flex: 1 1 0/);
  assert.match(fallback,/\.auth-pane \.code-boxes input \{ min-width: 0; flex: 1 1 0/);
  // Static layout policy only; not a device rendering/keyboard test.
});
