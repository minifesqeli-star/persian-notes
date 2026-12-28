import {qaPanelButton} from "./qa-panel-destination";
/* Actual planner drawers. Every request is intercepted; only synthetic draft/template memory writes are allowed. Never publish. */
import assert from "node:assert/strict";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,tasksFor} from "../plan";
import {score} from "../academic";
import type {RecordData,Student,Version} from "../src/types";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.TOOL_INTERIOR_OUT||"build/tool-interior-qa");
await mkdir(out,{recursive:true});
const origin="https://planner-tools-fixture.invalid",check=process.env.TOOL_INTERIOR_ASSERT==="1";
const types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه",grade:"دوازدهم تجربی",goal:"هدف نمونه",level:"متوسط",availability:"عصر",resources:"خیلی سبز",preferred:"",weekly:21,dailyMinutes:240,serviceState:"active"};
const now=new Date().toISOString(),goalId="11111111-1111-4111-8111-111111111111";
function fixture(scenario:string){
 const p=newWeek(student.name,student.grade,"مشاور نمونه");p.startDate=today();p.meta.title="برنامه نمونه";
 p.parts=Array.from({length:5},(_,i)=>({id:"fixture-part-"+i,duration:30}));
 p.cells["0_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور نمونه",categoryId:"study",duration:30,...(scenario==="active"?{chain:"fixture-chain",offsets:[1,3]}:{})});
 p.cells["0_1"]=cell.parse({subject:"شیمی",topic:"تمرین نمونه",categoryId:"study",duration:30});
 if(scenario!=="active")for(let i=2;i<5;i++)p.cells["0_"+i]=cell.parse({subject:"شیمی",topic:"تمرین نمونه",categoryId:"study",duration:30});
 p.goals={0:[{id:goalId,text:"زیست فصل ۲ تست ۱ تا ۱۰ ۳۰ دقیقه"}]};
 const version:Version={_id:"fixture-v",plan:p,at:now};
 const data:RecordData={current:version,versions:[version],draft:{rev:1,plan:p},events:[],reports:[],templates:scenario==="active"?[{_id:"fixture-template",title:"قالب نمونه · مرور"}]:[],planStatus:"published",expires:new Date(Date.now()+14*86400000).toISOString()};
 const preset=structuredClone(p);preset.cells={"0_0":cell.parse({subject:"ریاضی",topic:"قالب آزمایشی",categoryId:"study",duration:30})};preset.goals={};preset.meta={student:"",grade:p.meta.grade,counselor:"",title:"قالب آزمایشی",notes:""};
 return {data,preset,version};
}
const questions=Array.from({length:10},()=>({subject:"زیست‌شناسی",topic:"مبحث نمونه",difficulty:"متوسط" as const,answer:1}));
const exam={...score(questions,[1,2,0,0,1,0,2,1,0,1]),title:"آزمون نمونه",_id:"fixture-result",at:now,source:"مدرسه",examDate:"2026-12-21",scoringRule:"four-choice-negative-third-v1"};
const browser=await chromium.launch(),results:unknown[]=[];
try{
 for(const [name,width,height] of [["desktop",1366,900],["tablet",820,1180],["phone",390,844],["compact",320,720]] as const){
  for(const [scenario,theme] of [["active","light"],["active","dark"],["empty","light"]] as const){
   const {data,preset,version}=fixture(scenario);let rev=1;const writes:string[]=[],unknown:string[]=[],errors:string[]=[];
   const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});
   try{
    await context.addInitScript(()=>sessionStorage.setItem("sampa.consult.token","fixture-only"));
    await context.route("**/*",async(route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();if(u.origin!==origin)return route.abort();
     const json=(v:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(v)});
     if(u.pathname.startsWith("/api/")){
      if(method!=="GET"){
       if(u.pathname===("/api/study/"+student.student+"/plan")){
        const v=route.request().postDataJSON();
        if(v.mode!=="draft"&&v.mode!=="template"){unknown.push("FORBIDDEN "+v.mode);return json({error:"Publish blocked in fixture"},409);}
        writes.push(v.mode);
        if(v.mode==="template"){
          assert.equal(v.plan.meta.student,"");assert.equal(v.plan.meta.counselor,"");
          data.templates.push({_id:"fixture-saved",title:"قالب ذخیره‌شده نمونه"});
        }
        return json({rev:++rev});
       }
       unknown.push("UNEXPECTED WRITE "+u.pathname);return json({error:"Fixture only"},409);
      }
      if(u.pathname==="/api/auth/me")return json({user:{id:student.coach,name:"مشاور نمونه",role:"coach"}});
      if(u.pathname==="/api/desk")return json({coach:{uid:student.coach,name:"مشاور نمونه",bio:"نمونه",capacity:10,active:true,email:"fixture@example.invalid"},economy:false,cases:[student]});
      if(u.pathname===("/api/study/"+student.student))return json(data);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(version);
      if(u.pathname.startsWith("/api/study/"+student.student+"/template/"))return json(preset);
      if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(u.pathname===("/api/advisor/"+student.student+"/availability"))return json({eligible:false,consented:false});
      if(u.pathname===("/api/exams/"+student.student))return json({results:scenario==="active"?[exam]:[],files:[],level:1});
      if(u.pathname==="/api/catalog"||u.pathname.includes("pulse"))return json([]);
      unknown.push(u.pathname);return json([]);
     }
     if(method!=="GET")return route.abort();
     const f=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
     if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();
     const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
    });
    const page=await context.newPage();page.on("pageerror",(e:Error)=>errors.push(e.message));
    await page.goto(origin+"/#/panel",{waitUntil:"load"});
    await page.locator(".roster .profileLink").first().click();
    const scope=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");
    const nav=qaPanelButton(page,scope,width<=760?"برنامه":"برنامه‌ساز",width<=760);
    if(width<=760&&!(await nav.isVisible()))await scope.getByRole("button",{name:"بیشتر",exact:true}).click();
    await nav.waitFor();await nav.click();
    const planner=page.locator(".planStudio");await planner.waitFor();await page.evaluate(()=>document.fonts.ready);
    if(theme==="dark")await page.getByRole("button",{name:"پوستهٔ تیره"}).click();
    const drawer=page.locator(".planDrawer[open]");
    const close=async()=>{
     for(let i=0;i<3 && await drawer.count();i++){await page.keyboard.press("Escape");await page.waitForTimeout(100);}
     await drawer.waitFor({state:"detached"});
    };
    const open=async(title:string)=>{
     await planner.getByRole("button",{name:"ابزارها",exact:true}).click();
     await drawer.waitFor();
     await drawer.getByRole("button",{name:new RegExp(title)}).first().click();
     await drawer.waitFor();
    };
    const shot=async(label:string)=>{
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
     if(check){
      const inside=await drawer.locator(".drawerContent").evaluate((e:HTMLElement)=>{
       const r=e.getBoundingClientRect();
       return [...e.querySelectorAll<HTMLElement>(".ptool input:not([type=checkbox]),.ptool select,.ptool textarea,.ptool button.primary")].filter(el=>el.getBoundingClientRect().width>0).every(el=>{
        const b=el.getBoundingClientRect();return b.left>=r.left-2&&b.right<=r.right+2&&b.height>=42;
       });
      });
      assert.ok(inside,"All form controls must fit the drawer");
     }
     await page.screenshot({path:resolve(out,scenario+"-"+theme+"-"+name+"-"+label+".png"),animations:"disabled"});
    };
    // Template library: actual template retrieval and local-only preview/cancel.
    await open("قالب‌ها");await drawer.locator('select[name="kind"]').waitFor();await shot("templates");
    if(check){
     assert.equal(await drawer.locator(".templateTool").count(),1);
     assert.equal(await drawer.locator('input[name="title"]').getAttribute("placeholder"),"نام قالب");
    }
    if(scenario==="active"){
     await drawer.locator('select[name="mode"]').selectOption("full");
     await drawer.getByRole("button",{name:"پیش‌نمایش قالب"}).click();
     await drawer.getByRole("button",{name:"اعمال قالب"}).waitFor();
     await shot("template-preview");if(check){await drawer.locator('select[name="mode"]').selectOption("add");assert.equal(await drawer.getByRole("button",{name:"اعمال قالب"}).count(),0);await drawer.getByRole("button",{name:"پیش‌نمایش قالب"}).click();await drawer.getByRole("button",{name:"اعمال قالب"}).waitFor();}await drawer.getByRole("button",{name:"انصراف",exact:true}).click();
     await drawer.locator('input[name="title"]').fill("قالب آزمایشی");
     await drawer.getByRole("button",{name:"ذخیره در کتابخانه"}).click();
     await drawer.getByText("قالب ذخیره شد",{exact:true}).waitFor();
    }else if(check)assert.equal(await drawer.getByText("هنوز قالبی ذخیره نشده است.").count(),1);
    await close();
    // Distribution: actual local previews, impossible volume must never expose apply.
    await open("توزیع مطالعه");await drawer.locator('input[name="subject"]').waitFor();await shot("distribution");
    await drawer.locator('input[name="subject"]').fill("ریاضی");await drawer.locator('input[name="topic"]').fill("مبحث نمونه");
    await drawer.locator('input[name="total"]').fill("3000");
    await drawer.getByRole("button",{name:"محاسبه و پیش‌نمایش"}).click();
    await drawer.getByText(/دقیقه جا نشد/).waitFor();
    assert.equal(await drawer.getByRole("button",{name:"افزودن به پیش‌نویس"}).count(),0);
    await shot("distribution-blocked");
    await drawer.locator('input[name="total"]').fill("15");
    await drawer.locator('input[name="duration"]').fill("30");
    await drawer.getByRole("button",{name:"محاسبه و پیش‌نمایش"}).click();
    await drawer.getByRole("button",{name:"افزودن به پیش‌نویس"}).waitFor();
    if(check)assert.ok(await drawer.locator(".distributionTool .ptoolPreview .ptoolRow").count()>0);
    await shot("distribution-preview");if(check){await drawer.getByRole("button",{name:"انصراف",exact:true}).click();assert.equal(await drawer.getByRole("button",{name:"افزودن به پیش‌نویس"}).count(),0);await drawer.locator(".ptoolMore summary").click();await drawer.locator('input[name="source"]').fill("منبع نمونه");await drawer.locator(".ptoolMore summary").click();}await drawer.locator('select[name="mode"]').selectOption("reverse");
    await drawer.locator('input[name="steps"]').first().waitFor();await shot("distribution-reverse");
    await close();
    // Review queue: real schedule evidence & empty disabled state.
    await open("مرورهای مرتبط");
    const reviewButton=drawer.getByRole("button",{name:/درج .* مرور در روزهای آزاد/});await reviewButton.waitFor();
    assert.equal(await reviewButton.isDisabled(),scenario!=="active");
    if(check)assert.equal(await drawer.locator(".reviewsTool .ptoolRow").count(),scenario==="active"?2:0);
    await shot("reviews");await close();
    // Group editing: no selection means only find/replace; actual local draft operation.
    await open("ویرایش گروهی");await drawer.locator('select[name="op"]').waitFor();
    if(check){assert.equal(await drawer.locator('select[name="op"] optgroup').count(),4);assert.equal(await drawer.locator('select[name="op"]').inputValue(),"find");}
    await drawer.locator('input[name="q"]').fill("نمونه");await drawer.locator('input[name="text"]').fill("نمونهٔ اصلاح‌شده");
    await shot("batch");if(check){await drawer.getByRole("button",{name:"پیش‌نمایش عملیات"}).click();await drawer.getByRole("button",{name:"اعمال عملیات"}).waitFor();assert.equal(await drawer.locator(".ptoolBatchDelta").count(),scenario==="active"?2:5);await shot("batch-preview");await drawer.getByRole("button",{name:"انصراف",exact:true}).click();assert.equal(await drawer.getByRole("button",{name:"اعمال عملیات"}).count(),0);await drawer.getByRole("button",{name:"پیش‌نمایش عملیات"}).click();await drawer.getByRole("button",{name:"اعمال عملیات"}).waitFor();}await drawer.getByRole("button",{name:"اعمال عملیات"}).click();await drawer.waitFor({state:"detached"});
    // Day writer: actual capacity error, then a valid preview and local draft apply.
    await open("نوشتن گروهی روز");
    if(scenario==="empty"){await drawer.getByText("برای این روز خانهٔ آزاد وجود ندارد.").waitFor();await shot("daywriter-empty");}
    else {
     const area=drawer.locator('textarea[name="lines"]');await area.waitFor();await shot("daywriter");
     if(scenario==="active"){
      await area.fill(Array.from({length:7},()=>"زیست ۳۰ دقیقه").join("\n"));
      await drawer.getByRole("button",{name:"بررسی سطرها"}).click();await drawer.getByText(/به تعداد خانه‌های آزاد/).waitFor();
      await area.fill("زیست مرور فصل ۲ تست ۱ تا ۱۰ ۳۰ دقیقه");await drawer.getByRole("button",{name:"بررسی سطرها"}).click();
      const apply=drawer.getByRole("button",{name:"ثبت یک‌جای پارت‌ها"});await apply.waitFor();
      if(check)assert.equal(await drawer.locator(".dayWriterTool .ptoolPreview .ptoolRow").count(),1);
      await shot("daywriter-preview");if(check){await drawer.getByRole("button",{name:"انصراف",exact:true}).click();assert.equal(await apply.count(),0);await drawer.getByRole("button",{name:"بررسی سطرها"}).click();await apply.waitFor();}await apply.click();await drawer.waitFor({state:"detached"});
     }
    }
    await close();
    // Goal conversion: original goal action opens the actual conversion drawer.
    const goal=planner.locator('button[aria-label^="عملیات هدف"]').first();await goal.waitFor();await goal.click();
    await page.getByRole("button",{name:"تبدیل به پارت",exact:true}).click();
    await drawer.locator('input[name="subject"]').waitFor();
    if(check)assert.equal(await drawer.locator(".goalPartTool .ptoolFields label").count(),8);
    await shot("goal-convert");await close();
    // Shared analytical tool interiors, opened from the real planner.
    const analysis=planner.getByRole("button",{name:"تحلیل",exact:true});
    if(await analysis.count()&&await analysis.isVisible())await analysis.click();else await open("تحلیل و عملکرد");
    await drawer.locator(".loadChart").waitFor();assert.equal(await drawer.locator(".loadDays button").count(),7);
    if(check)assert.equal(await drawer.locator(".plannerLoadTool").count(),1);
    await shot("load-chart");
    if(scenario==="active"){
     const examFold=drawer.locator(".planningExamFold").first();await examFold.waitFor();await examFold.locator(":scope > summary").click();
     const action=drawer.locator(".examTask").first();await action.waitFor();await action.locator(":scope > summary").click();
     await action.getByRole("button",{name:/ثبت هر سه هدف/}).waitFor();
     await shot("exam-action");
    }
    await close();
    await page.waitForTimeout(800);
    assert.deepEqual(unknown,[]);assert.deepEqual(errors,[]);
    assert.ok(writes.every(x=>x==="draft"||x==="template"));
    if(scenario==="active")assert.ok(writes.includes("template"));
    results.push({scenario,theme,name,width,writes,errors,unknown});
   }catch(e){results.push({scenario,theme,name,error:String(e),writes,errors,unknown});throw e;}
   finally{await context.close();}
  }
 }
}finally{await browser.close();await writeFile(resolve(out,"evidence.json"),JSON.stringify(results,null,2));}
console.log("Planner tool interiors fixture:",JSON.stringify(results));
