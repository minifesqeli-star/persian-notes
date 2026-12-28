import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readFile,writeFile,rm} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {avatarPreference,clayAvatarPath,clayAssetNames,avatarImagePath} from "../avatarKit";
import {avatarInfo,verifyClayAssets} from "../api/avatar";
const uid="0123456789abcdef01234567";

test("avatar selection is stable and explicit; unknown remains neutral",()=>{
  assert.equal(clayAvatarPath(uid,"none"),undefined);
  assert.equal(clayAvatarPath(uid,"female"),undefined);
  assert.equal(clayAvatarPath(uid,undefined),undefined);
  assert.equal(clayAvatarPath("short","girl"),undefined);
  assert.equal(avatarPreference("unknown"),"none");
  const boy=clayAvatarPath(uid,"boy"),girl=clayAvatarPath(uid,"girl");
  assert.match(boy!,/^\/avatars\/clay-boy-0[1-5]\.webp$/);
  assert.equal(girl,boy!.replace("boy","girl"));
  for(let i=0;i<20;i++)assert.equal(clayAvatarPath(uid,"girl"),girl);
  const choices=new Set(Array.from({length:500},(_,i)=>clayAvatarPath(i.toString(16).padStart(24,"0"),"girl")));
  assert.equal(choices.size,5);
  assert.equal(avatarImagePath("https://external.test/a.png"),undefined);
  assert.equal(avatarImagePath("/avatars/../secret.webp"),undefined);
  assert.equal(avatarImagePath("/avatars/clay-boy-09.webp"),undefined);
  assert.equal(avatarImagePath("/coaches/approved-photo.webp"),"/coaches/approved-photo.webp");
});

test("incomplete or malformed asset pack does not enable default avatars",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"clay-avatar-test-"));
  try{
    assert.equal(await verifyClayAssets(dir),false);
    assert.deepEqual(avatarInfo(uid,undefined),{enabled:false,preference:"none",path:undefined});
    // Copy an existing valid WebP for gate verification only in temporary test data.
    const realWebp=await readFile(new URL("../public/mentor.webp",import.meta.url));
    assert.equal(clayAssetNames.length,10);
    await Promise.all(clayAssetNames.slice(0,9).map(name=>writeFile(join(dir,name),realWebp)));
    assert.equal(await verifyClayAssets(dir),false);
    await writeFile(join(dir,clayAssetNames[9]),Buffer.from("broken"));
    assert.equal(await verifyClayAssets(dir),false);
    await writeFile(join(dir,clayAssetNames[9]),realWebp);
    assert.equal(await verifyClayAssets(dir),true);
    assert.deepEqual(avatarInfo(uid,new Map()),{enabled:true,preference:"none",path:undefined});
    assert.deepEqual(avatarInfo(uid,new Map([[uid,"girl"]])),{enabled:true,preference:"girl",path:clayAvatarPath(uid,"girl")});
  }finally{await rm(dir,{recursive:true,force:true});}
});
