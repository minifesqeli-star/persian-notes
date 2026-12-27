import { PageSizes } from "pdf-lib";
import { Plan, tasksFor, when, times } from "../plan";
import { pdfSurface, faPdf as fa } from "./pdfCanvas";
export function printDays(p: Plan) {
  const list = tasksFor(p);
  return Array.from({ length: p.weeksCount * 7 }, (_, d) => {
    const day = when(p.startDate, d);
    const tasks = list.filter((t) => t.day === d);
    const entries = tasks.map((t) =>
      t.part < 0
        ? "□  " + t.topic
        : [
            "□  ⁦" + times(p, d)[t.part].range + "⁩",
            t.subject,
            t.grade,
            t.chapter,
            t.topic,
            p.categories.find((c) => c.id === t.categoryId)?.label,
            t.source,
            t.pages && "صفحه " + t.pages,
            t.testsRange
              ? "تست " + t.testsRange
              : t.testCount && t.testCount + " تست",
            t.priority,
            t.instruction,
            t.exercise,
          ]
            .filter(Boolean)
            .join("  ·  "),
    );
    const busy = p.busy
      .filter((b) => b.day === d)
      .map((b) => (b.kind || "کلاس") + " ⁦" + b.start + " – " + b.end + "⁩");
    return {
      day,
      entries: p.blocked.includes(d) ? ["تعطیل"] : [...entries, ...busy],
      minutes: tasks.reduce(
        (a, t) => a + (t.categoryId === "rest" ? 0 : t.duration),
        0,
      ),
    };
  });
}

