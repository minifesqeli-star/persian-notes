import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
const root = "public";
async function pngDimensions(path: string) {
  const data = await readFile(join(root,path));
  assert.equal(data.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
  assert.equal(data.subarray(12,16).toString("ascii"),"IHDR");
  return [data.readUInt32BE(16),data.readUInt32BE(20)];
}
test("PWA uses stable same-origin identity and real branded PNG icons", async () => {
  const m = JSON.parse(await readFile(join(root,"manifest.webmanifest"),"utf8"));
  assert.equal(m.id,"/");
  assert.equal(m.start_url,"/app/");
  assert.equal(m.scope,"/");
  assert.equal(m.display,"standalone");
  assert.equal(m.dir,"rtl");
  for (const {size,purpose} of [{size:192,purpose:"any"},{size:512,purpose:"any"},{size:512,purpose:"maskable"}]) {
    const icon = m.icons.find((i: {sizes:string;purpose:string}) => i.sizes===size+"x"+size && i.purpose===purpose);
    assert.ok(icon && icon.src.startsWith("/icons/"));
    assert.deepEqual(await pngDimensions(icon.src.slice(1)),[size,size]);
  }
  assert.deepEqual(await pngDimensions("icons/apple-touch-180.png"),[180,180]);
});

test("iOS can launch the branded app from the home screen", async () => {
  const page = await readFile("index.html", "utf8");
  assert.match(page, /rel="manifest" href="\/manifest.webmanifest"/);
  assert.match(page, /rel="apple-touch-icon" sizes="180x180" href="\/icons\/apple-touch-180.png"/);
  assert.match(page, /name="apple-mobile-web-app-capable" content="yes"/);
  assert.match(page, /name="apple-mobile-web-app-title" content="سمپا مشاوره"/);
  assert.match(page, /name="apple-mobile-web-app-status-bar-style" content="default"/);
  assert.match(page, /viewport-fit=cover/);
});
