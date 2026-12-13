/* ════════════════════════════════════════════════════════════════════════
   LLM SIDE OF THE PIPELINE (stage 1 outline, stage 2 content).

   Reuses the project's existing provider configuration (config/env.ts:
   AI_PROVIDER / OPENAI_API_KEY / OPENAI_BASE_URL / OPENAI_MODEL) and the same
   OpenAI-compatible chat-completions contract the editor's AI actions use.
   Provider-specific logic stays HERE; the document conversion lives in
   tipTap.ts and the QA in validate.ts, so no provider detail can leak into
   the document model.

   The model AUTHORS the document: title, heading hierarchy, paragraphs and
   formatting blocks. This module only transports and validates that output:
     · every response is parsed as JSON and validated against schema.ts;
     · a payload that breaks the contract gets exactly ONE repair request that
       carries the validation errors — never an unbounded regenerate loop;
     · when the repair also fails the error surfaces to the caller, so the
       pipeline can report it. There is no silent "use another engine" path.
   ════════════════════════════════════════════════════════════════════════ */
import { env } from '../../../config/env.js';
import { NOTE_GEN_LIMITS } from './types.js';
import { aiOutlineSchema, parseAiSections } from './schema.js';
export function llmConfigured() {
    return env.ai.provider === 'openai' && Boolean(env.ai.openai.apiKey);
}
export function llmModelLabel() {
    return `${env.ai.provider}:${env.ai.openai.model}`;
}
const FIDELITY_RULES = [
    'تو دستیار ساخت جزوهٔ درسی از متن کلاس هستی.',
    'قانون مطلق: تنها منبع محتوای علمی، «متن درس» است که در پیام کاربر می‌آید.',
    'هیچ واقعیت، تعریف، مثال، عدد، دوز، مکانیسم یا توضیحی از دانش خودت اضافه نکن.',
    'اعداد، واحدها، نام‌ها، فرمول‌ها، اصطلاحات لاتین و روابط علّی متن را بدون تغییر حفظ کن.',
    'اگر جمله‌ای در متن مشکوک، ناقص یا متناقض است، همان را بدون اصلاح نگه دار و در فیلد warnings بنویس.',
    'جملات را می‌توانی بازنویسی، مرتب و تیتربندی کنی، اما معنا و محتوا نباید تغییر کند یا کم شود.',
    'خروجی تو خودِ سندِ نهایی است: متن کامل و ویرایش‌شدهٔ جزوه را بده، نه فهرست پیشنهاد، نه توضیح «این را بولد کن»، نه گزارش تغییرات.',
    'فقط JSON معتبر برگردان؛ هیچ توضیح، مقدمه یا بلوک Markdown بیرون JSON ننویس.',
].join('\n');
const BLOCK_SPEC = `بلوک‌های مجاز (kind) و شکل هرکدام:
{"kind":"heading","level":1|2|3,"text":"…"}
{"kind":"paragraph","text":"…"}
{"kind":"bullets","items":["…"]}
{"kind":"numbers","items":["…"]}
{"kind":"keyterm","term":"اصطلاح","text":"توضیح"}
{"kind":"callout","variant":"definition|important|exam|warning|summary","title":"اختیاری","text":"…"}
{"kind":"example","title":"اختیاری","text":"…"}
{"kind":"table","header":["…"],"rows":[["…"]]}
{"kind":"question","question":"…","answer":"…"}
{"kind":"formula","latex":"…"}
هیچ kind دیگری مجاز نیست. متن بلوک‌ها متن ساده است (بدون HTML).
محدودیت‌ها: هر بخش بین ۱ تا ${NOTE_GEN_LIMITS.maxBlocksPerSection} بلوک؛ متن هر بلوک حداکثر ۴۰۰۰ نویسه؛ عنوان هر بلوک حداکثر ۲۰۰ نویسه؛ جدول ۲ تا ۸ ستون و حداکثر ۴۰ سطر؛ فهرست حداکثر ۴۰ مورد.`;
const LAYOUT_RULES = `- تو نویسندهٔ سند هستی: عنوان سند، سلسله‌مراتب تیترها، گروه‌بندی پاراگراف‌ها، جای فهرست‌ها و جدول‌ها و کادرها را خودت تصمیم می‌گیری.
- همهٔ انواع مجاز را بررسی کن و برای هر مطلب نوع مناسب را انتخاب کن؛ استفاده از همهٔ انواع یا تنوع تزئینی لازم نیست.
- heading فقط برای عنوان واقعی بخش یا زیرموضوع است؛ سطح‌ها بدون پرش (۱ → ۲ → ۳) و هر بخش دقیقاً با یک heading هم‌نام با title و level خودش شروع شود.
- paragraph پیش‌فرض توضیح پیوسته است؛ برای زیباترشدن، متن را به کادر یا جدول تبدیل نکن.
- bullets برای موارد واقعاً هم‌عرض و بدون ترتیب؛ numbers فقط برای مراحل یا توالی‌ای که ترتیبش در متن مهم است.
- keyterm برای اصطلاح مشخص همراه تعریف صریحِ خودِ متن؛ callout با variant=definition برای تعریف چندجمله‌ای.
- callout=important فقط برای تأکید صریح متن، exam فقط با اشارهٔ صریح منبع به امتحان، warning برای هشدار واقعی، summary برای جمع‌بندی مستند.
- example فقط برای مثال واقعاً موجود در منبع؛ عدد یا سناریوی تازه نساز.
- table فقط برای داده‌های هم‌سنخ و قابل مقایسه در متن؛ همهٔ سلول‌ها باید پشتوانهٔ متن داشته باشند؛ برای پرکردن خانهٔ نامعلوم مقدار نساز.
- question برای پرسش‌وپاسخ صریح متن یا پرسشی که پاسخش کاملاً از همین متن استخراج می‌شود.
- formula فقط برای فرمول LaTeX موجود در متن با همان نمادها؛ فرمول تازه نساز و تبدیل نکن.
- هیچ واقعیتی را فقط برای کوتاه‌کردن حذف نکن. اگر عدد، واحد یا قید را حذف کنی، اطلاعات حذف کرده‌ای.
- سرفصل یا بخش تزئینی و خالی نساز؛ تکرار مطلب را در چند بلوک نگذار.`;
const TYPE_RULES = {
    full: 'نوع خروجی: جزوهٔ کامل و آموزشی. هیچ محتوای آموزشی حذف نشود؛ سرفصل و زیرعنوان اضافه کن و همهٔ تعریف‌ها، مثال‌ها، قیدها، اعداد و اصلاحات مدرس را نگه دار.',
    exam: 'نوع خروجی: جزوهٔ امتحانی و نکته‌محور. تعریف‌ها، مقایسه‌ها، اعداد و نکته‌هایی که خودِ متن بر آن‌ها تأکید کرده را برجسته کن؛ ادعای «احتمال طرح در امتحان» بدون پشتوانهٔ متن نکن و زمینهٔ لازم را حذف نکن.',
    summary: 'نوع خروجی: خلاصهٔ مرور سریع. فشرده کن و تکرار را بردار، اما اعداد، فرمول‌ها، قیدها و تمایزهای مهم را نگه دار. در ابتدا یک بلوک callout با variant="summary" بگذار که بگوید این سند خلاصه است.',
    flashcards: 'نوع خروجی: فلش‌کارت/پرسش‌وپاسخ. برای هر مفهوم قابل پرسش یک بلوک question بساز که پاسخش فقط از متن قابل استخراج باشد. پرسش مبهم یا چندپاسخه نساز.',
    tree: 'نوع خروجی: جزوهٔ ساختاریافته با نمودار درختی. سرفصل‌ها شاخه‌ها هستند و زیر هر شاخه فهرست bullets از مفاهیم همان شاخه بیاید. عمق را کم و برچسب‌ها را کوتاه نگه دار و ترتیب و اصطلاحات متن را حفظ کن.',
};
async function chat(messages, temperature) {
    const { apiKey, baseUrl, model, timeoutMs } = env.ai.openai;
    if (!apiKey)
        throw new Error('کلید OPENAI_API_KEY در سرور تنظیم نشده است.');
    let lastError = null;
    for (let attempt = 0; attempt <= NOTE_GEN_LIMITS.maxProviderRetries; attempt += 1) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
                method: 'POST',
                signal: controller.signal,
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
                body: JSON.stringify({ model, temperature, messages }),
            });
            if (!res.ok) {
                const body = await res.text().catch(() => '');
                /* retry only what can actually succeed on a second try */
                if (res.status === 429 || res.status >= 500) {
                    lastError = new Error(`سرویس هوش مصنوعی خطا داد (کد ${res.status}). ${body.slice(0, 160)}`);
                }
                else {
                    throw new Error(`سرویس هوش مصنوعی درخواست را نپذیرفت (کد ${res.status}). ${body.slice(0, 160)}`);
                }
            }
            else {
                const data = (await res.json());
                const content = data.choices?.[0]?.message?.content?.trim();
                if (!content)
                    throw new Error('پاسخ خالی از سرویس هوش مصنوعی دریافت شد.');
                return content;
            }
        }
        catch (err) {
            if (err.name === 'AbortError') {
                lastError = new Error('پاسخ سرویس هوش مصنوعی بیش از حد طول کشید (Timeout).');
            }
            else if (!lastError || err.message.startsWith('سرویس هوش مصنوعی درخواست را نپذیرفت')) {
                throw err;
            }
            else {
                lastError = err;
            }
        }
        finally {
            clearTimeout(timer);
        }
        await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
    throw lastError instanceof Error ? lastError : new Error('تماس با سرویس هوش مصنوعی ناموفق بود.');
}
/** tolerant JSON extraction: models sometimes wrap JSON in ``` fences or add a
 *  sentence before it — we take the outermost object and nothing else */
