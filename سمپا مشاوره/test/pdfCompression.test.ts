import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {dirname,join} from "node:path";
import {inflateSync,deflateSync} from "node:zlib";
import { generatedPdfDeflate } from "../src/pdfDeflate";
import { pdfCompression } from "../deploy/pdfCompression";
const require=createRequire(import.meta.url),original=require("pako"),originalInflate=require("pako/lib/inflate.js");

test("generated PDF zlib encoder preserves exact decoded bytes and rejects unsupported variants",()=>{
 const pixels=new Uint8Array(1024*768*4);
 for(let i=0;i<pixels.length;i++)pixels[i]=(i*37^(i>>>8))&255;
 const cases=[new Uint8Array(),new Uint8Array([0,1,2,127,128,255]),new TextEncoder().encode("PDF generated stream — طرح مطالعه"),pixels,new Uint8Array(131072).fill(255)];
 for(const source of cases)for(const opts of [undefined,{level:0 as const}]){
  const copy=source.slice(),encoded=generatedPdfDeflate(source,opts);
  assert.deepEqual(new Uint8Array(inflateSync(encoded)),copy);
  assert.deepEqual(original.inflate(encoded),original.inflate(original.deflate(source,opts)));
  assert.deepEqual(source,copy);
  assert.equal((encoded[0]&15),8);assert.equal(((encoded[0]<<8)|encoded[1])%31,0);assert.equal(encoded[1]&32,0);
 }
 for(const opts of [{level:6},{level:0,raw:true},{gzip:true},{dictionary:new Uint8Array([1])},{level:0,extra:1},null])assert.throws(()=>generatedPdfDeflate(new Uint8Array(),opts as any),/Unsupported/);
 for(const input of ["text",new Uint16Array(),[1,2],null])assert.throws(()=>generatedPdfDeflate(input as any),/byte array/);
});

test("browser-only compressor substitution is limited to audited caller paths and original inflate",()=>{
 const p=pdfCompression(),resolve=p.resolveId as Function,load=p.load as Function;
 const pdf=dirname(require.resolve("pdf-lib/package.json")),fonts=dirname(require.resolve("@pdf-lib/standard-fonts/package.json")),upng=dirname(require.resolve("@pdf-lib/upng/package.json"));
 const paths=[join(pdf,"es/core/PDFContext.js"),join(pdf,"es/core/structures/PDFFlateStream.js"),join(fonts,"es/utils.js"),join(upng,"UPNG.js")];
 const id=resolve("pako",paths[0]);assert.ok(id);
 for(const path of paths)assert.equal(resolve("pako",path),id);
 for(const path of ["/api/other.ts","/node_modules/pdf-lib/src/core/PDFContext.ts","/node_modules/new-package/source.js"])assert.equal(resolve("pako",path),undefined);
 assert.equal(resolve("pako/lib/inflate.js",paths[0]),undefined);
 const source=load(id);assert.match(source,/pako\/lib\/inflate\.js/);assert.match(source,/inflate:pakoInflate\.inflate/);
 assert.match(readFileSync(paths[0],"utf8"),/pako\.deflate\(typedArrayFor\(contents\)\)/);
 assert.match(readFileSync(paths[1],"utf8"),/pako\.deflate\(unencodedContents\)/);
 assert.match(readFileSync(paths[2],"utf8"),/pako\.inflate\(decodeFromBase64\(compressedJson\)\)/);
 const upngSource=readFileSync(paths[3],"utf8");assert.match(upngSource,/var opts;\s*if\(levelZero\) opts=\{level:0\}/);assert.match(upngSource,/CMPR\["deflate"\]\(data,opts\)/);
 // The adapter imports the same exact inflate function, preserving original
 // rejection/result behavior even for truncated/malformed/dictionary streams.
 const bytes=new TextEncoder().encode("original decoder contract");const valid=new Uint8Array(deflateSync(bytes));
 const bad=valid.slice();bad[bad.length-1]^=1;
 const dictionary=new Uint8Array([1,2,3,4]);const dict=new Uint8Array(deflateSync(bytes,{dictionary}));
 for(const data of [valid,bad,valid.slice(0,-2),new Uint8Array([1,2,3]),dict]){
  for(const opts of [undefined,{dictionary}]){
   const call=(fn:Function)=>{try{return {value:fn(data,opts)}}catch(e){return {error:String(e)}}};
   assert.deepEqual(call(originalInflate.inflate),call(original.inflate));
  }
 }
});
