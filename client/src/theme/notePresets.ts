/* ════════════════════════════════════════════════════════════════════════
   NOTE DESIGN PRESETS — real configurations of the SAME NoteDesign object
   the editor persists in content.noteDesign. Selecting one writes values;
   it never swaps a screenshot/template and never touches the app palette.

   Each preset differs in STRUCTURE, not only in hue: the page frame style,
   the typeface and line rhythm, and the shape of the educational boxes.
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
    description: 'قاب نازک، قلم نسخ و کادرهای تخت.',
    design: {
      preset: 'minimal-formal',
      border: { style: 'minimal', primaryColor: '#1e3a5f', secondaryColor: '#c5a24d', thickness: 1, showHeader: true, showFooter: true, showPageNumbers: true },
      eduBlocks: edu({ base: 'minimal', borderColor: '#1e3a5f', borderWidth: 1, radius: 2, padding: 9, shadow: 'none', accentBar: 'none', titleBar: 'none', titleWeight: 600, iconsVisible: false, tint: 'none' }),
      typography: type({
        accentColor: '#1e3a5f', headingColor: '#1e3a5f', textColor: '#1f2937', mutedColor: '#6b7280',
        fontFamily: 'Noto Naskh Arabic', fontSize: 15.5, lineHeight: 1.9, paragraphSpacing: 10, headingSpacing: 10,
        density: 'balanced', h1Scale: 1.5, h2Scale: 1.24, h3Scale: 1.1,
      }),
    },
  },
  {
    id: 'educational',
    label: 'آموزشی',
    description: 'قاب کلاسیک، نوار کناری و کادرهای نرم.',
    design: {
      preset: 'educational',
      border: { style: 'classic', primaryColor: '#0f766e', secondaryColor: '#d4a72c', thickness: 1, showHeader: true, showFooter: true, showPageNumbers: true },
      eduBlocks: edu({ base: 'tinted', borderColor: '#0f766e', borderWidth: 1.5, radius: 10, padding: 11, shadow: 'soft', accentBar: 'start', titleBar: 'soft', titleWeight: 700, iconsVisible: true, tint: 'soft' }),
      typography: type({
        accentColor: '#0f766e', headingColor: '#115e59', textColor: '#1f2937', mutedColor: '#6b7280',
        fontFamily: 'Vazirmatn', fontSize: 16, lineHeight: 2, paragraphSpacing: 11, headingSpacing: 11,
        density: 'balanced', h1Scale: 1.55, h2Scale: 1.3, h3Scale: 1.13,
      }),
    },
  },
  {
    id: 'note-focused',
    label: 'نکته‌محور',
    description: 'قاب تزئینی، تیترهای بزرگ و سرکادر رنگی.',
    design: {
      preset: 'note-focused',
      border: { style: 'ornate', primaryColor: '#b45309', secondaryColor: '#0f766e', thickness: 1, showHeader: true, showFooter: true, showPageNumbers: true },
      eduBlocks: edu({ base: 'tinted', borderColor: '#b45309', borderWidth: 2, radius: 14, padding: 13, shadow: 'raised', accentBar: 'start', titleBar: 'full', titleWeight: 800, iconsVisible: true, tint: 'strong' }),
      typography: type({
        accentColor: '#b45309', headingColor: '#92400e', textColor: '#1f2937', mutedColor: '#78716c',
        fontFamily: 'Shabnam', fontSize: 16.5, lineHeight: 2.05, paragraphSpacing: 14, headingSpacing: 13,
        density: 'spacious', h1Scale: 1.72, h2Scale: 1.4, h3Scale: 1.18,
      }),
    },
  },
  {
    id: 'exam',
    label: 'امتحانی',
    description: 'قاب دوتایی، قلم فشرده و کادرهای پرکنتراست.',
    design: {
      preset: 'exam',
      border: { style: 'double', primaryColor: '#9f1239', secondaryColor: '#334155', thickness: 1, showHeader: true, showFooter: true, showPageNumbers: true },
      eduBlocks: edu({ base: 'strong', borderColor: '#9f1239', borderWidth: 2, radius: 4, padding: 9, shadow: 'none', accentBar: 'start', titleBar: 'soft', titleWeight: 800, iconsVisible: true, tint: 'strong', titleColors: { exam: '#9f1239', warning: '#b45309' } }),
      typography: type({
        accentColor: '#9f1239', headingColor: '#881337', textColor: '#111827', mutedColor: '#4b5563',
        fontFamily: 'Samim', fontSize: 14.5, lineHeight: 1.75, paragraphSpacing: 7, headingSpacing: 8,
        density: 'compact', h1Scale: 1.34, h2Scale: 1.2, h3Scale: 1.08,
      }),
    },
  },
  {
    id: 'colorful',
    label: 'رنگی و طبقه‌بندی‌شده',
    description: 'کادرهای رنگی خانواده‌ای با سرتیتر پررنگ.',
    design: {
      preset: 'colorful',
      border: { style: 'classic', primaryColor: '#6d28d9', secondaryColor: '#0e7490', thickness: 1.25, showHeader: true, showFooter: true, showPageNumbers: true },
      eduBlocks: edu({
        base: 'tinted', borderColor: '#6d28d9', borderWidth: 1.5, radius: 16, padding: 12, shadow: 'raised', accentBar: 'end', titleBar: 'full', titleWeight: 700, iconsVisible: true, tint: 'strong',
        fillColors: { definition: '#6d28d9', important: '#0e7490', exam: '#be123c', warning: '#b45309', summary: '#15803d', example: '#0369a1', keyterm: '#7c3aed' },
      }),
      typography: type({
        accentColor: '#6d28d9', headingColor: '#4c1d95', textColor: '#1f2937', mutedColor: '#6b7280',
        fontFamily: 'Vazirmatn', fontSize: 16, lineHeight: 1.95, paragraphSpacing: 10, headingSpacing: 12,
        density: 'balanced', h1Scale: 1.62, h2Scale: 1.34, h3Scale: 1.14,
      }),
    },
  },
  {
    id: 'print-compact',
    label: 'فشرده برای چاپ',
    description: 'بدون قاب، قلم جمع‌وجور و کمترین جوهر.',
    design: {
      preset: 'print-compact',
      border: { style: 'none', primaryColor: '#334155', secondaryColor: '#94a3b8', thickness: 1, showHeader: true, showFooter: true, showPageNumbers: true },
      eduBlocks: edu({ base: 'minimal', borderColor: '#475569', borderWidth: 1, radius: 0, padding: 6, shadow: 'none', accentBar: 'none', titleBar: 'none', titleWeight: 600, iconsVisible: false, tint: 'none' }),
      typography: type({
        accentColor: '#334155', headingColor: '#1e293b', textColor: '#111827', mutedColor: '#64748b',
        fontFamily: 'Sahel', fontSize: 13.5, lineHeight: 1.65, paragraphSpacing: 6, headingSpacing: 7,
        density: 'compact', h1Scale: 1.38, h2Scale: 1.18, h3Scale: 1.06,
      }),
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
