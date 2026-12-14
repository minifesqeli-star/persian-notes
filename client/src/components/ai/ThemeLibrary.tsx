import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { themeApi, type DesignTheme } from '@/api/designThemes';
import { Button, Modal, Spinner } from '@/components/ui';
import { HistoryIcon, AddIcon, CopyIcon, DisketteIcon, MagnifierIcon, MenuDotsIcon, PaletteIcon,
  Pen2Icon, RestartIcon, StarIcon, TrashBinMinimalisticIcon, UndoLeftIcon } from '@/components/icons';
import { useApp } from '@/store/AppProvider';
import type { NoteDesign, PageKind } from '@/types';
import { allParts, appearance, extractTheme, planTheme, suggestedLocks, type ApplyOptions, type ThemePart } from '@/utils/applyTheme';
import { resolvePageGeometry } from '@/utils/pageGeometry';
import { DEFAULT_NOTE_PRESET_ID, designFromPreset } from '@/theme/notePresets';
import { faDigits } from '@/utils/fa';
import { ThemeComparison, type PreviewContext } from './ThemeComparison';
import { NoteSheetPreview } from './NoteSheetPreview';
import './themes.css';

const labels: Record<ThemePart, string> = {
  typography:'قلم و تیترها', colors:'رنگ‌ها', eduBlocks:'کادرهای آموزشی',
  components:'جدول و عناصر', border:'قاب', layout:'صفحه‌بندی',
};
const modes = {
  save:'ذخیرهٔ طراحی فعلی', manage:'مدیریت تم', rename:'ویرایش مشخصات', copy:'ساخت کپی مستقل',
  update:'جایگزینی با طراحی فعلی', remove:'حذف تم', apply:'پیش‌نمایش تم',
  history:'تاریخچهٔ تم', restore:'بازیابی نسخه', reset:'بازگردانی تم به سبک اولیه',
};
type Mode = keyof typeof modes;
export interface LibraryProps extends PreviewContext {
  design: NoteDesign;
  onApply: (next: NoteDesign) => void | Promise<void>;
  kinds?: PageKind[];
  children?: ReactNode;
}

export function Sample({ design, small }: { design: NoteDesign; small?: boolean }) {
  const g = resolvePageGeometry(design);
  return <div className="nt-sample" aria-hidden="true" style={{
    width: 'min(100%, ' + ((small ? 118 : 230) * g.widthPx / g.heightPx) + 'px)',
    aspectRatio: g.widthPx + ' / ' + g.heightPx,
  }}><NoteSheetPreview design={design} /></div>;
}

