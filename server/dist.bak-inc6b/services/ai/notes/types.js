/* ════════════════════════════════════════════════════════════════════════
   AI NOTE GENERATOR — shared types.

   The generated note is described in a small, VALIDATED intermediate
   representation (IR) that only knows the block kinds the editor can
   actually render. Nothing here is HTML: the client previews the IR through
   the TipTap JSON projection (one schema, one renderer) and the commit step
   turns the SAME IR into canonical TipTap nodes.

   STRICT SOURCE FIDELITY is expressed by the fact that every string in the
   IR is either (a) a verbatim slice of the supplied lesson text, or
   (b) a structural label from STRUCTURAL_LABELS below (headings, table
   headers, …). The pipeline never manufactures scientific content.
   ════════════════════════════════════════════════════════════════════════ */
export const NOTE_TYPES = [
    {
        id: 'full',
        label: 'جزوه کامل و آموزشی',
        description: 'همهٔ محتوای آموزشی متن، با سرفصل و زیرعنوان و تعریف‌ها و مثال‌ها — بدون خلاصه‌سازی.',
    },
    {
        id: 'exam',
        label: 'جزوه امتحانی و نکته‌محور',
        description: 'تعریف‌ها، اعداد، مقایسه‌ها و نکته‌هایی که خودِ متن روی آن‌ها تأکید کرده است.',
    },
    {
        id: 'summary',
        label: 'خلاصه مرور سریع',
        description: 'فشرده‌ترین شکل همان محتوا، با حفظ اعداد، تعریف‌ها و قیدهای مهم.',
    },
    {
        id: 'flashcards',
        label: 'فلش‌کارت و پرسش‌وپاسخ',
        description: 'پرسش‌هایی که فقط با همین متن پاسخ داده می‌شوند، همراه پاسخ خودِ متن.',
    },
    {
        id: 'tree',
        label: 'جزوه ساختاریافته با نمودار درختی',
        description: 'همان مطالب در قالب درخت موضوعی: ریشه، شاخه‌ها و زیرشاخه‌ها.',
    },
];
export const NOTE_TYPE_IDS = NOTE_TYPES.map((t) => t.id);
export function isNoteType(v) {
    return typeof v === 'string' && NOTE_TYPE_IDS.includes(v);
}
export function publicDraft(d) {
    return {
        id: d.id,
        noteType: d.noteType,
        title: d.title,
        sections: d.sections.map((s) => ({ ...s, sourceSpan: null })),
        warnings: d.warnings,
        provider: d.provider,
        partial: d.partial,
        progress: d.progress,
        edited: d.edited,
        ...(d.committedNoteId ? { committedNoteId: d.committedNoteId } : {}),
    };
}
/** structural labels the pipeline may add — never scientific content */
export const STRUCTURAL_LABELS = {
    tableHeaderTerm: 'موضوع',
    tableHeaderDetail: 'توضیح',
    exampleTitle: 'مثال',
    treeRoot: 'ساختار موضوع',
    summaryNote: 'این سند خلاصهٔ متن ورودی است و همهٔ جزئیات متن اصلی را ندارد.',
    emptyInput: 'متنی برای ساخت جزوه وارد نشده است.',
};
/** hard limits (also enforced by the route schema) */
export const NOTE_GEN_LIMITS = {
    /** characters of lesson text accepted in one request */
    maxInputChars: 60_000,
    /** a single chunk handed to a model / the local structurer */
    chunkChars: 9_000,
    /** sections per document */
    maxSections: 60,
    /** blocks per section */
    maxBlocksPerSection: 80,
    /** retries for one provider call */
    maxProviderRetries: 2,
    /** how long a generated draft stays committable */
    draftTtlMs: 2 * 60 * 60 * 1000,
};
