/* ════════════════════════════════════════════════════════════════════════
   GENERATION OPTIONS — the user's optional choices, validated once.

   The three knobs are deliberately independent of the note TYPE:
     · purpose   shapes emphasis (what the note is for)
     · intensity shapes how far the editor may rewrite (formatting only …)
     · instruction is a bounded free-text request

   Everything here is deterministic and side-effect free: the route parses
   with Zod, the pipeline normalises, the prompts reuse the SAME rule text
   so the local engine and the model can never drift apart on what an
   intensity is allowed to do.
   ════════════════════════════════════════════════════════════════════════ */

import { z } from 'zod';
import {
  DEFAULT_EDIT_INTENSITY,
  DEFAULT_NOTE_PURPOSE,
  EDIT_INTENSITY_IDS,
  NOTE_GEN_LIMITS,
  NOTE_PURPOSE_IDS,
  NOTE_TYPE_IDS,
  isEditIntensity,
  isNotePurpose,
  isWordingPreserving,
  type EditIntensity,
  type NotePurpose,
  type NoteType,
} from './types.js';

export const noteTypeSchema = z.enum(NOTE_TYPE_IDS as [NoteType, ...NoteType[]]);
export const notePurposeSchema = z.enum(NOTE_PURPOSE_IDS as [NotePurpose, ...NotePurpose[]]);
export const editIntensitySchema = z.enum(EDIT_INTENSITY_IDS as [EditIntensity, ...EditIntensity[]]);

/** every generation request carries these; all three are optional for the
 *  caller and default to the honest, non-rewriting choices */
export const generationOptionsSchema = z.object({
  purpose: notePurposeSchema.default(DEFAULT_NOTE_PURPOSE),
  intensity: editIntensitySchema.default(DEFAULT_EDIT_INTENSITY),
  instruction: z
    .string()
    .max(NOTE_GEN_LIMITS.maxInstructionChars, 'توضیح تکمیلی بیش از حد بلند است.')
    .optional(),
});

export interface GenerationOptions {
  purpose: NotePurpose;
  intensity: EditIntensity;
  instruction?: string;
}

export function normalizeOptions(input: Partial<GenerationOptions> = {}): GenerationOptions {
  const instruction = typeof input.instruction === 'string' ? input.instruction.replace(/\s+/g, ' ').trim() : '';
  return {
    purpose: isNotePurpose(input.purpose) ? input.purpose : DEFAULT_NOTE_PURPOSE,
    intensity: isEditIntensity(input.intensity) ? input.intensity : DEFAULT_EDIT_INTENSITY,
    ...(instruction ? { instruction: instruction.slice(0, NOTE_GEN_LIMITS.maxInstructionChars) } : {}),
  };
}

/**
 * A wording-preserving intensity can never be combined with a summarizing
 * note type: «فقط قالب‌بندی» must not drop content. The type is forced back
 * to `full` and the caller is told, instead of silently doing something the
 * user did not ask for.
 */
export function effectiveNoteType(
  noteType: NoteType,
  intensity: EditIntensity,
): { noteType: NoteType; overridden: boolean } {
  if (isWordingPreserving(intensity) && noteType !== 'full') {
    return { noteType: 'full', overridden: true };
  }
  return { noteType, overridden: false };
}

/* ── prompt rules (shared by every model call) ─────────────────────────── */

export const INTENSITY_RULES: Record<EditIntensity, string> = {
  format:
    'شدت ویرایش: «فقط قالب‌بندی». جمله‌ها و واژه‌ها را عیناً از منبع نگه دار؛ فقط ساختار (تیتر، پاراگراف، فهرست، جدول، کادر تعریف/مثال) را از روی همین متن بساز. خلاصه نکن، بازنویسی نکن، واژه‌ای جایگزین نکن و جملهٔ تازه نساز.',
  language:
    'شدت ویرایش: «قالب‌بندی + اصلاح نگارشی». فقط املا، نیم‌فاصله، فاصله و سجاوندی را اصلاح کن و ساختار را بساز؛ معنا، ترتیب اطلاعات، اصطلاح‌های تخصصی و اصطلاح‌های لاتین را تغییر نده و چیزی اضافه یا حذف نکن.',
  reorganize:
    'شدت ویرایش: «بازسازماندهی آموزشی». مطالب مرتبط را کنار هم بگذار، تکرار غیرلازم را حذف کن و جمله‌های ناروان را روشن‌تر بنویس؛ همهٔ تعریف‌ها، مثال‌ها، اعداد، قیدها و استثناها حفظ شوند و هیچ ادعای تازه‌ای اضافه نشود.',
  comprehensive:
    'شدت ویرایش: «آماده‌سازی کامل جزوه». یک سند آموزشی منسجم بساز؛ سازماندهی و جمله‌بندی را بهبود بده، اما هیچ واقعیت، عدد، نام، تعریف، مثال یا قیدی را حذف یا جایگزین نکن. هر توضیح افزوده باید صریحاً به متن منبع متصل باشد و از آن فراتر نرود.',
};

export const PURPOSE_RULES: Record<NotePurpose, string> = {
  general: 'هدف سند: یادداشت آموزشی عمومی؛ ساختار را از خود متن بگیر و دربارهٔ نوع کلاس فرضی نساز.',
  lecture:
    'هدف سند: جزوهٔ کلاس. ترتیب ارائه و تأکیدهای صریح مدرس را حفظ کن؛ جمله‌های افزودهٔ مدرس هم بخشی از منبع‌اند.',
  textbook:
    'هدف سند: یادداشت کتاب درسی. سرفصل‌های کتاب، تعریف‌ها و توضیح‌های فصل را با همان دقت حفظ کن؛ خلاصه نکن.',
  exam:
    'هدف سند: مرور امتحانی. تعریف‌ها، اعداد، مقایسه‌ها، دسته‌بندی‌ها و استثناها را برجسته کن؛ احتمال سؤال را حدس نزن و تأکید تازه نساز.',
  medical:
    'هدف سند: یادداشت پزشکی/علوم زیستی. اصطلاحات لاتین، اختصارات، دوزها، واحدها، بازه‌ها و اعداد را عیناً و بدون تبدیل حفظ کن؛ هیچ توصیهٔ بالینی یا عدد تازه‌ای نساز.',
  research:
    'هدف سند: یادداشت پژوهشی. مفاهیم، روش‌ها، یافته‌ها و محدودیت‌های بیان‌شده در متن را با همان نسبت‌دادن و همان عدم‌قطعیت حفظ کن؛ نتیجه‌گیری تازه نساز.',
};
