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

type TextLine={text:string;size:number;bold:boolean;color:string;direction?:CanvasDirection};
type FieldCell={width:number;lines:TextLine[];check?:boolean};
type Band={cells:FieldCell[];rows:number;divider:boolean};
type Day=ReturnType<typeof documentDays>[number];

export async function planPdf(p:Plan,onProgress:(i:number)=>void,mode=-1){
  const [a4w,a4h]=PageSizes.A4;
  const mobile=mode===1,landscape=mode===3||(mode===-1&&p.weeksCount===2);
  const w=mobile?360:landscape?a4h:a4w,h=mobile?700:landscape?a4w:a4h;
  const s=await pdfSurface(w,h,mode===2);
  s.pdf.setTitle((p.meta.title||"برنامهٔ مطالعاتی")+" | سمپا مشاوره");
  const m=mobile?14:24,W=w-2*m,check=mobile?20:22,body=mobile?11.8:landscape?10.6:10.1,
    small=mobile?10:9.1,leading=mobile?16:13.6,bottom=h-28,pad=6,dayH=24;
  const fixed=landscape?[check,100,92,81,104,57,79]:[check,74,68,61,72,43,59];
  const subjectW=fixed[2],activityW=fixed[3],sourceW=fixed[4],pagesW=fixed[5],testW=fixed[6],timeW=fixed[1];
  const topicW=W-fixed.reduce((a,b)=>a+b,0);
  const widths=[check,timeW,subjectW,activityW,topicW,sourceW,pagesW,testW];
  const headings=["","زمان / پارت","درس","فعالیت","مبحث","منبع","صفحه","تست"];
  const days=documentDays(p);
  let page=0,week=0,y=0,open=false,top=0;
  function fitText(value:string,width:number,size=body,bold=false,color=s.ink,direction:CanvasDirection="rtl"):TextLine[]{
    return value?s.wrap(fa(value),width-10,size,bold).map(text=>({text,size,bold,color,direction})):[];
  }
  function field(width:number,lines:TextLine[]=[],tick=false):FieldCell{return {width,lines,check:tick};}
  function band(cells:FieldCell[],divider=true):Band{
    return {cells,rows:Math.max(1,...cells.map(c=>c.lines.length)),divider};
  }
  function lineText(label:string,value:string|undefined,width:number){
    return value?fitText(label?label+" "+value:value,width,small,false,s.muted):[];
  }
  function textarea(label:string,value:string|undefined):Band[]{
    if(!value?.trim())return [];
    return [band([field(check),field(W-check,fitText((label?label+" ":"")+value,W-check,body,false,s.ink))],false)];
  }
  function labels(f:PartFields,width:number){
    return [...lineText("",(mobile?"پارت ":"")+f.part+" · "+f.duration+" دقیقه",width),
      ...fitText(f.time,width,small,true,s.ink,/^\d\d:/.test(f.time)?"ltr":"rtl")];
  }
  function checksForTests(f:PartFields,width:number){
    return [...fitText(f.testCount?fa(f.testCount)+(f.testsRange?" تست":""):"",width,body,true,s.accent),
      ...fitText(f.testsRange||"",width,small,false,s.muted)];
  }
  function partBands(r:Row):Band[]{
    const f=r.fields;
    if(!f){
      if(r.kind==="goal")return [band([field(check,[],true),field(W-check,fitText(r.detail.join(" "),W-check,body,true,s.ink))],false)];
      if(r.kind==="busy"){
        const tw=mobile?100:timeW;
        return [band([field(check),field(tw,fitText(r.meta,tw,small,true,s.muted,"ltr")),field(W-check-tw,fitText(r.title,W-check-tw,body,true,s.ink))],false)];
      }
      return [band([field(check),field(W-check,fitText(r.title,W-check,body,false,s.muted))],false)];
    }
    const result:Band[]=[];
    const location=[f.grade,f.chapter].filter(Boolean).join(" · ");
    if(mobile){
      // A part is a flat, structured record: time + subject, topic, then the
      // independent resource/page/test cells. No prose concatenation.
      const tw=105,sw=W-check-tw;
      result.push(band([field(check,[],true),field(sw,[...fitText(f.subject,sw,body,true),...fitText(f.activity,sw,small,true,s.accent)]),field(tw,labels(f,tw))]));
      const topic=[...fitText(f.topic,W-check,body),...fitText(location,W-check,small,false,s.muted)];
      if(topic.length)result.push(band([field(check),field(W-check,topic)],false));
      const data=[{label:"منبع",value:f.source,weight:1.55},{label:"صفحه",value:f.pages,weight:.7},{label:"تست",value:[f.testCount,f.testsRange].filter(Boolean).join("\n"),weight:1}];
      const sum=data.reduce((a,b)=>a+b.weight,0);
      if(data.some(d=>d.value))result.push(band([field(check),...data.map(d=>{
        const ww=(W-check)*d.weight/sum;
        return field(ww,d.value?[...fitText(d.label,ww,small,false,s.muted),...fitText(d.value,ww,small,true,s.ink)]:[]);
      })]));
    }else{
      result.push(band([field(check,[],true),field(timeW,labels(f,timeW)),
        field(subjectW,fitText(f.subject,subjectW,body,true)),field(activityW,fitText(f.activity,activityW,small,true,s.accent)),
        field(topicW,[...fitText(f.topic,topicW,body),...fitText(location,topicW,small,false,s.muted)]),
        field(sourceW,fitText(f.source||"",sourceW,body)),field(pagesW,fitText(f.pages||"",pagesW,small)),
        field(testW,checksForTests(f,testW))]));
    }
    const tags=[f.priority?"اولویت: "+f.priority:"",f.difficulty?"سطح: "+f.difficulty:""].filter(Boolean);
    if(tags.length)result.push(...textarea("",tags.join("  ·  ")));
    result.push(...textarea("راهنما:",f.instruction),...textarea("تمرین:",f.exercise));
    return result;
  }
  function rowHeight(bands:Band[]){return bands.reduce((a,b)=>a+b.rows*leading+pad,0);}
  function paragraph(value:string,at:number,size:number,width:number,color=s.ink,bold=false){
    for(const l of s.wrap(fa(value),width,size,bold)){s.text(l,w-m,at,size,color,bold);at+=size*1.35;}
    return at;
  }
  function header(first:boolean,table=true){
    s.start();page++;onProgress(page);open=true;
    s.brand(m,m,.24);
    const title=first?(p.meta.title||"برنامهٔ مطالعاتی"):(p.meta.student||"برنامهٔ مطالعاتی");
    let at=paragraph(title,m,first?16:12,W-57,s.ink,true)+2;
    const weekDays=days.slice(week*7,week*7+7),start=weekDays[0]?.day,end=weekDays.at(-1)?.day;
    // The title, identity and actual date range are the only header copy.
    const range=start&&end?start.year+"/"+start.month+"/"+start.day+" تا "+end.year+"/"+end.month+"/"+end.day:"";
    if(range)at=paragraph(range,at,small,W-57,s.muted)+2;
    if(first){
      const identity=[p.meta.student,p.meta.grade,p.meta.counselor&&"مشاور: "+p.meta.counselor].filter(Boolean).join("  ·  ");
      if(identity)at=paragraph(identity,at,small,W-57,s.muted)+2;
    }
    y=Math.max(at,m+30)+7;
    s.box(m,y,W,.9,s.line);y+=6;
    if(table&&!mobile){
      s.box(m,y,W,21,s.pale);
      let right=w-m;
      headings.forEach((v,i)=>{if(v)s.text(v,right-5,y+5,small,s.muted,true);right-=widths[i];});
      y+=21;
    }
    top=y;
  }
  async function close(){
    if(!open)return;
    s.text(fa(page),w-m,h-19,9,s.muted);
    await s.finish();open=false;
  }
  function dayHeader(d:Day,continued=false){
    s.box(m,y,W,dayH-3,s.pale);
    s.box(w-m-2,y,2,dayH-3,s.accent);
    s.text(d.day.caption+(continued?" · ادامه":""),w-m-9,y+3,body,s.ink,true);
    const stats=d.blocked?"تعطیل":[d.minutes?fa(d.minutes)+" دقیقه":"",d.hasCounts?fa(d.tests)+" تست":""].filter(Boolean).join("  ·  ");
    if(stats)s.text(stats,m+7,y+4,small,s.accent,true,"left");
    y+=dayH;
  }
  function drawBand(b:Band,offset:number,count:number){
    const height=count*leading+pad;
    let right=w-m;
    b.cells.forEach((cell,j)=>{
      if(cell.check&&offset===0)s.box(right-14,y+5,9,9,"#fff",1,s.muted);
      cell.lines.slice(offset,offset+count).forEach((l,i)=>s.text(l.text,right-5,y+3+i*leading,l.size,l.color,l.bold,"right",l.direction));
      right-=cell.width;
      if(b.divider&&j!==b.cells.length-1)s.box(right,y,.55,height,s.line);
    });
    y+=height;
  }
  async function nextPage(d?:Day,part?:number,table=true){
    await close();header(false,table);
    if(d)dayHeader(d,true);
    if(part){s.text("ادامهٔ پارت "+fa(part),w-m-5,y+2,small,s.muted,true);y+=15;}
  }
  async function drawRow(bands:Band[],d?:Day,part?:number){
    // Prefer keeping a row together; split only truly long content without
    // shrinking text or dropping any field.
    const full=rowHeight(bands),room=bottom-top-(d?dayH:0);
    if(full>bottom-y&&full<=room)await nextPage(d,undefined,!!d);
    let begun=false;
    for(const b of bands){
      let offset=0;
      while(offset<b.rows){
        let n=Math.floor((bottom-y-pad)/leading);
        if(n<1){await nextPage(d,begun?part:undefined,!!d);n=Math.floor((bottom-y-pad)/leading);}
        if(n<1)throw Error("فضای نمایش PDF کافی نیست.");
        const take=Math.min(n,b.rows-offset);
        drawBand(b,offset,take);offset+=take;begun=true;
        if(offset<b.rows)await nextPage(d,part,!!d);
      }
    }
    s.box(m,y,W,.65,s.line);y+=3;
  }
  for(week=0;week<p.weeksCount;week++){
    await close();header(true);
    for(const d of days.slice(week*7,week*7+7)){
      const rows=d.entries;
      const firstHeight=rows.length?rowHeight(partBands(rows[0])):0;
      if(y+dayH+Math.min(firstHeight,Math.max(leading+pad,bottom-top-dayH))>bottom)await nextPage();
      dayHeader(d);
      for(const row of rows)await drawRow(partBands(row),d,row.fields?.part);
      y+=7;
    }
  }
  if(p.meta.notes.trim()){
    // The only extra note is the counselor's actual input, never a template.
    const notes=textarea("یادداشت مشاور:",p.meta.notes);
    if(rowHeight(notes)>bottom-y){await close();header(false,false);}
    await drawRow(notes,undefined,undefined);
  }
  await close();return s.blob();
}
