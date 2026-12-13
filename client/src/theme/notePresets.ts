/* ════════════════════════════════════════════════════════════════════════
   NOTE DESIGN PRESETS — real configurations of the SAME NoteDesign object
   the editor persists in content.noteDesign. Selecting one writes values;
   it never swaps a screenshot/template and never touches the app palette.
   ════════════════════════════════════════════════════════════════════════ */

import type { EduBlocksSettings, NoteDesign, NoteTypographySettings } from '../types';
import { DEFAULT_EDU_BLOCKS } from '../utils/eduBlocks';
import { DEFAULT_NOTE_TYPOGRAPHY } from '../utils/noteDesignCss';

export interface NotePreset {
  id: string;
  label: string;
  description: string;
  design: NoteDesign;
}

const edu = (patch: Partial<EduBlocksSettings>): EduBlocksSettings => ({ ...DEFAULT_EDU_BLOCKS, ...patch });
const type = (patch: Partial<NoteTypographySettings>): NoteTypographySettings => ({ ...DEFAULT_NOTE_TYPOGRAPHY, ...patch });

export const NOTE_PRESETS: NotePreset[] = [
  {
    id: 'minimal-formal',
    label: 'مینیمال و رسمی',
    description: 'قاب کلاسیک، تیترهای آرام و جعبه‌های بدون سایه — مناسب جزوهٔ نهایی.',
    design: {
      preset: 'minimal-formal',
      border: { style: 'classic', primaryColor: '#1e3a5f', secondaryColor: '#c5a24d', showHeader: true, showFooter: true, showPageNumbers: true },
      eduBlocks: edu({ base: 'minimal', borderColor: '#1e3a5f', borderWidth: 1, radius: 3, padding: 8, shadow: 'none', accentBar: 'none', titleBar: 'none', titleWeight: 600, iconsVisible: true, tint: 'none' }),
      typography: type({ accentColor: '#1e3a5f', headingColor: '#1e3a5f', textColor: '#1f2937', fontFamily: 'Vazirmatn', fontSize: 16, lineHeight: 1.95, paragraphSpacing: 10, headingSpacing: 10, density: 'balanced', h1Scale: 1.5, h2Scale: 1.28 }),
    },
  },
  {
    id: 'educational',
    label: 'آموزشی',
    description: 'جعبه‌های رنگی ملایم، نوار کناری و تیترهای متمایز برای مطالعهٔ روزانه.',
    design: {
      preset: 'educational',
      border: { style: 'classic', primaryColor: '#0f766e', secondaryColor: '#d4a72c', showHeader: true, showFooter: true, showPageNumbers: true },
      eduBlocks: edu({ base: 'tinted', borderColor: '#0f766e', borderWidth: 1.5, radius: 9, padding: 11, shadow: 'soft', accentBar: 'start', titleBar: 'soft', titleWeight: 700, iconsVisible: true, tint: 'soft' }),
      typography: type({ accentColor: '#0f766e', headingColor: '#115e59', textColor: '#1f2937', fontFamily: 'Vazirmatn', fontSize: 16, lineHeight: 2, paragraphSpacing: 11, headingSpacing: 11, density: 'balanced', h1Scale: 1.55, h2Scale: 1.32, h3Scale: 1.13 }),
    },
  },
  {
    id: 'note-focused',
    label: 'نکته‌محور',
    description: 'تیترهای گرم، جعبه‌های برجسته و فاصلهٔ بیشتر برای مرور سریع نکات.',
    design: {
      preset: 'note-focused',
      border: { style: 'minimal', primaryColor: '#b45309', secondaryColor: '#0f766e', showHeader: true, showFooter: true, showPageNumbers: true },
      eduBlocks: edu({ base: 'tinted', borderColor: '#b45309', borderWidth: 2, radius: 12, padding: 12, shadow: 'soft', accentBar: 'start', titleBar: 'full', titleWeight: 700, iconsVisible: true, tint: 'strong' }),
      typography: type({ accentColor: '#b45309', headingColor: '#92400e', textColor: '#1f2937', fontFamily: 'Vazirmatn', fontSize: 16, lineHeight: 2, paragraphSpacing: 12, headingSpacing: 12, density: 'balanced', h1Scale: 1.6, h2Scale: 1.36, h3Scale: 1.15 }),
    },
  },
  {
    id: 'exam',
    label: 'امتحانی',
    description: 'فشرده، پرکنتراست و مناسب مرور شب امتحان؛ جعبه‌ها مرز واضح‌تری دارند.',
    design: {
      preset: 'exam',
      border: { style: 'double', primaryColor: '#9f1239', secondaryColor: '#334155', showHeader: true, showFooter: true, showPageNumbers: true },
      eduBlocks: edu({ base: 'strong', borderColor: '#9f1239', borderWidth: 2, radius: 6, padding: 9, shadow: 'none', accentBar: 'start', titleBar: 'soft', titleWeight: 800, iconsVisible: true, tint: 'strong', titleColors: { exam: '#9f1239', warning: '#b45309' } }),
      typography: type({ accentColor: '#9f1239', headingColor: '#881337', textColor: '#111827', fontFamily: 'Vazirmatn', fontSize: 15, lineHeight: 1.8, paragraphSpacing: 7, headingSpacing: 8, density: 'compact', h1Scale: 1.45, h2Scale: 1.25, h3Scale: 1.1 }),
    },
  },
  {
    id: 'colorful',
    label: 'رنگی و طبقه‌بندی‌شده',
    description: 'پالت بنفش/فیروزه‌ای، جعبه‌های پررنگ و تفکیک رنگی خانواده‌های آموزشی.',
    design: {
      preset: 'colorful',
      border: { style: 'ornate', primaryColor: '#6d28d9', secondaryColor: '#0e7490', showHeader: true, showFooter: true, showPageNumbers: true },
      eduBlocks: edu({
        base: 'tinted', borderColor: '#6d28d9', borderWidth: 1.5, radius: 12, padding: 12, shadow: 'raised', accentBar: 'end', titleBar: 'full', titleWeight: 700, iconsVisible: true, tint: 'strong',
        fillColors: { definition: '#6d28d9', important: '#0e7490', exam: '#be123c', warning: '#b45309', summary: '#15803d', example: '#0369a1', keyterm: '#7c3aed' },
      }),
      typography: type({ accentColor: '#6d28d9', headingColor: '#4c1d95', textColor: '#1f2937', fontFamily: 'Vazirmatn', fontSize: 16, lineHeight: 2, paragraphSpacing: 10, headingSpacing: 11, density: 'balanced', h1Scale: 1.58, h2Scale: 1.34, h3Scale: 1.14 }),
    },
  },
  {
    id: 'print-compact',
    label: 'فشرده برای چاپ',
    description: 'کمترین فاصله و جوهر، با حفظ خوانایی؛ برای جزوه‌های بلند و چاپ اقتصادی.',
    design: {
      preset: 'print-compact',
      border: { style: 'minimal', primaryColor: '#334155', secondaryColor: '#64748b', showHeader: true, showFooter: true, showPageNumbers: true },
      eduBlocks: edu({ base: 'minimal', borderColor: '#475569', borderWidth: 1, radius: 2, padding: 6, shadow: 'none', accentBar: 'none', titleBar: 'none', titleWeight: 600, iconsVisible: false, tint: 'none' }),
      typography: type({ accentColor: '#334155', headingColor: '#1e293b', textColor: '#111827', fontFamily: 'Vazirmatn', fontSize: 14, lineHeight: 1.7, paragraphSpacing: 6, headingSpacing: 7, density: 'compact', h1Scale: 1.4, h2Scale: 1.2, h3Scale: 1.08 }),
    },
  },
];

export const DEFAULT_NOTE_PRESET_ID = 'educational';

export function notePresetById(id: string | undefined | null): NotePreset {
  return NOTE_PRESETS.find((p) => p.id === id) ?? NOTE_PRESETS.find((p) => p.id === DEFAULT_NOTE_PRESET_ID) ?? NOTE_PRESETS[0];
}

/** a preset selection seeds a FULL design; users can customize any value
 *  afterwards and the modified draft keeps its own object */
export function designFromPreset(id: string): NoteDesign {
  const p = notePresetById(id);
  return {
    preset: p.id,
    border: { ...p.design.border },
    eduBlocks: { ...(p.design.eduBlocks ?? DEFAULT_EDU_BLOCKS) },
    typography: { ...(p.design.typography ?? DEFAULT_NOTE_TYPOGRAPHY) },
  };
}
