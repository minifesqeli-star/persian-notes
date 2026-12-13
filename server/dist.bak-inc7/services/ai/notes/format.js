/* ════════════════════════════════════════════════════════════════════════
   DRAFT ⇄ EDITABLE TEXT.

   «ویرایش پیش‌نویس» must not require a second editor. The draft is exposed
   as a small, documented text format that maps 1:1 onto the IR; the user
   edits text, the server parses it back into the SAME validated IR and
   re-runs QA. Nothing about the document schema is duplicated here.

   Format (RTL friendly, one block per line):
     # سرفصل            ## زیرعنوان        ### زیرزیرعنوان
     متن پاراگراف
     - آیتم فهرست
     1) آیتم شماره‌دار
     > نکته: …          > نکته امتحانی: …   > توجه: …   > خلاصه: …   > تعریف: …
     :: اصطلاح :: توضیح
     مثال: …
     | ستون | ستون |
     پرسش: …   /   پاسخ: …
     $$ latex $$
   ════════════════════════════════════════════════════════════════════════ */
import { stripMarkup } from './structure.js';
const CALLOUT_PREFIX = [
    [/^>\s*نکته\s*امتحانی\s*[:：]\s*/u, 'exam'],
    [/^>\s*توجه\s*[:：]\s*/u, 'warning'],
    [/^>\s*هشدار\s*[:：]\s*/u, 'warning'],
    [/^>\s*خلاصه\s*[:：]\s*/u, 'summary'],
    [/^>\s*تعریف\s*[:：]\s*/u, 'definition'],
    [/^>\s*نکته\s*مهم\s*[:：]\s*/u, 'important'],
    [/^>\s*نکته\s*[:：]\s*/u, 'important'],
];
function calloutLine(block) {
    const label = {
        exam: 'نکته امتحانی',
        warning: 'توجه',
        summary: 'خلاصه',
        definition: 'تعریف',
        important: 'نکته',
    };
    return `> ${label[block.variant]}: ${block.text}`;
}
export function draftToText(sections) {
    const lines = [];
    for (const section of sections) {
        const heading = section.blocks.find((b) => b.kind === 'heading');
        const title = heading && heading.kind === 'heading' ? heading.text : section.title;
        lines.push(`${'#'.repeat(Math.min(3, Math.max(1, section.level)))} ${title}`, '');
        for (const block of section.blocks) {
            switch (block.kind) {
                case 'heading':
                    if (block.text === title)
                        break;
                    lines.push(`${'#'.repeat(Math.min(3, Math.max(1, block.level)))} ${block.text}`, '');
                    break;
                case 'paragraph':
                    lines.push(block.text, '');
                    break;
                case 'bullets':
                    for (const item of block.items)
                        lines.push(`- ${item}`);
                    lines.push('');
                    break;
                case 'numbers':
                    for (const item of block.items)
                        lines.push(`1) ${item}`);
                    lines.push('');
                    break;
                case 'keyterm':
                    lines.push(`:: ${block.term} :: ${block.text}`, '');
                    break;
                case 'callout':
                    lines.push(calloutLine(block), '');
                    break;
                case 'example':
                    lines.push(`مثال: ${block.text}`, '');
                    break;
                case 'table':
                    lines.push(`| ${block.header.join(' | ')} |`);
                    for (const row of block.rows)
                        lines.push(`| ${row.join(' | ')} |`);
                    lines.push('');
                    break;
                case 'question':
                    lines.push(`پرسش: ${block.question}`, `پاسخ: ${block.answer}`, '');
                    break;
                case 'formula':
                    lines.push(`$$ ${block.latex} $$`, '');
                    break;
                default:
                    break;
            }
        }
    }
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
/** text → IR sections. Unknown lines become paragraphs (never dropped), so a
 *  typo in the draft editor can never silently erase a passage. */
export function textToSections(text) {
    const sections = [];
    let blocks = [];
    let title = '';
    let level = 1;
    const flush = () => {
        if (!blocks.length && !title)
            return;
        const sectionTitle = title || firstWords(blocks);
        const withHeading = blocks[0]?.kind === 'heading' ? blocks : [{ kind: 'heading', level, text: sectionTitle }, ...blocks];
        sections.push({
            id: `s${sections.length + 1}`,
            title: sectionTitle,
            level,
            blocks: withHeading,
            sourceSpan: null,
        });
        blocks = [];
        title = '';
    };
    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    let pendingQuestion = null;
    for (const rawLine of lines) {
        const line = rawLine.replace(/\s+$/u, '');
        const trimmed = line.trim();
        if (!trimmed) {
            pendingQuestion = null;
            continue;
        }
        const heading = trimmed.match(/^(#{1,3})\s+(.*)$/);
        if (heading) {
            const headingLevel = Math.min(3, heading[1].length);
            if (blocks.length || title)
                flush();
            title = heading[2].trim();
            level = headingLevel;
            continue;
        }
        const question = trimmed.match(/^(?:پرسش|سوال|سؤال)\s*[:：]\s*(.+)$/u);
        if (question) {
            pendingQuestion = question[1].trim();
            continue;
        }
        const answer = trimmed.match(/^(?:پاسخ|جواب)\s*[:：]\s*(.*)$/u);
        if (answer && pendingQuestion) {
            const answerText = answer[1].trim();
            if (answerText)
                blocks.push({ kind: 'question', question: pendingQuestion, answer: answerText });
            pendingQuestion = null;
            continue;
        }
        if (pendingQuestion) {
            blocks.push({ kind: 'question', question: pendingQuestion, answer: trimmed });
            pendingQuestion = null;
            continue;
        }
        const callout = CALLOUT_PREFIX.find(([re]) => re.test(trimmed));
        if (callout) {
            const body = trimmed.replace(callout[0], '').trim();
            if (body)
                blocks.push({ kind: 'callout', variant: callout[1], text: body });
            continue;
        }
        const keyterm = trimmed.match(/^::\s*(.+?)\s*::\s*(.+)$/);
        if (keyterm) {
            blocks.push({ kind: 'keyterm', term: keyterm[1].trim(), text: keyterm[2].trim() });
            continue;
        }
        if (/^مثال\s*[:：]/u.test(trimmed)) {
            blocks.push({ kind: 'example', text: trimmed.replace(/^مثال\s*[:：]\s*/u, '') });
            continue;
        }
        if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
            const cells = trimmed.slice(1, -1).split('|').map((c) => c.trim());
            const last = blocks[blocks.length - 1];
            if (last && last.kind === 'table' && cells.length === last.header.length)
                last.rows.push(cells);
            else
                blocks.push({ kind: 'table', header: cells, rows: [] });
            continue;
        }
        const formula = trimmed.match(/^\$\$\s*(.+?)\s*\$\$$/);
        if (formula) {
            blocks.push({ kind: 'formula', latex: formula[1] });
            continue;
        }
        const bullet = trimmed.match(/^[-*•]\s+(.+)$/u);
        if (bullet) {
            const last = blocks[blocks.length - 1];
            if (last && last.kind === 'bullets')
                last.items.push(bullet[1].trim());
            else
                blocks.push({ kind: 'bullets', items: [bullet[1].trim()] });
            continue;
        }
        const numbered = trimmed.match(/^[۰-۹\d]{1,2}[).\-ـ]\s+(.+)$/u);
        if (numbered) {
            const last = blocks[blocks.length - 1];
            if (last && last.kind === 'numbers')
                last.items.push(numbered[1].trim());
            else
                blocks.push({ kind: 'numbers', items: [numbered[1].trim()] });
            continue;
        }
        /* consecutive plain lines join one paragraph (a wrapped sentence) */
        const last = blocks[blocks.length - 1];
        if (last && last.kind === 'paragraph')
            last.text = `${last.text} ${stripMarkup(trimmed)}`.trim();
        else
            blocks.push({ kind: 'paragraph', text: stripMarkup(trimmed) });
    }
    flush();
    /* a table with a header but no rows is not a table */
    for (const section of sections) {
        section.blocks = section.blocks.map((b) => b.kind === 'table' && b.rows.length === 0 ? { kind: 'bullets', items: [b.header.join(' — ')] } : b);
    }
    return sections;
}
function firstWords(blocks) {
    const first = blocks.find((b) => b.kind === 'paragraph' || b.kind === 'keyterm' || b.kind === 'callout');
    const text = first?.kind === 'paragraph' ? first.text : first?.kind === 'keyterm' ? first.term : first?.kind === 'callout' ? first.text : '';
    const words = text.split(/\s+/).filter(Boolean).slice(0, 6).join(' ');
    return words || 'بخش بدون عنوان';
}
