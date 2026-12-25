import assert from "node:assert/strict";
import test from "node:test";
import {VOICE_BITRATE,VOICE_CAPTURE,VOICE_MAX_MS,isVoiceMime,voiceRecorder} from "../src/voiceRecording";
test("voice quality target fits existing two-minute and five MiB cap",()=>{
 assert.equal(VOICE_BITRATE,160000);
 assert.ok(VOICE_BITRATE*VOICE_MAX_MS/1000/8<5*1024*1024);
 assert.deepEqual(VOICE_CAPTURE.sampleRate,{ideal:48000});
 assert.deepEqual(VOICE_CAPTURE.channelCount,{ideal:1});
});
test("prefer Opus with explicit bitrate and choose compatible AAC if Opus fails",()=>{
 const attempts:MediaRecorderOptions[]=[];
 class Fake {
  static isTypeSupported(v:string){return v.includes("opus")||v.includes("mp4a");}
  constructor(_s:unknown,o:MediaRecorderOptions={}){attempts.push(o);if(o.mimeType?.includes("opus"))throw Error("unsupported");}
 }
 voiceRecorder({} as MediaStream,Fake as unknown as typeof MediaRecorder);
 assert.equal(attempts.at(-1)?.mimeType,"audio/mp4;codecs=mp4a.40.2");
 assert(attempts.every(a=>a.audioBitsPerSecond===VOICE_BITRATE));
});
test("legacy recording uses browser defaults only after targeted bitrate fails",()=>{
 const attempts:MediaRecorderOptions[]=[];
 class Fake {
  static isTypeSupported(){return false;}
  constructor(_s:unknown,o:MediaRecorderOptions={}){attempts.push(o);if(o.audioBitsPerSecond)throw Error("unsupported bitrate");}
 }
 voiceRecorder({} as MediaStream,Fake as unknown as typeof MediaRecorder);
 assert.equal(attempts[0].audioBitsPerSecond,VOICE_BITRATE);
 assert.deepEqual(attempts[1],{});
});
test("only permitted audio containers are passed through to upload",()=>{
 assert(isVoiceMime("audio/webm;codecs=opus"));assert(isVoiceMime("audio/mp4"));
 assert(isVoiceMime("audio/ogg"));assert(!isVoiceMime("video/webm"));assert(!isVoiceMime(""));
});