export function ThemeLibrary({ design, onApply, kinds, children, draftDoc, fixedSheets }: LibraryProps) {
  const { toast, settings, saveSettings } = useApp();
  const [open, setOpen] = useState(false);
  const [themes, setThemes] = useState<DesignTheme[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error,setError] = useState('');
  const [mode,setMode] = useState<Mode>();
  const [item,setItem] = useState<DesignTheme>();
  const [history,setHistory] = useState<DesignTheme[]>([]);
  const [past,setPast] = useState<DesignTheme>();
  const [name,setName] = useState('');
  const [description,setDescription] = useState('');
  const [search,setSearch] = useState(false);
  const [query,setQuery] = useState('');
  const [opts,setOpts] = useState<ApplyOptions>({ parts:allParts });
  const [undo,setUndo] = useState<{ before:NoteDesign; after:NoteDesign }>();
  const [reload,setReload] = useState(0);
  const searchBox = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    let live = true;
    setLoading(true);
    themeApi.list().then(r => { if (live) setThemes(r.themes); })
      .catch(e => { if (live) setError(e.message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  },[open,reload]);
  const filtered = themes.filter(t => (t.name + ' ' + t.description).toLowerCase().includes(query.trim().toLowerCase()));
  const plan = useMemo(() => item && mode === 'apply' ? planTheme(design,item,opts,kinds) : null,
    [design,item,opts,kinds,mode]);
  const locks = suggestedLocks(design.constraints);
  const begin = (action:Mode, theme?:DesignTheme) => {
    setError(''); setMode(action); setItem(theme);
    setName((theme ? theme.name + (action === 'copy' ? ' (کپی)' : '') : '').slice(0,72));
    setDescription(theme?.description ?? '');
    setOpts({ parts:allParts, preserveManual:true });
  };
  const run = async (fn:()=>Promise<unknown>, message:string, refresh=true) => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await fn();
      setMode(undefined);
      toast(message,'success');
      if (refresh) { setReload(n => n+1); setQuery(''); setSearch(false); }
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  const showHistory = async (target: DesignTheme) => {
    begin('history',target);
    setBusy(true);setHistory([]);
    try { setHistory((await themeApi.history(target)).history); }
    catch (e) {setError((e as Error).message);}
    finally {setBusy(false);}
  };
  const save = () => {
    const data = { name:name.trim(), description, design:extractTheme(design,opts.includeText),
      includeText:opts.includeText, constraints:opts.includeLocks ? locks : undefined };
    return run(async () => {
      if (mode === 'save') return themeApi.create(data);
      if (!item) return;
      if (mode === 'restore' && past) return themeApi.restore(item,past.version);
      if (mode === 'copy') return themeApi.copy(item,name);
      if (mode === 'rename') return themeApi.update(item,{name,description});
      if (mode === 'update') return themeApi.update(item,data);
      if (mode === 'reset') return themeApi.update(item,{name,description,
        design:designFromPreset(item.basedOnPreset ?? DEFAULT_NOTE_PRESET_ID)});
      if (mode === 'remove') return themeApi.remove(item);
    },mode === 'remove' ? 'تم حذف شد.' : 'تم ذخیره شد.');
  };
  const retry = () => { setError(''); setReload(n=>n+1); };
  const setDefault = (target: DesignTheme | undefined) => run(async () => {
    await saveSettings({ai:{ autoVersionBeforeAI:settings?.ai.autoVersionBeforeAI ?? true,
      defaultNoteDesign: target ? extractTheme(target.design,true) : null }});
  },target ? 'این طراحی برای جزوه‌های جدید ذخیره شد.' : 'طراحی پیش‌فرض به حالت اولیه برگشت.',false);
  const confirm = () => plan && run(async () => {
    await onApply(plan.design);
    setUndo({before:design,after:plan.design});
  },'تم اعمال شد.',false);
  const close = () => { if (!busy) {setMode(undefined);setError('');} };
  const hasText = (d?:NoteDesign) => Boolean(d?.layout?.header?.text || d?.layout?.footer?.text);
  const check = (key:'includeText'|'includeLocks'|'preserveManual', label:string) =>
    <label className="nt-option"><input type="checkbox" checked={Boolean(opts[key])}
      onChange={e=>setOpts({...opts,[key]:e.target.checked})}/>{label}</label>;
  const metadata = mode === 'save' || mode === 'copy' || mode === 'rename';
  const write = mode === 'save' || mode === 'update';
  const defaultDesign = settings?.ai.defaultNoteDesign;
  const isDefault = (t:DesignTheme) => JSON.stringify(defaultDesign) === JSON.stringify(t.design);
  return <div className="nt-library" dir="rtl">
    {children ? <div className="nt-switch">
      <button type="button" aria-pressed={!open} onClick={()=>setOpen(false)}>سبک‌های آماده</button>
      <button type="button" aria-pressed={open} onClick={()=>setOpen(true)}>تم‌های من</button>
    </div> : <Button variant="secondary" className="w-full" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <PaletteIcon/> تم‌های من</Button>}
    {!open ? children : <div className="space-y-3">
      <div className="nt-actions">
        <Button size="sm" onClick={()=>begin('save')}><AddIcon/> ذخیرهٔ طراحی</Button>
        <button type="button" className="nt-icon" aria-label="جست‌وجوی تم‌ها" aria-expanded={search}
          onClick={()=>{setSearch(!search);setQuery('');if(!search) requestAnimationFrame(()=>searchBox.current?.focus());}}>
          <MagnifierIcon/></button>
      </div>
      <div className="nt-search" data-open={search}>
        <input ref={searchBox} type="search" aria-label="نام تم" placeholder="جست‌وجو در تم‌ها" value={query} tabIndex={search?0:-1}
          onChange={e=>setQuery(e.target.value)} onBlur={()=>{if (!query) setSearch(false);}}
          onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();setSearch(false);} if(e.key==='Escape'){setSearch(false);setQuery('');}}}/>
      </div>
      {query && !search && <button type="button" onClick={()=>setQuery('')}>حذف فیلتر «{query}» ×</button>}
      {loading ? <Spinner/> : error && !mode ? <div role="alert">{error} <button type="button" onClick={retry}>تلاش دوباره</button></div>
        : filtered.length ? <div className="nt-grid">
          {filtered.map(t=><div key={t._id} className="nt-card">
            <button type="button" className="nt-pick" disabled={t.compatible===false} onClick={()=>begin('apply',t)}>
              <div className="nt-thumb"><Sample design={t.design} small/></div>
              <strong className="truncate">{t.name}</strong>
              <small>{t.compatible===false ? 'ناسازگار' : isDefault(t) ? 'پیش‌فرض' : 'نسخهٔ ' + faDigits(t.version)}</small>
            </button>
            <button type="button" className="nt-icon" aria-label={'مدیریت ' + t.name} onClick={()=>begin('manage',t)}><MenuDotsIcon/></button>
          </div>)}
        </div> : <p className="nt-empty">{query ? 'تمی با این نام پیدا نشد.' : 'طراحی دلخواهت را ذخیره کن تا جلسهٔ بعد هم از آن استفاده کنی.'}</p>}
      {defaultDesign && <Button variant="ghost" size="sm" onClick={()=>setDefault(undefined)} disabled={busy}>حذف پیش‌فرض شخصی</Button>}
    </div>}
    {undo && undo.after === design && <Button disabled={busy} size="sm" variant="secondary" className="w-full"
      onClick={()=>run(async()=>{await onApply(undo.before);setUndo(undefined);},'طراحی قبلی برگشت.',false)}>
      <UndoLeftIcon/> برگرداندن تغییر تم</Button>}
    <Modal open={!!mode} onClose={close} title={mode ? modes[mode] : ''}>
      <fieldset disabled={busy} className="nt-dialog min-w-0" dir="rtl">
        {item && !metadata && <div><h3 className="break-words font-bold">{item.name}</h3>
          {item.description && <p className="break-words text-xs">{item.description}</p>}</div>}
        {mode === 'manage' && item && <div className="nt-menu">
          {item.compatible!==false && <>
          <button type="button" onClick={()=>begin('apply',item)}><PaletteIcon/>پیش‌نمایش و اعمال</button>
          <button type="button" onClick={()=>begin('rename',item)}><Pen2Icon/>ویرایش نام و توضیحات</button>
          <button type="button" onClick={()=>begin('update',item)}><DisketteIcon/>به‌روزرسانی با طراحی فعلی</button>
          <button type="button" onClick={()=>begin('copy',item)}><CopyIcon/>کپی مستقل</button>
          <button type="button" onClick={()=>setDefault(item)}><StarIcon/>پیش‌فرض جزوه‌های جدید</button>
          <button type="button" onClick={()=>begin('reset',item)}><RestartIcon/>بازگردانی سبک اولیه</button>
          <button type="button" onClick={()=>showHistory(item)}><HistoryIcon/>تاریخچه و بازیابی</button>
          </>}
          <button type="button" className="text-red-600" onClick={()=>begin('remove',item)}><TrashBinMinimalisticIcon/>حذف تم</button>
        </div>}
        {mode==='history' && <div className="nt-menu">
          <p>تا ۳۰ نسخهٔ قبلی نگهداری می‌شود. بازیابی یک نسخهٔ جدید می‌سازد.</p>
          {busy ? <Spinner/> : history.length===0 ? <p>هنوز نسخهٔ قبلی وجود ندارد.</p> :
            history.map(h=><button key={h.version} type="button" disabled={h.compatible===false}
              onClick={()=>{setPast(h);setMode('restore');}}>
              <span className="w-12 shrink-0"><Sample small design={h.design}/></span>
              <span>نسخهٔ {faDigits(h.version)} · {h.name}<br/>{h.compatible===false ? 'ناسازگار' : new Date(h.updatedAt).toLocaleString('fa-IR')}</span>
            </button>)}
        </div>}
        {mode==='restore' && past && <>
          <Sample design={past.design}/><p>نسخهٔ {faDigits(past.version)} با نام «{past.name}» بازیابی می‌شود. جزوه‌های قبلی تغییری نمی‌کنند.</p>
        </>}
        {metadata && <>
          <label>نام تم<input autoFocus type="text" maxLength={72} placeholder="مثلاً مرور زیست" value={name} onChange={e=>setName(e.target.value)}/></label>
          {mode !== 'copy' && <label>توضیحات (اختیاری)<input type="text" maxLength={256} value={description} onChange={e=>setDescription(e.target.value)}/></label>}
        </>}
        {write && <>
          <p>فقط تنظیمات طراحی ذخیره می‌شوند. متن جزوه، عکس‌ها و تغییرات تکی عناصر در همین جزوه می‌مانند.</p>
          {hasText(design) && check('includeText','متن سربرگ و پابرگ هم ذخیره شود')}
          {locks && check('includeLocks','قفل‌های پیشنهادی هم ذخیره شوند')}
        </>}
        {(mode === 'remove' || mode === 'update' || mode === 'reset') &&
          <p>این تغییر فقط در کتابخانه انجام می‌شود. ظاهر جزوه‌های قبلی دست‌نخورده می‌ماند.</p>}
        {mode && mode !== 'manage' && mode !== 'history' && mode !== 'apply' && <Button variant={mode === 'remove'?'danger':'primary'}
          onClick={save} disabled={!name.trim()}>{mode==='restore'?'تأیید بازیابی':mode === 'remove' ? 'تأیید حذف' : 'ذخیرهٔ تم'}</Button>}
        {plan && item && <>
          <ThemeComparison before={design} after={plan.design} draftDoc={draftDoc} fixedSheets={fixedSheets}/>
          <div className="nt-switch">
            {([['کامل',allParts],['ظاهر',[...appearance]],['صفحه‌بندی',['layout']]] as [string,ThemePart[]][]).map(([label,parts])=>
              <button type="button" key={label} aria-pressed={opts.parts.length===parts.length && parts.every(k=>opts.parts.includes(k))}
                onClick={()=>setOpts({...opts,parts})}>{label}</button>)}
          </div>
          <details><summary>انتخاب جزئی تنظیمات</summary><div className="grid grid-cols-2">
            {allParts.map(key=><label key={key} className="nt-option"><input type="checkbox" checked={opts.parts.includes(key)}
              onChange={e=>setOpts({...opts,parts:e.target.checked?[...opts.parts,key]:opts.parts.filter(k=>k!==key)})}/>{labels[key]}</label>)}
          </div></details>
          {check('preserveManual','تغییرات دستی ظاهر حفظ شوند')}
          {hasText(item.design) && opts.parts.includes('layout') && check('includeText','متن سربرگ و پابرگ جایگزین شود')}
          {item.constraints && check('includeLocks','قفل‌های پیشنهادی تم اضافه شوند')}
          <p aria-live="polite">
            {faDigits(plan.applied.length)} تغییر · {faDigits(plan.warnings.filter(w=>w.reason==='locked').length)} قفل · {faDigits(plan.warnings.filter(w=>w.reason==='manual').length)} تنظیم دستی حفظ‌شده
          </p>
          {plan.warnings.some(w=>w.reason==='forbidden') && <p>مقادیر غیرمجاز کنار گذاشته شدند.</p>}
          {plan.singleColumn>0 && <p>{faDigits(plan.singleColumn)} صفحهٔ ویژه تک‌ستونه می‌ماند.</p>}
          <div className="nt-sticky"><Button disabled={!plan.applied.length} onClick={confirm}>
            {plan.applied.length ? 'اعمال تم' : 'تغییری برای اعمال نیست'}</Button>
            <Button variant="ghost" onClick={close}>انصراف</Button></div>
        </>}
        {error && <p role="alert" className="text-red-600">{error}</p>}
      </fieldset>
    </Modal>
  </div>;
}