export function extractJson(raw) {
    const withoutFence = raw.replace(/```(?:json)?/gi, '');
    const first = withoutFence.indexOf('{');
    const last = withoutFence.lastIndexOf('}');
    if (first < 0 || last <= first)
        throw new Error('پاسخ مدل JSON معتبر نبود.');
    return JSON.parse(withoutFence.slice(first, last + 1));
}
/** One provider call + exactly ONE bounded repair call when the payload breaks
 *  the contract. The repair request repeats the task and carries the concrete
 *  validation errors, so the model can fix its own document. */
async function chatJson(build, parse, temperature) {
    let repairNote = null;
    let lastErrors = [];
    for (let attempt = 0; attempt < 2; attempt += 1) {
        const raw = await chat(build(repairNote), temperature);
        let outcome;
        try {
            outcome = parse(raw);
        }
        catch (err) {
            outcome = { ok: false, errors: [err.message] };
        }
        if (outcome.ok)
            return outcome.value;
        lastErrors = outcome.errors;
        repairNote = lastErrors.slice(0, 6).join('\n');
    }
    throw new Error(`پاسخ مدل با قرارداد ساختاریافتهٔ جزوه سازگار نبود${lastErrors.length ? `: ${lastErrors.slice(0, 3).join('؛ ')}` : ''}`);
}
export async function llmOutline(sourceText, noteType, maxChars = 24_000) {
    const excerpt = sourceText.length > maxChars ? `${sourceText.slice(0, maxChars)}\n…` : sourceText;
    return chatJson((repairNote) => [
        {
            role: 'system',
            content: [
                FIDELITY_RULES,
                LAYOUT_RULES,
                TYPE_RULES[noteType],
                'مرحلهٔ outline: فقط طرح سرفصل‌ها، نه محتوای جزوه؛ هیچ blocks یا متن آموزشی تولید نکن.',
                'قالب دقیق: {"title":"عنوان درس از خود متن","sections":[{"title":"سرفصل","level":1},{"title":"زیرعنوان","level":2}]}',
                'عنوان سند را از واژه‌های خود متن بساز. حداکثر ۲۰ سرفصل، هر عنوان حداکثر ۲۰۰ نویسه، ترتیب متن حفظ شود، level فقط ۱ تا ۳ و بدون پرش.',
                repairNote
                    ? `پاسخ قبلی تو با قرارداد سازگار نبود. خطاها:\n${repairNote}\nهمان درخواست را کامل و فقط با JSON معتبر و مطابق قالب پاسخ بده.`
                    : '',
            ]
                .filter(Boolean)
                .join('\n\n'),
        },
        {
            role: 'user',
            content: [
                'متن درس:',
                '"""',
                excerpt,
                '"""',
                '',
                'خروجی JSON با این شکل: {"title":"عنوان درس از خود متن","sections":[{"title":"سرفصل","level":1}]}',
            ].join('\n'),
        },
    ], (raw) => {
        const parsed = aiOutlineSchema.safeParse(extractJson(raw));
        if (!parsed.success) {
            return {
                ok: false,
                errors: parsed.error.issues.slice(0, 8).map((i) => `${i.path.join('.') || 'outline'}: ${i.message}`),
            };
        }
        const sections = [];
        let previous = 1;
        for (const item of parsed.data.sections) {
            let level = item.level;
            if (level - previous > 1)
                level = (previous + 1);
            previous = level;
            sections.push({ title: item.title.trim(), level });
        }
        if (!sections.length)
            return { ok: false, errors: ['outline.sections: هیچ سرفصلی ندارد'] };
        return { ok: true, value: { title: (parsed.data.title ?? '').trim().slice(0, 200), sections } };
    }, 0.1);
}
/** The chunk prompt: the model returns the finished, formatted document part. */
function buildSectionsMessages(req, repairNote) {
    const outlineText = req.outline.sections.map((s, i) => `${i + 1}. ${'—'.repeat(s.level - 1)} ${s.title}`).join('\n');
    return [
        {
            role: 'system',
            content: [
                FIDELITY_RULES,
                LAYOUT_RULES,
                TYPE_RULES[req.noteType],
                BLOCK_SPEC,
                'این مرحله بخش «محتوا» است: خروجی تو متن کامل و قالب‌بندی‌شدهٔ همین قطعه از درس است، نه طرح و نه پیشنهاد.',
                req.fromSection > 0
                    ? 'این خروجی پس از بخش‌های قبلی افزوده می‌شود؛ مقدمهٔ کلی، مرور بخش‌های قبلی و جمع‌بندی کل سند را دوباره نساز.'
                    : 'هنوز بخشی تولید نشده است؛ مقدمهٔ تزئینی نساز.',
                'قالب دقیق: {"sections":[{"title":"عنوان بخش","level":1,"blocks":[...]}]}',
                repairNote
                    ? `پاسخ قبلی تو با قرارداد سازگار نبود. خطاها:\n${repairNote}\nهمان قطعه را دوباره و کامل بده؛ فقط JSON معتبر با بلوک‌های مجاز و فیلدهای الزامی.`
                    : '',
            ]
                .filter(Boolean)
                .join('\n\n'),
        },
        {
            role: 'user',
            content: [
                `عنوان درس: ${req.outline.title}`,
                'سرفصل‌های تصویب‌شده (همین ساختار را رعایت کن):',
                outlineText || '(بدون سرفصل — خودت از متن بساز)',
                '',
                'این بخش از متن درس را به سند جزوه تبدیل کن (فقط همین بخش):',
                '"""',
                req.sourceText,
                '"""',
                '',
                'خروجی JSON: {"sections":[{"title":"عنوان بخش از سرفصل‌ها","level":1,"blocks":[...]}]}',
                'هر بخش باید با یک heading شروع شود. فقط بلوک‌های مجاز. هیچ جملهٔ علمی خارج از متن نساز.',
            ].join('\n'),
        },
    ];
}
export async function llmSections(req) {
    return chatJson((repairNote) => buildSectionsMessages(req, repairNote), (raw) => {
        const parsed = extractJson(raw);
        const checked = parseAiSections(parsed.sections);
        if (!checked.ok)
            return { ok: false, errors: checked.errors };
        if (!checked.sections.length) {
            return { ok: false, errors: ['sections: هیچ بخش معتبری در خروجی نبود'] };
        }
        return { ok: true, value: checked.sections };
    }, 0.2);
}
