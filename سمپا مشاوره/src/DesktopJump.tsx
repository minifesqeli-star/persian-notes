import {useEffect, useRef, useState} from "react";
import {CloseIcon, MagnifierIcon, TuningIcon, UserRoundedIcon} from "@solar-icons/react/bold-duotone";
import {studentDisplay} from "../studentDisplay";
import {fa} from "./ui";
import {normalizeContactDigits} from "./authContactNormalization";

type Destination = {label:string; Icon:typeof TuningIcon; open:()=>void; detail?:string};
type Student = Parameters<typeof studentDisplay>[0];
const terms=(s:string)=>normalizeContactDigits(s).toLowerCase().replace(/ك/g,"ک").replace(/[يى]/g,"ی").replace(/[\s‌ـَُِ]/g,"");

export function DesktopJump({links, students, pick}:{
  links:Destination[]; students?:Student[]; pick:(id:string)=>void;
}){
  const dialog=useRef<HTMLDialogElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const [query,search]=useState("");
  const [open,setOpen]=useState(false);
  function show(){
    dialog.current?.showModal();
    setOpen(true);
    input.current?.focus();
  }
  useEffect(()=>{
    function shortcut(e:KeyboardEvent){
      if(e.defaultPrevented || e.repeat || !(e.ctrlKey||e.metaKey) || e.altKey || e.shiftKey || e.code!=="KeyK")return;
      if(document.querySelector('dialog[open],[aria-modal="true"]:not([hidden])') ||
         (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable=true]")))return;
      e.preventDefault();
      show();
    }
    window.addEventListener("keydown",shortcut);
    return ()=>window.removeEventListener("keydown",shortcut);
  },[]);
  const needle=terms(query);
  const matches=(s:string)=>terms(s).includes(needle);
  const results:Destination[]=links.filter(link=>matches(link.label));
  // Search only records already in this coach's roster, without persisting queries.
  if(open && needle && students){
    for(const student of students){
      const {grade,reference}=studentDisplay(student);
      const detail=grade+" · "+reference;
      if(matches(student.name+" "+detail))results.push({label:student.name,detail,Icon:UserRoundedIcon,open:()=>pick(student.student)});
    }
  }
  function visit(item:Destination){
    dialog.current?.close();
    item.open();
  }
  return <>
    <button className="deskJump" type="button" onClick={show} aria-haspopup="dialog"
      aria-keyshortcuts="Control+k Meta+k" aria-label="دسترسی سریع">
      <MagnifierIcon aria-hidden="true"/><span>دسترسی سریع</span><kbd dir="ltr">{/Mac/.test(navigator.platform)?"⌘ K":"Ctrl K"}</kbd>
    </button>
    <dialog ref={dialog} className="deskFinder" aria-label="دسترسی سریع"
      onClose={()=>{setOpen(false);search("")}}
      onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close()}}
      onKeyDown={e=>{
        if(e.key!=="ArrowUp"&&e.key!=="ArrowDown")return;
        const controls=Array.from(e.currentTarget.querySelectorAll<HTMLElement>("input,.deskResults button"));
        const index=controls.indexOf(e.target as HTMLElement);
        if(index<0)return;
        e.preventDefault();
        controls[(index+(e.key==="ArrowDown"?1:-1)+controls.length)%controls.length].focus();
      }}>
      <div>
        <div className="deskQuery">
          <MagnifierIcon aria-hidden="true"/>
          <input ref={input} value={query} onChange={e=>search(e.target.value)}
            aria-label="جست‌وجوی بخش‌ها" placeholder={students?"بخش یا نام دانش‌آموز":"جست‌وجوی بخش‌ها"}
            autoComplete="off" onKeyDown={e=>{
              if(e.key==="Enter"&&!e.nativeEvent.isComposing&&results.length){e.preventDefault();visit(results[0])}
            }}/>
          <button type="button" aria-label="بستن" onClick={()=>dialog.current?.close()}><CloseIcon aria-hidden="true"/></button>
        </div>
        <div className="deskResults">
          {open&&results.map(({label,detail,Icon},i)=><button type="button" key={detail?label+detail:label} onClick={()=>visit(results[i])}>
            <Icon aria-hidden="true"/>{label}{detail&&<small>{detail}</small>}
          </button>)}
          <span role="status" className={results.length?"sr-only":""}>{results.length?fa(results.length)+" نتیجه":"نتیجه‌ای پیدا نشد"}</span>
        </div>
      </div>
    </dialog>
  </>;
}
