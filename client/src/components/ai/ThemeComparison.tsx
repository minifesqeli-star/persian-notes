import { safeNoteHtml } from '@/utils/safeNoteHtml';
import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { PageBorder } from '@/components/border/PageBorder';
import { DEFAULT_BORDER_SETTINGS, type NoteDesign } from '@/types';
import { resolveNoteTypography, noteDesignCss } from '@/utils/noteDesignCss';
import { columnStyle, pageSizeCssVars, resolvePageGeometry } from '@/utils/pageGeometry';
import { runningHeadsHtml } from '@/utils/runningHeads';
import { docJsonToHtml } from '@/utils/staticSchema';
import { splitDocIntoPages } from '@/utils/docPages';
import { paginateAiDoc } from '@/utils/aiNoteLayout';
import { noteContrastWarnings } from '@/utils/designContrast';
import type { FixedSheet } from '@/utils/checkThemeFit';
import { faDigits } from '@/utils/fa';
import { NoteSheetPreview } from './NoteSheetPreview';
import { useDesignFont } from './useDesignFont';

export interface PreviewContext {
  draftDoc?: Record<string, unknown> | null;
  fixedSheets?: () => FixedSheet[];
}

function PageSample({sheet,design,index}:{sheet?:FixedSheet;design:NoteDesign;index:number}) {
  const host = useRef<HTMLDivElement>(null);
  const scope = 'nt' + useId().replace(/[^a-z0-9]/gi,'');
  const g = resolvePageGeometry(design,sheet?.kind);
  const [scale, setScale] = useState(0);
  useLayoutEffect(()=>{
    const el = host.current!;
    const size = () => setScale(el.clientWidth / g.widthPx);
    const observer = new ResizeObserver(size);
    observer.observe(el);
    size();
    return ()=>observer.disconnect();
  },[g.widthPx]);
  return <div ref={host} id={scope} aria-hidden="true" className="nt-sample relative"
    style={{width:'min(100%, ' + (260*g.widthPx/g.heightPx) + 'px)',aspectRatio:g.widthPx + '/' + g.heightPx}}>
    {sheet ? <>
      <style>{noteDesignCss(design,{scope:'#'+scope})}</style>
      <div className={'page-paper page-' + sheet.kind} style={{
        ...pageSizeCssVars(g), position:'absolute',top:0,right:0, margin:0,
        transformOrigin:'top right',transform:'scale(' + scale + ')',
      } as CSSProperties}>
        {sheet.kind === 'framed' && <PageBorder settings={{...DEFAULT_BORDER_SETTINGS,...design.border}}
          pageNumber={g.isLegacy?index+1:undefined} geometry={g}/>}
        <div className="absolute inset-0" dangerouslySetInnerHTML={{__html:runningHeadsHtml(g,index+1)}}/>
        <div className="page-content"><div className={'pn-editor-wrap' + (g.columns.count>1?' pn-columns':'')} style={columnStyle(g)}>
          <div className="ProseMirror" dir="rtl" dangerouslySetInnerHTML={{ __html: safeNoteHtml(sheet.html) }}/>
        </div></div>
      </div>
    </> : <NoteSheetPreview design={design}/>}
  </div>;
}

function snapshot(design:NoteDesign, doc?:Record<string,unknown>|null, sheets?:FixedSheet[]) {
  const g = resolvePageGeometry(design,sheets?.[0]?.kind);
  const t = resolveNoteTypography(design);
  const kind = (doc?.attrs as {pageKind?:string})?.pageKind;
  const measured = doc ? paginateAiDoc(doc,{design,pageKind:kind==='blank'||kind==='notebook'?kind:'framed'}) : null;
  const pages = measured ? splitDocIntoPages(measured.doc) : null;
  const count = pages?.length ?? sheets?.length;
  return {
    count,
    page: (i:number) => {
      if (!pages) return sheets?.[i];
      const p = pages[i];
      return p && {kind:p.kind,html:docJsonToHtml(p.content)};
    },
    values: [t.fontFamily,faDigits(t.fontSize), faDigits(g.widthMm)+' × '+faDigits(g.heightMm),
      faDigits(g.columns.count),count ? faDigits(count) : '—'],
    overflow:measured?.warnings.some(w=>w.code!=='empty_page'),
  };
}

export function ThemeComparison({before,after,draftDoc,fixedSheets}: PreviewContext & {
  before:NoteDesign; after:NoteDesign;
}) {
  const [index,setIndex] = useState(0);
  const [fixed] = useState(()=>fixedSheets?.());
  const ready = useDesignFont(after);
  const a = useMemo(()=>snapshot(before,draftDoc,fixed),[before,draftDoc,fixed]);
  const b = useMemo(()=>snapshot(after,draftDoc,fixed),[after,draftDoc,fixed,ready]);
  const total = Math.max(a.count ?? 0,b.count ?? 0);
  const i = Math.max(0,Math.min(index,total-1));
  return <>
    <div className="grid grid-cols-2 gap-3">
      {[a,b].map((s,k)=><div className="min-w-0 text-center" key={k}>
        <h4 className="mb-2 font-semibold">{k?'بعد از اعمال':'طرح فعلی'}</h4>
        {!s.count || i<s.count ? <PageSample design={k?after:before} sheet={s.page(i)} index={i}/> : 'پایان جزوه'}
      </div>)}
    </div>
    {total>1 && <div className="flex items-center justify-between">
      <button type="button" className="h-10 px-2 disabled:opacity-40" disabled={!i} onClick={()=>setIndex(i-1)}>قبلی</button>
      صفحهٔ {faDigits(i+1)} از {faDigits(total)}
      <button type="button" className="h-10 px-2 disabled:opacity-40" disabled={i+1>=total} onClick={()=>setIndex(i+1)}>بعدی</button>
    </div>}
    {!total && <p className="text-center">نمایش با متن نمونه</p>}
    {fixed && <p>صفحه‌های ویرایشگر ثابت‌اند. این نما متن را بدون لایهٔ دست‌نویس و اشیای شناور نشان می‌دهد.</p>}
    <table className="w-full table-fixed text-center text-xs">
      <thead><tr><th/><th>فعلی</th><th>پس از تغییر</th></tr></thead>
      <tbody>{['قلم','اندازهٔ قلم','ابعاد (mm)','ستون','تعداد صفحه'].map((label,n)=>
        <tr key={label} className="border-t border-line"><th className="py-2 text-right">{label}</th>
          <td dir="ltr" className="break-words">{a.values[n]}</td>
          <td dir="ltr" className={a.values[n]!==b.values[n]?'break-words font-bold text-accent-600':'break-words'}>{b.values[n]}</td>
        </tr>)}</tbody>
    </table>
    {b.overflow && <p role="alert">بخشی از محتوا در صفحه جا نمی‌شود. ابعاد یا تعداد ستون‌ها را تغییر دهید.</p>}
    {noteContrastWarnings(after).length>0 && <p>تضاد بعضی رنگ‌ها برای خواندن متن کافی نیست.</p>}
  </>;
}
