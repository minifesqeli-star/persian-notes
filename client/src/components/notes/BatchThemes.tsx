import { useState } from 'react';
import { themeApi, type DesignTheme, type UndoTheme } from '@/api/designThemes';
import { Button, Modal, Select, Spinner } from '../ui';
import { PaletteIcon, UndoLeftIcon } from '../icons';
import type { FloatingElement } from '../editor/FloatingLayer';
import { ThemeComparison } from '../ai/ThemeComparison';
import { docJsonToHtml } from '@/utils/staticSchema';
import { splitDocIntoPages } from '@/utils/docPages';
import { allParts, appearance, planTheme, type ThemePart } from '@/utils/applyTheme';
import { checkThemeFit } from '@/utils/checkThemeFit';
import { applyNoteDesignLayout } from '@/utils/pageLayoutState';
import type { Note, NoteDesign } from '@/types';
import { faDigits } from '@/utils/fa';
import '../ai/themes.css';

const parts = { appearance:[...appearance], layout:['layout'], full:allParts } satisfies Record<string,ThemePart[]>;
type Mode = keyof typeof parts;
function prepare(note:Note,theme:DesignTheme,mode:Mode) {
  const pages = splitDocIntoPages(note.content);
  const design = (note.content.noteDesign ?? {}) as NoteDesign;
  const result = planTheme(design,theme,{parts:parts[mode]},pages.map(p=>p.kind));
  const floats = (note.content.floatingElements ?? []) as FloatingElement[];
  const sheets = pages.map((p,i)=>({kind:p.kind,html:docJsonToHtml(p.content),floats:i===0?floats:[]}));
  const moved = result.applied.includes('layout') && result.design.layout
    ? applyNoteDesignLayout(design,result.design.layout,[{id:'p1',kind:pages[0].kind}],{p1:floats}).nextFloatingByPage.p1
    : floats;
  return {note,design,result,sheets,positions:moved.map(({x,y})=>({x,y}))};
}
type Row = { note:Note; prepared?:ReturnType<typeof prepare>; status:string; undo?:UndoTheme };

