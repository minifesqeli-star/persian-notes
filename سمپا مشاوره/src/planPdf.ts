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
type PartFields={
  part:number;time:string;duration:number;subject:string;activity:string;topic:string;grade?:string;chapter?:string;
  source?:string;pages?:string;testsRange?:string;testCount:string;priority?:string;difficulty?:string;instruction?:string;exercise?:string;
};
type Row={key:string;kind:string;title:string;meta:string;detail:string[];check:boolean;fields?:PartFields};
export function documentDays(p:Plan){
  const tasks=tasksFor(p);
  return Array.from({length:p.weeksCount*7},(_,offset)=>{
    const day=when(p.startDate,offset),schedule=times(p,offset);
    const assigned=tasks.filter(t=>t.day===offset);
    const entries:Row[]=assigned.map(t=>{
      if(t.part<0)return {key:t.key,kind:"goal",title:"هدف روزانه",meta:"",detail:[t.topic],check:true};
      const activity=p.categories.find(c=>c.id===t.categoryId)?.label;
      return {key:t.key,kind:t.categoryId==="rest"?"rest":"study",
        title:[t.subject,activity].filter(Boolean).join("  ·  ")||"فعالیت مطالعاتی",
        fields:{part:t.part+1,time:t.floating?"شناور":schedule[t.part]?.range||"",duration:t.duration,subject:t.subject,activity:activity||"",
          topic:t.topic,grade:t.grade,chapter:t.chapter,source:t.source,pages:t.pages,testsRange:t.testsRange,testCount:t.testCount,
          priority:t.priority,difficulty:t.difficulty,instruction:t.instruction,exercise:t.exercise},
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

type Day=ReturnType<typeof documentDays>[number];
type TextLine={value:string;size:number;bold:boolean;color:string;chip?:boolean};
const months=["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"];
const dayLabel=(d:Day)=>fa(d.day.day)+" "+months[d.day.month-1];
export function pdfPartGroups(parts:number,columns=4){
  return Array.from({length:Math.max(1,Math.ceil(parts/columns))},(_,i)=>
    Array.from({length:Math.min(columns,Math.max(0,parts-i*columns))},(_,j)=>i*columns+j+1));
}
export function pdfTestLabel(f:Pick<PartFields,"testCount"|"testsRange">){
  return [f.testCount&&f.testCount+" تست",f.testsRange&&(f.testCount?"":"تست ")+f.testsRange].filter(Boolean).join(" · ");
}
export function pdfDayDuration(minutes:number){
  const hours=Math.floor(minutes/60),rest=minutes%60;
  return [hours&&fa(hours)+" ساعت",rest&&fa(rest)+" دقیقه"].filter(Boolean).join(" و ");
}
export async function planPdf(p:Plan,onProgress:(i:number)=>void,mode=-1){
  const [a4w,a4h]=PageSizes.A4;
  const mobile=mode===1,landscape=mode===3||(mode===-1&&p.weeksCount===2);
  const w=mobile?360:landscape?a4h:a4w,h=mobile?700:landscape?a4w:a4h;
  const s=await pdfSurface(w,h,mode===2);
  await document.fonts.load("700 16px Hasti");
  const title=p.meta.title||"برنامهٔ مطالعاتی";
  s.pdf.setTitle(title+" | سمپا مشاوره");
  const m=mobile?13:landscape?25:28,W=w-2*m,gap=mobile?4:3.2;
  const bottom=h-29,body=mobile?13.5:landscape?10.3:12.0,small=mobile?10.7:landscape?8.2:9.1;
  const lead=mobile?15.6:landscape?11.8:13.6,pad=mobile?5.5:4.2;
  const dateW=mobile?0:landscape?80:65,headH=20,dayH=26;
  const minRow=mobile?112:landscape?70:101;
  const cellColor=s.mono?"#f5f5f5":"#f7f2fa",dateColor=s.mono?"#e9e9e9":"#ece2f5",chipColor=s.mono?"#e4e4e4":"#eae0f3";
  const border=s.mono?"#a5a5a5":"#cbbbd4", days=documentDays(p);
  let page=0,week=0,y=0,top=0,open=false,columns:number[]=[];
  function measure(value:string,size:number,bold=false,family="Sahel"){
    s.g.font=(bold?"700 ":"400 ")+size+"px "+family+",Sahel,sans-serif";
    return s.g.measureText(value).width;
  }
  function lines(value:string|undefined,width:number,size=body,bold=false,color=s.ink,chip=false):TextLine[]{
    return value?.trim()?s.wrap(fa(value),Math.max(4,width),size,bold).map(value=>({value,size,bold,color,chip})):[];
  }
  function actualTitle(value:string,x:number,at:number,size:number){
    s.g.font="700 "+size+"px Hasti,Sahel,sans-serif";s.g.fillStyle=s.ink;s.g.direction="rtl";s.g.textAlign="right";s.g.textBaseline="top";
    s.g.fillText(value,x,at);
  }
  function check(x:number,at:number){
    s.box(x,at,mobile?9:7,mobile?9:7,"#fff",2,border);
  }
  function header(){
    s.start();page++;onProgress(page);open=true;
    const logoScale=mobile?.185:landscape?.21:.24,logoW=187*logoScale;
    // The logo ends well above the table; the title and metadata share
    // the same horizontal header, expanding only for real long identities.
    s.brand(m,m-7,logoScale);
    const weekDays=days.slice(week*7,week*7+7),start=weekDays[0],end=weekDays.at(-1)!;
    const range=start.day.year===end.day.year&&start.day.month===end.day.month?
      fa(start.day.day)+" تا "+dayLabel(end)+" "+fa(end.day.year):
      fa(start.day.year)+"/"+fa(start.day.month)+"/"+fa(start.day.day)+" تا "+fa(end.day.year)+"/"+fa(end.day.month)+"/"+fa(end.day.day);
    const details=[p.meta.student,p.meta.grade,p.meta.counselor].filter(Boolean).join("  ·  ");
    const identity=[range,details].filter(Boolean).join("  |  ");
    const titleSize=mobile?15:landscape?17:18,titleMax=W*.39;
    const tw=measure(title,titleSize,true,"Hasti");
    const l=m+logoW+6;
    const available=Math.max(16,w-m-tw-8-l);
    const normalSize=mobile?8.2:10.5,minSize=mobile?7:8.5;
    let sz=normalSize;
    while(measure(identity,sz)>available&&sz>minSize)sz-=.2;
    if(tw<=titleMax&&measure(identity,sz)<=available){
      actualTitle(title,w-m,m+1,titleSize);
      s.text(identity,(l+w-m-tw-8)/2,m+4,sz,s.muted,false,"center");
      y=m+Math.max(logoScale*105+4,titleSize*1.35+6)+5;
    }else{
      // Long real identities use the full header width rather than a tiny
      // center column. No field is truncated, and the logo retains clearance.
      const ts=mobile?13:15;
      const titleLines=s.wrap(title,W-logoW-10,ts,true);
      titleLines.forEach((v,i)=>s.text(v,w-m,m+i*ts*1.35,ts,s.ink,true));
      const infoY=m+Math.max(logoScale*105+4,titleLines.length*ts*1.35+4);
      const detailLines=s.wrap(identity,W,normalSize);
      detailLines.forEach((v,i)=>s.text(v,w/2,infoY+i*normalSize*1.35,normalSize,s.muted,false,"center"));
      y=infoY+detailLines.length*normalSize*1.35+6;
    }
    if(!mobile&&columns.length){
      const cw=(W-dateW-gap*columns.length)/columns.length,xd=w-m-dateW;
      s.box(xd,y,dateW,headH,s.ink,4);s.text("روز",xd+dateW/2,y+4,10,"#fff",true,"center");
      columns.forEach((n,i)=>{const x=xd-gap-(i+1)*cw-i*gap;s.box(x,y,cw,headH,s.ink,4);s.text("پارت "+fa(n),x+cw/2,y+4,10,"#fff",true,"center");});
      y+=headH+gap;
    }
    top=y;
  }
  async function close(){
    if(!open)return;
    s.text(fa(page),w/2,h-17,8,s.muted,false,"center");
    await s.finish();open=false;
  }
  async function nextPage(){await close();header();}
  function stats(d:Day){
    return d.blocked?"تعطیل":[pdfDayDuration(d.minutes),d.hasCounts?fa(d.tests)+" تست":""].filter(Boolean).join(" · ");
  }
  function mobileDay(d:Day,continued=false){
    s.box(m,y,W,dayH-3,dateColor,5);
    s.text(d.day.caption.split(" ")[0]+" "+dayLabel(d)+(continued?" · ادامه":""),w-m-6,y+5,12,s.ink,true);
    const text=stats(d);
    if(text)s.text(text,m+6,y+6,9.5,s.accent,true,"left");
    y+=dayH;
  }
  function dateRail(d:Day,x:number,at:number,height:number,continued=false){
    s.box(x,at,dateW,height,dateColor,5);
    const cx=x+dateW/2;
    const name=d.day.caption.split(" ")[0],date=dayLabel(d);
    const a=stats(d);
    if(height<39){s.text(name+" "+date,cx,at+(height-10)/2,9,s.ink,true,"center");return;}
    s.text(name+(continued?" · ادامه":""),cx,at+Math.max(4,height*.18),10.4,s.ink,true,"center");
    s.text(date,cx,at+Math.max(16,height*.36),9,s.ink,false,"center");
    if(a){
      s.box(x+8,at+height*.56,dateW-16,.6,border);
      const st=d.blocked?["تعطیل"]:[pdfDayDuration(d.minutes),d.hasCounts?fa(d.tests)+" تست":""].filter(Boolean);
      st.forEach((v,i)=>s.text(v,cx,at+height*.62+i*11,8.5,s.accent,i===st.length-1,"center"));
    }
  }
  function taskContent(r:Row|undefined,width:number,part:number){
    if(!r?.fields)return undefined;
    const f=r.fields,inner=width-2*pad;
    const head=[...(mobile?lines("پارت "+fa(part),inner-13,small,true,s.muted):[]),
      ...lines(f.subject||f.activity||r.title,inner-(mobile?0:11),body,true),
      ...lines(f.subject?f.activity:"",inner,small,false,s.accent),
      ...lines(f.topic,inner,body*.93),
      ...lines([f.grade,f.chapter].filter(Boolean).join(" · "),inner,small,false,s.muted),
      ...lines([f.priority&&"اولویت: "+f.priority,f.difficulty&&"سطح: "+f.difficulty].filter(Boolean).join(" · "),inner,small,false,s.muted),
      ...lines(f.instruction,inner,small),...lines(f.exercise&&"تمرین: "+f.exercise,inner,small)];
    const resourceText=[f.source,f.pages&&"ص "+f.pages].filter(Boolean).join("  |  ");
    const resource=measure(fa(resourceText),small)<=inner?
      lines(resourceText,inner,small,false,s.muted):
      [...lines(f.source,inner,small,false,s.muted),...lines(f.pages&&"ص "+f.pages,inner,small,false,s.muted)];
    const tests=lines(pdfTestLabel(f),inner-5,small,true,s.accent,true);
    return {head,resource,tests};
  }
  function paint(l:TextLine,right:number,at:number,width:number){
    if(l.chip){
      const tw=Math.min(width-2*pad,measure(l.value,l.size,l.bold));
      s.box(right-tw-2,at,right-(right-tw-2)+2,lead-1,chipColor,3);
    }
    s.text(l.value,right,at+1,l.size,l.color,l.bold);
  }
  // Each whole row keeps its resource and test bands aligned across all
  // columns. Exceptionally long records paginate at line boundaries.
  async function partRow(d:Day,parts:number[],showDate:boolean){
    const xd=mobile?w-m:w-m-dateW;
    const count=mobile?2:Math.max(1,parts.length);
    const cw=(W-dateW-gap*(mobile?count-1:count))/count;
    const rows=parts.map(n=>taskContent(d.entries.find(r=>r.fields?.part===n),cw,n));
    const maxHead=Math.max(0,...rows.map(r=>r?.head.length||0)),maxResource=Math.max(0,...rows.map(r=>r?.resource.length||0)),maxTests=Math.max(0,...rows.map(r=>r?.tests.length||0));
    const num=Math.max(1,maxHead+maxResource+maxTests);
    const normalLines=Math.max(num,Math.floor((minRow-2*pad)/lead));
    const space=normalLines-num;
    const records=rows.map(r=>r?[...r.head,...Array<TextLine|undefined>(maxHead-r.head.length+space).fill(undefined),
      ...r.resource,...Array<TextLine|undefined>(maxResource-r.resource.length).fill(undefined),...r.tests,...Array<TextLine|undefined>(maxTests-r.tests.length).fill(undefined)]:[]);
    const rowHeight=normalLines*lead+2*pad;
    const need=mobile?dayH:0;
    if(rowHeight>bottom-y&&rowHeight<=bottom-top-need){await nextPage();if(mobile)mobileDay(d,true);}
    let offset=0;
    while(offset<normalLines){
      let capacity=Math.floor((bottom-y-2*pad)/lead);
      if(capacity<1){await nextPage();if(mobile)mobileDay(d,true);capacity=Math.floor((bottom-y-2*pad)/lead);}
      if(capacity<1)throw Error("فضای نمایش PDF کافی نیست.");
      const size=Math.min(normalLines-offset,capacity),height=size*lead+2*pad;
      if(showDate)dateRail(d,xd,y,height,offset>0);
      parts.forEach((n,i)=>{
        const x=xd-(mobile?0:gap)-(i+1)*cw-i*gap,right=x+cw-pad;
        s.box(x,y,cw,height,cellColor,5);
        if(rows[i]&&offset===0)check(x+pad,y+pad);
        records[i].slice(offset,offset+size).forEach((l,j)=>{if(l)paint(l,right,y+pad+j*lead,cw);});
      });
      y+=height+gap;offset+=size;
      if(offset<normalLines){await nextPage();if(mobile)mobileDay(d,true);}
    }
  }
  async function extra(d:Day|undefined,value:string,checked=false){
    const list=lines(value,W-2*pad-14,small,false,s.ink);
    let offset=0;
    while(offset<list.length){
      if(y+lead+2*pad>bottom){await nextPage();if(d){if(mobile)mobileDay(d,true);else{s.text(d.day.caption,w-m,y+2,small,s.muted,true);y+=lead+gap;}}}
      const n=Math.min(list.length-offset,Math.floor((bottom-y-2*pad)/lead));
      if(n<1)throw Error("فضای نمایش PDF کافی نیست.");
      s.box(m,y,W,n*lead+2*pad,cellColor,4);
      if(checked&&offset===0)check(m+pad,y+pad);
      list.slice(offset,offset+n).forEach((v,i)=>paint(v,w-m-pad,y+pad+i*lead,W));
      y+=n*lead+2*pad+gap;offset+=n;
    }
  }
  async function emptyDay(d:Day){
    const height=mobile?23:24;
    if(y+height>bottom){await nextPage();if(mobile)mobileDay(d,true);}
    if(!mobile)dateRail(d,w-m-dateW,y,height);
    const width=W-(mobile?0:dateW+gap);
    s.box(m,y,width,height,cellColor,4);
    s.text(d.blocked?"تعطیل":d.entries.length?"بدون پارت":"بدون برنامه",m+width/2,y+6,10,s.accent,true,"center");
    y+=height+gap;
  }
  for(week=0;week<p.weeksCount;week++){
    const weekDays=days.slice(week*7,week*7+7);
    // Mobile is day-first; print is week-first with up to four part
    // columns per sheet. Extra goals/events appear once, not per group.
    const lastPart=Math.max(0,...weekDays.flatMap(d=>d.entries.map(r=>r.fields?.part||0)));
    const groups=mobile?[[]]:pdfPartGroups(lastPart);
    for(const group of groups){
      await close();columns=group;header();
      for(const d of weekDays){
        if(y+(mobile?dayH+minRow:24)>bottom)await nextPage();
        if(mobile)mobileDay(d);
        const active=d.entries.filter(r=>r.fields);
        if(d.blocked||!active.length)await emptyDay(d);
        else if(mobile){
          const last=Math.max(...active.map(r=>r.fields!.part));
          for(const pair of pdfPartGroups(last,2))await partRow(d,pair,false);
        }else if(group.length)await partRow(d,group,true);
        else await emptyDay(d);
        if(group===groups[0]){
          for(const r of d.entries.filter(r=>!r.fields)){
            await extra(d,r.kind==="goal"?r.detail.join(" "):r.title+(r.meta?" · "+r.meta:""),r.check);
          }
        }
      }
    }
  }
  if(p.meta.notes.trim()){
    // The for-loop has advanced beyond the last week. Continuation pages
    // of an actual counselor note still belong to that final date range.
    week=p.weeksCount-1;columns=[];
    await extra(undefined,"یادداشت مشاور: "+p.meta.notes);
  }
  await close();return s.blob();
}
