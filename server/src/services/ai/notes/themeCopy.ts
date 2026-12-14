import { ApiError } from '../../../middleware/error.js';
import { guardLockedDesignChange } from './designGuard.js';
import { sanitizeNoteDesign } from './design.js';
import { effectiveConstraint, matchForbiddenStyle } from './designConstraints.js';
import { PROPERTY_BY_NAME } from './designCatalog.js';

type Data = Record<string,any>;
const record = (v:unknown): v is Data => !!v && typeof v === 'object' && !Array.isArray(v);

/** Only accept selected paths. Values are taken from the owner's stored
 * snapshot. The client cannot send document text, overrides or lock changes. */
export function copyThemeFields(current:Data, source:Data, paths:string[], full:boolean):Data {
  const locked = () => new ApiError(409,'تنظیمات این جزوه قفل یا محدود است.');
  if (current.constraints?.overridePolicy === 'locked') throw locked();
  const next = structuredClone(current);
  const styleBase = {...current.designMeta?.styleBase};
  let visual = false;
  const fail = () => new ApiError(422,'ویژگی تم معتبر نیست.');
  for (const path of paths) {
    if (path === 'layout') {
      if (!source.layout) throw fail();
      if (current.constraints?.lockedProperties?.layout) throw locked();
      next.layout = structuredClone(source.layout);
      for (const k of ['header','footer']) {
        const previous = current.layout?.[k];
        const distanceMm = next.layout[k]?.distanceMm;
        if (previous) next.layout[k] = {...previous,distanceMm:distanceMm ?? previous.distanceMm};
        else if (next.layout[k]) next.layout[k] = {enabled:false,distanceMm};
      }
      if (!next.layout.pageNumbers && current.layout?.pageNumbers) next.layout.pageNumbers=current.layout.pageNumbers;
      continue;
    }
    const parts = path.split('.');
    if (!/^(typography|colors|border|typographyExtra|components|eduBlocks)(\.[a-z][a-z0-9-]{0,40}){1,2}$/i.test(path) ||
        parts.some(k => k in Object.prototype) || ['border.headerLabel','border.sideLabel'].includes(path)) throw fail();
    const value = parts.reduce((v,k)=>record(v)?v[k]:undefined,source as any);
    if (!['string','number','boolean'].includes(typeof value)) throw fail();
    const component = parts[0]==='components'?parts[1]:undefined;
    const aliases:Record<string,string> = {text:'textColor',surface:'backgroundColor',background:'backgroundColor',
      border:'borderColor',primaryColor:'borderColor',secondaryColor:'borderColor',fillColors:'backgroundColor',
      titleColors:'textColor',accentColors:'accentColor'};
    const key = parts[0]==='eduBlocks'?parts[1]:parts[parts.length-1];
    const property=aliases[key]??key;
    const rule = effectiveConstraint(current, component?'component':'document', component, property);
    const spec = PROPERTY_BY_NAME[property];
    if (rule.locked || (spec && matchForbiddenStyle(spec,value,rule.forbidden))) throw locked();
    let dst = next;
    for (const k of parts.slice(0,-1)) {
      if (!record(dst[k])) dst[k]={};
      dst=dst[k];
    }
    dst[parts[parts.length-1]]=value;
    styleBase[path]=value;
    visual=true;
  }
  if (visual) {
    next.designMeta = {...current.designMeta,styleSource:'theme',styleBase};
    if (full) next.preset = source.preset ?? 'custom';
  }
  const clean = sanitizeNoteDesign(next);
  if (!clean) throw fail();
  // Preserve all document-local state verbatim, including older overrides.
  for (const key of ['overrides','constraints']) if (current[key]) clean[key]=current[key];
  if (current.designMeta) clean.designMeta={...current.designMeta,...(visual?{styleBase,styleSource:'theme'}:{})};
  if (!guardLockedDesignChange(current,clean).ok) throw locked();
  return clean;
}