// Print data stays independent of browser, viewport, or theme. Never infer
// a missing test count from a range; show the original range in the task.
export function documentDays(p:Plan){
  const tasks=tasksFor(p);
  return Array.from({length:p.weeksCount*7},(_,offset)=>{
    const day=when(p.startDate,offset),schedule=times(p,offset);
    const assigned=tasks.filter(t=>t.day===offset);
    const entries=assigned.map(t=>{
      if(t.part<0)return {key:t.key,kind:"goal",title:"هدف روزانه",meta:"",detail:[t.topic],check:true};
      const activity=p.categories.find(c=>c.id===t.categoryId)?.label;
      return {key:t.key,kind:t.categoryId==="rest"?"rest":"study",
        title:[t.subject,activity].filter(Boolean).join("  ·  ")||"فعالیت مطالعاتی",
        meta:fa("پارت "+(t.part+1)+"  ·  "+(schedule[t.part]?.range||"زمان تعیین نشده")+"  ·  "+t.duration+" دقیقه"),
        detail:[t.topic,[t.grade,t.chapter].filter(Boolean).join(" · "),t.source&&"منبع: "+t.source,t.pages&&"صفحه: "+t.pages,
          t.testsRange&&"بازهٔ تست: "+t.testsRange,t.testCount&&"تعداد تست: "+t.testCount,t.priority&&"اولویت: "+t.priority,
          t.difficulty&&"سطح: "+t.difficulty,t.instruction&&"راهنما: "+t.instruction,t.exercise&&"تمرین: "+t.exercise].filter((s):s is string=>!!s),check:true};
    });
    p.busy.forEach((b,i)=>{if(b.day===offset)entries.push({key:"busy-"+i,kind:"busy",title:b.kind||"کلاس",meta:fa(b.start+" – "+b.end),detail:[],check:false});});
    const study=assigned.filter(t=>t.part>=0&&t.categoryId!=="rest");
    const recorded=study.map(t=>t.testCount.replace(/[۰-۹]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))).filter(c=>/^\d+$/.test(c));
    return {offset,day,entries,blocked:p.blocked.includes(offset),minutes:study.reduce((s,t)=>s+t.duration,0),parts:study.length,
      tests:recorded.reduce((s,t)=>s+Number(t),0),hasCounts:recorded.length>0};
  });
}
type Surface=Awaited<ReturnType<typeof pdfSurface>>;
type Row=ReturnType<typeof documentDays>[number]["entries"][number];
type Line={text:string,size:number,bold:boolean,color:string;aside?:string};
const qrRows=[
"11111110001000111000101111111","10000010101011100100101000001","10111010101001001001101011101","10111010110010011101101011101","10111010001010001001001011101","10000010011100001010001000001","11111110101010101010101111111","00000000101000100011000000000","10000010111110000100111001110","01101100011111010111000110110","10100011000101111000110010000","01100101101101011010010011000","00011011110001011000101000001","10001101010110011011111110011","10000110111110011010010111100","11100101101010010001010100101","11001011100110000101000001100","11000000101111111111011110111","11101010100110011001001011001","10011000110011001010000010000","10111010011110100111111110111","00000000110100110101100011000","11111110000110011001101011100","10000010011000111001100010000","10111010001111101011111111001","10111010001000110000010001101","10111010000000011011001111110","10000010010001111000011101101","11111110110111110111000011100"];
// Fixed public login URL (same as Exports.programLink), never a student or token.
function qrCode(s:Surface,x:number,y:number){const step=1.2;s.box(x,y,37*step,37*step,"#fff");qrRows.forEach((r,i)=>Array.from(r).forEach((v,j)=>{if(v==="1")s.box(x+(j+4)*step,y+(i+4)*step,step,step,"#111");}));}
export async function planPdf(p:Plan,onProgress:(i:number)=>void,mode=-1){
  const [a4w,a4h]=PageSizes.A4;
  const mobile=mode===1,landscape=mode===-1;
  const w=mobile?360:landscape?a4h:a4w,h=mobile?700:landscape?a4w:a4h;
  const s=await pdfSurface(w,h,mode===2);
  s.pdf.setTitle((p.meta.title||"برنامهٔ مطالعاتی")+" | سمپا مشاوره");
  const m=mobile?16:26,gap=12,cols=landscape?2:1,cw=(w-2*m-(cols-1)*gap)/cols,
    limit=h-64,dayH=42,bodySize=mobile?12:10.5,leading=mobile?17:14;
  let page=0,col=0,y=0,top=0,week=0,open=false;
  const days=documentDays(p);
  function multiline(text:string,right:number,start:number,width:number,size:number,color=s.ink,bold=false,step=size*1.45){
    for(const l of s.wrap(text,width,size,bold)){s.text(l,right,start,size,color,bold);start+=step;}return start;
  }
  function header(first:boolean){
    s.start();page++;onProgress(page);open=true;col=0;
    s.brand(m,m,0.31);
    s.text("برنامه‌ریزی اختصاصی",w-m,m,11,s.accent,true);
    const range=days.slice(week*7,week*7+7),start=range[0]?.day,end=range.at(-1)?.day;
    const heading=week===p.weeksCount?"یادداشت مشاور":"هفتهٔ "+fa(week+1);
    let at=m+39;
    at=multiline(first?(p.meta.title||"برنامهٔ مطالعاتی"):"برنامهٔ مطالعاتی · ادامه",w-m,at,w-2*m,mobile?17:19,s.ink,true)+3;
    const detail=[heading,start&&end?start.caption+(start.year!==end.year?" "+fa(start.year):"")+" تا "+end.caption+"  |  سال "+fa(end.year):""].filter(Boolean).join("  |  ");
    at=multiline(detail,w-m,at,w-2*m,10,s.accent,true)+4;
    if(first){
      const identity=[p.meta.student&&"دانش‌آموز: "+p.meta.student,p.meta.grade&&"پایه: "+p.meta.grade,p.meta.counselor&&"مشاور: "+p.meta.counselor].filter(Boolean).join("  ·  ");
      if(identity)at=multiline(identity,w-m,at,w-2*m,10,s.muted)+4;
      if(range.length){
        const mins=range.reduce((a,d)=>a+d.minutes,0),parts=range.reduce((a,d)=>a+d.parts,0),tests=range.reduce((a,d)=>a+d.tests,0);
        const metrics=[fa(mins)+" دقیقه مطالعه",fa(parts)+" پارت مطالعه",range.some(d=>d.hasCounts)?fa(tests)+" تست ثبت‌شده":"تعداد تست ثبت نشده"];
        const mw=(w-2*m-12)/3;
        metrics.forEach((v,i)=>{const x=w-m-(i+1)*mw-i*6;s.box(x,at,mw,31,s.pale,6);s.wrap(v,mw-10,9,true).forEach((l,j)=>s.text(l,x+mw-5,at+5+j*11,9,s.accent,true));});at+=39;
      }
    }
    top=y=at+6;
  }
  function footer(){s.box(m,h-56,w-2*m,.8,s.line);qrCode(s,m,h-51);s.text("ورود به برنامه",m+51,h-43,9,s.accent,true,"left");s.text("sampastudy.ir",m+51,h-28,8,s.muted,false,"left","ltr");s.text("صفحه "+fa(page),w-m,h-36,10,s.muted); }
  async function close(){if(open){footer();await s.finish();open=false;}}
  async function advance(){if(col+1<cols){col++;y=top;}else{await close();header(false);}}
  const x=()=>w-m-(col+1)*cw-col*gap;
  function dayHeader(d:typeof days[number],continued:boolean){
    const l=x();s.box(l,y,cw,dayH-5,s.mono?s.pale:s.ink,7);
    const fg=s.mono?s.ink:"#fff";
    s.text(d.day.caption+(continued?" · ادامه":""),l+cw-10,y+5,13,fg,true);
    const stats=d.blocked?"تعطیل / بدون مطالعه":fa(d.minutes)+" دقیقه  ·  "+fa(d.parts)+" پارت"+(d.hasCounts?"  ·  "+fa(d.tests)+" تست":"");
    s.text(stats,l+cw-10,y+22,9,s.mono?s.muted:s.green);
    y+=dayH;
  }
  function rowLines(r:Row):Line[]{
    const lines:Line[]=[];
    const add=(v:string,size:number,bold:boolean,color:string)=>{for(const t of s.wrap(fa(v),cw-40,size,bold))lines.push({text:t,size,bold,color});};
    if(r.kind==="goal"){
      add("هدف: "+r.detail.join(" · "),bodySize,true,s.ink);
      return lines;
    }
    const available=cw-40;
    const title=s.wrap(fa(r.title),available*.57,bodySize,true);
    const meta=r.meta?s.wrap(r.meta,available*.43-5,9,true):[];
    if(title.length===1&&meta.length===1){
      lines.push({text:title[0],size:bodySize,bold:true,color:s.ink,aside:meta[0]});
    }else{
      add(r.title,bodySize,true,s.ink);if(r.meta)add(r.meta,9,true,s.accent);
    }
    // Related details occupy a single measured line when possible. Keep
    // instructions and exercises separate; all original values are retained.
    let related:string[]=[];
    const flush=()=>{if(related.length){add(related.join("  ·  "),bodySize,false,s.muted);related=[];}};
    for(const v of r.detail){
      if(r.kind==="notes"||/^(راهنما|تمرین):/.test(v)){flush();add(v,bodySize,false,s.muted);}
      else related.push(v);
    }
    flush();
    return lines;
  }
  function drawRow(lines:Line[],r:Row,first:boolean){
    const l=x(),height=lines.length*leading+12;
    s.box(l,y,cw,height-4,r.kind==="busy"||r.kind==="rest"?s.pale:"#fff",6,s.line);
    s.box(l+cw-4,y+2,2,height-8,r.kind==="study"?s.accent:s.line,1);
    if(first&&r.check)s.box(l+cw-19,y+8,10,10,"#fff",2,s.muted);
    lines.forEach((v,i)=>{
      s.text(v.text,l+cw-28,y+5+i*leading,v.size,v.color,v.bold);
      if(v.aside)s.text(v.aside,l+10,y+6+i*leading,9,s.accent,true,"left");
    });
    y+=height;
  }
  for(week=0;week<p.weeksCount;week++){
    await close();header(true);
    for(const d of days.slice(week*7,week*7+7)){
      const rows=d.entries.length?d.entries:[{key:"empty",kind:"empty",title:d.blocked?"روز تعطیل":"فعالیتی ثبت نشده",meta:"",detail:[],check:false}];
      const initialHeight=rowLines(rows[0]).length*leading+12;
      if(y+dayH+Math.min(initialHeight,Math.max(leading+12,limit-top-dayH))>limit)await advance();
      dayHeader(d,false);
      for(const r of rows){
        let lines=rowLines(r),first=true;
        while(lines.length){
          let fit=Math.floor((limit-y-12)/leading);
          // Keep the entire row together whenever it fits in a fresh column.
          if(fit<1||(first&&lines.length>fit&&lines.length*leading+12+dayH<=limit-top)){
            await advance();dayHeader(d,true);fit=Math.floor((limit-y-12)/leading);
          }
          if(fit<1)throw Error("فضای نمایش PDF کافی نیست.");
          drawRow(lines.slice(0,fit),r,first);lines=lines.slice(fit);first=false;
          if(lines.length){await advance();dayHeader(d,true);}
        }
      }
      y+=7;
    }
  }
  if(p.meta.notes.trim()){
    const r:Row={key:"notes",kind:"notes",title:"یادداشت مشاور",meta:"",detail:[p.meta.notes],check:false};
    let lines=rowLines(r);
    // Keep short notes with the last week; long notes receive dedicated pages.
    if(!open||lines.length*leading+12>limit-y){
      if(open&&col+1<cols&&lines.length*leading+12<=limit-top)await advance();
      else{await close();header(false);}
    }
    while(lines.length){let fit=Math.floor((limit-y-12)/leading);if(fit<1){await advance();continue;}drawRow(lines.slice(0,fit),r,false);lines=lines.slice(fit);if(lines.length)await advance();}
  }
  await close();
  return s.blob();
}