export function BatchThemes({notes,reload}:{notes:Note[];reload:()=>Promise<void>}) {
  const [open,setOpen]=useState(false);
  const [themes,setThemes]=useState<DesignTheme[]>([]);
  const [chosen,setChosen]=useState('');
  const [ids,setIds]=useState<string[]>([]);
  const [mode,setMode]=useState<Mode>('appearance');
  const [rows,setRows]=useState<Row[]>([]);
  const [busy,setBusy]=useState(false);
  const [done,setDone]=useState(false);
  const [error,setError]=useState('');
  const [index,setIndex]=useState(0);
  const available=notes.filter(n=>!n.groupId && !n.trashed);
  const active=themes.find(t=>t._id===chosen);
  const preview=rows[index]?.prepared;
  const reset=()=>{setRows([]);setIndex(0);setDone(false);setError('');};
  const start=async()=>{
    setOpen(true);reset();setIds([]);setBusy(true);setThemes([]);
    try {
      const list=(await themeApi.list()).themes.filter(t=>t.compatible!==false);
      setThemes(list);setChosen(list[0]?._id ?? '');
    } catch(e) {setError((e as Error).message);}
    finally {setBusy(false);}
  };
  const review=async()=>{
    if(!active)return;
    setBusy(true);
    const out:Row[]=[];
    for(const note of available.filter(n=>ids.includes(n._id))) {
      try {
        const prepared=prepare(note,active,mode);
        const {result,sheets}=prepared;
        if(!result.applied.length) {
          out.push({note,status:'بدون تغییر یا قفل‌شده'});continue;
        }
        await checkThemeFit(sheets,result.design);
        out.push({note,prepared,status:faDigits(result.applied.length)+' تغییر · '+faDigits(result.kept.length)+' مورد حفظ می‌شود'+
          (result.singleColumn?' · '+faDigits(result.singleColumn)+' صفحهٔ تک‌ستونه':'')});
      } catch(e) {out.push({note,status:(e as Error).message});}
    }
    setIndex(Math.max(0,out.findIndex(r=>r.prepared)));
    setRows(out);setBusy(false);
  };
  const perform=async(undo=false)=>{
    if(!active || busy)return;
    setBusy(true);
    const output=[...rows];
    for(const [i,row] of rows.entries()) {
      if(undo ? !row.undo : !row.prepared)continue;
      try {
        if(undo && row.undo) {
          await themeApi.undo(row.undo);
          output[i]={note:row.note,status:'طرح قبلی برگشت'};
        } else if(!undo && row.prepared) {
          const {result,note,positions}=row.prepared;
          const response=await themeApi.apply(active,{noteId:note._id,revision:note.revision??0,
            paths:result.applied,full:mode==='full'||mode==='appearance',positions});
          output[i]={note,status:'اعمال شد',undo:{...response,noteId:note._id}};
        }
      } catch(e) {output[i]={...row,prepared:undefined,status:(e as Error).message};}
      setRows([...output]);
    }
    setDone(true);await reload();setBusy(false);
  };
  const ready=rows.filter(r=>r.prepared).length;
  return <>
    <Button size="sm" className="mb-4 min-h-10" variant="secondary" onClick={start}>
      <PaletteIcon className="h-4 w-4"/>تغییر گروهی تم</Button>
    <Modal open={open} title="تغییر طراحی جزوه‌ها" onClose={()=>{if(!busy)setOpen(false);}}>
      <fieldset className="nt-dialog min-w-0" disabled={busy}>
        {error && <p role="alert">{error}</p>}
        {busy && <div role="status" className="flex items-center gap-2"><Spinner/>در حال بررسی و پردازش…</div>}
        {!busy && !themes.length && !error && <p>ابتدا از بخش طراحی جزوه یک تم شخصی ذخیره کن.</p>}
        {!!themes.length && !rows.length && <>
          <Select label="تم انتخابی" value={chosen} onChange={e=>setChosen(e.target.value)}>
            {themes.map(t=><option key={t._id} value={t._id}>{t.name}</option>)}
          </Select>
          <div className="nt-switch">{(['appearance','layout','full'] as const).map((m,i)=>
            <button type="button" key={m} aria-pressed={mode===m} onClick={()=>setMode(m)}>{['ظاهر','صفحه‌بندی','کامل'][i]}</button>)}</div>
          <p>جزوه‌های شخصی را انتخاب کن. متن سربرگ، پابرگ، قفل‌ها و تغییرات دستی ظاهر حفظ می‌شوند.</p>
          <button type="button" className="text-right font-bold" onClick={()=>setIds(ids.length===available.length?[]:available.map(n=>n._id))}>
            {ids.length===available.length?'لغو انتخاب همه':'انتخاب همهٔ نتایج'} · {faDigits(ids.length)} انتخاب</button>
          <div className="max-h-[42dvh] overflow-auto">
            {available.map(n=><label key={n._id} className="nt-option border-b border-line">
              <input type="checkbox" checked={ids.includes(n._id)} onChange={e=>setIds(e.target.checked?[...ids,n._id]:ids.filter(k=>k!==n._id))}/>
              <span className="truncate">{n.title}</span></label>)}
          </div>
          <Button onClick={review} disabled={!ids.length}>بررسی پیش از اعمال</Button>
        </>}
        {!!rows.length && <>
          <strong>{active?.name} · {faDigits(rows.length)} جزوه</strong>
          <div className="max-h-44 overflow-auto" aria-live="polite">
            {rows.map((r,i)=><button type="button" key={r.note._id} disabled={!r.prepared}
              className={'block w-full rounded-lg p-2 text-right '+(r.prepared && index===i?'bg-surface-3':'')}
              onClick={()=>setIndex(i)}><b className="block truncate">{r.note.title}</b>{r.status}</button>)}
          </div>
          {!done && preview && <ThemeComparison key={preview.note._id} before={preview.design}
            after={preview.result.design} fixedSheets={()=>preview.sheets}/>}
          {!done ? <div className="nt-sticky">
            <Button disabled={!ready} onClick={()=>perform()}>اعمال روی {faDigits(ready)} جزوه</Button>
            <Button variant="ghost" onClick={reset}>بازگشت</Button>
          </div> : <div className="nt-sticky">
            {rows.some(r=>r.undo) && <Button variant="secondary" onClick={()=>perform(true)}><UndoLeftIcon/>بازگردانی گروهی</Button>}
            <Button onClick={()=>setOpen(false)}>پایان</Button>
          </div>}
        </>}
      </fieldset>
    </Modal>
  </>;
}
