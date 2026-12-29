import {test} from "node:test";
import assert from "node:assert/strict";
import {darkTheme,systemDark} from "../src/preferences";
test("system theme follows native OS evidence rather than the WebView's contradictory media state",()=>{
 const keys=["window","sessionStorage","localStorage","matchMedia"] as const;
 const descriptors=keys.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
 let saved="system",native:string|null=null,media=true;
 try{
  Object.defineProperty(globalThis,"window",{configurable:true,value:{}});
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:(key:string)=>key==="consult.theme"?saved:null}});
  Object.defineProperty(globalThis,"sessionStorage",{configurable:true,value:{getItem:(key:string)=>key==="sampa.native.system-dark"?native:null}});
  Object.defineProperty(globalThis,"matchMedia",{configurable:true,value:()=>({matches:media})});
  assert.equal(systemDark(),true);assert.equal(darkTheme(),true);
  native="false";assert.equal(systemDark(),false);assert.equal(darkTheme(),false);
  native="true";media=false;assert.equal(darkTheme(),true);
  native="invalid";assert.equal(darkTheme(),false);
  native="true";saved="light";assert.equal(darkTheme(),false);
  native="false";saved="dark";assert.equal(darkTheme(),true);
 }finally{keys.forEach((key,i)=>{const d=descriptors[i];if(d)Object.defineProperty(globalThis,key,d);else Reflect.deleteProperty(globalThis,key);});}
});
