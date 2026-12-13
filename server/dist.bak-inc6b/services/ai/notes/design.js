/* ════════════════════════════════════════════════════════════════════════
   NOTE DESIGN — the per-note design payload stored inside content.noteDesign.

   This is an ADDITIVE extension of the shape the editor already persists
   (`border` + `eduBlocks`). Typography lives beside them; nothing here is a
   second theme engine — the client turns these values into scoped CSS and the
   editor/print/export paths keep using their existing border + edu-block
   renderers.

   The server sanitises the payload before it reaches a note (colors are
   restricted to hex tokens, fonts to known-safe family names, numbers to
   bounded ranges) so a client can never inject CSS/HTML through design
   attributes or store an unbounded object.
   ════════════════════════════════════════════════════════════════════════ */
export const NOTE_DESIGN_LIMITS = {
    maxJsonChars: 32_000,
    fontFamily: /^[A-Za-z][A-Za-z0-9 -]{0,59}$/,
    color: /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/,
    preset: /^[a-z0-9-]{1,40}$/,
};
export const EDU_FAMILIES = [
    'definition', 'important', 'exam', 'warning', 'summary', 'question',
    'example', 'keyterm', 'formula', 'highlight', 'reference', 'footnote',
    'truefalse', 'mcq',
];
const BORDER_STYLES = ['classic', 'double', 'ornate', 'minimal', 'none'];
const BORDER_PATTERNS = ['solid', 'dashed', 'dotted'];
export const DEFAULT_NOTE_TYPOGRAPHY = {
    accentColor: '#1e3a5f',
    headingColor: '#1e3a5f',
    textColor: '#1f2937',
    mutedColor: '#6b7280',
    fontFamily: 'Vazirmatn',
    fontSize: 16,
    lineHeight: 1.95,
    paragraphSpacing: 10,
    headingSpacing: 10,
    density: 'balanced',
    h1Scale: 1.55,
    h2Scale: 1.3,
    h3Scale: 1.12,
};
function numberIn(v, min, max, fallback) {
    const n = typeof v === 'number' ? v : Number(v);
    if (!Number.isFinite(n))
        return fallback;
    return Math.min(max, Math.max(min, n));
}
function colorIn(v, fallback) {
    return typeof v === 'string' && NOTE_DESIGN_LIMITS.color.test(v.trim()) ? v.trim().toLowerCase() : fallback;
}
function enumIn(v, allowed, fallback) {
    return typeof v === 'string' && allowed.includes(v) ? v : fallback;
}
function stringIn(v, max, fallback = '') {
    return typeof v === 'string' ? v.trim().slice(0, max) : fallback;
}
function familyRecord(v, kind) {
    const out = {};
    if (!v || typeof v !== 'object' || Array.isArray(v))
        return out;
    for (const [key, value] of Object.entries(v)) {
        if (!EDU_FAMILIES.includes(key))
            continue;
        if (kind === 'boolean') {
            if (typeof value === 'boolean')
                out[key] = value;
        }
        else if (typeof value === 'string' && NOTE_DESIGN_LIMITS.color.test(value)) {
            out[key] = value.toLowerCase();
        }
    }
    return out;
}
/** validates/limits every supported field; unknown fields are dropped */
export function sanitizeNoteDesign(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input))
        return null;
    if (JSON.stringify(input).length > NOTE_DESIGN_LIMITS.maxJsonChars)
        return null;
    const raw = input;
    const out = {};
    if (typeof raw.preset === 'string' && NOTE_DESIGN_LIMITS.preset.test(raw.preset))
        out.preset = raw.preset;
    if (raw.border && typeof raw.border === 'object' && !Array.isArray(raw.border)) {
        const b = raw.border;
        const border = {};
        if (typeof b.enabled === 'boolean')
            border.enabled = b.enabled;
        if (b.style !== undefined)
            border.style = enumIn(b.style, BORDER_STYLES, 'classic');
        if (b.primaryColor !== undefined)
            border.primaryColor = colorIn(b.primaryColor, '#1e3a5f');
        if (b.secondaryColor !== undefined)
            border.secondaryColor = colorIn(b.secondaryColor, '#c5a24d');
        if (b.fillColor !== undefined)
            border.fillColor = colorIn(b.fillColor, '#b8d8e8');
        if (b.thickness !== undefined)
            border.thickness = numberIn(b.thickness, 0.5, 3, 1);
        for (const key of ['cornerDecoration', 'showHeader', 'showFooter', 'showPageNumbers']) {
            if (typeof b[key] === 'boolean')
                border[key] = b[key];
        }
        if (b.sideLabel !== undefined)
            border.sideLabel = stringIn(b.sideLabel, 120);
        if (b.headerLabel !== undefined)
            border.headerLabel = stringIn(b.headerLabel, 120);
        if (Object.keys(border).length)
            out.border = border;
    }
    if (raw.eduBlocks && typeof raw.eduBlocks === 'object' && !Array.isArray(raw.eduBlocks)) {
        const e = raw.eduBlocks;
        const edu = {};
        if (e.base !== undefined)
            edu.base = enumIn(e.base, ['minimal', 'tinted', 'strong'], 'minimal');
        if (e.borderColor !== undefined)
            edu.borderColor = e.borderColor === '' ? '' : colorIn(e.borderColor, '');
        if (e.borderWidth !== undefined)
            edu.borderWidth = numberIn(e.borderWidth, 0, 6, 1.5);
        if (e.borderStyle !== undefined)
            edu.borderStyle = enumIn(e.borderStyle, BORDER_PATTERNS, 'solid');
        if (e.radius !== undefined)
            edu.radius = numberIn(e.radius, 0, 40, 4);
        if (e.padding !== undefined)
            edu.padding = numberIn(e.padding, 0, 40, 0);
        if (e.shadow !== undefined)
            edu.shadow = enumIn(e.shadow, ['none', 'soft', 'raised'], 'none');
        if (e.accentBar !== undefined)
            edu.accentBar = enumIn(e.accentBar, ['none', 'start', 'end'], 'start');
        if (e.titleBar !== undefined)
            edu.titleBar = enumIn(e.titleBar, ['none', 'soft', 'full'], 'none');
        if (e.titleWeight !== undefined)
            edu.titleWeight = numberIn(e.titleWeight, 300, 900, 700);
        if (e.titleSize !== undefined)
            edu.titleSize = numberIn(e.titleSize, 50, 200, 100);
        if (typeof e.iconsVisible === 'boolean')
            edu.iconsVisible = e.iconsVisible;
        if (e.tint !== undefined)
            edu.tint = enumIn(e.tint, ['none', 'soft', 'strong'], 'none');
        if (e.fillColors !== undefined)
            edu.fillColors = familyRecord(e.fillColors, 'color');
        if (e.titleColors !== undefined)
            edu.titleColors = familyRecord(e.titleColors, 'color');
        if (e.accentColors !== undefined)
            edu.accentColors = familyRecord(e.accentColors, 'color');
        if (e.hideIcons !== undefined)
            edu.hideIcons = familyRecord(e.hideIcons, 'boolean');
        if (Object.keys(edu).length)
            out.eduBlocks = edu;
    }
    if (raw.typography && typeof raw.typography === 'object' && !Array.isArray(raw.typography)) {
        const t = raw.typography;
        const d = DEFAULT_NOTE_TYPOGRAPHY;
        const typography = {};
        if (t.accentColor !== undefined)
            typography.accentColor = colorIn(t.accentColor, d.accentColor);
        if (t.headingColor !== undefined)
            typography.headingColor = colorIn(t.headingColor, d.headingColor);
        if (t.textColor !== undefined)
            typography.textColor = colorIn(t.textColor, d.textColor);
        if (t.mutedColor !== undefined)
            typography.mutedColor = colorIn(t.mutedColor, d.mutedColor);
        if (t.fontFamily !== undefined) {
            const font = stringIn(t.fontFamily, 60, d.fontFamily);
            if (NOTE_DESIGN_LIMITS.fontFamily.test(font))
                typography.fontFamily = font;
        }
        if (t.fontSize !== undefined)
            typography.fontSize = numberIn(t.fontSize, 12, 22, d.fontSize);
        if (t.lineHeight !== undefined)
            typography.lineHeight = numberIn(t.lineHeight, 1.4, 2.6, d.lineHeight);
        if (t.paragraphSpacing !== undefined)
            typography.paragraphSpacing = numberIn(t.paragraphSpacing, 0, 28, d.paragraphSpacing);
        if (t.headingSpacing !== undefined)
            typography.headingSpacing = numberIn(t.headingSpacing, 0, 36, d.headingSpacing);
        if (t.density !== undefined)
            typography.density = enumIn(t.density, ['compact', 'balanced', 'spacious'], 'balanced');
        if (t.h1Scale !== undefined)
            typography.h1Scale = numberIn(t.h1Scale, 1.15, 2.4, d.h1Scale);
        if (t.h2Scale !== undefined)
            typography.h2Scale = numberIn(t.h2Scale, 1.05, 2, d.h2Scale);
        if (t.h3Scale !== undefined)
            typography.h3Scale = numberIn(t.h3Scale, 1, 1.7, d.h3Scale);
        if (Object.keys(typography).length)
            out.typography = typography;
    }
    return Object.keys(out).length ? out : null;
}
