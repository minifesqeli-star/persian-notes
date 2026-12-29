import test from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {readFile} from "node:fs/promises";
import {ClayAvatar} from "../src/ClayAvatar";

const markup=(path:string|undefined,name:string)=>renderToStaticMarkup(createElement(ClayAvatar,{path,name}));
test("the approved furry mascot is neutral, decorative and independent of a user's name",async()=>{
  for(const name of ["آریا","سارا",""]){
    const html=markup(undefined,name);
    assert.match(html,/<img[^>]+src="\/mascot\.webp"[^>]+alt=""/);
    assert.match(html,/object-position:60% center/);
  }
  assert.match(markup("https://untrusted.invalid/profile.webp","نمونه"),/src="\/mascot\.webp"/);
  const bytes=await readFile(new URL("../public/mascot.webp",import.meta.url));
  assert.equal(bytes.toString("ascii",0,4),"RIFF");assert.equal(bytes.toString("ascii",8,12),"WEBP");
});
test("valid clay selection and custom advisor photo take priority over neutral mascot",()=>{
  for(const path of ["/avatars/clay-girl-01.webp","/avatars/clay-boy-05.webp","/coaches/approved-photo.webp"]){
    const html=markup(path,"نمونه");assert.ok(html.includes('src="'+path+'"'));assert.ok(!html.includes('/mascot.webp'));
  }
});
