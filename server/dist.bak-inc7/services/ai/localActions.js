/* ════════════════════════════════════════════════════════════════════════
   LOCAL EDITOR ACTIONS — deterministic Persian text operations.

   These actions run entirely on the server, without an LLM. They are
   deliberately EXTRACTIVE wherever the prompt asks for new prose:

     · summary / key points / exam points  → select sentences from the text
     · questions / flashcards              → cloze/term questions from the text
     · table                               → only an existing table / definitions
     · structure                           → reuses the note structurer
     · professionalize / simplify          → normalize + shorten sentences only

   No action invents a fact. «ادامه بده» is the one exception it cannot
   honestly serve, so it stays unavailable and says why.
   ════════════════════════════════════════════════════════════════════════ */
import { AIUnavailableError } from './types.js';
import { normalizePersianText } from './localProvider.js';
import { analyzeSource, splitSentences } from './notes/source.js';
import { asDefinition, asQuestionTarget, isBulletLine, tableOf, } from './notes/structure.js';
import { buildLocalDraft } from './notes/localGenerator.js';
const STOPWORDS = new Set(('و در به از که این آن را با برای است هستند بود بودند باشد باشند شد شدند شود شوند ' +
    'کرد کردند کند کنند می‌شود می‌شوند می‌کند می‌کنند می‌دهد می‌دهند دارد دارند داشت داشتند ' +
    'یا اما اگر چون زیرا پس نیز هم همچنین هر همه بعضی برخی یک دو سه چهار پنج شش هفت هشت نه ده ' +
    'تا بر روی زیر بین هنگام زمان مورد طریق وسیله طور گونه صورت دلیل نتیجه ادامه بخش فصل مطلب ' +
    'نکته متن بالا پایین قبل بعد اول آخر دیگر بسیار خیلی بیشتر کمتر باید نباید می‌توان می‌تواند ' +
    'می‌توانند ممکن لازم اصلی کلی جدید قدیم خوب بد بزرگ کوچک مهم کند کرد کرده باشد بوده ' +
    'شده شدن کردم کردی کردیم کردید کردند می‌کنم می‌کنی می‌کنیم می‌کنید ' +
    'من تو او ما شما آنها ایشان خود خویش همین همان چنین چنان چه کدام کجا کی چگونه چرا ' +
    'اگرچه هرچند بنابراین همچنین علاوه همچنین سپس آنگاه وقتی زمانی ')
    .split(/\s+/)
    .map((w) => w.replace(/\u200c/g, ''))
    .filter(Boolean));
const EXAM_MARKERS = /(امتحان|آزمون|تست|کنکور|نکتهٔ مهم|نکته مهم|مهم است|مهم‌ترین|توجه|دقت کنید|اشتباه رایج|اشتباه نکنید|حتماً حفظ|تعریف|علت|اثر|تفاوت|انواع|مراحل|ویژگی|نقش|وظیفه)/u;
/* Labels such as «نکته امتحانی» describe the text, not a concept the reader
   should be quizzed on. */
const META_TERMS = new Set(('نکته امتحانی مثال توجه هشدار دقت فصل بخش مبحث درس سوال سؤال پرسش پاسخ جواب ' +
    'خلاصه هدف منبع تمرین فهرست مهم کلیدی متن بالا پایین')
    .split(/\s+/)
    .map((w) => w.replace(/\u200c/g, ''))
    .filter(Boolean));
const VERB_FORMS = new Set(('میفرستد میفرستند میکند میکنند میشود میشوند میدهد میدهند میگیرد میگیرند ' +
    'میرود میروند میگوید میگویند میآید میآیند میماند میمانند میخواهد میخواهند ' +
    'میداند میدانند میبیند میبینند میخواند میخوانند مینویسد مینویسند میسازد میسازند ' +
    'فرستد فرستند کند کنند شود شوند دهد دهند گیرد گیرند رود روند گوید گویند ' +
    'آید آیند ماند مانند خواهد خواهند داند دانند بیند بینند خواند خوانند نویسد نویسند سازد سازند')
    .split(/\s+/)
    .map((w) => w.replace(/\u200c/g, ''))
    .filter(Boolean));
