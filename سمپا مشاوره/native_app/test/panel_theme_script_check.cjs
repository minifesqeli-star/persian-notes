const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const dart=fs.readFileSync(require('node:path').join(__dirname,'../lib/live_api.dart'),'utf8');
const template=dart.match(/String panelThemeInstallScript[\s\S]*?return '''([\s\S]*?)''';/)[1];
let count=0;
for(const mode of ['light','dark','system'])for(const systemDark of [false,true])for(const authorized of [true,false]){
  const storage=new Map([['consult.theme','light']]),events=[],classes=new Set();
  const js=template.replaceAll('$sampaOrigin','https://sampastudy.ir').replaceAll('$sessionKey','sampa.consult.token').replaceAll('$preference',mode).replaceAll('$nativeSystemThemeKey','sampa.native.system-dark');
  const context={location:{origin:'https://sampastudy.ir'},sessionStorage:{getItem:k=>authorized?'mock':null},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},document:{documentElement:{classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k)}}},matchMedia:()=>({matches:systemDark}),window:{dispatchEvent:e=>events.push(e.type)},Event:class{constructor(type){this.type=type}}};
  assert.equal(vm.runInNewContext(js,context),authorized);
  assert.equal(storage.get('consult.theme'),authorized?mode:'light');
  assert.equal(classes.has('dark'),authorized&&(mode==='dark'||mode==='system'&&systemDark));
  assert.deepEqual(events,authorized&&mode!=='light'?['sampa-preference-change']:[]);count+=4;
  context.location.origin='https://invalid.example';assert.equal(vm.runInNewContext(js,context),false);count++;
}
console.log(`${count} actual bridge JS assertions passed; trusted origin and session only, explicit mode, system resolution, no auth mutation`);

const systemScript=dart.match(/String panelSystemThemeScript[\s\S]*?=>'''([\s\S]*?)''';/)[1];
for(const osDark of [false,true]){
 const keys=new Map([['sampa.consult.token','mock']]),classes=new Set(),events=[];
 const ctx={location:{origin:'https://sampastudy.ir'},sessionStorage:{getItem:k=>keys.get(k),setItem:(k,v)=>keys.set(k,v)},localStorage:{getItem:()=> 'system'},document:{documentElement:{classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k)}}},window:{dispatchEvent:e=>events.push(e.type)},Event:class{constructor(type){this.type=type}}};
 const js=systemScript.replaceAll('$sampaOrigin','https://sampastudy.ir').replaceAll('$sessionKey','sampa.consult.token').replaceAll('$nativeSystemThemeKey','sampa.native.system-dark').replaceAll('$systemDark',String(osDark));
 assert.equal(vm.runInNewContext(js,ctx),true);assert.equal(keys.get('sampa.native.system-dark'),String(osDark));assert.equal(classes.has('dark'),osDark);assert.deepEqual(events,['sampa-native-system-theme']);
 assert.equal(keys.get('sampa.consult.token'),'mock');
 const modeJs=template.replaceAll('$sampaOrigin','https://sampastudy.ir').replaceAll('$sessionKey','sampa.consult.token').replaceAll('$nativeSystemThemeKey','sampa.native.system-dark').replaceAll('$preference','system');
 ctx.localStorage={getItem:()=> 'dark',setItem:()=>{}};ctx.matchMedia=()=>({matches:!osDark});
 assert.equal(vm.runInNewContext(modeJs,ctx),true);assert.equal(classes.has('dark'),osDark);
 ctx.location.origin='https://invalid.example';assert.equal(vm.runInNewContext(js,ctx),false);
}
console.log('16 system-mode bridge assertions passed, including contradictory WebView media versus native OS');