function wordsOf(text) {
    return (text.match(/[\u0600-\u06FF\u200c]+|[A-Za-z][A-Za-z0-9+\-_.%]{2,}|\d+(?:[.,٫/]\d+)*%?/gu) ?? []);
}
function termKey(word) {
    return word.toLowerCase().replace(/\u200c/g, '');
}
function isUsableTerm(word) {
    const key = termKey(word);
    if (!key || key.length < 2)
        return false;
    if (STOPWORDS.has(key) || META_TERMS.has(key) || VERB_FORMS.has(key))
        return false;
    if (/^(?:می|نمی)/u.test(key))
        return false;
    return true;
}
function contentWords(text) {
    return wordsOf(text)
        .map((w) => w.toLowerCase())
        .filter(isUsableTerm);
}
function sentenceList(text) {
    return splitSentences(text)
        .map((s) => s.text.replace(/\s+/g, ' ').trim())
        .filter((s) => s.length >= 12);
}
function highValue(sentence) {
    return EXAM_MARKERS.test(sentence) || /[0-9۰-۹٠-٩]/.test(sentence);
}
function tidySentence(sentence) {
    const t = sentence.replace(/\s+/g, ' ').trim();
    if (!t)
        return '';
    return /[.؟!…:;]$/u.test(t) ? t : `${t}.`;
}
/** frequency + position + exam-marker score, then restore source order */
function selectSentences(text, ratio, min, max, onlyHighValue = false) {
    const all = sentenceList(text);
    if (!all.length)
        return [];
    const pool = onlyHighValue ? all.filter(highValue) : all;
    if (!pool.length)
        return all.slice(0, min);
    if (pool.length <= min)
        return pool;
    const freq = new Map();
    for (const sentence of all) {
        for (const word of contentWords(sentence))
            freq.set(word, (freq.get(word) ?? 0) + 1);
    }
    const maxFreq = Math.max(1, ...freq.values());
    const ranked = pool.map((sentence, index) => {
        const words = contentWords(sentence);
        const density = words.reduce((sum, word) => sum + (freq.get(word) ?? 0) / maxFreq, 0) /
            Math.max(1, Math.sqrt(words.length));
        const position = index < 2 ? 0.15 : 0;
        const marker = highValue(sentence) ? 0.12 : 0;
        return { sentence, index, score: density + position + marker };
    });
    const target = Math.min(max, Math.max(min, Math.ceil(pool.length * ratio)));
    return ranked
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .slice(0, target)
        .sort((a, b) => a.index - b.index)
        .map((item) => item.sentence);
}
function answerTermOf(sentence) {
    const definition = asDefinition(sentence);
    if (definition)
        return definition.term;
    const target = asQuestionTarget(sentence);
    if (target)
        return target;
    const latin = sentence.match(/[A-Za-z][A-Za-z0-9+\-_.%]{2,}/u);
    if (latin)
        return latin[0];
    const number = sentence.match(/[۰-۹٠-٩0-9]+(?:[.,٫/][۰-۹٠-٩0-9]+)*%?/u);
    if (number)
        return number[0];
    const candidates = contentWords(sentence)
        .filter((w) => w.length >= 4)
        .sort((a, b) => b.length - a.length);
    return candidates[0] ?? null;
}
function clozeOf(sentence, term) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(escaped, 'u').test(sentence)) {
        return sentence.replace(new RegExp(escaped, 'u'), 'ـــــ');
    }
    return sentence;
}
function bulletList(items) {
    return items.map((item) => `- ${tidySentence(item).replace(/[.؛،,]$/u, '')}`).join('\n');
}
function paragraphsAsText(text) {
    return text
        .split(/\n{2,}/)
        .map((p) => p.replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join('\n\n');
}
function professionalize(text) {
    let out = normalizePersianText(text).output;
    out = out
        .replace(/\s*می\s+باشد\s*/gu, ' است ')
        .replace(/\s*می‌باشد\s*/gu, ' است ')
        .replace(/\s*به منظور\s+/gu, ' برای ')
        .replace(/\s*در جهت\s+/gu, ' برای ')
        .replace(/\s*به جهت\s+/gu, ' برای ')
        .replace(/\s*همانطور که\s+/gu, ' همان‌طور که ')
        .replace(/\s*بطور\s+/gu, ' به‌طور ');
    return paragraphsAsText(out
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n'));
}
function simplify(text) {
    const normalized = normalizePersianText(text).output;
    const lines = normalized.split('\n');
    const out = [];
    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) {
            out.push('');
            continue;
        }
        if (/^(?:#{1,4}\s|[-*•]|[۰-۹\d]{1,2}[).\-ـ]\s)/u.test(line)) {
            out.push(line);
            continue;
        }
        const sentences = splitSentences(line).map((s) => s.text.trim()).filter(Boolean);
        const simplified = [];
        for (const sentence of sentences) {
            let current = sentence
                .replace(/\s*به منظور\s+/gu, ' برای ')
                .replace(/\s*در نتیجه\s+/gu, ' پس ')
                .replace(/\s*بنابراین\s+/gu, ' پس ')
                .replace(/\s*همچنین\s+/gu, ' هم ')
                .replace(/\s*می‌باشد\s*/gu, ' است ')
                .replace(/\s+و\s+/gu, ' و ');
            const wordCount = wordsOf(current).length;
            if (wordCount > 38) {
                const parts = current.split(/\s+(و|اما|زیرا)\s+/u);
                if (parts.length >= 3) {
                    current = parts
                        .reduce((acc, part, index) => {
                        if (index % 2 === 0) {
                            const connector = index > 0 ? parts[index - 1] : '';
                            acc.push(`${connector ? `${connector} ` : ''}${part}`.trim());
                        }
                        return acc;
                    }, [])
                        .filter(Boolean)
                        .map(tidySentence)
                        .join(' ');
                }
            }
            simplified.push(tidySentence(current));
        }
        out.push(simplified.join(' '));
    }
    return paragraphsAsText(out.join('\n'));
}
function markdownTable(header, rows) {
    const clean = (cell) => cell.replace(/\|/g, '／').replace(/\s+/g, ' ').trim();
    return [
        `| ${header.map(clean).join(' | ')} |`,
        `| ${header.map(() => '---').join(' | ')} |`,
        ...rows.map((row) => `| ${row.map(clean).join(' | ')} |`),
    ].join('\n');
}
function tableOutput(text) {
    const existing = tableOf(text);
    if (existing) {
        return {
            output: markdownTable(existing.header, existing.rows),
            detail: 'جدول موجود در متن به قالب جدول قابل‌ویرایش تبدیل شد.',
        };
    }
    const definitions = sentenceList(text)
        .map((sentence) => asDefinition(sentence))
        .filter((value) => Boolean(value))
        .slice(0, 15);
    if (definitions.length >= 2) {
        return {
            output: markdownTable(['اصطلاح', 'توضیح'], definitions.map((d) => [d.term, d.body])),
            detail: `${definitions.length} تعریف از خود متن به جدول دوستونی تبدیل شد.`,
        };
    }
    const rows = [];
    for (const line of text.split('\n')) {
        if (!isBulletLine(line))
            continue;
        const item = line.replace(/^\s*(?:[-*•▪◦]|[۰-۹\d]{1,2}[).\-ـ])\s+/u, '').trim();
        const pair = item.match(/^(.{2,60}?)\s*(?:[:：]|—|–|\s-\s)\s*(.{2,})$/u);
        if (pair)
            rows.push([pair[1].trim(), pair[2].trim()]);
    }
    if (rows.length >= 2) {
        return {
            output: markdownTable(['مورد', 'توضیح'], rows.slice(0, 15)),
            detail: `${rows.length} مورد از فهرست متن به جدول دوستونی تبدیل شد.`,
        };
    }
    return null;
}
function draftToEditorText(sections, skipDerivedTitle = false) {
    const lines = [];
    for (const section of sections) {
        const heading = section.blocks.find((b) => b.kind === 'heading');
        const title = heading && heading.kind === 'heading' ? heading.text : section.title;
        const skipTitle = skipDerivedTitle && sections.length === 1 && title.endsWith('…');
        if (title && !skipTitle) {
            lines.push(`${'#'.repeat(Math.min(3, Math.max(1, section.level)))} ${title}`, '');
        }
        for (const block of section.blocks) {
            if (block.kind === 'heading') {
                if (block.text !== title && !skipTitle) {
                    lines.push(`${'#'.repeat(Math.min(3, Math.max(1, block.level)))} ${block.text}`, '');
                }
                continue;
            }
            lines.push(...blockToEditorLines(block));
        }
    }
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
function blockToEditorLines(block) {
    switch (block.kind) {
        case 'paragraph':
            return [block.text, ''];
        case 'bullets':
        case 'numbers':
            return [...block.items.map((item) => `- ${item}`), ''];
        case 'keyterm':
            return [`- ${block.term}: ${block.text}`, ''];
        case 'callout':
            return [`> ${block.title ? `${block.title}: ` : ''}${block.text}`, ''];
        case 'example':
            return [`مثال: ${block.text}`, ''];
        case 'table':
            return [markdownTable(block.header, block.rows), ''];
        case 'question':
            return [`س: ${block.question}`, `ج: ${block.answer}`, ''];
        case 'formula':
            return [`$$ ${block.latex} $$`, ''];
        default:
            return [];
    }
}
export function runLocalAction(ctx) {
    const text = ctx.text.trim();
    if (!text) {
        throw new AIUnavailableError('متنی برای پردازش انتخاب نشده است.');
    }
    switch (ctx.action) {
        case 'proofread': {
            const { output, changes } = normalizePersianText(text);
            return {
                output,
                detail: changes > 0
                    ? `${changes} اصلاح نگارشی اعمال شد (نیم‌فاصله، فاصله‌گذاری، حروف و افعال محاوره‌ای).`
                    : 'مشکل نگارشی قابل اصلاح خودکار پیدا نشد — متن سالم است.',
            };
        }
        case 'professionalize': {
            const output = professionalize(text);
            return {
                output,
                detail: 'متن با موتور محلی یکدست و رسمی‌تر شد؛ جمله یا نکتهٔ تازه‌ای اضافه نشد.',
            };
        }
        case 'summarize': {
            const picked = selectSentences(text, 0.28, 2, 8);
            if (!picked.length) {
                return { output: text, detail: 'متن برای خلاصه‌سازی کوتاه‌تر از آن بود که جمله‌ای انتخاب شود.' };
            }
            return {
                output: picked.map(tidySentence).join(' '),
                detail: `خلاصهٔ استخراجی از ${picked.length} جملهٔ کلیدی خودِ متن ساخته شد؛ جملهٔ تازه‌ای اضافه نشد.`,
            };
        }
        case 'simplify': {
            const output = simplify(text);
            return {
                output: output || text,
                detail: 'جمله‌های بلند کوتاه‌تر و ساختار متن ساده‌تر شد؛ اصطلاحات علمی و محتوا تغییر نکرد.',
            };
        }
        case 'key_points': {
            const picked = selectSentences(text, 0.34, 3, 10);
            return {
                output: bulletList(picked.length ? picked : sentenceList(text).slice(0, 3)),
                detail: `${picked.length || Math.min(3, sentenceList(text).length)} نکتهٔ کلیدی از خود متن انتخاب شد.`,
            };
        }
        case 'exam_points': {
            const picked = selectSentences(text, 0.4, 3, 10, true);
            const items = picked.length ? picked : selectSentences(text, 0.34, 3, 10);
            return {
                output: bulletList(items),
                detail: `${items.length} نکتهٔ امتحانی/کلیدی از جمله‌های خود متن انتخاب شد.`,
            };
        }
        case 'questions': {
            const source = selectSentences(text, 0.5, 3, 8, true);
            const pool = source.length ? source : selectSentences(text, 0.5, 3, 8);
            const seen = new Set();
            const lines = [];
            for (const sentence of pool) {
                const term = answerTermOf(sentence);
                if (!term)
                    continue;
                const key = term.trim();
                if (seen.has(key))
                    continue;
                seen.add(key);
                lines.push(`س: جای خالی را پر کنید: ${clozeOf(tidySentence(sentence), term)}`, `ج: ${term}`, '');
            }
            if (!lines.length) {
                return {
                    output: 'از جمله‌های این متن پرسش جای‌خالی قابل‌اتکایی ساخته نشد. متن باید شامل تعریف یا جملهٔ دارای اصطلاح/عدد باشد.',
                    detail: 'پرسشی ساخته نشد؛ متن ساختار پرسش‌پذیر نداشت.',
                };
            }
            return {
                output: lines.join('\n').trim(),
                detail: `${seen.size} پرسش جای‌خالی از جمله‌های خود متن ساخته شد.`,
            };
        }
        case 'flashcards': {
            const seen = new Set();
            const lines = [];
            for (const sentence of sentenceList(text)) {
                const definition = asDefinition(sentence);
                if (definition) {
                    if (seen.has(definition.term))
                        continue;
                    seen.add(definition.term);
                    lines.push(`${definition.term} ::: ${definition.body}`);
                    continue;
                }
                const target = asQuestionTarget(sentence);
                if (target) {
                    if (seen.has(target))
                        continue;
                    seen.add(target);
                    lines.push(`${target} ::: ${sentence}`);
                    continue;
                }
                const term = answerTermOf(sentence);
                if (!term || seen.has(term))
                    continue;
                seen.add(term);
                lines.push(`${term} ::: ${sentence}`);
                if (seen.size >= 10)
                    break;
            }
            if (!lines.length) {
                return {
                    output: 'از این متن فلش‌کارت قابل‌اتکایی ساخته نشد. متن باید شامل تعریف یا جملهٔ «X است که …» باشد.',
                    detail: 'فلش‌کارتی ساخته نشد؛ متن تعریف یا جملهٔ پرسش‌پذیر نداشت.',
                };
            }
            return {
                output: lines.join('\n'),
                detail: `${lines.length} فلش‌کارت از تعریف‌ها و جمله‌های خود متن ساخته شد.`,
            };
        }
        case 'table': {
            const table = tableOutput(text);
            if (table)
                return table;
            return {
                output: 'این متن ساختار جدولی ندارد. برای ساخت جدول، متن باید شامل جدول، تعریف‌ها یا فهرست‌های دوبه‌دو باشد.',
                detail: 'جدولی ساخته نشد؛ متن ساختار جدولی نداشت.',
            };
        }
        case 'structure': {
            const model = analyzeSource(text);
            const draft = buildLocalDraft(model, 'full', ctx.note?.title);
            const output = draftToEditorText(draft.sections, true) || normalizePersianText(text).output;
            return {
                output,
                detail: 'عنوان‌ها، تعریف‌ها و فهرست‌های متن با موتور ساختاری داخلی مرتب شد؛ جمله‌ای بازنویسی یا اضافه نشد.',
            };
        }
        case 'continue':
            throw new AIUnavailableError('«ادامه بده» نیاز به تولید محتوای تازه دارد و با موتور محلی انجام نمی‌شود؛ برای این عمل یک مدل زبانی لازم است.');
        default:
            throw new AIUnavailableError('این عملیات با موتور محلی انجام نمی‌شود.');
    }
}
